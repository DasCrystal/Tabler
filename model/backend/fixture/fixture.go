// Package fixture 提供測試與本機開發用的資料：115-1 全校課程、示範帳號與公告。
package fixture

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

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

// NursingDept 示範學生所屬的開課單位（護理系四技）。
const NursingDept = "11140"

// Find 依課名與班級片段找護理系四技的課（示範預選課表用）。
func Find(name, class string) (catalog.Record, bool) {
	recs, _ := Records()
	for _, r := range recs {
		if r.Name == name && r.DeptCode == NursingDept && strings.Contains(r.ClassName, class) {
			return r, true
		}
	}
	return catalog.Record{}, false
}

// DemoPlan 示範預選課表：病理學、藥理學、基本護理學與實作（二Ａ）、身體評估與實作（二Ｂ）、環境教育。
// 和前端 Model 的示範資料（model/frontend/demo.js 的 DEMO_PLAN）相同。
func DemoPlan() []string {
	pick := [][2]string{{"病理學", "二Ａ"}, {"藥理學", "二Ａ"}, {"基本護理學與實作", "二Ａ"}, {"身體評估與實作", "二Ｂ"}, {"環境教育", "二Ａ"}}
	var ids []string
	for _, p := range pick {
		if r, ok := Find(p[0], p[1]); ok {
			ids = append(ids, r.ID)
		}
	}
	return ids
}
