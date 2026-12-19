package catalog

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
)

// ETag 某學期某一版課程資料的版本：匯入新版或逐筆修改、下架（rev 加一）都會改變。
// 前端 Model 用它判斷手上的課程資料表是不是最新的。
func ETag(term string, version, rev int64) string {
	return fmt.Sprintf(`"%s-%d-%d"`, term, version, rev)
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
