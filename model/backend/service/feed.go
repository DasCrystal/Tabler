package service

import (
	"context"
	"slices"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// 河道的限制
const (
	feedPool      = 500 // 一次最多拿多少則可見的公告來排序
	feedMaxPage   = 50
	feedMaxIDs    = 2000 // 已讀清單上限
	feedMaxPoster = 300  // 追蹤、靜音上限
)

// FeedInput 是看河道的請求：讀者資料只用來排序，不保存。
type FeedInput struct {
	Reader announce.Reader `json:"reader"`
	Cursor string          `json:"cursor"`
	Limit  int             `json:"limit"`
}

// FeedPage 是河道的一頁。
type FeedPage struct {
	Items  []announce.Scored `json:"items"`
	Next   string            `json:"next"`
	At     time.Time         `json:"at"`
	Unread int               `json:"unread"` // 這位讀者還沒讀的則數（全部，不只這一頁）
}

// Feed 公告河道。
func (s *Service) Feed(ctx context.Context, in FeedInput) (FeedPage, error) {
	r := in.Reader
	if len(r.Read) > feedMaxIDs || len(r.Muted) > feedMaxPoster || len(r.Followed) > feedMaxPoster {
		return FeedPage{}, fail(Invalid, "已讀、追蹤或靜音的清單太長")
	}
	if r.Role != "" && !slices.Contains(announce.Roles, r.Role) {
		return FeedPage{}, fail(Invalid, "讀者身分要是 student 或 staff")
	}
	if r.Dept != "" && len(r.Dept) != 5 {
		return FeedPage{}, fail(Invalid, "讀者系所代碼要是 5 碼")
	}
	limit := in.Limit
	if limit <= 0 {
		limit = 10
	}
	limit = min(limit, feedMaxPage)
	cur, err := announce.ParseCursor(in.Cursor, s.now())
	if err != nil {
		return FeedPage{}, fail(Invalid, "%s", err.Error())
	}
	all, err := s.db.FeedCandidates(ctx, cur.At, feedPool)
	if err != nil {
		return FeedPage{}, err
	}
	ranked := announce.Rank(all, r, cur.At)
	items, next := announce.Page(ranked, cur, limit)
	unread := 0
	for _, x := range ranked {
		if !x.Read {
			unread++
		}
	}
	return FeedPage{Items: items, Next: next, At: cur.At, Unread: unread}, nil
}

// PublicAnnouncement 一則對外公開的公告（分享連結用）。草稿、下架、過期的都看不到。
func (s *Service) PublicAnnouncement(ctx context.Context, id int64) (announce.Announcement, error) {
	a, err := s.db.Announcement(ctx, id)
	if err != nil {
		return a, fromStore(err, "公告")
	}
	if !announce.Visible(a, s.now()) {
		return announce.Announcement{}, fail(NotFound, "這則公告已經下架或還沒發布")
	}
	return a, nil
}

// Posters 發布單位清單（讀者追蹤、靜音用）。
func (s *Service) Posters(ctx context.Context) ([]store.Poster, error) {
	return s.db.Posters(ctx)
}
