// Package importer 是匯入原系統的課程輸出檔（UC-03）：讀檔、對應欄位、驗證、和目前資料比對出差異。
package importer

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Entry 是差異清單裡的一門課。
type Entry struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	ClassName string `json:"className"`
}

// Change 是一門課的異動：欄位 → [原值, 新值]。
type Change struct {
	Entry
	Fields map[string][2]any `json:"fields"`
}

// Counts 是差異統計。
type Counts struct {
	Added     int `json:"added"`
	Changed   int `json:"changed"`
	Unchanged int `json:"unchanged"`
	Removed   int `json:"removed"` // 檔案裡沒有、將下架
	Errors    int `json:"errors"`
}

// Preview 是匯入前的差異預覽（FR-IMP-02）。清單最多各列 MaxListed 筆，統計是全部的。
type Preview struct {
	Counts  Counts             `json:"counts"`
	Added   []Entry            `json:"added"`
	Changed []Change           `json:"changed"`
	Removed []Entry            `json:"removed"`
	Errors  []catalog.RowError `json:"errors"`
}

// MaxListed 預覽每種清單最多列幾筆。
const MaxListed = 200

// MaxRows 一次最多匯入幾列（NFR-P-05 要求 5,000 列；留一些餘裕）。
const MaxRows = 8000

func entry(r catalog.Record) Entry { return Entry{ID: r.ID, Name: r.Name, ClassName: r.ClassName} }

// Diff 比對目前的課程與匯入的課程。current 裡已下架的課不算「將下架」。
func Diff(current []catalog.Record, withdrawn map[string]bool, incoming []catalog.Record, errs []catalog.RowError) Preview {
	p := Preview{Added: []Entry{}, Changed: []Change{}, Removed: []Entry{}, Errors: errs}
	if p.Errors == nil {
		p.Errors = []catalog.RowError{}
	}
	cur := make(map[string]catalog.Record, len(current))
	for _, r := range current {
		cur[r.ID] = r
	}
	seen := make(map[string]bool, len(incoming))
	for _, r := range incoming {
		seen[r.ID] = true
		old, ok := cur[r.ID]
		switch {
		case !ok:
			p.Counts.Added++
			if len(p.Added) < MaxListed {
				p.Added = append(p.Added, entry(r))
			}
		case !old.Equal(r) || withdrawn[r.ID]:
			p.Counts.Changed++
			if len(p.Changed) < MaxListed {
				fields := old.Diff(r)
				if withdrawn[r.ID] {
					fields["withdrawn"] = [2]any{true, false}
				}
				p.Changed = append(p.Changed, Change{Entry: entry(r), Fields: fields})
			}
		default:
			p.Counts.Unchanged++
		}
	}
	for _, r := range current {
		if !seen[r.ID] && !withdrawn[r.ID] {
			p.Counts.Removed++
			if len(p.Removed) < MaxListed {
				p.Removed = append(p.Removed, entry(r))
			}
		}
	}
	p.Counts.Errors = len(errs)
	if len(p.Errors) > MaxListed {
		p.Errors = p.Errors[:MaxListed]
	}
	return p
}

// Parse 讀取匯入檔。format 是 json（原系統修課資料表，每門課 16 欄的陣列）或 csv（第一列是欄名）。
func Parse(format string, body []byte) ([]catalog.Record, []catalog.RowError, error) {
	body = bytes.TrimPrefix(body, []byte("\xef\xbb\xbf")) // Excel 存的 UTF-8 檔開頭常有 BOM
	if !utf8.Valid(body) {
		return nil, nil, fmt.Errorf("檔案不是 UTF-8 編碼，請在 Excel 另存為「CSV UTF-8」")
	}
	var records []catalog.Record
	var errs []catalog.RowError
	var err error
	switch format {
	case "json":
		records, errs, err = catalog.ParseRows(bytes.NewReader(body))
	case "csv":
		records, errs, err = parseCSV(body)
	default:
		return nil, nil, fmt.Errorf("不支援的檔案格式：%s（請用 JSON 或 CSV）", format)
	}
	if err != nil {
		return nil, nil, err
	}
	if len(records)+len(errs) > MaxRows {
		return nil, nil, fmt.Errorf("一次最多匯入 %d 列", MaxRows)
	}
	return records, errs, nil
}

// columns 欄名對應（FR-IMP-01：依欄名自動對應）。每個欄位可以有幾種寫法。
var columns = []struct {
	field   int
	aliases []string
}{
	{0, []string{"開課代碼", "課號", "id", "code"}},
	{1, []string{"班組", "group"}},
	{2, []string{"班級", "開課班級", "class", "classname"}},
	{3, []string{"課名", "科目名稱", "課程名稱", "name"}},
	{4, []string{"英文課名", "英文名稱", "englishname", "english"}},
	{5, []string{"系所代碼", "開課單位", "dept", "deptcode"}},
	{6, []string{"年級", "grade"}},
	{7, []string{"課別", "修別", "type"}},
	{8, []string{"學分", "credits"}},
	{9, []string{"人數", "修課人數", "enrolled"}},
	{10, []string{"週次", "上課週次", "weeks"}},
	{11, []string{"時數", "每週時數", "weeklyhours", "hours"}},
	{12, []string{"教師", "授課教師", "teacher"}},
	{13, []string{"上課時間", "時間教室", "meetings"}},
	{14, []string{"備註", "課表備註", "note"}},
	{15, []string{"摘要", "課程摘要", "abstract"}},
}

