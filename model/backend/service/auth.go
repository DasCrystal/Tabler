package service

import (
	"context"
	"crypto/subtle"
	"errors"
	"strconv"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// LoginResult 是登入成功的結果：Token 交給 Controller 放進 Cookie。
type LoginResult struct {
	Token     string          `json:"-"`
	Account   account.Account `json:"account"`
	ExpiresAt time.Time       `json:"expiresAt"`
}

// Login yggdrasil 或 poster 登入（FR-ACC-01、FR-ACC-03）。
// 帳號不存在、密碼錯誤都回同一句話，回應時間也一樣，看不出帳號是否存在。
func (s *Service) Login(ctx context.Context, username, password string) (LoginResult, error) {
	now := s.now()
	username = account.NormalizeUsername(username)
	if username == "" || password == "" || len(password) > 256 {
		return LoginResult{}, fail(Invalid, "請輸入帳號和密碼")
	}
	wrong := fail(Unauthorized, "帳號或密碼不正確")
	a, err := s.db.AccountByUsername(ctx, username)
	if errors.Is(err, store.ErrNotFound) {
		account.BurnVerify(password)
		s.log(ctx, nil, "auth.login_failed", "username:"+username, map[string]string{"reason": "unknown"})
		return LoginResult{}, wrong
	}
	if err != nil {
		return LoginResult{}, err
	}
	if a.Locked(now) {
		account.BurnVerify(password)
		return LoginResult{}, fail(Locked, "登入失敗太多次，帳號鎖定到 %s，請稍後再試或請管理者解除", a.LockedUntil.In(taipei).Format("15:04"))
	}
	ok, err := account.VerifyPassword(password, a.PasswordHash)
	if err != nil {
		return LoginResult{}, err
	}
	if !ok {
		n, locked, err := s.db.RecordLoginFailure(ctx, a.ID, account.MaxFailures, now.Add(account.LockDuration), now)
		if err != nil {
			return LoginResult{}, err
		}
		s.log(ctx, nil, "auth.login_failed", accountTarget(a.ID), map[string]any{"failures": n})
		if locked != nil && locked.After(now) {
			s.log(ctx, nil, "account.locked", accountTarget(a.ID), map[string]any{"until": locked})
			return LoginResult{}, fail(Locked, "密碼連續錯誤 %d 次，帳號鎖定 15 分鐘", account.MaxFailures)
		}
		return LoginResult{}, wrong
	}
	if a.Status != account.Active {
		return LoginResult{}, fail(Forbidden, "這個帳號已停用，請聯絡管理者")
	}
	token, hash, err := account.NewToken()
	if err != nil {
		return LoginResult{}, err
	}
	expires := now.Add(account.MaxSession)
	if err := s.db.CreateSession(ctx, store.Session{TokenHash: hash, AccountID: a.ID, CreatedAt: now, LastSeenAt: now, ExpiresAt: expires}); err != nil {
		return LoginResult{}, err
	}
	if err := s.db.RecordLoginSuccess(ctx, a.ID, now); err != nil {
		return LoginResult{}, err
	}
	a.FailedLogins, a.LockedUntil, a.LastLoginAt = 0, nil, &now
	s.log(ctx, &Principal{Account: a}, "auth.login", accountTarget(a.ID), nil)
	return LoginResult{Token: token, Account: a, ExpiresAt: expires}, nil
}

// taipei 是顯示時間用的時區。
var taipei = time.FixedZone("Asia/Taipei", 8*3600)

// Authenticate 用 Cookie 裡的權杖找出登入者。閒置 30 分鐘或登入超過 12 小時就失效（FR-ACC-02）。
func (s *Service) Authenticate(ctx context.Context, token string) (*Principal, error) {
	if token == "" || len(token) > 100 {
		return nil, fail(Unauthorized, "請先登入")
	}
	now := s.now()
	hash := account.HashToken(token)
	ss, err := s.db.Session(ctx, hash)
	if errors.Is(err, store.ErrNotFound) {
		return nil, fail(Unauthorized, "登入已失效，請重新登入")
	}
	if err != nil {
		return nil, err
	}
	if !now.Before(ss.ExpiresAt) || now.Sub(ss.LastSeenAt) >= account.IdleTimeout {
		_ = s.db.DeleteSession(ctx, hash)
		return nil, fail(Unauthorized, "太久沒有動作，已自動登出，請重新登入")
	}
	a, err := s.db.Account(ctx, ss.AccountID)
	if errors.Is(err, store.ErrNotFound) || (err == nil && a.Status != account.Active) {
		_ = s.db.DeleteSession(ctx, hash)
		return nil, fail(Unauthorized, "這個帳號已停用，請聯絡管理者")
	}
	if err != nil {
		return nil, err
	}
	if now.Sub(ss.LastSeenAt) >= account.TouchEvery {
		if err := s.db.TouchSession(ctx, hash, now); err != nil {
			return nil, err
		}
	}
	return &Principal{Account: a, SessionHash: hash}, nil
}

// Logout 登出這個裝置。
func (s *Service) Logout(ctx context.Context, p *Principal) error {
	if p == nil {
		return nil
	}
	s.log(ctx, p, "auth.logout", accountTarget(p.Account.ID), nil)
	return s.db.DeleteSession(ctx, p.SessionHash)
}

// ChangePassword 修改自己的密碼，並登出其他裝置（E02）。
func (s *Service) ChangePassword(ctx context.Context, p *Principal, current, next string) error {
	if p == nil {
		return fail(Unauthorized, "請先登入")
	}
	ok, err := account.VerifyPassword(current, p.Account.PasswordHash)
	if err != nil {
		return err
	}
	if !ok {
		return &Error{Kind: Invalid, Message: "目前的密碼不正確", Fields: map[string]string{"current": "目前的密碼不正確"}}
	}
	if err := account.ValidatePassword(next, p.Account.Username); err != nil {
		return &Error{Kind: Invalid, Message: err.Error(), Fields: map[string]string{"next": err.Error()}}
	}
	if current == next {
		return &Error{Kind: Invalid, Message: "新密碼不能和目前的一樣", Fields: map[string]string{"next": "新密碼不能和目前的一樣"}}
	}
	hash, err := account.HashPassword(next)
	if err != nil {
		return err
	}
	now := s.now()
	if err := s.db.SetPassword(ctx, p.Account.ID, hash, false, now); err != nil {
		return err
	}
	if err := s.db.DeleteSessionsOf(ctx, p.Account.ID, p.SessionHash); err != nil {
		return err
	}
	p.Account.MustChangePassword = false
	p.Account.PasswordHash = hash
	s.log(ctx, p, "account.password_changed", accountTarget(p.Account.ID), nil)
	return nil
}

// SetupInput 是第一次建立 yggdrasil 帳號的資料。
type SetupInput struct {
	Token       string `json:"token"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	Password    string `json:"password"`
}

// Setup 系統還沒有任何 yggdrasil 時，用部署時設定的權杖建立第一個 yggdrasil。
func (s *Service) Setup(ctx context.Context, in SetupInput) (account.Account, error) {
	if s.cfg.SetupToken == "" || subtle.ConstantTimeCompare([]byte(in.Token), []byte(s.cfg.SetupToken)) != 1 {
		return account.Account{}, fail(Forbidden, "設定權杖不正確，或這個伺服器沒有開放初始設定")
	}
	n, err := s.db.CountAccounts(ctx, account.Yggdrasil)
	if err != nil {
		return account.Account{}, err
	}
	if n > 0 {
		return account.Account{}, fail(Conflict, "已經有 yggdrasil 帳號了，請用那個帳號登入後新增")
	}
	a := account.Account{Username: account.NormalizeUsername(in.Username), DisplayName: in.DisplayName, Role: account.Yggdrasil, Status: account.Active}
	fields := map[string]string{}
	if err := account.ValidateUsername(a.Username); err != nil {
		fields["username"] = err.Error()
	}
	if err := account.ValidateDisplayName(a.DisplayName); err != nil {
		fields["displayName"] = err.Error()
	}
	if err := account.ValidatePassword(in.Password, a.Username); err != nil {
		fields["password"] = err.Error()
	}
	if len(fields) > 0 {
		return account.Account{}, invalidFields(fields)
	}
	if a.PasswordHash, err = account.HashPassword(in.Password); err != nil {
		return account.Account{}, err
	}
	if a.ID, err = s.db.CreateAccount(ctx, a, s.now()); err != nil {
		return account.Account{}, fromStore(err, "帳號")
	}
	s.log(ctx, &Principal{Account: a}, "system.setup", accountTarget(a.ID), nil)
	return a, nil
}

func accountTarget(id int64) string { return "account:" + strconv.FormatInt(id, 10) }
