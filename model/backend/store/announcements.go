package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/announce"
)

const announcementColumns = `n.id, n.poster_id, COALESCE(a.display_name, ''), COALESCE(a.dept, ''), n.title, n.body, n.link, n.category,
	n.priority, n.audience, n.publish_at, n.expires_at, n.deadline_at, n.pinned_until, n.status, n.moderation_reason, n.rev,
	n.created_at, n.updated_at`

const announcementFrom = ` FROM announcements n LEFT JOIN accounts a ON a.id = n.poster_id`

func scanAnnouncement(row interface{ Scan(...any) error }) (announce.Announcement, error) {
	var x announce.Announcement
	var audience, publish, status, created, updated string
	var expires, deadline, pinned sql.NullString
	err := row.Scan(&x.ID, &x.PosterID, &x.PosterName, &x.PosterDept, &x.Title, &x.Body, &x.Link, &x.Category, &x.Priority,
		&audience, &publish, &expires, &deadline, &pinned, &status, &x.ModerationReason, &x.Rev, &created, &updated)
	if errors.Is(err, sql.ErrNoRows) {
		return x, ErrNotFound
	}
	if err != nil {
		return x, err
	}
	if err := json.Unmarshal([]byte(audience), &x.Audience); err != nil {
		return x, err
	}
	if x.Audience.Depts == nil {
		x.Audience.Depts = []string{}
	}
	if x.Audience.Grades == nil {
		x.Audience.Grades = []int{}
	}
	if x.Audience.Systems == nil {
		x.Audience.Systems = []string{}
	}
	if x.Audience.Roles == nil {
		x.Audience.Roles = []string{}
	}
	x.Status = announce.Status(status)
	x.PublishAt = mustTime(publish)
	x.ExpiresAt, x.DeadlineAt, x.PinnedUntil = parseNull(expires), parseNull(deadline), parseNull(pinned)
	x.CreatedAt, x.UpdatedAt = mustTime(created), mustTime(updated)
	return x, nil
}

// Announcement 讀一則公告。
func (s *DB) Announcement(ctx context.Context, id int64) (announce.Announcement, error) {
	x, err := scanAnnouncement(s.db.QueryRowContext(ctx, `SELECT `+announcementColumns+announcementFrom+` WHERE n.id = ?`, id))
	return x, wrap("讀取公告", err)
}

// AnnouncementFilter 是管理頁的公告清單條件。
type AnnouncementFilter struct {
	PosterID int64  // 大於 0 時只列這個發布者的
	Status   string // 空白＝全部
	Limit    int
	Offset   int
}

// Announcements 管理頁的公告清單，最近修改的在前。
func (s *DB) Announcements(ctx context.Context, f AnnouncementFilter) ([]announce.Announcement, int, error) {
	where := ` WHERE (? = 0 OR n.poster_id = ?) AND (? = '' OR n.status = ?)`
	args := []any{f.PosterID, f.PosterID, f.Status, f.Status}
	var total int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*)`+announcementFrom+where, args...).Scan(&total); err != nil {
		return nil, 0, wrap("讀取公告", err)
	}
	rows, err := s.db.QueryContext(ctx, `SELECT `+announcementColumns+announcementFrom+where+` ORDER BY n.updated_at DESC, n.id DESC LIMIT ? OFFSET ?`,
		append(args, f.Limit, f.Offset)...)
	if err != nil {
		return nil, 0, wrap("讀取公告", err)
	}
	defer rows.Close()
	out := []announce.Announcement{}
	for rows.Next() {
		x, err := scanAnnouncement(rows)
		if err != nil {
			return nil, 0, err
		}
		out = append(out, x)
	}
	return out, total, rows.Err()
}

// FeedCandidates 此刻可能出現在河道的公告（已發布、到了發布時間、沒過下架時間）。
func (s *DB) FeedCandidates(ctx context.Context, now time.Time, limit int) ([]announce.Announcement, error) {
	t := FormatTime(now)
	rows, err := s.db.QueryContext(ctx, `SELECT `+announcementColumns+announcementFrom+`
		WHERE n.status = 'published' AND n.publish_at <= ? AND (n.expires_at IS NULL OR n.expires_at > ?)
		ORDER BY n.publish_at DESC LIMIT ?`, t, t, limit)
	if err != nil {
		return nil, wrap("讀取公告", err)
	}
	defer rows.Close()
	out := []announce.Announcement{}
	for rows.Next() {
		x, err := scanAnnouncement(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// CreateAnnouncement 新增公告。
func (s *DB) CreateAnnouncement(ctx context.Context, x announce.Announcement, now time.Time) (int64, error) {
	aud, err := json.Marshal(x.Audience)
	if err != nil {
		return 0, err
	}
	var id int64
	err = s.db.QueryRowContext(ctx, `INSERT INTO announcements (poster_id, title, body, link, category, priority, audience, publish_at,
		expires_at, deadline_at, pinned_until, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		x.PosterID, x.Title, x.Body, x.Link, x.Category, int(x.Priority), string(aud), FormatTime(x.PublishAt), formatPtr(x.ExpiresAt),
		formatPtr(x.DeadlineAt), formatPtr(x.PinnedUntil), string(x.Status), FormatTime(now), FormatTime(now)).Scan(&id)
	return id, wrap("新增公告", err)
}

