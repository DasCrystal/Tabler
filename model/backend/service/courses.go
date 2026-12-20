package service

import (
	"context"
	"errors"
	"sort"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// CourseVersion 某學期目前課程資料的版本（ETag）。term 空白時用預設學期。
// Controller 先拿這個比對 If-None-Match，沒變就不用讀整學期的課。
func (s *Service) CourseVersion(ctx context.Context, term string) (store.Term, string, error) {
	t, err := s.term(ctx, term)
	if err != nil {
		return t, "", err
	}
	return t, catalog.ETag(t.Term, t.CurrentVersion, t.Rev), nil
}

// CourseRows 某學期目前版本的全部課程（不含摘要與備註），每門課一個 19 欄的陣列，欄位名稱見 CourseColumns。
// 回傳的是存好的 JSON 字串，後端不解開、不計算；查課、衝堂這些都在前端 Model 做。
func (s *Service) CourseRows(ctx context.Context, t store.Term) (string, error) {
	body, err := s.db.Snapshot(ctx, t.Term, t.CurrentVersion, t.Rev)
	if errors.Is(err, store.ErrNotFound) {
		if body, err = s.db.CoursesJSON(ctx, t.CurrentVersion, false); err == nil {
			// 快照存不進去也不影響這次回應，下次再試。
			_ = s.db.SaveSnapshot(ctx, t.Term, t.CurrentVersion, t.Rev, body, s.now())
		}
	}
	return body, err
}

// CourseColumns 是 CourseRows 每一欄的名稱。
var CourseColumns = []string{"id", "group", "className", "name", "englishName", "deptCode", "grade", "type", "credits",
	"enrolled", "weeks", "weeklyHours", "teacher", "meetings", "note", "abstract", "withdrawn", "rev", "updatedAt"}

// CourseDetail 是一門課存的全部欄位（含摘要與備註）。
type CourseDetail struct {
	Course catalog.StoredCourse `json:"course"`
	ETag   string               `json:"etag"`
}

// Course 一門課的詳細資料（UC-06）。已下架的課也查得到，並標示已下架。
func (s *Service) Course(ctx context.Context, term, id string) (CourseDetail, error) {
	t, err := s.term(ctx, term)
	if err != nil {
		return CourseDetail{}, err
	}
	row, err := s.db.Course(ctx, t.CurrentVersion, id)
	if errors.Is(err, store.ErrNotFound) {
		return CourseDetail{}, fail(NotFound, "找不到這門課，可能已經不在這學期的資料裡")
	}
	if err != nil {
		return CourseDetail{}, err
	}
	return CourseDetail{Course: stored(t.Term, row), ETag: catalog.ETag(t.Term, t.CurrentVersion, t.Rev)}, nil
}

func stored(term string, row store.CourseRow) catalog.StoredCourse {
	return catalog.StoredCourse{Record: row.Record, Term: term, Withdrawn: row.Withdrawn, Rev: row.Rev}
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
// 各代碼的課數由資料庫算好，這裡只查代碼表。
func (s *Service) Units(ctx context.Context, term string) (UnitList, error) {
	t, err := s.term(ctx, term)
	if err != nil {
		return UnitList{}, err
	}
	counts, err := s.db.UnitCounts(ctx, t.CurrentVersion)
	if err != nil {
		return UnitList{}, err
	}
	best := map[string]store.UnitCount{} // 名稱 → 開課最多的代碼
	for _, u := range counts {
		name := catalog.DepartmentName(u.Code) + " " + catalog.SystemName(u.Code)
		if b, ok := best[name]; !ok || u.Courses > b.Courses || (u.Courses == b.Courses && u.Code < b.Code) {
			best[name] = u
		}
	}
	out := UnitList{Items: make([]Unit, 0, len(best)), ETag: catalog.ETag(t.Term, t.CurrentVersion, t.Rev)}
	for name, u := range best {
		out.Items = append(out.Items, Unit{Code: u.Code, Name: name, Dept: u.Code[:2], System: catalog.SystemName(u.Code)})
	}
	sort.Slice(out.Items, func(i, j int) bool { return out.Items[i].Code < out.Items[j].Code })
	return out, nil
}
