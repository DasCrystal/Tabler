// Package store 是後端 Model 的資料存取：同一套 SQL 在 Cloudflare D1（正式環境）與 SQLite（本機、測試）上執行。
//
// D1 不支援交易，所以這裡的寫入都設計成「一句 SQL 就完成」或「先寫好、最後一句才切換」：
// 匯入課程先寫成 staged 版本，確認時才用一句 UPDATE 把學期指到新版本。
package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// 常見錯誤
var (
	ErrNotFound = errors.New("找不到資料")
	ErrConflict = errors.New("資料已被別人修改")
)

// DB 是資料庫。
type DB struct {
	db *sql.DB
}

// New 包裝一個已開啟的資料庫（d1 或 sqlite 驅動）。
func New(db *sql.DB) *DB { return &DB{db: db} }

// SQL 原始連線（遷移與測試用）。
func (s *DB) SQL() *sql.DB { return s.db }

// 時間格式：UTC、到秒。
const timeLayout = "2006-01-02T15:04:05Z"

// FormatTime 轉成資料庫的時間字串。
func FormatTime(t time.Time) string { return t.UTC().Truncate(time.Second).Format(timeLayout) }

func formatPtr(t *time.Time) any {
	if t == nil {
		return nil
	}
	return FormatTime(*t)
}

// ParseTime 讀回資料庫的時間字串。
func ParseTime(s string) (time.Time, error) { return time.Parse(timeLayout, s) }

func parseNull(ns sql.NullString) *time.Time {
	if !ns.Valid || ns.String == "" {
		return nil
	}
	t, err := ParseTime(ns.String)
	if err != nil {
		return nil
	}
	return &t
}

func mustTime(s string) time.Time {
	t, _ := ParseTime(s)
	return t
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func affected(res sql.Result, err error) error {
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrConflict
	}
	return nil
}

// Log 寫一筆異動紀錄。detail 會存成 JSON。
func (s *DB) Log(ctx context.Context, at time.Time, actor int64, action, target string, detail any) error {
	b, err := json.Marshal(detail)
	if err != nil {
		return err
	}
	var actorArg any
	if actor > 0 {
		actorArg = actor
	}
	_, err = s.db.ExecContext(ctx, `INSERT INTO audit_log (at, actor_id, action, target, detail) VALUES (?, ?, ?, ?, ?)`,
		FormatTime(at), actorArg, action, target, string(b))
	return err
}

// LogEntry 是一筆異動紀錄。
type LogEntry struct {
	ID        int64           `json:"id"`
	At        time.Time       `json:"at"`
	ActorID   int64           `json:"actorId"`
	ActorName string          `json:"actorName"`
	Action    string          `json:"action"`
	Target    string          `json:"target"`
	Detail    json.RawMessage `json:"detail"`
}

// AuditLog 最新的異動紀錄；before 大於 0 時只取編號比它小的（往前翻頁）。
func (s *DB) AuditLog(ctx context.Context, limit int, before int64) ([]LogEntry, error) {
	q := `SELECT l.id, l.at, COALESCE(l.actor_id, 0), COALESCE(a.display_name, ''), l.action, l.target, l.detail
		FROM audit_log l LEFT JOIN accounts a ON a.id = l.actor_id`
	args := []any{}
	if before > 0 {
		q += ` WHERE l.id < ?`
		args = append(args, before)
	}
	q += ` ORDER BY l.id DESC LIMIT ?`
	args = append(args, limit)
	rows, err := s.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []LogEntry{}
	for rows.Next() {
		var e LogEntry
		var at, detail string
		if err := rows.Scan(&e.ID, &at, &e.ActorID, &e.ActorName, &e.Action, &e.Target, &detail); err != nil {
			return nil, err
		}
		e.At = mustTime(at)
		e.Detail = json.RawMessage(detail)
		out = append(out, e)
	}
	return out, rows.Err()
}

// PurgeAuditLog 刪掉比 before 舊的紀錄（保留期限由呼叫端決定，至少一年）。
func (s *DB) PurgeAuditLog(ctx context.Context, before time.Time) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM audit_log WHERE at < ?`, FormatTime(before))
	return err
}

func placeholders(n int) string {
	return strings.TrimSuffix(strings.Repeat("?, ", n), ", ")
}

func wrap(op string, err error) error {
	if err == nil || errors.Is(err, ErrNotFound) || errors.Is(err, ErrConflict) {
		return err
	}
	return fmt.Errorf("%s：%w", op, err)
}