// UpdateAnnouncement 修改公告內容（不含狀態）。rev 不符時回傳 ErrConflict。
func (s *DB) UpdateAnnouncement(ctx context.Context, x announce.Announcement, expectRev int, now time.Time) error {
	aud, err := json.Marshal(x.Audience)
	if err != nil {
		return err
	}
	return wrap("修改公告", affected(s.db.ExecContext(ctx, `UPDATE announcements SET title = ?, body = ?, link = ?, category = ?, priority = ?,
		audience = ?, publish_at = ?, expires_at = ?, deadline_at = ?, rev = rev + 1, updated_at = ? WHERE id = ? AND rev = ?`,
		x.Title, x.Body, x.Link, x.Category, int(x.Priority), string(aud), FormatTime(x.PublishAt), formatPtr(x.ExpiresAt),
		formatPtr(x.DeadlineAt), FormatTime(now), x.ID, expectRev)))
}

// SetAnnouncementState 改狀態、下架原因、置頂到何時。
func (s *DB) SetAnnouncementState(ctx context.Context, id int64, expectRev int, status announce.Status, reason string, pinned *time.Time, publishAt *time.Time, now time.Time) error {
	return wrap("變更公告狀態", affected(s.db.ExecContext(ctx, `UPDATE announcements SET status = ?, moderation_reason = ?, pinned_until = ?,
		publish_at = COALESCE(?, publish_at), rev = rev + 1, updated_at = ? WHERE id = ? AND rev = ?`,
		string(status), reason, formatPtr(pinned), formatPtr(publishAt), FormatTime(now), id, expectRev)))
}

// DeleteAnnouncement 刪除公告（只用於草稿）。
func (s *DB) DeleteAnnouncement(ctx context.Context, id int64, expectRev int) error {
	return wrap("刪除公告", affected(s.db.ExecContext(ctx, `DELETE FROM announcements WHERE id = ? AND rev = ?`, id, expectRev)))
}

// Poster 是對讀者公開的發布單位資料。
type Poster struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
	Dept string `json:"dept"`
}

// Posters 有發布過公告、仍在使用中的單位（給讀者追蹤或靜音用）。
func (s *DB) Posters(ctx context.Context) ([]Poster, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id, display_name, dept FROM accounts WHERE status = 'active'
		AND id IN (SELECT DISTINCT poster_id FROM announcements WHERE status = 'published') ORDER BY display_name`)
	if err != nil {
		return nil, wrap("讀取發布單位", err)
	}
	defer rows.Close()
	out := []Poster{}
	for rows.Next() {
		var p Poster
		if err := rows.Scan(&p.ID, &p.Name, &p.Dept); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
