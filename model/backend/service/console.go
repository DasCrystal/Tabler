package service

import (
	"context"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

func announcementTarget(id int64) string { return "announcement:" + strconv.FormatInt(id, 10) }

// AnnouncementList 是管理頁的公告清單。
type AnnouncementList struct {
	Items []ConsoleAnnouncement `json:"items"`
	Total int                   `json:"total"`
}

// ConsoleAnnouncement 是管理頁看到的公告，加上這個帳號現在能對它做的事。
// 狀態怎麼變只由後端 Model（announce.CanTransition）決定，管理頁照這裡列出的項目顯示按鈕。
type ConsoleAnnouncement struct {
	announce.Announcement
	Next      []announce.Status `json:"next"`      // 可以改成的狀態
	CanEdit   bool              `json:"canEdit"`   // 可以修改內容（自己的、沒被下架）
	CanDelete bool              `json:"canDelete"` // 可以刪除（自己的草稿）
	CanPin    bool              `json:"canPin"`    // 可以置頂或取消置頂（yggdrasil、已發布）
}

func consoleView(p *Principal, a announce.Announcement) ConsoleAnnouncement {
	moderator := p.is(account.Yggdrasil)
	own := a.PosterID == p.Account.ID
	v := ConsoleAnnouncement{Announcement: a, Next: []announce.Status{}}
	if own || moderator {
		for _, st := range []announce.Status{announce.Draft, announce.Published, announce.Archived, announce.Hidden} {
			if announce.CanTransition(a.Status, st, moderator) {
				v.Next = append(v.Next, st)
			}
		}
	}
	v.CanEdit = own && a.Status != announce.Hidden
	v.CanDelete = own && a.Status == announce.Draft
	v.CanPin = moderator && a.Status == announce.Published
	return v
}

func consoleResult(p *Principal, a announce.Announcement, err error) (ConsoleAnnouncement, error) {
	if err != nil {
		return ConsoleAnnouncement{}, err
	}
	return consoleView(p, a), nil
}

// ListAnnouncements poster 看自己的公告；yggdrasil 看全部（可指定發布者）。
func (s *Service) ListAnnouncements(ctx context.Context, p *Principal, poster int64, status string, offset, limit int) (AnnouncementList, error) {
	if err := requireRole(p, account.Poster, account.Yggdrasil); err != nil {
		return AnnouncementList{}, err
	}
	if p.is(account.Poster) {
		poster = p.Account.ID
	}
	if status != "" && status != string(announce.Draft) && status != string(announce.Published) && status != string(announce.Hidden) && status != string(announce.Archived) {
		return AnnouncementList{}, fail(Invalid, "狀態不正確")
	}
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	items, total, err := s.db.Announcements(ctx, store.AnnouncementFilter{PosterID: poster, Status: status, Limit: limit, Offset: max(offset, 0)})
	if err != nil {
		return AnnouncementList{}, err
	}
	list := AnnouncementList{Items: make([]ConsoleAnnouncement, len(items)), Total: total}
	for i, a := range items {
		list.Items[i] = consoleView(p, a)
	}
	return list, nil
}

func validateInput(in *announce.Input, now time.Time) error {
	in.Normalize()
	if err := in.Validate(now); err != nil {
		if fe, ok := err.(announce.FieldErrors); ok {
			return invalidFields(fe)
		}
		return fail(Invalid, "%s", err.Error())
	}
	return nil
}

// CreateAnnouncement 新增公告；publish 為真時直接發布（到了發布時間才出現在河道）。
func (s *Service) CreateAnnouncement(ctx context.Context, p *Principal, in announce.Input, publish bool) (ConsoleAnnouncement, error) {
	a, err := s.createAnnouncement(ctx, p, in, publish)
	return consoleResult(p, a, err)
}

func (s *Service) createAnnouncement(ctx context.Context, p *Principal, in announce.Input, publish bool) (announce.Announcement, error) {
	if err := requireRole(p, account.Poster, account.Yggdrasil); err != nil {
		return announce.Announcement{}, err
	}
	now := s.now()
	if err := validateInput(&in, now); err != nil {
		return announce.Announcement{}, err
	}
	a := announce.Announcement{PosterID: p.Account.ID, Title: in.Title, Body: in.Body, Link: in.Link, Category: in.Category,
		Priority: in.Priority, Audience: in.Audience, PublishAt: now, ExpiresAt: in.ExpiresAt, DeadlineAt: in.DeadlineAt, Status: announce.Draft}
	if in.PublishAt != nil {
		a.PublishAt = in.PublishAt.UTC()
	}
	if publish {
		a.Status = announce.Published
	}
	id, err := s.db.CreateAnnouncement(ctx, a, now)
	if err != nil {
		return a, err
	}
	s.log(ctx, p, "announcement.create", announcementTarget(id), map[string]any{"title": a.Title, "status": a.Status})
	return s.db.Announcement(ctx, id)
}

func (s *Service) ownAnnouncement(ctx context.Context, p *Principal, id int64, rev int) (announce.Announcement, error) {
	a, err := s.db.Announcement(ctx, id)
	if err != nil {
		return a, fromStore(err, "公告")
	}
	if a.PosterID != p.Account.ID {
		return a, fail(Forbidden, "只能修改自己發布的公告")
	}
	if rev != a.Rev {
		return a, fail(Conflict, "這則公告剛被修改過，請重新整理後再改一次")
	}
	return a, nil
}

// UpdateAnnouncement 修改自己的公告內容。被下架的公告要先由 yggdrasil 恢復才能改。
func (s *Service) UpdateAnnouncement(ctx context.Context, p *Principal, id int64, rev int, in announce.Input) (ConsoleAnnouncement, error) {
	a, err := s.updateAnnouncement(ctx, p, id, rev, in)
	return consoleResult(p, a, err)
}

func (s *Service) updateAnnouncement(ctx context.Context, p *Principal, id int64, rev int, in announce.Input) (announce.Announcement, error) {
	if err := requireRole(p, account.Poster, account.Yggdrasil); err != nil {
		return announce.Announcement{}, err
	}
	a, err := s.ownAnnouncement(ctx, p, id, rev)
	if err != nil {
		return a, err
	}
	if a.Status == announce.Hidden {
		return a, fail(Conflict, "這則公告已被管理者下架（%s），不能修改", a.ModerationReason)
	}
	now := s.now()
	if err := validateInput(&in, now); err != nil {
		return a, err
	}
	a.Title, a.Body, a.Link, a.Category, a.Priority, a.Audience = in.Title, in.Body, in.Link, in.Category, in.Priority, in.Audience
	a.ExpiresAt, a.DeadlineAt = in.ExpiresAt, in.DeadlineAt
	if in.PublishAt != nil {
		a.PublishAt = in.PublishAt.UTC()
	}
	if err := s.db.UpdateAnnouncement(ctx, a, rev, now); err != nil {
		return a, fromStore(err, "公告")
	}
	s.log(ctx, p, "announcement.update", announcementTarget(id), map[string]any{"title": a.Title})
	return s.db.Announcement(ctx, id)
}

// StatusInput 是變更公告狀態的請求。
type StatusInput struct {
	Rev         int             `json:"rev"`
	Status      announce.Status `json:"status"`
	Reason      string          `json:"reason"`      // 下架原因（yggdrasil 下架時必填）
	PinnedUntil *time.Time      `json:"pinnedUntil"` // 置頂到何時（只有 yggdrasil 能設）；空白＝不置頂
	Pin         bool            `json:"pin"`         // 這次是否要變更置頂
}

// SetAnnouncementStatus 發布、收回、改回草稿（發布者），或下架、恢復、置頂（yggdrasil）。
func (s *Service) SetAnnouncementStatus(ctx context.Context, p *Principal, id int64, in StatusInput) (ConsoleAnnouncement, error) {
	a, err := s.setAnnouncementStatus(ctx, p, id, in)
	return consoleResult(p, a, err)
}

func (s *Service) setAnnouncementStatus(ctx context.Context, p *Principal, id int64, in StatusInput) (announce.Announcement, error) {
	if err := requireRole(p, account.Poster, account.Yggdrasil); err != nil {
		return announce.Announcement{}, err
	}
	a, err := s.db.Announcement(ctx, id)
	if err != nil {
		return a, fromStore(err, "公告")
	}
	moderator := p.is(account.Yggdrasil)
	if a.PosterID != p.Account.ID && !moderator {
		return a, fail(Forbidden, "只能變更自己發布的公告")
	}
	if in.Rev != a.Rev {
		return a, fail(Conflict, "這則公告剛被修改過，請重新整理後再試")
	}
	now := s.now()
	status, reason, pinned := a.Status, a.ModerationReason, a.PinnedUntil
	var publishAt *time.Time
	if in.Status != "" && in.Status != a.Status {
		if !announce.CanTransition(a.Status, in.Status, moderator) {
			return a, fail(Conflict, "這則公告現在是「%s」，不能改成「%s」", statusName(a.Status), statusName(in.Status))
		}
		status = in.Status
		switch {
		case status == announce.Hidden:
			reason = strings.TrimSpace(in.Reason)
			if n := utf8.RuneCountInString(reason); n == 0 || n > 200 {
				return a, &Error{Kind: Invalid, Message: "下架要寫原因（200 字內），發布者會看到", Fields: map[string]string{"reason": "請寫下架原因"}}
			}
			pinned = nil
		case a.Status == announce.Hidden:
			reason = ""
		case status == announce.Published && a.Status == announce.Draft && a.PublishAt.Before(now):
			publishAt = &now // 草稿過了很久才發布，發布時間改成現在，河道的新鮮度才正確
		}
	}
	if in.Pin {
		if !moderator {
			return a, fail(Forbidden, "只有管理者可以置頂公告")
		}
		if in.PinnedUntil != nil && (!in.PinnedUntil.After(now) || in.PinnedUntil.Sub(now) > 31*24*time.Hour) {
			return a, fail(Invalid, "置頂時間要在現在到 31 天內")
		}
		pinned = in.PinnedUntil
	}
	if err := s.db.SetAnnouncementState(ctx, id, a.Rev, status, reason, pinned, publishAt, now); err != nil {
		return a, fromStore(err, "公告")
	}
	s.log(ctx, p, "announcement.status", announcementTarget(id), map[string]any{"from": a.Status, "to": status, "reason": reason, "pinnedUntil": pinned})
	return s.db.Announcement(ctx, id)
}

func statusName(st announce.Status) string {
	return map[announce.Status]string{announce.Draft: "草稿", announce.Published: "已發布", announce.Hidden: "已下架", announce.Archived: "已收回"}[st]
}

// DeleteAnnouncement 刪除自己的草稿。已發布過的公告只能收回，不能刪除（保留紀錄）。
func (s *Service) DeleteAnnouncement(ctx context.Context, p *Principal, id int64, rev int) error {
	if err := requireRole(p, account.Poster, account.Yggdrasil); err != nil {
		return err
	}
	a, err := s.ownAnnouncement(ctx, p, id, rev)
	if err != nil {
		return err
	}
	if a.Status != announce.Draft {
		return fail(Conflict, "只有草稿可以刪除，已發布的公告請改用「收回」")
	}
	if err := s.db.DeleteAnnouncement(ctx, id, rev); err != nil {
		return fromStore(err, "公告")
	}
	s.log(ctx, p, "announcement.delete", announcementTarget(id), map[string]any{"title": a.Title})
	return nil
}

// AccountInput 是新增或修改帳號的資料。
type AccountInput struct {
	Username    string         `json:"username"`
	DisplayName string         `json:"displayName"`
	Role        account.Role   `json:"role"`
	Dept        string         `json:"dept"`
	Status      account.Status `json:"status"`
	Reason      string         `json:"reason"`
}

// NewAccount 是新增帳號或重設密碼的結果：臨時密碼只出現這一次。
type NewAccount struct {
	Account      account.Account `json:"account"`
	TempPassword string          `json:"tempPassword"`
}

// ListAccounts 所有帳號（yggdrasil）。
func (s *Service) ListAccounts(ctx context.Context, p *Principal) ([]account.Account, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return nil, err
	}
	return s.db.Accounts(ctx)
}

