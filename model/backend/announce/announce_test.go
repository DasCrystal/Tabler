package announce_test

import (
	"strings"
	"testing"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/announce"
)

var now = time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)

func ptr(t time.Time) *time.Time { return &t }

func valid() announce.Input {
	return announce.Input{Title: "期末考時間公告", Body: "請見附件。", Category: "考試", Priority: announce.Important,
		Audience: announce.Audience{Depts: []string{"11140", "11"}, Grades: []int{2, 2}}}
}

func TestValidateAndNormalize(t *testing.T) {
	in := valid()
	in.Title = "  期末考時間公告 "
	in.Normalize()
	if err := in.Validate(now); err != nil {
		t.Fatal(err)
	}
	if in.Title != "期末考時間公告" || len(in.Audience.Grades) != 1 || in.Audience.Depts[0] != "11" {
		t.Errorf("整理後：%+v", in)
	}
	bad := announce.Input{Title: strings.Repeat("長", 81), Link: "http://x", Category: "八卦", Priority: 5,
		Audience: announce.Audience{Depts: []string{"1"}, Roles: []string{"alien"}}, ExpiresAt: ptr(now.Add(-time.Hour))}
	err := bad.Validate(now)
	fe, ok := err.(announce.FieldErrors)
	if !ok {
		t.Fatalf("應回傳欄位錯誤：%v", err)
	}
	for _, f := range []string{"title", "body", "link", "category", "priority", "audience", "expiresAt"} {
		if fe[f] == "" {
			t.Errorf("應指出 %s 的問題：%v", f, fe)
		}
	}
}

func TestTransitions(t *testing.T) {
	cases := []struct {
		from, to  announce.Status
		moderator bool
		ok        bool
	}{
		{announce.Draft, announce.Published, false, true},
		{announce.Published, announce.Archived, false, true},
		{announce.Archived, announce.Published, false, true},
		{announce.Published, announce.Hidden, false, false},
		{announce.Published, announce.Hidden, true, true},
		{announce.Hidden, announce.Published, false, false},
		{announce.Hidden, announce.Published, true, true},
		{announce.Draft, announce.Draft, true, false},
	}
	for _, c := range cases {
		if got := announce.CanTransition(c.from, c.to, c.moderator); got != c.ok {
			t.Errorf("%s → %s（管理者 %v）應為 %v", c.from, c.to, c.moderator, c.ok)
		}
	}
}

func ann(id, poster int64, title string, age time.Duration, mod func(*announce.Announcement)) announce.Announcement {
	a := announce.Announcement{ID: id, PosterID: poster, Title: title, Category: "課務", Status: announce.Published,
		PublishAt: now.Add(-age), Audience: announce.Audience{}}
	if mod != nil {
		mod(&a)
	}
	return a
}

var nurse2 = announce.Reader{Dept: "11140", Grade: 2, Role: "student"}

func TestVisibilityAndAudience(t *testing.T) {
	list := []announce.Announcement{
		ann(1, 1, "全校", time.Hour, nil),
		ann(2, 1, "草稿", time.Hour, func(a *announce.Announcement) { a.Status = announce.Draft }),
		ann(3, 1, "還沒到發布時間", -time.Hour, nil),
		ann(4, 1, "已過期", 48*time.Hour, func(a *announce.Announcement) { a.ExpiresAt = ptr(now.Add(-time.Hour)) }),
		ann(5, 2, "資管系", time.Hour, func(a *announce.Announcement) { a.Audience.Depts = []string{"22"} }),
		ann(6, 2, "護理系二年級", time.Hour, func(a *announce.Announcement) { a.Audience.Depts = []string{"11"}; a.Audience.Grades = []int{2} }),
		ann(7, 3, "被靜音的單位", time.Hour, nil),
		ann(8, 1, "只給教職員", time.Hour, func(a *announce.Announcement) { a.Audience.Roles = []string{"staff"} }),
		ann(9, 1, "被下架", time.Hour, func(a *announce.Announcement) { a.Status = announce.Hidden }),
	}
	r := nurse2
	r.Muted = []int64{3}
	got := announce.Rank(list, r, now)
	var ids []int64
	for _, s := range got {
		ids = append(ids, s.ID)
	}
	if len(ids) != 2 || ids[0] != 6 || ids[1] != 1 {
		t.Fatalf("河道應只有「護理系二年級」與「全校」且前者在前：%v", ids)
	}
	if !strings.Contains(strings.Join(got[0].Reasons, " "), "護理系") {
		t.Errorf("理由應提到對象：%v", got[0].Reasons)
	}
	guest := announce.Rank(list, announce.Reader{}, now)
	if len(guest) != 2 { // 全校 + 被靜音單位的全校公告（訪客沒有靜音）
		t.Fatalf("訪客只看得到全校公告：%d", len(guest))
	}
}

