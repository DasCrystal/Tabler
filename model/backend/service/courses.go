package service

import (
	"context"
	"fmt"
	"slices"
	"sort"
	"unicode/utf8"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/planner"
	"github.com/DasCrystal/Tabler/model/backend/search"
)

// 個人資料的大小限制（只用來計算、不保存，但仍要防止過大的請求）。
const (
	maxPassed       = 400
	maxRequirements = 12
	maxKeyword      = 100
)

// checkStudent 檢查前端送來的學生資料。
func checkStudent(p *audit.Profile) error {
	if p == nil {
		return nil
	}
	fields := map[string]string{}
	if p.Dept != "" && len(p.Dept) != 5 {
		fields["student.dept"] = "學生系所代碼要是 5 碼"
	}
	if p.Grade < 0 || p.Grade > 7 {
		fields["student.grade"] = "年級要在 0–7"
	}
	if len(p.Passed) > maxPassed {
		fields["student.passed"] = fmt.Sprintf("已修課程最多 %d 門", maxPassed)
	}
	if len(p.Requirements) > maxRequirements {
		fields["student.requirements"] = fmt.Sprintf("畢業條件最多 %d 類", maxRequirements)
	}
	for _, r := range p.Requirements {
		if r.Have < 0 || r.Need < 0 || r.Need > 300 || r.Have > 300 {
			fields["student.requirements"] = "學分要在 0–300"
		}
	}
	if len(fields) > 0 {
		return invalidFields(fields)
	}
	return nil
}

func checkPlan(ids []string) error {
	if len(ids) > planner.MaxPlanSize {
		return fail(Invalid, "預選課表最多 %d 門課", planner.MaxPlanSize)
	}
	for _, id := range ids {
		if id == "" || len(id) > 32 {
			return fail(Invalid, "課程代碼不正確")
		}
	}
	return nil
}

func checkCriteria(c search.Criteria) error {
	fields := map[string]string{}
	if utf8.RuneCountInString(c.Q) > maxKeyword {
		fields["q"] = fmt.Sprintf("關鍵字最多 %d 個字", maxKeyword)
	}
	for _, t := range c.Types {
		if !slices.Contains(catalog.Types, t) {
			fields["types"] = "課別不正確：" + t
		}
	}
	for _, g := range c.Grades {
		if g < 0 || g > 7 {
			fields["grades"] = "年級要在 0–7"
		}
	}
	for _, sys := range c.Systems {
		if !slices.Contains(catalog.Systems, sys) {
			fields["systems"] = "學制不正確：" + sys
		}
	}
	if len(c.Dept) > 5 {
		fields["dept"] = "系所代碼最多 5 碼"
	}
	if c.Day < 0 || c.Day > 7 {
		fields["day"] = "星期要在 1–7"
	}
	if c.Slot != "" {
		if _, _, ok := catalog.ParseSlotKey(c.Slot); !ok {
			fields["slot"] = "時段要寫成「星期-節次」，例如 3-6"
		}
	}
	if len(c.Within) > 7*catalog.MaxPeriod {
		fields["within"] = "時段太多"
	}
	for _, k := range c.Within {
		if _, _, ok := catalog.ParseSlotKey(k); !ok {
			fields["within"] = "時段要寫成「星期-節次」，例如 3-6"
		}
	}
	if c.Offset < 0 || c.Offset > 100000 {
		fields["offset"] = "分頁位置不正確"
	}
	if len(fields) > 0 {
		return invalidFields(fields)
	}
	return nil
}

// SearchResult 是查課結果與資料版本。
type SearchResult struct {
	search.Result
	ETag string `json:"etag"`
}

// Search 查課（UC-05）。includeWithdrawn 只有 yggdrasil 能用。
func (s *Service) Search(ctx context.Context, term string, cr search.Criteria, sc search.Context, p *Principal) (SearchResult, error) {
	if err := checkCriteria(cr); err != nil {
		return SearchResult{}, err
	}
	if err := checkPlan(sc.Plan); err != nil {
		return SearchResult{}, err
	}
	if err := checkStudent(sc.Student); err != nil {
		return SearchResult{}, err
	}
	if cr.IncludeWithdrawn && !p.is("yggdrasil") {
		cr.IncludeWithdrawn = false
	}
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return SearchResult{}, err
	}
	return SearchResult{Result: search.Run(cat, cr, sc), ETag: cat.ETag()}, nil
}

// CourseDetail 是一門課的完整資料與同名的其他班。
type CourseDetail struct {
	Course       *catalog.Course   `json:"course"`
	Alternatives []*catalog.Course `json:"alternatives"`
	ETag         string            `json:"etag"`
}

// Course 一門課的詳細資料（UC-06）。已下架的課也查得到，並標示已下架。
func (s *Service) Course(ctx context.Context, term, id string) (CourseDetail, error) {
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return CourseDetail{}, err
	}
	lite, ok := cat.Get(id)
	if !ok {
		return CourseDetail{}, fail(NotFound, "找不到這門課，可能已經不在這學期的資料裡")
	}
	row, err := s.db.Course(ctx, cat.Version, id)
	if err != nil {
		return CourseDetail{}, fromStore(err, "課程")
	}
	full := catalog.New(cat.Term, row.Record, row.Withdrawn, row.Rev)
	alts := cat.Alternatives(lite)
	if alts == nil {
		alts = []*catalog.Course{}
	}
	return CourseDetail{Course: full, Alternatives: alts, ETag: cat.ETag()}, nil
}

// Unit 是一個開課單位（系所＋學制），使用者在裝置上選自己的系級時用。
type Unit struct {
	Code   string `json:"code"`   // 5 碼開課單位代碼
	Name   string `json:"name"`   // 系所與學制，例如「護理系 四技」
	Dept   string `json:"dept"`   // 系所代碼前兩碼
	System string `json:"system"` // 學制
}