func validDept(d string) bool {
	if d == "" {
		return true
	}
	return (len(d) == 2 || len(d) == 5) && strings.Trim(d, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") == ""
}

// CreateAccount 新增 yggdrasil 或 poster 帳號（FR-ADM-02），回傳臨時密碼，第一次登入要改密碼。
func (s *Service) CreateAccount(ctx context.Context, p *Principal, in AccountInput) (NewAccount, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return NewAccount{}, err
	}
	a := account.Account{Username: account.NormalizeUsername(in.Username), DisplayName: strings.TrimSpace(in.DisplayName), Role: in.Role,
		Dept: strings.ToUpper(strings.TrimSpace(in.Dept)), Status: account.Active, MustChangePassword: true}
	fields := map[string]string{}
	if err := account.ValidateUsername(a.Username); err != nil {
		fields["username"] = err.Error()
	}
	if err := account.ValidateDisplayName(a.DisplayName); err != nil {
		fields["displayName"] = err.Error()
	}
	if !a.Role.Valid() {
		fields["role"] = "帳號種類要是 yggdrasil 或 poster"
	}
	if !validDept(a.Dept) {
		fields["dept"] = "單位代碼要是 2 碼或 5 碼"
	}
	if len(fields) > 0 {
		return NewAccount{}, invalidFields(fields)
	}
	temp, err := account.TempPassword()
	if err != nil {
		return NewAccount{}, err
	}
	if a.PasswordHash, err = account.HashPassword(temp); err != nil {
		return NewAccount{}, err
	}
	a.ID, err = s.db.CreateAccount(ctx, a, s.now())
	if err != nil {
		if e := fromStore(err, "帳號"); e != err {
			return NewAccount{}, &Error{Kind: Conflict, Message: "這個帳號名稱已經有人用了", Fields: map[string]string{"username": "這個帳號名稱已經有人用了"}}
		}
		return NewAccount{}, err
	}
	s.log(ctx, p, "account.create", accountTarget(a.ID), map[string]any{"username": a.Username, "role": a.Role})
	created, err := s.db.Account(ctx, a.ID)
	return NewAccount{Account: created, TempPassword: temp}, err
}

// UpdateAccount 修改名稱、單位，或停用、啟用帳號（FR-ADM-03）。不能停用自己；停用時登出該帳號所有裝置。
func (s *Service) UpdateAccount(ctx context.Context, p *Principal, id int64, in AccountInput) (account.Account, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return account.Account{}, err
	}
	a, err := s.db.Account(ctx, id)
	if err != nil {
		return a, fromStore(err, "帳號")
	}
	before := a
	fields := map[string]string{}
	if in.DisplayName != "" {
		a.DisplayName = strings.TrimSpace(in.DisplayName)
		if err := account.ValidateDisplayName(a.DisplayName); err != nil {
			fields["displayName"] = err.Error()
		}
	}
	a.Dept = strings.ToUpper(strings.TrimSpace(in.Dept))
	if !validDept(a.Dept) {
		fields["dept"] = "單位代碼要是 2 碼或 5 碼"
	}
	if in.Status != "" && in.Status != a.Status {
		if in.Status != account.Active && in.Status != account.Disabled {
			fields["status"] = "狀態要是 active 或 disabled"
		}
		if in.Status == account.Disabled {
			if id == p.Account.ID {
				return a, fail(Forbidden, "不能停用自己的帳號")
			}
			reason := strings.TrimSpace(in.Reason)
			if reason == "" || utf8.RuneCountInString(reason) > 200 {
				fields["reason"] = "停用要寫原因（200 字內）"
			}
			a.StatusReason = reason
		} else {
			a.StatusReason = ""
		}
		a.Status = in.Status
	}
	if len(fields) > 0 {
		return a, invalidFields(fields)
	}
	if err := s.db.UpdateAccountProfile(ctx, a, s.now()); err != nil {
		return a, fromStore(err, "帳號")
	}
	if a.Status == account.Disabled && before.Status != account.Disabled {
		if err := s.db.DeleteSessionsOf(ctx, a.ID, ""); err != nil {
			return a, err
		}
	}
	s.log(ctx, p, "account.update", accountTarget(id), map[string]any{
		"displayName": [2]string{before.DisplayName, a.DisplayName}, "dept": [2]string{before.Dept, a.Dept},
		"status": [2]account.Status{before.Status, a.Status}, "reason": a.StatusReason})
	return s.db.Account(ctx, id)
}

