package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
)

const accountColumns = `id, username, display_name, role, dept, password_hash, must_change_password, status, status_reason,
	failed_logins, locked_until, created_at, updated_at, last_login_at`

func scanAccount(row interface{ Scan(...any) error }) (account.Account, error) {
	var a account.Account
	var role, status, created, updated string
	var must int
	var locked, last sql.NullString
	err := row.Scan(&a.ID, &a.Username, &a.DisplayName, &role, &a.Dept, &a.PasswordHash, &must, &status, &a.StatusReason,
		&a.FailedLogins, &locked, &created, &updated, &last)
	if errors.Is(err, sql.ErrNoRows) {
		return a, ErrNotFound
	}
	a.Role = account.Role(role)
	a.Status = account.Status(status)
	a.MustChangePassword = must == 1
	a.LockedUntil = parseNull(locked)
	a.LastLoginAt = parseNull(last)
	a.CreatedAt = mustTime(created)
	a.UpdatedAt = mustTime(updated)
	return a, err
}

// CountAccounts 某種帳號有幾個（role 空白代表全部）。
func (s *DB) CountAccounts(ctx context.Context, role account.Role) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM accounts WHERE ? = '' OR role = ?`, string(role), string(role)).Scan(&n)
	return n, wrap("計算帳號", err)
}

// Account 依編號讀帳號。
func (s *DB) Account(ctx context.Context, id int64) (account.Account, error) {
	a, err := scanAccount(s.db.QueryRowContext(ctx, `SELECT `+accountColumns+` FROM accounts WHERE id = ?`, id))
	return a, wrap("讀取帳號", err)
}

// AccountByUsername 依帳號名稱讀帳號。
func (s *DB) AccountByUsername(ctx context.Context, username string) (account.Account, error) {
	a, err := scanAccount(s.db.QueryRowContext(ctx, `SELECT `+accountColumns+` FROM accounts WHERE username = ?`, username))
	return a, wrap("讀取帳號", err)
}

// Accounts 所有帳號，依種類、名稱排序。
func (s *DB) Accounts(ctx context.Context) ([]account.Account, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+accountColumns+` FROM accounts ORDER BY role DESC, display_name, id`)
	if err != nil {
		return nil, wrap("讀取帳號", err)
	}
	defer rows.Close()
	out := []account.Account{}
	for rows.Next() {
		a, err := scanAccount(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// CreateAccount 新增帳號；帳號名稱重複時回傳 ErrConflict。
func (s *DB) CreateAccount(ctx context.Context, a account.Account, now time.Time) (int64, error) {
	var id int64
	err := s.db.QueryRowContext(ctx, `INSERT INTO accounts (username, display_name, role, dept, password_hash, must_change_password,
		status, status_reason, created_at, updated_at, password_changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		a.Username, a.DisplayName, string(a.Role), a.Dept, a.PasswordHash, boolInt(a.MustChangePassword), string(a.Status),
		a.StatusReason, FormatTime(now), FormatTime(now), FormatTime(now)).Scan(&id)
	if isUniqueViolation(err) {
		return 0, ErrConflict
	}
	return id, wrap("新增帳號", err)
}

// UpdateAccountProfile 修改名稱、單位與狀態。
func (s *DB) UpdateAccountProfile(ctx context.Context, a account.Account, now time.Time) error {
	return wrap("修改帳號", affected(s.db.ExecContext(ctx, `UPDATE accounts SET display_name = ?, dept = ?, status = ?, status_reason = ?, updated_at = ?
		WHERE id = ?`, a.DisplayName, a.Dept, string(a.Status), a.StatusReason, FormatTime(now), a.ID)))
}

// SetPassword 換密碼，同時解除鎖定。mustChange 為真時下次登入要先改密碼。
func (s *DB) SetPassword(ctx context.Context, id int64, hash string, mustChange bool, now time.Time) error {
	return wrap("設定密碼", affected(s.db.ExecContext(ctx, `UPDATE accounts SET password_hash = ?, must_change_password = ?, failed_logins = 0,
		locked_until = NULL, password_changed_at = ?, updated_at = ? WHERE id = ?`, hash, boolInt(mustChange), FormatTime(now), FormatTime(now), id)))
}

