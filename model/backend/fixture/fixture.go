// Package fixture 提供測試與本機開發用的資料：115-1 全校課程與示範學生。
package fixture

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Term 種子資料的學期。
const Term = "1151"

// SeedPath 種子課程檔的位置。
func SeedPath() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "..", "seed", "courses-"+Term+".json")
}

var (
	once    sync.Once
	records []catalog.Record
	loadErr error
)

// Records 種子課程（讀一次後共用，不要修改）。
func Records() ([]catalog.Record, error) {
	once.Do(func() {
		f, err := os.Open(SeedPath())
		if err != nil {
			loadErr = err
			return
		}
		defer f.Close()
		var errs []catalog.RowError
		records, errs, loadErr = catalog.ParseRows(f)
		if loadErr == nil && len(errs) > 0 {
			loadErr = errs[0]
		}
	})
	return records, loadErr
}

// Catalog 以種子課程建立的課程目錄（版本 1）。
func Catalog() (*catalog.Catalog, error) {
	recs, err := Records()
	if err != nil {
		return nil, err
	}
	courses := make([]*catalog.Course, len(recs))
	for i, r := range recs {
		courses[i] = catalog.New(Term, r, false, 1)
	}
	return catalog.NewCatalog(Term, 1, 0, courses), nil
}

// NursingDept 示範學生所屬的開課單位（護理系四技）。
const NursingDept = "11140"

// Student 示範學生林小安（護理系四技二年級）：一年級的課都算修過。
func Student(cat *catalog.Catalog) *audit.Profile {
	var passed []string
	seen := map[string]bool{}
	for _, c := range cat.All() {
		if c.DeptCode == NursingDept && c.Grade == 1 && !seen[c.Name] {
			seen[c.Name] = true
			passed = append(passed, c.Name)
		}
	}
	return &audit.Profile{
		Dept: NursingDept, Grade: 2, Passed: passed,
		Requirements: []audit.Requirement{
			{Category: "專業必修", Have: 30, Need: 84},
			{Category: "專業選修", Have: 2, Need: 16},
			{Category: "通識", Have: 14, Need: 30},
			{Category: "自由選修", Have: 4, Need: 10},
		},
	}
}

// Find 依課名與班級片段找護理系四技的課（示範預選課表用）。
func Find(cat *catalog.Catalog, name, class string) *catalog.Course {
	for _, c := range cat.All() {
		if c.Name == name && c.DeptCode == NursingDept && strings.Contains(c.ClassName, class) {
			return c
		}
	}
	return nil
}

// DemoPlan 示範預選課表：病理學、藥理學、基本護理學與實作（二Ａ）、身體評估與實作（二Ｂ）、環境教育。
func DemoPlan(cat *catalog.Catalog) []string {
	pick := [][2]string{{"病理學", "二Ａ"}, {"藥理學", "二Ａ"}, {"基本護理學與實作", "二Ａ"}, {"身體評估與實作", "二Ｂ"}, {"環境教育", "二Ａ"}}
	var ids []string
	for _, p := range pick {
		if c := Find(cat, p[0], p[1]); c != nil {
			ids = append(ids, c.ID)
		}
	}
	return ids
}
