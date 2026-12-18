package store

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// MaxStatement 是 D1 單一 SQL 敘述的長度上限（100 KB），種子 SQL 每句都留一些餘裕。
const MaxStatement = 90_000

// SeedSQL 產生部署時寫入初始課程資料的 SQL（給 wrangler d1 execute --file 用）。
//
// 可以重複執行：學期已經有課程資料就什麼都不做；上次中途失敗的話會接著寫完。
// 流程和匯入一樣：先寫一個 staged 版本與課程，最後才把學期指過去，所以使用者不會看到寫到一半的資料。
func SeedSQL(term string, records []catalog.Record, now time.Time) ([]string, error) {
	if len(term) != 4 {
		return nil, fmt.Errorf("學期代碼要是 4 碼：%q", term)
	}
	t, at := quote(term), quote(FormatTime(now))
	empty := `NOT EXISTS (SELECT 1 FROM terms WHERE term = ` + t + ` AND current_version IS NOT NULL)`
	seedVersion := `SELECT id FROM course_versions WHERE term = ` + t + ` AND source = 'seed' AND status = 'staged' ORDER BY id DESC LIMIT 1`
	summary, _ := json.Marshal(map[string]any{"counts": map[string]int{"added": len(records)}})

	out := []string{
		// 沒有預設學期時，這個學期就是預設學期。
		`INSERT INTO terms (term, name, is_default, updated_at) SELECT ` + t + `, ` + quote(catalog.TermName(term)) + `,
			NOT EXISTS (SELECT 1 FROM terms WHERE is_default = 1), ` + at + ` WHERE NOT EXISTS (SELECT 1 FROM terms WHERE term = ` + t + `)`,
		`INSERT INTO course_versions (term, status, source, row_count, content_hash, summary, created_at)
			SELECT ` + t + `, 'staged', 'seed', ` + fmt.Sprint(len(records)) + `, ` + quote(catalog.ContentHash(records)) + `, ` + quote(string(summary)) + `, ` + at + `
			WHERE ` + empty + ` AND NOT EXISTS (` + seedVersion + `)`,
	}
	head := `INSERT OR IGNORE INTO courses (` + courseColumns + `) SELECT v.id, ` + courseValues + `, ` + at +
		` FROM (` + seedVersion + `) AS v, json_each(`
	tail := `) WHERE ` + empty + ` ORDER BY key`
	var chunk []string
	size := 0
	flush := func() {
		if len(chunk) > 0 {
			out = append(out, head+quote("["+strings.Join(chunk, ",")+"]")+tail)
			chunk, size = nil, 0
		}
	}
	for _, r := range records {
		b, err := json.Marshal(r.Row())
		if err != nil {
			return nil, err
		}
		row := string(b)
		cost := len(row) + strings.Count(row, "'") + 1
		if len(head)+len(tail)+cost+10 > MaxStatement {
			return nil, fmt.Errorf("課程 %s 的資料太長，超過 D1 單句上限", r.ID)
		}
		if len(head)+len(tail)+size+cost+10 > MaxStatement {
			flush()
		}
		chunk = append(chunk, row)
		size += cost
	}
	flush()
	out = append(out,
		`UPDATE terms SET previous_version = current_version, current_version = (`+seedVersion+`), rev = rev + 1, updated_at = `+at+`
			WHERE term = `+t+` AND current_version IS NULL AND EXISTS (`+seedVersion+`)`,
		`UPDATE course_versions SET status = 'committed', committed_at = `+at+`
			WHERE term = `+t+` AND source = 'seed' AND status = 'staged' AND id = (SELECT current_version FROM terms WHERE term = `+t+`)`,
	)
	return out, nil
}

// quote 把字串寫成 SQL 字串常值。
func quote(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }
