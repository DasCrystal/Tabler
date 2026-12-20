package service

import (
	"context"

	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// feedPool 是一次最多給幾則公告。
const feedPool = 500

// Announcements 此刻看得到的公告（不含內文與連結），新發布的在前，最多 500 則。
// 回傳的是資料庫組好的 JSON 字串；依讀者的系級、已讀、追蹤與靜音排序是前端 Model 在裝置上做的。
func (s *Service) Announcements(ctx context.Context) (string, error) {
	return s.db.FeedJSON(ctx, s.now(), feedPool)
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
