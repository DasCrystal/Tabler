package fixture

import (
	"context"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

// DemoPassword 示範帳號的密碼。只用在本機開發與測試，正式環境不會建立示範帳號。
const DemoPassword = "DemoPass2026"

// DemoAccount 示範帳號。
type DemoAccount struct {
	Username, Name, Dept string
	Role                 account.Role
}

// DemoAccounts 一個 yggdrasil 與幾個校方單位的 poster。
var DemoAccounts = []DemoAccount{
	{"root", "系統管理者（示範）", "", account.Yggdrasil},
	{"registrar", "教務處（示範）", "", account.Poster},
	{"studentaffairs", "學生事務處（示範）", "", account.Poster},
	{"nursing", "護理系（示範）", "11", account.Poster},
	{"library", "圖書館（示範）", "", account.Poster},
	{"career", "職涯發展中心（示範）", "", account.Poster},
}

type demoPost struct {
	poster   string
	title    string
	body     string
	category string
	priority announce.Priority
	audience announce.Audience
	age      time.Duration  // 多久以前發布
	deadline *time.Duration // 幾天後截止
	expires  *time.Duration
	pinned   bool
	draft    bool
}

func days(n float64) *time.Duration { d := time.Duration(n * 24 * float64(time.Hour)); return &d }

var demoPosts = []demoPost{
	{poster: "registrar", title: "115-1 加退選第二階段開放", category: "課務", priority: announce.Urgent,
		body:     "第二階段加退選開放到週五中午 12 點。請先在大表哥排好預選課表，確認沒有衝堂再到選課系統送出。",
		audience: announce.Audience{Roles: []string{"student"}}, age: 20 * time.Hour, deadline: days(2), pinned: true},
	{poster: "studentaffairs", title: "弱勢助學金開始受理申請", category: "獎助學金", priority: announce.Important,
		body:     "符合資格的同學請在期限內上傳申請表與證明文件，逾期不受理。",
		audience: announce.Audience{Roles: []string{"student"}}, age: 3 * 24 * time.Hour, deadline: days(6)},
	{poster: "nursing", title: "二年級基本護理學實作練習室開放預約", category: "課務",
		body:     "練習室每天 17:30–20:30 開放，一次可預約兩小時，請帶實習服。",
		audience: announce.Audience{Depts: []string{"11140"}, Grades: []int{2}}, age: 26 * time.Hour, deadline: days(4)},
	{poster: "library", title: "期中考週圖書館延長開放到 23 時", category: "生活",
		body: "考試週週一到週五延長開放，自習室座位請用館內系統預約。", age: 2 * 24 * time.Hour, expires: days(14)},
	{poster: "career", title: "實習與就業博覽會報名", category: "實習與就業",
		body:     "醫療院所與長照機構現場面談，三、四年級優先，請先在職涯平台報名。",
		audience: announce.Audience{Roles: []string{"student"}, Grades: []int{3, 4}}, age: 4 * 24 * time.Hour, deadline: days(10)},
	{poster: "studentaffairs", title: "社團博覽會這週三登場", category: "活動",
		body: "中午在中庭，有各社團體驗攤位。", age: 5 * 24 * time.Hour, expires: days(3)},
	{poster: "registrar", title: "選課系統今晚維護", category: "系統", priority: announce.Important,
		body: "今晚 22:00 到明天 02:00 暫停服務，大表哥查課不受影響。", age: 3 * time.Hour, expires: days(1)},
	{poster: "nursing", title: "護理系週會改到 E 棟國際會議廳", category: "活動",
		body:     "本週週會地點異動，請準時出席並簽到。",
		audience: announce.Audience{Depts: []string{"11140", "11141"}}, age: 30 * time.Hour},
	{poster: "registrar", title: "教師授課計畫上傳提醒", category: "課務",
		body:     "請授課教師在開學前完成授課計畫上傳。",
		audience: announce.Audience{Roles: []string{"staff"}}, age: 6 * 24 * time.Hour, deadline: days(5)},
	{poster: "library", title: "電子資源試用（草稿）", category: "生活", body: "還在確認中的草稿，不會出現在河道。", draft: true},
}

// SeedDemo 建立示範帳號與公告（已經有 yggdrasil 就不做）。本機開發與畫面測試用。
func SeedDemo(ctx context.Context, db *store.DB, now time.Time) error {
	if n, err := db.CountAccounts(ctx, account.Yggdrasil); err != nil || n > 0 {
		return err
	}
	now = now.UTC().Truncate(time.Second)
	hash, err := account.HashPassword(DemoPassword)
	if err != nil {
		return err
	}
	ids := map[string]int64{}
	for _, d := range DemoAccounts {
		a := account.Account{Username: d.Username, DisplayName: d.Name, Role: d.Role, Dept: d.Dept, PasswordHash: hash, Status: account.Active}
		if ids[d.Username], err = db.CreateAccount(ctx, a, now.Add(-30*24*time.Hour)); err != nil {
			return err
		}
	}
	for _, p := range demoPosts {
		x := announce.Announcement{PosterID: ids[p.poster], Title: p.title, Body: p.body, Category: p.category,
			Priority: p.priority, Audience: p.audience, PublishAt: now.Add(-p.age), Status: announce.Published}
		if p.draft {
			x.Status = announce.Draft
		}
		if p.deadline != nil {
			t := now.Add(*p.deadline)
			x.DeadlineAt = &t
		}
		if p.expires != nil {
			t := now.Add(*p.expires)
			x.ExpiresAt = &t
		}
		if p.pinned {
			t := now.Add(3 * 24 * time.Hour)
			x.PinnedUntil = &t
		}
		if _, err := db.CreateAnnouncement(ctx, x, x.PublishAt); err != nil {
			return err
		}
	}
	return nil
}
