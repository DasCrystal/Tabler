// Package planner 是預選課表的規則：衝堂、學分上限、換班與空堂找課（UC-08、FR-SIM）。
//
// 預選課表存在使用者自己的裝置上；前端把課程代碼送來，這裡算完就丟，不保存。
package planner

import (
	"slices"
	"sort"
	"strconv"
	"strings"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// CreditCap 每學期學分上限。
const CreditCap = 25

// MaxPlanSize 一個預選課表最多幾門課（防止過大的請求）。
const MaxPlanSize = 60

// Weekdays 課表顯示的星期。
var Weekdays = []int{1, 2, 3, 4, 5}

// DayPeriods 計算空堂時看的節次（白天 1–8 節）。
const DayPeriods = 8

// Conflict 是兩門課的衝堂。
type Conflict struct {
	A     string   `json:"a"`
	B     string   `json:"b"`
	Slots []string `json:"slots"`
}

// Summary 是一份課表的統計。
type Summary struct {
	Count         int      `json:"count"`
	Credits       int      `json:"credits"`
	Cap           int      `json:"cap"`
	OverCap       bool     `json:"overCap"`
	ConflictSlots []string `json:"conflictSlots"` // 有兩門以上課的時段
	ConflictIDs   []string `json:"conflictIds"`   // 有衝堂的課
}

// DayInfo 是某天的狀況（首頁「這週哪天還能補課」）。
type DayInfo struct {
	Day     int `json:"day"`
	Classes int `json:"classes"` // 那天的課表方塊數
	Free    int `json:"free"`    // 1–8 節中的空堂數
	Fit     int `json:"fit"`     // 那天有上課、適合我、不會衝堂的課數
}

// Evaluation 是一份預選課表的檢查結果。
type Evaluation struct {
	Summary
	IDs       []string          `json:"ids"`       // 有效的課，依原順序
	Missing   []string          `json:"missing"`   // 找不到的課（學期資料已更新）
	Withdrawn []string          `json:"withdrawn"` // 已下架的課
	Conflicts []Conflict        `json:"conflicts"`
	Progress  []audit.Progress  `json:"progress,omitempty"`
	Week      []DayInfo         `json:"week,omitempty"`
	Courses   []*catalog.Course `json:"courses"`
}

// Resolve 把課程代碼轉成課程。找不到的放進 missing；重複的只留第一個。
func Resolve(cat *catalog.Catalog, ids []string) (courses []*catalog.Course, missing []string) {
	seen := map[string]bool{}
	for _, id := range ids {
		if seen[id] {
			continue
		}
		seen[id] = true
		if c, ok := cat.Get(id); ok {
			courses = append(courses, c)
		} else {
			missing = append(missing, id)
		}
	}
	return courses, missing
}

// Summarize 統計門數、學分、衝堂。
func Summarize(courses []*catalog.Course) Summary {
	count := map[string]int{}
	credits := 0
	for _, c := range courses {
		credits += c.Credits
		for _, k := range c.Slots {
			count[k]++
		}
	}
	s := Summary{Count: len(courses), Credits: credits, Cap: CreditCap, OverCap: credits > CreditCap,
		ConflictSlots: []string{}, ConflictIDs: []string{}}
	for k, n := range count {
		if n > 1 {
			s.ConflictSlots = append(s.ConflictSlots, k)
		}
	}
	sortSlots(s.ConflictSlots)
	for _, c := range courses {
		for _, k := range c.Slots {
			if count[k] > 1 {
				s.ConflictIDs = append(s.ConflictIDs, c.ID)
				break
			}
		}
	}
	return s
}

// Conflicts 列出兩兩衝堂的課。
func Conflicts(courses []*catalog.Course) []Conflict {
	out := []Conflict{}
	for i, a := range courses {
		for _, b := range courses[i+1:] {
			if k := a.Overlaps(b); len(k) > 0 {
				out = append(out, Conflict{A: a.ID, B: b.ID, Slots: k})
			}
		}
	}
	return out
}

// ConflictsWith 課程 c 會和課表中哪些課衝堂（不含自己）。
func ConflictsWith(c *catalog.Course, plan []*catalog.Course) []string {
	out := []string{}
	for _, o := range plan {
		if o.ID != c.ID && len(c.Overlaps(o)) > 0 {
			out = append(out, o.ID)
		}
	}
	return out
}

// Clashes 和 ConflictsWith 相同，另外回傳那些課的課名（順序相同，給畫面顯示）。
func Clashes(c *catalog.Course, plan []*catalog.Course) (ids, names []string) {
	ids, names = []string{}, []string{}
	for _, o := range plan {
		if o.ID != c.ID && len(c.Overlaps(o)) > 0 {
			ids = append(ids, o.ID)
			names = append(names, o.Name)
		}
	}
	return ids, names
}

// Evaluate 檢查一份預選課表。a 為 nil（沒有學生資料）時不算門檻與每週狀況。
func Evaluate(cat *catalog.Catalog, ids []string, a *audit.Audit) Evaluation {
	courses, missing := Resolve(cat, ids)
	ev := Evaluation{Summary: Summarize(courses), Conflicts: Conflicts(courses), Courses: courses,
		IDs: []string{}, Missing: missing, Withdrawn: []string{}}
	if ev.Missing == nil {
		ev.Missing = []string{}
	}
	if ev.Courses == nil {
		ev.Courses = []*catalog.Course{}
	}
	for _, c := range courses {
		ev.IDs = append(ev.IDs, c.ID)
		if c.Withdrawn {
			ev.Withdrawn = append(ev.Withdrawn, c.ID)
		}
	}
	if a != nil {
		ev.Progress = a.Progress(courses)
		ev.Week = Week(cat, courses, a)
	}
	return ev
}

// Week 週一到週五每天的空堂、課數與還能補的課數。
func Week(cat *catalog.Catalog, plan []*catalog.Course, a *audit.Audit) []DayInfo {
	used := map[string]bool{}
	inPlan := map[string]bool{}
	for _, c := range plan {
		inPlan[c.ID] = true
		for _, k := range c.Slots {
			used[k] = true
		}
	}
	out := make([]DayInfo, 0, len(Weekdays))
	for _, d := range Weekdays {
		info := DayInfo{Day: d}
		for p := 1; p <= DayPeriods; p++ {
			if !used[catalog.SlotKey(d, p)] {
				info.Free++
			}
		}
		for _, c := range plan {
			for _, s := range c.Segments {
				if s.Day == d {
					info.Classes++
				}
			}
		}
		for _, c := range cat.All() {
			if !inPlan[c.ID] && c.MeetsOn(d) && a.IsForMe(c) && len(ConflictsWith(c, plan)) == 0 {
				info.Fit++
			}
		}
		out = append(out, info)
	}
	return out
}

// Candidate 是空堂或換班時可以選的一門課，附上選了之後的課表統計。
type Candidate struct {
	Course        *catalog.Course `json:"course"`
	ConflictsWith []string        `json:"conflictsWith"` // 會和課表中哪些課衝堂
	ConflictNames []string        `json:"conflictNames"` // 那些課的課名
	After         Summary         `json:"after"`         // 放進課表後
}

// MaxCandidates 一次最多列出幾門候選課。
const MaxCandidates = 12

// SlotCandidates 點空堂時那一節能修的課：那節有上課、不在課表、沒下架；
// 有學生資料時只列適合我的課。不會衝堂的排前面，再依門檻貢獻、課名排序。
func SlotCandidates(cat *catalog.Catalog, plan []*catalog.Course, a *audit.Audit, slot string) []Candidate {
	inPlan := map[string]bool{}
	for _, c := range plan {
		inPlan[c.ID] = true
	}
	var pool []*catalog.Course
	for _, c := range cat.All() {
		if c.Withdrawn || inPlan[c.ID] || !c.HasSlot(slot) {
			continue
		}
		if a != nil && !a.IsForMe(c) {
			continue
		}
		pool = append(pool, c)
	}
	return rank(pool, plan, a, func(c *catalog.Course) []*catalog.Course { return append(slices.Clone(plan), c) })
}

// SwapCandidates 換班時同名課程的其他班，衝堂以「課表扣掉原本那班」計算。
func SwapCandidates(cat *catalog.Catalog, plan []*catalog.Course, a *audit.Audit, from *catalog.Course) []Candidate {
	others := make([]*catalog.Course, 0, len(plan))
	for _, c := range plan {
		if c.ID != from.ID {
			others = append(others, c)
		}
	}
	pool := cat.Alternatives(from)
	return rank(pool, others, a, func(c *catalog.Course) []*catalog.Course {
		out := make([]*catalog.Course, 0, len(plan))
		for _, p := range plan {
			if p.ID == from.ID {
				out = append(out, c)
			} else {
				out = append(out, p)
			}
		}
		return out
	})
}

func rank(pool, base []*catalog.Course, a *audit.Audit, after func(*catalog.Course) []*catalog.Course) []Candidate {
	out := make([]Candidate, 0, len(pool))
	for _, c := range pool {
		ids, names := Clashes(c, base)
		out = append(out, Candidate{Course: c, ConflictsWith: ids, ConflictNames: names, After: Summarize(after(c))})
	}
	contribution := func(c *catalog.Course) int {
		if a == nil {
			return 0
		}
		return a.ContributionOf(c).Rank
	}
	sort.SliceStable(out, func(i, j int) bool {
		x, y := out[i], out[j]
		if len(x.ConflictsWith) != len(y.ConflictsWith) {
			return len(x.ConflictsWith) < len(y.ConflictsWith)
		}
		if cx, cy := contribution(x.Course), contribution(y.Course); cx != cy {
			return cx > cy
		}
		if x.Course.Name != y.Course.Name {
			return x.Course.Name < y.Course.Name
		}
		return x.Course.ClassName < y.Course.ClassName
	})
	if len(out) > MaxCandidates {
		out = out[:MaxCandidates]
	}
	return out
}

// sortSlots 時段依星期、節次排序。
func sortSlots(keys []string) {
	sort.Slice(keys, func(i, j int) bool {
		di, pi, _ := catalog.ParseSlotKey(keys[i])
		dj, pj, _ := catalog.ParseSlotKey(keys[j])
		if di != dj {
			return di < dj
		}
		return pi < pj
	})
}

// SlotText 時段鍵轉成文字，例如 [3-6 3-7] → 「週三第 6–7 節」。給錯誤訊息與紀錄用。
func SlotText(keys []string) string {
	byDay := map[int][]int{}
	var days []int
	for _, k := range keys {
		d, p, ok := catalog.ParseSlotKey(k)
		if !ok {
			continue
		}
		if _, seen := byDay[d]; !seen {
			days = append(days, d)
		}
		byDay[d] = append(byDay[d], p)
	}
	sort.Ints(days)
	names := []string{"", "一", "二", "三", "四", "五", "六", "日"}
	var parts []string
	for _, d := range days {
		var runs []string
		for _, r := range catalog.Runs(byDay[d]) {
			if r[0] == r[1] {
				runs = append(runs, strconv.Itoa(r[0]))
			} else {
				runs = append(runs, strconv.Itoa(r[0])+"–"+strconv.Itoa(r[1]))
			}
		}
		parts = append(parts, "週"+names[d]+"第 "+strings.Join(runs, "、")+" 節")
	}
	return strings.Join(parts, "、")
}