// ResetPassword 重設密碼並解除鎖定（FR-ADM-04）：產生臨時密碼、登出該帳號所有裝置。
func (s *Service) ResetPassword(ctx context.Context, p *Principal, id int64) (NewAccount, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return NewAccount{}, err
	}
	if id == p.Account.ID {
		return NewAccount{}, fail(Forbidden, "自己的密碼請用「修改密碼」")
	}
	if _, err := s.db.Account(ctx, id); err != nil {
		return NewAccount{}, fromStore(err, "帳號")
	}
	temp, err := account.TempPassword()
	if err != nil {
		return NewAccount{}, err
	}
	hash, err := account.HashPassword(temp)
	if err != nil {
		return NewAccount{}, err
	}
	if err := s.db.SetPassword(ctx, id, hash, true, s.now()); err != nil {
		return NewAccount{}, fromStore(err, "帳號")
	}
	if err := s.db.DeleteSessionsOf(ctx, id, ""); err != nil {
		return NewAccount{}, err
	}
	s.log(ctx, p, "account.reset_password", accountTarget(id), nil)
	a, err := s.db.Account(ctx, id)
	return NewAccount{Account: a, TempPassword: temp}, err
}

// AuditLog 異動紀錄（yggdrasil）。
func (s *Service) AuditLog(ctx context.Context, p *Principal, limit int, before int64) ([]store.LogEntry, error) {
	if err := requireRole(p, account.Yggdrasil); err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	return s.db.AuditLog(ctx, limit, before)
}
