package catalog

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
)

// Catalog 是某學期某一版的全部課程（建立後不再修改）。
type Catalog struct {
	Term    string
	Version int64 // 匯入版本
	Rev     int64 // 同一版內的修改次數（逐筆修改、下架都會加一）
	courses []*Course
	byID    map[string]*Course
}

// NewCatalog 建立課程目錄。課程的順序就是資料表的順序。
func NewCatalog(term string, version, rev int64, courses []*Course) *Catalog {
	byID := make(map[string]*Course, len(courses))
	for _, c := range courses {
		byID[c.ID] = c
	}
	return &Catalog{Term: term, Version: version, Rev: rev, courses: courses, byID: byID}
}

// All 全部課程（含已下架）。不要修改回傳的切片。
func (k *Catalog) All() []*Course { return k.courses }

// Active 還沒下架的課程。
func (k *Catalog) Active() []*Course {
	out := make([]*Course, 0, len(k.courses))
	for _, c := range k.courses {
		if !c.Withdrawn {
			out = append(out, c)
		}
	}
	return out
}

// Get 依開課代碼取得課程。
func (k *Catalog) Get(id string) (*Course, bool) {
	c, ok := k.byID[id]
	return c, ok
}

// Len 課程數（含已下架）。
func (k *Catalog) Len() int { return len(k.courses) }

// ETag 資料版本，課程有任何變動就會不同（用於 HTTP 快取與前端比對）。
func (k *Catalog) ETag() string { return fmt.Sprintf(`"%s-%d-%d"`, k.Term, k.Version, k.Rev) }

// Alternatives 同名課程的其他班（換班用），不含已下架與沒有上課時間的課。
func (k *Catalog) Alternatives(c *Course) []*Course {
	var out []*Course
	for _, o := range k.courses {
		if o.Name == c.Name && o.ID != c.ID && !o.Withdrawn && o.HasMeetings() {
			out = append(out, o)
		}
	}
	return out
}

// ContentHash 課程欄位的雜湊（匯入時判斷內容是否有變）。
func ContentHash(records []Record) string {
	h := sha256.New()
	enc := json.NewEncoder(h)
	for _, r := range records {
		_ = enc.Encode(r.Row())
	}
	return hex.EncodeToString(h.Sum(nil))[:16]
}