// RecordLoginFailure 登入失敗次數加一；達到上限就鎖定到 lockUntil。回傳更新後的次數與鎖定時間。
func (s *DB) RecordLoginFailure(ctx context.Context, id int64, maxFailures int, lockUntil, now time.Time) (int, *time.Time, error) {
	var n int
	var locked sql.NullString
	err := s.db.QueryRowContext(ctx, `UPDATE accounts SET failed_logins = failed_logins + 1,
		locked_until = CASE WHEN failed_logins + 1 >= ? THEN ? ELSE locked_until END, updated_at = ?
		WHERE id = ? RETURNING failed_logins, locked_until`, maxFailures, FormatTime(lockUntil), FormatTime(now), id).Scan(&n, &locked)
	if err != nil {
		return 0, nil, wrap("記錄登入失敗", err)
	}
	return n, parseNull(locked), nil
}

// RecordLoginSuccess 登入成功：清除失敗次數與鎖定，記下時間。
func (s *DB) RecordLoginSuccess(ctx context.Context, id int64, now time.Time) error {
	_, err := s.db.ExecContext(ctx, `UPDATE accounts SET failed_logins = 0, locked_until = NULL, last_login_at = ? WHERE id = ?`, FormatTime(now), id)
	return wrap("記錄登入", err)
}

// Session 是一個登入狀態。
type Session struct {
	TokenHash  string
	AccountID  int64
	CreatedAt  time.Time
	LastSeenAt time.Time
	ExpiresAt  time.Time
}

// CreateSession 新增登入狀態。
func (s *DB) CreateSession(ctx context.Context, ss Session) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO sessions (token_hash, account_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)`,
		ss.TokenHash, ss.AccountID, FormatTime(ss.CreatedAt), FormatTime(ss.LastSeenAt), FormatTime(ss.ExpiresAt))
	return wrap("建立登入狀態", err)
}

// Session 依權杖雜湊讀登入狀態。
func (s *DB) Session(ctx context.Context, tokenHash string) (Session, error) {
	var ss Session
	var created, seen, expires string
	err := s.db.QueryRowContext(ctx, `SELECT token_hash, account_id, created_at, last_seen_at, expires_at FROM sessions WHERE token_hash = ?`, tokenHash).
		Scan(&ss.TokenHash, &ss.AccountID, &created, &seen, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		return ss, ErrNotFound
	}
	ss.CreatedAt, ss.LastSeenAt, ss.ExpiresAt = mustTime(created), mustTime(seen), mustTime(expires)
	return ss, wrap("讀取登入狀態", err)
}

// TouchSession 更新最後活動時間。
func (s *DB) TouchSession(ctx context.Context, tokenHash string, now time.Time) error {
	_, err := s.db.ExecContext(ctx, `UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?`, FormatTime(now), tokenHash)
	return wrap("更新登入狀態", err)
}

// DeleteSession 登出。
func (s *DB) DeleteSession(ctx context.Context, tokenHash string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE token_hash = ?`, tokenHash)
	return wrap("登出", err)
}

// DeleteSessionsOf 登出某帳號的所有裝置（except 是要保留的那一個，可空白）。
func (s *DB) DeleteSessionsOf(ctx context.Context, accountID int64, except string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE account_id = ? AND token_hash != ?`, accountID, except)
	return wrap("登出其他裝置", err)
}

// DeleteStaleSessions 清掉過期或閒置太久的登入狀態。
func (s *DB) DeleteStaleSessions(ctx context.Context, now time.Time, idle time.Duration) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM sessions WHERE expires_at <= ? OR last_seen_at <= ?`, FormatTime(now), FormatTime(now.Add(-idle)))
	return wrap("清除登入狀態", err)
}
