// Package migrations 是資料庫結構。正式環境用 wrangler d1 migrations apply 套用這些 .sql；
// 本機開發伺服器與測試用 Apply 套用到 SQLite。
package migrations

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io/fs"
	"sort"
	"strings"
)

//go:embed *.sql
var files embed.FS

// Files 依檔名排序的所有結構檔。
func Files() ([]string, error) {
	names, err := fs.Glob(files, "*.sql")
	sort.Strings(names)
	return names, err
}

// Apply 依序執行還沒套用過的結構檔（記錄在 d1_migrations，和 wrangler 用同一張表）。
func Apply(ctx context.Context, db *sql.DB) error {
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`); err != nil {
		return err
	}
	names, err := Files()
	if err != nil {
		return err
	}
	for _, name := range names {
		var n int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM d1_migrations WHERE name = ?`, name).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			continue
		}
		body, err := files.ReadFile(name)
		if err != nil {
			return err
		}
		for _, stmt := range Split(string(body)) {
			if _, err := db.ExecContext(ctx, stmt); err != nil {
				return fmt.Errorf("%s：%w\n%s", name, err, stmt)
			}
		}
		if _, err := db.ExecContext(ctx, `INSERT INTO d1_migrations (name) VALUES (?)`, name); err != nil {
			return err
		}
	}
	return nil
}

// Split 把結構檔切成一句一句（去掉註解；結構檔裡不使用含分號的字串）。
func Split(body string) []string {
	var lines []string
	for _, line := range strings.Split(body, "\n") {
		if i := strings.Index(line, "--"); i >= 0 {
			line = line[:i]
		}
		lines = append(lines, line)
	}
	var out []string
	for _, stmt := range strings.Split(strings.Join(lines, "\n"), ";") {
		if s := strings.TrimSpace(stmt); s != "" {
			out = append(out, s)
		}
	}
	return out
}
