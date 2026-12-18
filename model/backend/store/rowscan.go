package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// 課程目錄的解碼是查課最常走的路：Workers 每個請求都是新的執行環境，每次查課都要把整個學期的課讀進來。
// encoding/json 靠反射，在 WebAssembly 裡解一千多門課要幾百毫秒；這裡改成逐字元讀 CoursesJSON 的固定格式，
// 只有遇到跳脫字元的字串才交回 encoding/json。

var errRowFormat = errors.New("課程資料格式不正確")

type rowScanner struct {
	b []byte
	i int
}

func (s *rowScanner) fail(what string) error {
	return fmt.Errorf("%w：第 %d 個字元附近%s", errRowFormat, s.i, what)
}

func (s *rowScanner) skip() {
	for s.i < len(s.b) {
		switch s.b[s.i] {
		case ' ', '\n', '\r', '\t':
			s.i++
		default:
			return
		}
	}
}

// eat 讀掉下一個符號 c（前面可以有空白）；不是 c 就不動。
func (s *rowScanner) eat(c byte) bool {
	s.skip()
	if s.i < len(s.b) && s.b[s.i] == c {
		s.i++
		return true
	}
	return false
}

func (s *rowScanner) need(c byte) error {
	if !s.eat(c) {
		return s.fail("應為「" + string(c) + "」")
	}
	return nil
}

func (s *rowScanner) null() bool {
	s.skip()
	if strings.HasPrefix(string(s.b[s.i:min(s.i+4, len(s.b))]), "null") {
		s.i += 4
		return true
	}
	return false
}

// str 讀文字；null 當成空白，數字照原樣轉成文字。
func (s *rowScanner) str() (string, error) {
	s.skip()
	if s.i >= len(s.b) {
		return "", s.fail("資料不完整")
	}
	c := s.b[s.i]
	switch {
	case c == '"':
		start := s.i + 1
		for j := start; j < len(s.b); j++ {
			switch s.b[j] {
			case '"':
				s.i = j + 1
				return string(s.b[start:j]), nil
			case '\\':
				return s.escaped(start)
			}
		}
		return "", s.fail("文字沒有結尾")
	case c == 'n' && s.null():
		return "", nil
	case c == '-' || (c >= '0' && c <= '9'):
		start := s.i
		for s.i < len(s.b) && strings.IndexByte("+-.eE0123456789", s.b[s.i]) >= 0 {
			s.i++
		}
		return string(s.b[start:s.i]), nil
	}
	return "", s.fail("應為文字")
}

// escaped 處理含跳脫字元的字串（課程資料裡很少見）。
func (s *rowScanner) escaped(start int) (string, error) {
	j := start
	for j < len(s.b) && s.b[j] != '"' {
		if s.b[j] == '\\' {
			j++
		}
		j++
	}
	if j >= len(s.b) {
		return "", s.fail("文字沒有結尾")
	}
	var v string
	if err := json.Unmarshal(s.b[start-1:j+1], &v); err != nil {
		return "", s.fail("文字格式不正確")
	}
	s.i = j + 1
	return v, nil
}

// num 讀數字；也接受數字字串（原系統的資料表常把數字存成文字）。
func (s *rowScanner) num() (int, error) {
	s.skip()
	if s.i < len(s.b) && s.b[s.i] == 'n' && s.null() {
		return 0, nil
	}
	quoted := s.i < len(s.b) && s.b[s.i] == '"'
	text, err := s.str()
	if err != nil {
		return 0, err
	}
	if quoted {
		text = strings.TrimSpace(text)
	}
	if n, err := strconv.Atoi(text); err == nil {
		return n, nil
	}
	f, err := strconv.ParseFloat(text, 64)
	if err != nil {
		return 0, s.fail("應為數字")
	}
	return int(f), nil
}

