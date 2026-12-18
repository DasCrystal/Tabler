// Package account 是伺服器上的帳號：yggdrasil（管理者）與 poster（校方各部門的公告帳號）。
//
// 學生與教職員（user）在伺服器上沒有帳號：他們的學校單一簽入帳密只存在自己的裝置上（見前端 Model）。
package account

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Role 是帳號種類。
type Role string

const (
	Yggdrasil Role = "yggdrasil" // 管理者：管理帳號、審核公告、維護課程資料
	Poster    Role = "poster"    // 校方部門：發布自己的公告
)

// Valid 是否為已知的帳號種類。
func (r Role) Valid() bool { return r == Yggdrasil || r == Poster }

// Status 是帳號狀態。
type Status string

const (
	Active   Status = "active"
	Disabled Status = "disabled"
)

// Account 是一個帳號。
type Account struct {
	ID                 int64      `json:"id"`
	Username           string     `json:"username"`
	DisplayName        string     `json:"displayName"`
	Role               Role       `json:"role"`
	Dept               string     `json:"dept"` // poster 所屬單位（系所代碼前兩碼或 5 碼單位），可空白
	PasswordHash       string     `json:"-"`
	MustChangePassword bool       `json:"mustChangePassword"`
	Status             Status     `json:"status"`
	StatusReason       string     `json:"statusReason"`
	FailedLogins       int        `json:"failedLogins"`
	LockedUntil        *time.Time `json:"lockedUntil"`
	CreatedAt          time.Time  `json:"createdAt"`
	UpdatedAt          time.Time  `json:"updatedAt"`
	LastLoginAt        *time.Time `json:"lastLoginAt"`
}

// 登入與工作階段的規則（FR-ACC-02、FR-ACC-03）。
const (
	MaxFailures  = 5                // 連續錯誤幾次後鎖定
	LockDuration = 15 * time.Minute // 鎖定多久
	IdleTimeout  = 30 * time.Minute // 閒置多久自動登出
	MaxSession   = 12 * time.Hour   // 登入後最長多久要重新登入
	TouchEvery   = time.Minute      // 最後活動時間多久寫回一次
)

// Locked 帳號此刻是否因登入失敗而鎖定。
func (a *Account) Locked(now time.Time) bool {
	return a.LockedUntil != nil && now.Before(*a.LockedUntil)
}

var usernamePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{2,31}$`)

// NormalizeUsername 帳號一律小寫、去掉前後空白。
func NormalizeUsername(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// ValidateUsername 帳號 3–32 個字元：英文小寫、數字、點、底線、連字號，以英數開頭。
func ValidateUsername(s string) error {
	if !usernamePattern.MatchString(s) {
		return errors.New("帳號要 3–32 個字元，只能用英文小寫、數字、點、底線或連字號，並以英文或數字開頭")
	}
	return nil
}

// ValidateDisplayName 顯示名稱 1–40 個字。
func ValidateDisplayName(s string) error {
	n := utf8.RuneCountInString(strings.TrimSpace(s))
	if n == 0 || n > 40 {
		return errors.New("名稱要 1–40 個字")
	}
	return nil
}

// ValidatePassword 密碼至少 10 碼、最多 128 碼，要有英文字母和數字，也不能包含帳號（FR-ACC-05 再加強）。
func ValidatePassword(password, username string) error {
	n := utf8.RuneCountInString(password)
	if n < 10 || n > 128 {
		return errors.New("密碼要 10–128 個字元")
	}
	var letter, digit bool
	for _, r := range password {
		switch {
		case unicode.IsLetter(r):
			letter = true
		case unicode.IsDigit(r):
			digit = true
		}
	}
	if !letter || !digit {
		return errors.New("密碼要同時有英文字母和數字")
	}
	if username != "" && strings.Contains(strings.ToLower(password), strings.ToLower(username)) {
		return errors.New("密碼不能包含帳號")
	}
	return nil
}

// NewToken 產生工作階段權杖（32 位元組亂數），回傳給瀏覽器的值與存進資料庫的雜湊。
func NewToken() (token, hash string, err error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", "", err
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashToken(token), nil
}

// HashToken 權杖的雜湊（資料庫只存這個，資料外洩也拿不到可用的權杖）。
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// TempPassword 產生臨時密碼（重設密碼、新帳號用）：14 個字元，避開容易看錯的字。
func TempPassword() (string, error) {
	const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"
	const digits = "23456789"
	const all = letters + digits
	limit := byte(256 - 256%len(all)) // 拒絕超出的值，避免取餘數造成偏差
	for {
		out := make([]byte, 0, 14)
		buf := make([]byte, 32)
		for len(out) < 14 {
			if _, err := rand.Read(buf); err != nil {
				return "", err
			}
			for _, v := range buf {
				if v < limit && len(out) < 14 {
					out = append(out, all[int(v)%len(all)])
				}
			}
		}
		s := string(out)
		if strings.ContainsAny(s, digits) && strings.ContainsAny(s, letters) {
			return s, nil
		}
	}
}
