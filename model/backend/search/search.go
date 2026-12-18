// Package search 是查課（UC-05）：依條件篩選、排序、分頁，並標出每門課和預選課表、畢業門檻的關係。
package search

import (
	"slices"
	"sort"
	"strings"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/planner"
)

// Criteria 是查課條件。沒填的條件不篩選。
type Criteria struct {
	Q                string   `json:"q"`                // 關鍵字：課名、英文課名、教師、班級、開課代碼、教室；空白分隔的多個詞要全部符合
	Types            []string `json:"types"`            // 課別
	Dept             string   `json:"dept"`             // 開課單位代碼（前綴比對，例如 11 或 11140）
	Grades           []int    `json:"grades"`           // 年級
	Systems          []string `json:"systems"`          // 學制
	Day              int      `json:"day"`              // 那天有上課
	Slot             string   `json:"slot"`             // 那節有上課，例如 "3-6"
	Within           []string `json:"within"`           // 所有上課時段都在這些時段內（節次選擇器）
	NoConflict       bool     `json:"noConflict"`       // 不和預選課表衝堂；已在課表的課保留
	ForMe            bool     `json:"forMe"`            // 適合我：本系本年級或通識選修、沒修過、不在課表（需要學生資料）
	IncludeWithdrawn bool     `json:"includeWithdrawn"` // 含已下架的課（管理用）
	Sort             string   `json:"sort"`             // name｜time｜grad｜count｜credits
	Offset           int      `json:"offset"`
	Limit            int      `json:"limit"`
}

// Context 是使用者自己的資料，只用來計算、不保存。
type Context struct {
	Plan    []string       `json:"plan"`    // 預選課表的課程代碼
	Student *audit.Profile `json:"student"` // 學生資料；訪客為 null
}

// Item 是一筆查詢結果。
type Item struct {
	Course        *catalog.Course     `json:"course"`
	InPlan        bool                `json:"inPlan"`
	ConflictsWith []string            `json:"conflictsWith"` // 會和預選課表中哪些課衝堂
	ConflictNames []string            `json:"conflictNames"` // 那些課的課名（順序相同）
	Contribution  *audit.Contribution `json:"contribution,omitempty"`
}

// Result 是查詢結果的一頁。
type Result struct {
	Total     int    `json:"total"`
	Offset    int    `json:"offset"`
	Limit     int    `json:"limit"`
	Items     []Item `json:"items"`
	DayCounts [8]int `json:"dayCounts"` // 不看「那天有上課」條件時，週一到週日各有幾門符合（索引 1–7）
}

// 分頁大小
const (
	DefaultLimit = 12
	MaxLimit     = 100
)

// Sorts 是排序方式。
var Sorts = []string{"name", "time", "grad", "count", "credits"}

// Normalize 補上預設值、修正超出範圍的分頁。
func (c *Criteria) Normalize() {
	if c.Limit <= 0 {
		c.Limit = DefaultLimit
	}
	if c.Limit > MaxLimit {
		c.Limit = MaxLimit
	}
	if c.Offset < 0 {
		c.Offset = 0
	}
	if !slices.Contains(Sorts, c.Sort) {
		c.Sort = "name"
	}
	c.Q = strings.TrimSpace(c.Q)
}

// Run 執行查詢。
func Run(cat *catalog.Catalog, cr Criteria, ctx Context) Result {
	cr.Normalize()
	plan, _ := planner.Resolve(cat, ctx.Plan)
	inPlan := map[string]bool{}
	for _, c := range plan {
		inPlan[c.ID] = true
	}
	a := audit.New(ctx.Student)
	words := strings.Fields(strings.ToLower(cr.Q))

	var matched []*catalog.Course
	res := Result{Offset: cr.Offset, Limit: cr.Limit, Items: []Item{}}
	for _, c := range cat.All() {
		if !match(c, cr, words, plan, inPlan, a) {
			continue
		}
		for _, m := range c.Meetings {
			if m.Day >= 1 && m.Day <= 7 {
				res.DayCounts[m.Day]++
			}
		}
		if cr.Day != 0 && !c.MeetsOn(cr.Day) {
			continue
		}
		matched = append(matched, c)
	}
	sortCourses(matched, cr.Sort, cr.Day, a)
	res.Total = len(matched)
	end := min(cr.Offset+cr.Limit, len(matched))
	for _, c := range matched[min(cr.Offset, len(matched)):end] {
		ids, names := planner.Clashes(c, plan)
		item := Item{Course: c, InPlan: inPlan[c.ID], ConflictsWith: ids, ConflictNames: names}
		if a != nil {
			ct := a.ContributionOf(c)
			item.Contribution = &ct
		}
		res.Items = append(res.Items, item)
	}
	return res
}

