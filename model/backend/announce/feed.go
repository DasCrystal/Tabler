package announce

import "time"

// Visible 公告此刻是否看得到：已發布、到了發布時間、還沒過下架時間。
// 後端只給看得到的公告；河道依讀者的系級、已讀、追蹤與靜音排序，是前端 Model 在裝置上做的。
func Visible(a Announcement, now time.Time) bool {
	return a.Status == Published && !a.PublishAt.After(now) && (a.ExpiresAt == nil || a.ExpiresAt.After(now))
}