var required = []int{0, 3, 5, 7, 8, 13}

func normalizeHeader(s string) string {
	return strings.ToLower(strings.NewReplacer(" ", "", "_", "", "-", "", "\t", "").Replace(strings.TrimSpace(s)))
}

func parseCSV(body []byte) ([]catalog.Record, []catalog.RowError, error) {
	rd := csv.NewReader(bytes.NewReader(body))
	rd.FieldsPerRecord = -1
	rd.LazyQuotes = true
	header, err := rd.Read()
	if err != nil {
		return nil, nil, fmt.Errorf("讀不到欄名列：%w", err)
	}
	index := map[int]int{}
	for i, h := range header {
		name := normalizeHeader(h)
		for _, col := range columns {
			for _, a := range col.aliases {
				if name == normalizeHeader(a) {
					if _, dup := index[col.field]; !dup {
						index[col.field] = i
					}
				}
			}
		}
	}
	var missing []string
	for _, f := range required {
		if _, ok := index[f]; !ok {
			missing = append(missing, columns[f].aliases[0])
		}
	}
	if len(missing) > 0 {
		return nil, nil, fmt.Errorf("找不到這些欄位：%s", strings.Join(missing, "、"))
	}
	var rows []json.RawMessage
	var errs []catalog.RowError
	line := 1
	for {
		cells, err := rd.Read()
		if err == io.EOF {
			break
		}
		line++
		if err != nil {
			errs = append(errs, catalog.RowError{Line: line, Message: "CSV 格式錯誤：" + err.Error()})
			continue
		}
		if len(cells) == 1 && strings.TrimSpace(cells[0]) == "" {
			continue
		}
		get := func(f int) string {
			if i, ok := index[f]; ok && i < len(cells) {
				return strings.TrimSpace(cells[i])
			}
			return ""
		}
		meetings, err := ParseMeetings(get(13))
		if err != nil {
			errs = append(errs, catalog.RowError{Line: line, ID: get(0), Message: err.Error()})
			continue
		}
		num := func(f int) any {
			s := get(f)
			if n, err := strconv.ParseFloat(s, 64); err == nil {
				return n
			}
			return s // 讓後面的驗證指出哪一欄不是數字
		}
		row := []any{get(0), get(1), get(2), get(3), get(4), get(5), num(6), get(7), num(8), num(9), get(10), get(11), get(12), meetings, get(14), get(15)}
		if get(6) == "" {
			row[6] = 0
		}
		if get(9) == "" {
			row[9] = 0
		}
		b, _ := json.Marshal(row)
		rows = append(rows, b)
	}
	all, _ := json.Marshal(rows)
	records, rowErrs, err := catalog.ParseRows(bytes.NewReader(all))
	if err != nil {
		return nil, nil, err
	}
	// ParseRows 的列號從資料第一列起算；換成檔案裡的列號（第 1 列是欄名）。
	for i := range rowErrs {
		rowErrs[i].Line++
	}
	errs = append(errs, rowErrs...)
	sort.SliceStable(errs, func(i, j int) bool { return errs[i].Line < errs[j].Line })
	return records, errs, nil
}

var meetingText = regexp.MustCompile(`^(?:週|星期)?([一二三四五六日1-7])\s*([0-9][0-9,，、\-–~\s]*)\s*(?:節)?\s*(?:[@＠(（]\s*([^)）]*)[)）]?)?$`)

// ParseMeetings 讀上課時間欄：可以是 JSON（[[星期, [節次], 教室], …]），
// 或文字「週二 1-2 @F906；週四 6–8 @S205」（星期可寫中文或數字，多段用分號或換行分開）。
func ParseMeetings(s string) ([]any, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return []any{}, nil
	}
	if strings.HasPrefix(s, "[") {
		var v []any
		if err := json.Unmarshal([]byte(s), &v); err != nil {
			return nil, fmt.Errorf("上課時間的 JSON 格式不正確")
		}
		return v, nil
	}
	days := map[string]int{"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7}
	var out []any
	for _, part := range strings.FieldsFunc(s, func(r rune) bool { return r == ';' || r == '；' || r == '\n' }) {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		m := meetingText.FindStringSubmatch(part)
		if m == nil {
			return nil, fmt.Errorf("看不懂上課時間「%s」，請寫成「週二 1-2 @F906」", part)
		}
		day, ok := days[m[1]]
		if !ok {
			day, _ = strconv.Atoi(m[1])
		}
		var periods []int
		for _, seg := range strings.FieldsFunc(m[2], func(r rune) bool { return r == ',' || r == '，' || r == '、' || r == ' ' }) {
			seg = strings.NewReplacer("–", "-", "~", "-").Replace(seg)
			if a, b, isRange := strings.Cut(seg, "-"); isRange {
				from, err1 := strconv.Atoi(strings.TrimSpace(a))
				to, err2 := strconv.Atoi(strings.TrimSpace(b))
				if err1 != nil || err2 != nil || from > to {
					return nil, fmt.Errorf("節次「%s」不正確", seg)
				}
				for p := from; p <= to; p++ {
					periods = append(periods, p)
				}
			} else if p, err := strconv.Atoi(seg); err == nil {
				periods = append(periods, p)
			} else {
				return nil, fmt.Errorf("節次「%s」不正確", seg)
			}
		}
		out = append(out, []any{day, periods, strings.TrimSpace(m[3])})
	}
	return out, nil
}
