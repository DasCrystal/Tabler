// Package catalog 是課程資料：一門課的欄位、從資料表列建立課程、整學期的課程目錄。
package catalog

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// Meeting 是某一天的上課：星期（1–7）、節次（1–14）與教室。
type Meeting struct {
	Day     int    `json:"day"`
	Periods []int  `json:"periods"`
	Room    string `json:"room"`
}

// Segment 是課表上的一個方塊：同一天連續的節次。
type Segment struct {
	Day  int    `json:"day"`
	From int    `json:"from"`
	To   int    `json:"to"`
	Room string `json:"room"`
}

// Record 是資料庫裡存的課程欄位，也是匯入檔一列的內容。
type Record struct {
	ID          string    `json:"id"`          // 開課代碼，同一學期唯一
	Group       string    `json:"group"`       // 班組
	ClassName   string    `json:"className"`   // 開課班級
	Name        string    `json:"name"`        // 課名
	EnglishName string    `json:"englishName"` // 英文課名
	DeptCode    string    `json:"deptCode"`    // 開課單位代碼（5 碼）
	Grade       int       `json:"grade"`       // 年級
	Type        string    `json:"type"`        // 課別
	Credits     int       `json:"credits"`     // 學分
	Enrolled    int       `json:"enrolled"`    // 修課人數
	Weeks       string    `json:"weeks"`       // 上課週次
	WeeklyHours string    `json:"weeklyHours"` // 每週時數
	Teacher     string    `json:"teacher"`     // 授課教師（原文）
	Meetings    []Meeting `json:"meetings"`
	Note        string    `json:"note"`     // 課表備註、修課限制
	Abstract    string    `json:"abstract"` // 課程摘要
}

// Course 是一門課：存的欄位加上由它們推導出來、畫面常用的欄位。
type Course struct {
	Record
	Term      string `json:"term"`
	Withdrawn bool   `json:"withdrawn"` // 已下架（軟刪除）
	Rev       int    `json:"rev"`       // 每次修改加一，用來偵測同時修改

	DeptName string    `json:"deptName"`
	System   string    `json:"system"`   // 學制
	Teachers []string  `json:"teachers"` // 教師逐一拆開
	Slots    []string  `json:"slots"`    // 佔用的時段「星期-節次」
	Segments []Segment `json:"segments"` // 課表方塊
	Rooms    []string  `json:"rooms"`    // 不重複的教室
}

// Types 是課別的選項。
var Types = []string{"專業必修", "專業選修", "通識必修", "通識選修"}

// MaxPeriod 是一天最後一節。
const MaxPeriod = 14

// New 由存的欄位建立課程，並算出推導欄位。
func New(term string, r Record, withdrawn bool, rev int) *Course {
	c := &Course{Record: r, Term: term, Withdrawn: withdrawn, Rev: rev}
	c.DeptName = DepartmentName(r.DeptCode)
	c.System = SystemName(r.DeptCode)
	c.Teachers = splitNames(r.Teacher)
	seenRoom := map[string]bool{}
	seenSlot := map[string]bool{}
	for _, m := range r.Meetings {
		for _, p := range m.Periods {
			if k := SlotKey(m.Day, p); !seenSlot[k] {
				seenSlot[k] = true
				c.Slots = append(c.Slots, k)
			}
		}
		for _, run := range Runs(m.Periods) {
			c.Segments = append(c.Segments, Segment{Day: m.Day, From: run[0], To: run[1], Room: m.Room})
		}
		if m.Room != "" && !seenRoom[m.Room] {
			seenRoom[m.Room] = true
			c.Rooms = append(c.Rooms, m.Room)
		}
	}
	if c.Teachers == nil {
		c.Teachers = []string{}
	}
	if c.Slots == nil {
		c.Slots = []string{}
	}
	if c.Segments == nil {
		c.Segments = []Segment{}
	}
	if c.Rooms == nil {
		c.Rooms = []string{}
	}
	return c
}

// IsGeneral 是否為通識課（通識必修、通識選修）。
func (c *Course) IsGeneral() bool { return strings.HasPrefix(c.Type, "通識") }

// HasMeetings 是否已排上課時間。
func (c *Course) HasMeetings() bool { return len(c.Slots) > 0 }

// MeetsOn 是否在這一天上課。
func (c *Course) MeetsOn(day int) bool {
	for _, m := range c.Meetings {
		if m.Day == day {
			return true
		}
	}
	return false
}

// HasSlot 是否佔用這個時段。
func (c *Course) HasSlot(key string) bool { return slices.Contains(c.Slots, key) }

// Overlaps 兩門課共同佔用的時段。
func (c *Course) Overlaps(o *Course) []string {
	var out []string
	for _, k := range c.Slots {
		if slices.Contains(o.Slots, k) {
			out = append(out, k)
		}
	}
	return out
}