// UnitList 是某學期有開課的開課單位。
type UnitList struct {
	Items []Unit `json:"items"`
	ETag  string `json:"etag"`
}

// Units 某學期有開課的開課單位。同一系所同一學制有好幾個代碼時（例如碩士班分組），只列開課最多的那個。
func (s *Service) Units(ctx context.Context, term string) (UnitList, error) {
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return UnitList{}, err
	}
	count := map[string]int{}
	for _, c := range cat.All() {
		if !c.Withdrawn && len(c.DeptCode) == 5 {
			count[c.DeptCode]++
		}
	}
	best := map[string]string{} // 名稱 → 代碼
	for code, n := range count {
		name := catalog.DepartmentName(code) + " " + catalog.SystemName(code)
		if b, ok := best[name]; !ok || n > count[b] || (n == count[b] && code < b) {
			best[name] = code
		}
	}
	out := UnitList{Items: make([]Unit, 0, len(best)), ETag: cat.ETag()}
	for name, code := range best {
		out.Items = append(out.Items, Unit{Code: code, Name: name, Dept: code[:2], System: catalog.SystemName(code)})
	}
	sort.Slice(out.Items, func(i, j int) bool { return out.Items[i].Code < out.Items[j].Code })
	return out, nil
}

// PlanInput 是預選課表的檢查請求。
type PlanInput struct {
	Plan    []string       `json:"plan"`
	Student *audit.Profile `json:"student"`
}

// PlanEvaluation 是預選課表的檢查結果與資料版本。
type PlanEvaluation struct {
	planner.Evaluation
	ETag string `json:"etag"`
}

// EvaluatePlan 檢查預選課表：衝堂、學分、門檻、這週哪天還能補課（UC-08）。
func (s *Service) EvaluatePlan(ctx context.Context, term string, in PlanInput) (PlanEvaluation, error) {
	if err := checkPlan(in.Plan); err != nil {
		return PlanEvaluation{}, err
	}
	if err := checkStudent(in.Student); err != nil {
		return PlanEvaluation{}, err
	}
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return PlanEvaluation{}, err
	}
	return PlanEvaluation{Evaluation: planner.Evaluate(cat, in.Plan, audit.New(in.Student)), ETag: cat.ETag()}, nil
}

// CandidateInput 是空堂找課或換班的請求：Slot 與 Swap 擇一。
type CandidateInput struct {
	PlanInput
	Slot string `json:"slot"` // 空堂，例如 3-6
	Swap string `json:"swap"` // 要換班的課
}

// Candidates 空堂能修的課，或某門課的其他班（FR-SIM-04）。
func (s *Service) Candidates(ctx context.Context, term string, in CandidateInput) ([]planner.Candidate, error) {
	if err := checkPlan(in.Plan); err != nil {
		return nil, err
	}
	if err := checkStudent(in.Student); err != nil {
		return nil, err
	}
	if (in.Slot == "") == (in.Swap == "") {
		return nil, fail(Invalid, "請指定一個空堂（slot）或一門要換班的課（swap）")
	}
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return nil, err
	}
	plan, _ := planner.Resolve(cat, in.Plan)
	a := audit.New(in.Student)
	if in.Slot != "" {
		if _, _, ok := catalog.ParseSlotKey(in.Slot); !ok {
			return nil, fail(Invalid, "時段要寫成「星期-節次」，例如 3-6")
		}
		return planner.SlotCandidates(cat, plan, a, in.Slot), nil
	}
	from, ok := cat.Get(in.Swap)
	if !ok {
		return nil, fail(NotFound, "找不到要換班的課")
	}
	return planner.SwapCandidates(cat, plan, a, from), nil
}

// LookupInput 是一次查幾門課與「我」的關係的請求（詳細資料、收藏清單用）。
type LookupInput struct {
	IDs     []string       `json:"ids"`
	Plan    []string       `json:"plan"`
	Student *audit.Profile `json:"student"`
}

// LookupResult 是查到的課與找不到的課。
type LookupResult struct {
	Items   []search.Item `json:"items"`
	Missing []string      `json:"missing"`
	ETag    string        `json:"etag"`
}

// Lookup 依開課代碼查課，附上是否在課表、會和哪些課衝堂、對門檻的貢獻。
func (s *Service) Lookup(ctx context.Context, term string, in LookupInput) (LookupResult, error) {
	if len(in.IDs) > 200 {
		return LookupResult{}, fail(Invalid, "一次最多查 200 門課")
	}
	if err := checkPlan(in.Plan); err != nil {
		return LookupResult{}, err
	}
	if err := checkStudent(in.Student); err != nil {
		return LookupResult{}, err
	}
	cat, err := s.Catalog(ctx, term)
	if err != nil {
		return LookupResult{}, err
	}
	courses, missing := planner.Resolve(cat, in.IDs)
	plan, _ := planner.Resolve(cat, in.Plan)
	inPlan := map[string]bool{}
	for _, c := range plan {
		inPlan[c.ID] = true
	}
	a := audit.New(in.Student)
	out := LookupResult{Items: []search.Item{}, Missing: missing, ETag: cat.ETag()}
	if out.Missing == nil {
		out.Missing = []string{}
	}
	for _, c := range courses {
		ids, names := planner.Clashes(c, plan)
		it := search.Item{Course: c, InPlan: inPlan[c.ID], ConflictsWith: ids, ConflictNames: names}
		if a != nil {
			ct := a.ContributionOf(c)
			it.Contribution = &ct
		}
		out.Items = append(out.Items, it)
	}
	return out, nil
}
