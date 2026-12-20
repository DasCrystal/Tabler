//go:build !(js && wasm)

// Package sqlite 開啟本機的 SQLite 資料庫（開發伺服器與測試用），並套用資料庫結構。
// 正式環境用 Cloudflare D1，不會用到這個套件。
package sqlite

import (
	"context"
	"database/sql"

	"github.com/DasCrystal/Tabler/model/backend/migrations"

	_ "modernc.org/sqlite" // 純 Go 的 SQLite 驅動
)

// Open 開啟資料庫並套用結構。path 用 ":memory:" 時是只存在記憶體的資料庫（測試用）。
func Open(ctx context.Context, path string) (*sql.DB, error) {
	dsn := path
	if path != ":memory:" {
		dsn = "file:" + path + "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// 記憶體資料庫每條連線各自一份，所以只開一條；檔案資料庫也只需要一條，寫入不會互相等待。
	db.SetMaxOpenConns(1)
	if err := migrations.Apply(ctx, db); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}
