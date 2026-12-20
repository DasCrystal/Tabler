// Package service 是後端 Model 對外的操作：Controller（HTTPS 處理）只呼叫這裡。
//
// 後端只做兩件事：提供資料（課程、代碼表、公告），以及驗證（登入、權限、寫入時的檢查）。
// 查課、衝堂、學分上限、畢業門檻、河道排序這些計算都在前端 Model，使用者的課表與修課紀錄不會送到伺服器。
// 每個操作自己檢查輸入、權限與業務規則；Controller 只負責把 HTTP 轉成呼叫、把結果與錯誤轉回 HTTP。
package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// Kind 是錯誤種類，Controller 依此決定 HTTP 狀態碼。
type Kind string

const (
	Invalid      Kind = "invalid"      // 輸入不正確
	Unauthorized Kind = "unauthorized" // 沒登入或登入已失效
	Forbidden    Kind = "forbidden"    // 沒有權限
	NotFound     Kind = "not_found"    // 找不到
	Conflict     Kind = "conflict"     // 資料已被別人修改、或狀態不允許
	Locked       Kind = "locked"       // 帳號鎖定中
	Unavailable  Kind = "unavailable"  // 資料還沒準備好
)

// Error 是給使用者看的錯誤：Message 說明原因與下一步（NFR-U-06），Fields 是各欄位的問題。
type Error struct {
	Kind    Kind              `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func (e *Error) Error() string { return e.Message }

func fail(kind Kind, format string, args ...any) *Error {
	return &Error{Kind: kind, Message: fmt.Sprintf(format, args...)}
}

func invalidFields(fields map[string]string) *Error {
	msg := "有欄位需要修正"
	for _, v := range fields {
		msg = v
		break
	}
	return &Error{Kind: Invalid, Message: msg, Fields: fields}
}

// fromStore 把資料層的錯誤轉成給使用者看的錯誤。
func fromStore(err error, what string) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, store.ErrNotFound):
		return fail(NotFound, "找不到這個%s", what)
	case errors.Is(err, store.ErrConflict):
		return fail(Conflict, "這個%s剛被別人修改過，請重新整理後再改一次", what)
	}
	return err
}

// Config 是後端設定。
type Config struct {
	// SetupToken 第一次建立 yggdrasil 帳號用的權杖（正式環境放在 Workers 的 secret）。空白時關閉這個功能。
	SetupToken string
}

// Service 是後端 Model。不在記憶體裡留資料，同一個 Service 可以同時處理很多請求。
type Service struct {
	db  *store.DB
	cfg Config
	Now func() time.Time
}

// New 建立後端 Model。
func New(db *store.DB, cfg Config) *Service {
	return &Service{db: db, cfg: cfg, Now: func() time.Time { return time.Now().UTC() }}
}

func (s *Service) now() time.Time { return s.Now().UTC().Truncate(time.Second) }

// Principal 是已登入的 yggdrasil 或 poster。
type Principal struct {
	Account     account.Account
	SessionHash string
}

func (p *Principal) is(role account.Role) bool { return p != nil && p.Account.Role == role }

func requireRole(p *Principal, roles ...account.Role) error {
	if p == nil {
		return fail(Unauthorized, "請先登入")
	}
	if p.Account.MustChangePassword {
		return fail(Forbidden, "請先修改密碼再繼續")
	}
	for _, r := range roles {
		if p.Account.Role == r {
			return nil
		}
	}
	return fail(Forbidden, "這個帳號沒有權限做這件事")
}

// TermInfo 是一個學期的資料狀態。
type TermInfo struct {
	Term      string    `json:"term"`
	Name      string    `json:"name"`
	IsDefault bool      `json:"isDefault"`
	ETag      string    `json:"etag"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Meta 是代碼表、學校規定與各學期課程資料的版本。
type Meta struct {
	Terms       []TermInfo       `json:"terms"`
	DefaultTerm string           `json:"defaultTerm"`
	Periods     []catalog.Period `json:"periods"`
	Types       []string         `json:"types"`
	Systems     []string         `json:"systems"`
	Departments []catalog.Code   `json:"departments"` // 開課單位代碼前兩碼 → 系所
	SystemCodes []catalog.Code   `json:"systemCodes"` // 開課單位代碼第 4 碼 → 學制
	CreditCap   int              `json:"creditCap"`
	Categories  []string         `json:"categories"`
}

// Meta 代碼表與各學期的資料版本。
func (s *Service) Meta(ctx context.Context) (Meta, error) {
	terms, err := s.db.Terms(ctx)
	if err != nil {
		return Meta{}, err
	}
	m := Meta{Terms: []TermInfo{}, Periods: catalog.Periods, Types: catalog.Types, Systems: catalog.Systems,
		Departments: catalog.Departments(), SystemCodes: catalog.SystemCodes(), CreditCap: catalog.CreditCap,
		Categories: announce.Categories}
	for _, t := range terms {
		if t.CurrentVersion == 0 {
			continue
		}
		m.Terms = append(m.Terms, termInfo(t))
		if m.DefaultTerm == "" { // 學期已依「預設在前、其餘由新到舊」排序
			m.DefaultTerm = t.Term
		}
	}
	return m, nil
}

func termInfo(t store.Term) TermInfo {
	return TermInfo{Term: t.Term, Name: t.Name, IsDefault: t.IsDefault, UpdatedAt: t.UpdatedAt,
		ETag: catalog.ETag(t.Term, t.CurrentVersion, t.Rev)}
}

// term 讀學期；空白時用預設學期。
func (s *Service) term(ctx context.Context, term string) (store.Term, error) {
	if term == "" {
		terms, err := s.db.Terms(ctx)
		if err != nil {
			return store.Term{}, err
		}
		for _, t := range terms {
			if t.CurrentVersion > 0 {
				return t, nil
			}
		}
		return store.Term{}, fail(Unavailable, "還沒有任何學期的課程資料，請管理者先匯入")
	}
	if len(term) != 4 {
		return store.Term{}, fail(Invalid, "學期代碼要是 4 碼，例如 1151")
	}
	t, err := s.db.Term(ctx, term)
	if errors.Is(err, store.ErrNotFound) {
		return t, fail(NotFound, "沒有 %s 的課程資料", catalog.TermName(term))
	}
	if err != nil {
		return t, err
	}
	if t.CurrentVersion == 0 {
		return t, fail(Unavailable, "%s 的課程資料還沒匯入", t.Name)
	}
	return t, nil
}

func (s *Service) log(ctx context.Context, p *Principal, action, target string, detail any) {
	var actor int64
	if p != nil {
		actor = p.Account.ID
	}
	// 紀錄寫不進去不應讓操作失敗，但要讓維運看得到。
	if err := s.db.Log(ctx, s.now(), actor, action, target, detail); err != nil {
		fmt.Println("寫入異動紀錄失敗：", err)
	}
}