// meetings 讀 [[星期, [節次…], 教室], …]。
func (s *rowScanner) meetings() ([]catalog.Meeting, error) {
	if s.null() {
		return []catalog.Meeting{}, nil
	}
	if err := s.need('['); err != nil {
		return nil, err
	}
	out := []catalog.Meeting{}
	if s.eat(']') {
		return out, nil
	}
	for {
		var m catalog.Meeting
		var err error
		if err = s.need('['); err != nil {
			return nil, err
		}
		if m.Day, err = s.num(); err != nil {
			return nil, err
		}
		if err = s.need(','); err != nil {
			return nil, err
		}
		if err = s.need('['); err != nil {
			return nil, err
		}
		m.Periods = []int{}
		if !s.eat(']') {
			for {
				p, err := s.num()
				if err != nil {
					return nil, err
				}
				m.Periods = append(m.Periods, p)
				if s.eat(']') {
					break
				}
				if err := s.need(','); err != nil {
					return nil, err
				}
			}
		}
		slices.Sort(m.Periods)
		m.Periods = slices.Compact(m.Periods)
		if s.eat(',') {
			if m.Room, err = s.str(); err != nil {
				return nil, err
			}
			m.Room = strings.TrimSpace(m.Room)
		}
		if err = s.need(']'); err != nil {
			return nil, err
		}
		out = append(out, m)
		if s.eat(']') {
			return out, nil
		}
		if err = s.need(','); err != nil {
			return nil, err
		}
	}
}

// row 讀一列 19 欄：原系統的 16 欄、是否下架、rev、最後修改時間。
func (s *rowScanner) row() (CourseRow, error) {
	var row CourseRow
	r := &row.Record
	if err := s.need('['); err != nil {
		return row, err
	}
	strs := []*string{&r.ID, &r.Group, &r.ClassName, &r.Name, &r.EnglishName, &r.DeptCode}
	var err error
	for _, dst := range strs {
		if *dst, err = s.str(); err != nil {
			return row, err
		}
		if err = s.need(','); err != nil {
			return row, err
		}
	}
	if r.Grade, err = s.num(); err != nil {
		return row, err
	}
	if err = s.need(','); err != nil {
		return row, err
	}
	if r.Type, err = s.str(); err != nil {
		return row, err
	}
	for _, dst := range []*int{&r.Credits, &r.Enrolled} {
		if err = s.need(','); err != nil {
			return row, err
		}
		if *dst, err = s.num(); err != nil {
			return row, err
		}
	}
	for _, dst := range []*string{&r.Weeks, &r.WeeklyHours, &r.Teacher} {
		if err = s.need(','); err != nil {
			return row, err
		}
		if *dst, err = s.str(); err != nil {
			return row, err
		}
	}
	if err = s.need(','); err != nil {
		return row, err
	}
	if r.Meetings, err = s.meetings(); err != nil {
		return row, err
	}
	for _, dst := range []*string{&r.Note, &r.Abstract} {
		if err = s.need(','); err != nil {
			return row, err
		}
		if *dst, err = s.str(); err != nil {
			return row, err
		}
	}
	var withdrawn int
	for _, dst := range []*int{&withdrawn, &row.Rev} {
		if err = s.need(','); err != nil {
			return row, err
		}
		if *dst, err = s.num(); err != nil {
			return row, err
		}
	}
	row.Withdrawn = withdrawn == 1
	if err = s.need(','); err != nil {
		return row, err
	}
	updated, err := s.str()
	if err != nil {
		return row, err
	}
	if updated != "" {
		if t, err := ParseTime(updated); err == nil {
			row.UpdatedAt = &t
		}
	}
	return row, s.need(']')
}

func decodeCourseRows(body []byte) ([]CourseRow, error) {
	s := &rowScanner{b: body}
	if err := s.need('['); err != nil {
		return nil, err
	}
	out := make([]CourseRow, 0, len(body)/200)
	if s.eat(']') {
		return out, nil
	}
	for {
		row, err := s.row()
		if err != nil {
			return nil, err
		}
		out = append(out, row)
		if s.eat(']') {
			break
		}
		if err := s.need(','); err != nil {
			return nil, err
		}
	}
	if s.skip(); s.i != len(s.b) {
		return nil, s.fail("後面還有多餘的內容")
	}
	return out, nil
}
