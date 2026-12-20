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

func TestVisible(t *testing.T) {
	cases := []struct {
		a    announce.Announcement
		want bool
	}{
		{ann(1, 1, "已發布", time.Hour, nil), true},
		{ann(2, 1, "草稿", time.Hour, func(a *announce.Announcement) { a.Status = announce.Draft }), false},
		{ann(3, 1, "還沒到發布時間", -time.Hour, nil), false},
		{ann(4, 1, "剛好到發布時間", 0, nil), true},
		{ann(5, 1, "已過期", 48*time.Hour, func(a *announce.Announcement) { a.ExpiresAt = ptr(now.Add(-time.Hour)) }), false},
		{ann(6, 1, "還沒過期", 48*time.Hour, func(a *announce.Announcement) { a.ExpiresAt = ptr(now.Add(time.Hour)) }), true},
		{ann(7, 1, "被下架", time.Hour, func(a *announce.Announcement) { a.Status = announce.Hidden }), false},
		{ann(8, 1, "收回", time.Hour, func(a *announce.Announcement) { a.Status = announce.Archived }), false},
	}
	for _, c := range cases {
		if got := announce.Visible(c.a, now); got != c.want {
			t.Errorf("%s：看得到 %v，預期 %v", c.a.Title, got, c.want)
		}
	}
}