// match 檢查「那天有上課」以外的所有條件。
func match(c *catalog.Course, cr Criteria, words []string, plan []*catalog.Course, inPlan map[string]bool, a *audit.Audit) bool {
	if c.Withdrawn && !cr.IncludeWithdrawn {
		return false
	}
	if len(words) > 0 {
		text := c.SearchText()
		for _, w := range words {
			if !strings.Contains(text, w) {
				return false
			}
		}
	} else {
		// 選了某種通識課別時，那種通識課不受系所、年級、學制限制（通識課開給全校）。
		open := c.IsGeneral() && slices.Contains(cr.Types, c.Type)
		if !open {
			if cr.Dept != "" && !strings.HasPrefix(c.DeptCode, cr.Dept) {
				return false
			}
			if len(cr.Grades) > 0 && !slices.Contains(cr.Grades, c.Grade) {
				return false
			}
			if len(cr.Systems) > 0 && !slices.Contains(cr.Systems, c.System) {
				return false
			}
		}
		if cr.ForMe && (a == nil || !a.IsForMe(c) || inPlan[c.ID]) {
			return false
		}
	}
	if len(cr.Types) > 0 && !slices.Contains(cr.Types, c.Type) {
		return false
	}
	if cr.Slot != "" && !c.HasSlot(cr.Slot) {
		return false
	}
	if len(cr.Within) > 0 {
		if !c.HasMeetings() {
			return false
		}
		for _, k := range c.Slots {
			if !slices.Contains(cr.Within, k) {
				return false
			}
		}
	}
	if cr.NoConflict && !inPlan[c.ID] && (!c.HasMeetings() || len(planner.ConflictsWith(c, plan)) > 0) {
		return false
	}
	return true
}

func sortCourses(list []*catalog.Course, by string, day int, a *audit.Audit) {
	first := func(c *catalog.Course) int {
		if day == 0 {
			return c.FirstMeetingOrder()
		}
		best := 999
		for _, m := range c.Meetings {
			if m.Day == day && len(m.Periods) > 0 {
				best = min(best, slices.Min(m.Periods))
			}
		}
		return best
	}
	rank := func(c *catalog.Course) int {
		if a == nil {
			return 0
		}
		return a.ContributionOf(c).Rank
	}
	byName := func(x, y *catalog.Course) int {
		if x.Name != y.Name {
			return strings.Compare(x.Name, y.Name)
		}
		return strings.Compare(x.ClassName, y.ClassName)
	}
	cmp := map[string]func(x, y *catalog.Course) int{
		"name": func(x, y *catalog.Course) int {
			if r := byName(x, y); r != 0 {
				return r
			}
			return first(x) - first(y)
		},
		"time": func(x, y *catalog.Course) int {
			if r := first(x) - first(y); r != 0 {
				return r
			}
			return byName(x, y)
		},
		"grad": func(x, y *catalog.Course) int {
			if r := rank(y) - rank(x); r != 0 {
				return r
			}
			return first(x) - first(y)
		},
		"count": func(x, y *catalog.Course) int {
			if r := x.Enrolled - y.Enrolled; r != 0 {
				return r
			}
			return byName(x, y)
		},
		"credits": func(x, y *catalog.Course) int {
			if r := y.Credits - x.Credits; r != 0 {
				return r
			}
			return byName(x, y)
		},
	}[by]
	sort.SliceStable(list, func(i, j int) bool { return cmp(list[i], list[j]) < 0 })
}