// FirstMeetingOrder 第一次上課的排序值（星期 × 100 + 最早節次），沒有上課時間排最後。
func (c *Course) FirstMeetingOrder() int {
	if len(c.Meetings) == 0 || len(c.Meetings[0].Periods) == 0 {
		return 999
	}
	return c.Meetings[0].Day*100 + slices.Min(c.Meetings[0].Periods)
}

// SearchText 關鍵字比對用的文字（課名、英文課名、教師、班級、開課代碼、教室）。
func (c *Course) SearchText() string {
	return strings.ToLower(strings.Join([]string{c.Name, c.EnglishName, c.Teacher, c.ClassName, c.ID, strings.Join(c.Rooms, " ")}, " "))
}

func splitNames(s string) []string {
	var out []string
	for _, part := range strings.FieldsFunc(s, func(r rune) bool { return r == '、' || r == ',' || r == '，' }) {
		if p := strings.TrimSpace(part); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// SlotKey 時段鍵「星期-節次」，例如 "3-5" 是週三第 5 節。
func SlotKey(day, period int) string { return fmt.Sprintf("%d-%d", day, period) }

// ParseSlotKey 把時段鍵拆回星期與節次。
func ParseSlotKey(key string) (day, period int, ok bool) {
	if _, err := fmt.Sscanf(key, "%d-%d", &day, &period); err != nil {
		return 0, 0, false
	}
	if day < 1 || day > 7 || period < 1 || period > MaxPeriod {
		return 0, 0, false
	}
	return day, period, true
}

// Runs 把節次整理成連續區段：[1 2 3 5] → [[1 3] [5 5]]。
func Runs(periods []int) [][2]int {
	if len(periods) == 0 {
		return nil
	}
	s := slices.Clone(periods)
	slices.Sort(s)
	s = slices.Compact(s)
	var out [][2]int
	from, to := s[0], s[0]
	for _, p := range s[1:] {
		if p == to+1 {
			to = p
			continue
		}
		out = append(out, [2]int{from, to})
		from, to = p, p
	}
	return append(out, [2]int{from, to})
}

// rowFields 是原系統修課資料表一列的 16 個欄位，順序固定。
const rowFields = 16

// ParseRow 把原系統修課資料表的一列（JSON 陣列）轉成課程欄位。
// 欄位順序：開課代碼、班組、班級、課名、英文課名、系所代碼、年級、課別、學分、人數、週次、時數、教師、上課時間、備註、摘要。
// 上課時間是 [[星期, [節次…], 教室], …]。
func ParseRow(raw json.RawMessage) (Record, error) {
	var cells []json.RawMessage
	if err := json.Unmarshal(raw, &cells); err != nil {
		return Record{}, fmt.Errorf("不是陣列：%w", err)
	}
	if len(cells) != rowFields {
		return Record{}, fmt.Errorf("應有 %d 個欄位，這列有 %d 個", rowFields, len(cells))
	}
	var r Record
	str := func(i int, dst *string, name string) error {
		if err := json.Unmarshal(cells[i], dst); err != nil {
			return fmt.Errorf("「%s」應為文字", name)
		}
		*dst = strings.TrimSpace(*dst)
		return nil
	}
	num := func(i int, dst *int, name string) error {
		var f float64
		if err := json.Unmarshal(cells[i], &f); err != nil {
			var s string
			if json.Unmarshal(cells[i], &s) == nil {
				if _, err := fmt.Sscanf(strings.TrimSpace(s), "%g", &f); err == nil {
					*dst = int(f)
					return nil
				}
			}
			return fmt.Errorf("「%s」應為數字", name)
		}
		*dst = int(f)
		return nil
	}
	steps := []error{
		str(0, &r.ID, "開課代碼"), str(1, &r.Group, "班組"), str(2, &r.ClassName, "班級"), str(3, &r.Name, "課名"),
		str(4, &r.EnglishName, "英文課名"), str(5, &r.DeptCode, "系所代碼"), num(6, &r.Grade, "年級"), str(7, &r.Type, "課別"),
		num(8, &r.Credits, "學分"), num(9, &r.Enrolled, "人數"), str(10, &r.Weeks, "週次"), str(11, &r.WeeklyHours, "時數"),
		str(12, &r.Teacher, "教師"), parseMeetings(cells[13], &r.Meetings), str(14, &r.Note, "備註"), str(15, &r.Abstract, "摘要"),
	}
	for _, err := range steps {
		if err != nil {
			return Record{}, err
		}
	}
	return r, nil
}

func parseMeetings(raw json.RawMessage, dst *[]Meeting) error {
	var list [][]json.RawMessage
	if err := json.Unmarshal(raw, &list); err != nil {
		return fmt.Errorf("「上課時間」格式不正確")
	}
	out := make([]Meeting, 0, len(list))
	for _, m := range list {
		if len(m) < 2 || len(m) > 3 {
			return fmt.Errorf("「上課時間」每筆應為 [星期, [節次], 教室]")
		}
		var mt Meeting
		if err := json.Unmarshal(m[0], &mt.Day); err != nil {
			return fmt.Errorf("「上課時間」的星期應為數字")
		}
		if err := json.Unmarshal(m[1], &mt.Periods); err != nil {
			return fmt.Errorf("「上課時間」的節次應為數字陣列")
		}
		// 原系統在一節課同時用兩間教室時會把節次寫兩次，這裡整理成不重複、由小到大。
		slices.Sort(mt.Periods)
		mt.Periods = slices.Compact(mt.Periods)
		if len(m) == 3 {
			var room *string
			if err := json.Unmarshal(m[2], &room); err != nil {
				return fmt.Errorf("「上課時間」的教室應為文字")
			}
			if room != nil {
				mt.Room = strings.TrimSpace(*room)
			}
		}
		out = append(out, mt)
	}
	*dst = out
	return nil
}

// Row 把課程欄位轉回原系統資料表的一列（匯出、存檔用）。
func (r Record) Row() []any {
	meetings := make([]any, 0, len(r.Meetings))
	for _, m := range r.Meetings {
		meetings = append(meetings, []any{m.Day, m.Periods, m.Room})
	}
	return []any{r.ID, r.Group, r.ClassName, r.Name, r.EnglishName, r.DeptCode, r.Grade, r.Type, r.Credits, r.Enrolled,
		r.Weeks, r.WeeklyHours, r.Teacher, meetings, r.Note, r.Abstract}
}

// Validate 檢查必填與格式（FR-IMP-02），回傳所有問題。
func (r Record) Validate() []string {
	var problems []string
	if len(r.ID) < 4 {
		problems = append(problems, "開課代碼必填")
	}
	if r.Name == "" {
		problems = append(problems, "課名必填")
	}
	if len(r.DeptCode) != 5 {
		problems = append(problems, "系所代碼應為 5 碼")
	}
	if r.Grade < 0 || r.Grade > 7 {
		problems = append(problems, "年級應在 0–7")
	}
	if !slices.Contains(Types, r.Type) {
		problems = append(problems, "課別應為 "+strings.Join(Types, "、")+" 其中之一")
	}
	if r.Credits < 0 || r.Credits > 20 {
		problems = append(problems, "學分應在 0–20")
	}
	if r.Enrolled < 0 {
		problems = append(problems, "人數不可為負")
	}
	for _, m := range r.Meetings {
		if m.Day < 1 || m.Day > 7 {
			problems = append(problems, fmt.Sprintf("星期 %d 不在 1–7", m.Day))
		}
		if len(m.Periods) == 0 {
			problems = append(problems, "上課時間缺少節次")
		}
		for _, p := range m.Periods {
			if p < 1 || p > MaxPeriod {
				problems = append(problems, fmt.Sprintf("節次 %d 不在 1–%d", p, MaxPeriod))
			}
		}
	}
	return problems
}

// Equal 兩筆課程欄位是否完全相同。
func (r Record) Equal(o Record) bool { return len(r.Diff(o)) == 0 }

// Diff 列出兩筆課程欄位不同的地方：欄位名稱 → [原值, 新值]。
func (r Record) Diff(o Record) map[string][2]any {
	out := map[string][2]any{}
	add := func(name string, a, b any, same bool) {
		if !same {
			out[name] = [2]any{a, b}
		}
	}
	add("group", r.Group, o.Group, r.Group == o.Group)
	add("className", r.ClassName, o.ClassName, r.ClassName == o.ClassName)
	add("name", r.Name, o.Name, r.Name == o.Name)
	add("englishName", r.EnglishName, o.EnglishName, r.EnglishName == o.EnglishName)
	add("deptCode", r.DeptCode, o.DeptCode, r.DeptCode == o.DeptCode)
	add("grade", r.Grade, o.Grade, r.Grade == o.Grade)
	add("type", r.Type, o.Type, r.Type == o.Type)
	add("credits", r.Credits, o.Credits, r.Credits == o.Credits)
	add("enrolled", r.Enrolled, o.Enrolled, r.Enrolled == o.Enrolled)
	add("weeks", r.Weeks, o.Weeks, r.Weeks == o.Weeks)
	add("weeklyHours", r.WeeklyHours, o.WeeklyHours, r.WeeklyHours == o.WeeklyHours)
	add("teacher", r.Teacher, o.Teacher, r.Teacher == o.Teacher)
	add("meetings", r.Meetings, o.Meetings, meetingsEqual(r.Meetings, o.Meetings))
	add("note", r.Note, o.Note, r.Note == o.Note)
	add("abstract", r.Abstract, o.Abstract, r.Abstract == o.Abstract)
	return out
}

func meetingsEqual(a, b []Meeting) bool {
	return slices.EqualFunc(a, b, func(x, y Meeting) bool {
		return x.Day == y.Day && x.Room == y.Room && slices.Equal(x.Periods, y.Periods)
	})
}