func TestRankingSignals(t *testing.T) {
	list := []announce.Announcement{
		ann(1, 1, "新的一般公告", time.Hour, nil),
		ann(2, 2, "舊的緊急公告", 5*24*time.Hour, func(a *announce.Announcement) { a.Priority = announce.Urgent }),
		ann(3, 3, "明天截止的獎學金", 4*24*time.Hour, func(a *announce.Announcement) { a.DeadlineAt = ptr(now.Add(24 * time.Hour)) }),
		ann(4, 4, "置頂的舊公告", 20*24*time.Hour, func(a *announce.Announcement) { a.PinnedUntil = ptr(now.Add(time.Hour)) }),
		ann(5, 5, "已過截止的", time.Hour, func(a *announce.Announcement) { a.DeadlineAt = ptr(now.Add(-time.Hour)) }),
	}
	got := announce.Rank(list, nurse2, now)
	if got[0].ID != 4 {
		t.Fatalf("置頂的要在最前面：%d", got[0].ID)
	}
	pos := map[int64]int{}
	for i, s := range got {
		pos[s.ID] = i
	}
	if pos[5] < pos[1] {
		t.Error("已過截止的應排在同時間的一般公告後面")
	}
	read := nurse2
	read.Read = []int64{1}
	again := announce.Rank(list, read, now)
	for i, s := range again {
		if s.ID == 1 {
			if !s.Read || i <= pos[1] {
				t.Errorf("讀過的應往下沉：原本第 %d、現在第 %d", pos[1], i)
			}
		}
	}
	follow := nurse2
	follow.Followed = []int64{5}
	if a, b := announce.Score(list[4], follow, now), announce.Score(list[4], nurse2, now); a.Score <= b.Score {
		t.Error("追蹤的單位應加分")
	}
}

func TestDiversity(t *testing.T) {
	var list []announce.Announcement
	for i := int64(1); i <= 4; i++ {
		list = append(list, ann(i, 1, "同一單位", time.Duration(i)*time.Minute, nil))
	}
	list = append(list, ann(9, 2, "另一個單位", 30*time.Hour, nil))
	got := announce.Rank(list, nurse2, now)
	pos := -1
	for i, s := range got {
		if s.PosterID == 2 {
			pos = i
		}
	}
	if pos < 0 || pos > 3 {
		t.Fatalf("另一個單位的公告不該被同一單位的四則擠到最後：第 %d", pos)
	}
}

func TestCursorPaging(t *testing.T) {
	var list []announce.Announcement
	for i := int64(1); i <= 25; i++ {
		list = append(list, ann(i, i%4, "公告", time.Duration(i)*time.Hour, nil))
	}
	ranked := announce.Rank(list, nurse2, now)
	c, _ := announce.ParseCursor("", now)
	seen := map[int64]bool{}
	pages := 0
	for {
		items, next := announce.Page(ranked, c, 10)
		pages++
		for _, s := range items {
			if seen[s.ID] {
				t.Fatalf("公告 %d 重複出現", s.ID)
			}
			seen[s.ID] = true
		}
		if next == "" {
			break
		}
		var err error
		if c, err = announce.ParseCursor(next, now.Add(time.Minute)); err != nil {
			t.Fatal(err)
		}
		if !c.At.Equal(now) {
			t.Fatal("下一頁要沿用第一頁的時間")
		}
	}
	if pages != 3 || len(seen) != 25 {
		t.Fatalf("25 則分 3 頁：%d 頁 %d 則", pages, len(seen))
	}
	for _, bad := range []string{"%%%", "eyJ0IjotMSwibyI6MH0"} {
		if _, err := announce.ParseCursor(bad, now); err == nil {
			t.Errorf("%s 應是不正確的分頁位置", bad)
		}
	}
	old := announce.Cursor{At: now.Add(-48 * time.Hour), Offset: 10}.Encode()
	if _, err := announce.ParseCursor(old, now); err == nil {
		t.Error("過期的分頁位置應被拒絕")
	}
}
