package store_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/store"
	"github.com/DasCrystal/Tabler/model/backend/store/sqlite"
)

var now = time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)

func open(t *testing.T) *store.DB {
	t.Helper()
	db, err := sqlite.Open(context.Background(), ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return store.New(db)
}

func TestCourseVersions(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	recs, err := fixture.Records()
	if err != nil {
		t.Fatal(err)
	}
	if err := s.EnsureTerm(ctx, "1151", "115 學年度第 1 學期", true, now); err != nil {
		t.Fatal(err)
	}
	v1, err := s.CreateVersion(ctx, "1151", "seed", 0, recs, map[string]int{"added": len(recs)}, now)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SwitchVersion(ctx, "1151", 0, v1, now); err != nil {
		t.Fatal(err)
	}
	if err := s.SwitchVersion(ctx, "1151", 0, v1, now); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("預期版本不符時應回傳衝突：%v", err)
	}
	term, err := s.Term(ctx, "1151")
	if err != nil || term.CurrentVersion != v1 || term.Rev != 1 || !term.IsDefault {
		t.Fatalf("學期：%+v %v", term, err)
	}
	rows, err := s.Courses(ctx, v1, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != len(recs) {
		t.Fatalf("讀回 %d 門，應有 %d 門", len(rows), len(recs))
	}
	for i, r := range rows {
		if !r.Record.Equal(recs[i]) || r.Rev != 1 || r.Withdrawn {
			t.Fatalf("第 %d 門讀回來不同：%v", i, r.Record.Diff(recs[i]))
		}
	}
	lite, _ := s.Courses(ctx, v1, false)
	if lite[0].Record.Abstract != "" || lite[0].Record.Name == "" {
		t.Fatal("精簡讀取不應含摘要")
	}

	one, err := s.Course(ctx, v1, recs[5].ID)
	if err != nil || !one.Record.Equal(recs[5]) {
		t.Fatalf("單門課：%v", err)
	}
	if _, err := s.Course(ctx, v1, "nope"); !errors.Is(err, store.ErrNotFound) {
		t.Fatalf("不存在的課：%v", err)
	}

	edit := recs[5]
	edit.Credits = 9
	if err := s.UpdateCourse(ctx, v1, 1, edit, 7, now); err != nil {
		t.Fatal(err)
	}
	if err := s.UpdateCourse(ctx, v1, 1, edit, 7, now); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("舊的 rev 應被拒絕：%v", err)
	}
	if err := s.SetWithdrawn(ctx, v1, edit.ID, 2, true, 7, now); err != nil {
		t.Fatal(err)
	}
	got, _ := s.Course(ctx, v1, edit.ID)
	if got.Record.Credits != 9 || !got.Withdrawn || got.Rev != 3 || got.UpdatedAt == nil {
		t.Fatalf("修改後：%+v", got)
	}
	if err := s.InsertCourse(ctx, v1, recs[0], 7, now); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("重複的開課代碼應被拒絕：%v", err)
	}

	// 第二版與回復
	v2, err := s.CreateVersion(ctx, "1151", "import.json", 7, recs[:10], map[string]int{"added": 0}, now)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.SwitchVersion(ctx, "1151", v1, v2, now); err != nil {
		t.Fatal(err)
	}
	if err := s.SetVersionStatus(ctx, v2, "committed", now); err != nil {
		t.Fatal(err)
	}
	if err := s.Rollback(ctx, "1151", v2, now); err != nil {
		t.Fatal(err)
	}
	term, _ = s.Term(ctx, "1151")
	if term.CurrentVersion != v1 || term.PreviousVersion != 0 || term.Rev != 3 {
		t.Fatalf("回復後：%+v", term)
	}
	if err := s.Rollback(ctx, "1151", v1, now); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("沒有上一版時不能回復：%v", err)
	}
	vs, _ := s.Versions(ctx, "1151", 10)
	if len(vs) != 2 || vs[0].ID != v2 || vs[0].Status != "committed" || vs[0].CommittedAt == nil || vs[1].RowCount != len(recs) {
		t.Fatalf("版本清單：%+v", vs)
	}

	if err := s.SaveSnapshot(ctx, "1151", v1, 3, `[1]`, now); err != nil {
		t.Fatal(err)
	}
	if err := s.SaveSnapshot(ctx, "1151", v1, 4, `[2]`, now); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Snapshot(ctx, "1151", v1, 3); !errors.Is(err, store.ErrNotFound) {
		t.Fatal("舊快照應被清掉")
	}
	if body, err := s.Snapshot(ctx, "1151", v1, 4); err != nil || body != `[2]` {
		t.Fatalf("快照：%s %v", body, err)
	}
}

func TestAccountsAndSessions(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	id, err := s.CreateAccount(ctx, account.Account{Username: "root", DisplayName: "系統管理", Role: account.Yggdrasil, PasswordHash: "h", Status: account.Active}, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateAccount(ctx, account.Account{Username: "root", DisplayName: "x", Role: account.Poster, PasswordHash: "h", Status: account.Active}, now); !errors.Is(err, store.ErrConflict) {
		t.Fatalf("重複帳號應被拒絕：%v", err)
	}
	for i := 1; i <= 5; i++ {
		n, locked, err := s.RecordLoginFailure(ctx, id, 5, now.Add(15*time.Minute), now)
		if err != nil || n != i || (i < 5) != (locked == nil) {
			t.Fatalf("第 %d 次失敗：%d %v %v", i, n, locked, err)
		}
	}
	a, _ := s.Account(ctx, id)
	if !a.Locked(now) || a.FailedLogins != 5 {
		t.Fatalf("應已鎖定：%+v", a)
	}
	if err := s.SetPassword(ctx, id, "h2", false, now); err != nil {
		t.Fatal(err)
	}
	a, _ = s.AccountByUsername(ctx, "root")
	if a.Locked(now) || a.FailedLogins != 0 || a.PasswordHash != "h2" || a.MustChangePassword {
		t.Fatalf("重設密碼後應解鎖：%+v", a)
	}
	if n, _ := s.CountAccounts(ctx, account.Yggdrasil); n != 1 {
		t.Fatalf("yggdrasil 數：%d", n)
	}

	ss := store.Session{TokenHash: "t1", AccountID: id, CreatedAt: now, LastSeenAt: now, ExpiresAt: now.Add(time.Hour)}
	if err := s.CreateSession(ctx, ss); err != nil {
		t.Fatal(err)
	}
	ss.TokenHash = "t2"
	_ = s.CreateSession(ctx, ss)
	if err := s.DeleteSessionsOf(ctx, id, "t2"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Session(ctx, "t1"); !errors.Is(err, store.ErrNotFound) {
		t.Fatal("其他裝置應被登出")
	}
	if got, err := s.Session(ctx, "t2"); err != nil || got.AccountID != id {
		t.Fatalf("保留的登入狀態：%v", err)
	}
	if err := s.DeleteStaleSessions(ctx, now.Add(31*time.Minute), 30*time.Minute); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Session(ctx, "t2"); !errors.Is(err, store.ErrNotFound) {
		t.Fatal("閒置太久的登入狀態應被清掉")
	}
}

func TestAnnouncementsAndLog(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	poster, _ := s.CreateAccount(ctx, account.Account{Username: "nursing", DisplayName: "護理系辦", Role: account.Poster, Dept: "11", PasswordHash: "h", Status: account.Active}, now)
	x := announce.Announcement{PosterID: poster, Title: "實習說明會", Body: "內容", Category: "實習與就業", Priority: announce.Important,
		Audience: announce.Audience{Depts: []string{"11"}, Grades: []int{3}}, PublishAt: now.Add(-time.Hour), Status: announce.Published}
	id, err := s.CreateAnnouncement(ctx, x, now)
	if err != nil {
		t.Fatal(err)
	}
	future := x
	future.PublishAt = now.Add(time.Hour)
	_, _ = s.CreateAnnouncement(ctx, future, now)
	draft := x
	draft.Status = announce.Draft
	_, _ = s.CreateAnnouncement(ctx, draft, now)

	got, err := s.Announcement(ctx, id)
	if err != nil || got.PosterName != "護理系辦" || got.Audience.Grades[0] != 3 || got.Rev != 1 || got.Audience.Roles == nil {
		t.Fatalf("讀回公告：%+v %v", got, err)
	}
	body, err := s.FeedJSON(ctx, now, 100)
	var feed []map[string]any
	if err != nil || json.Unmarshal([]byte(body), &feed) != nil || len(feed) != 1 || feed[0]["id"] != float64(id) {
		t.Fatalf("看得到的只有已到發布時間的：%s %v", body, err)
	}
	if feed[0]["posterName"] != "護理系辦" || feed[0]["body"] != nil || feed[0]["expiresAt"] != nil ||
		feed[0]["publishAt"] != store.FormatTime(now.Add(-time.Hour)) {
		t.Fatalf("精簡版欄位：%v", feed[0])
	}
	if empty, _ := s.FeedJSON(ctx, now.Add(-48*time.Hour), 100); empty != "[]" {
		t.Fatalf("沒有公告時：%s", empty)
	}
	got.Title = "實習說明會（改時間）"
	if err := s.UpdateAnnouncement(ctx, got, 1, now); err != nil {
		t.Fatal(err)
	}
	if err := s.UpdateAnnouncement(ctx, got, 1, now); !errors.Is(err, store.ErrConflict) {
		t.Fatal("舊 rev 應被拒絕")
	}
	pin := now.Add(24 * time.Hour)
	if err := s.SetAnnouncementState(ctx, id, 2, announce.Hidden, "內容有誤", &pin, nil, now); err != nil {
		t.Fatal(err)
	}
	got, _ = s.Announcement(ctx, id)
	if got.Status != announce.Hidden || got.ModerationReason != "內容有誤" || got.PinnedUntil == nil || got.Rev != 3 {
		t.Fatalf("狀態：%+v", got)
	}
	list, total, err := s.Announcements(ctx, store.AnnouncementFilter{PosterID: poster, Limit: 2})
	if err != nil || total != 3 || len(list) != 2 {
		t.Fatalf("清單：%d/%d %v", len(list), total, err)
	}
	if posters, _ := s.Posters(ctx); len(posters) != 1 {
		t.Fatalf("有已發布公告的單位：%v", posters)
	}

	if err := s.Log(ctx, now, poster, "announcement.hide", "announcement:1", map[string]string{"reason": "內容有誤"}); err != nil {
		t.Fatal(err)
	}
	_ = s.Log(ctx, now, 0, "system.setup", "", nil)
	logs, err := s.AuditLog(ctx, 10, 0)
	if err != nil || len(logs) != 2 || logs[1].ActorName != "護理系辦" || string(logs[0].Detail) != "null" {
		t.Fatalf("紀錄：%+v %v", logs, err)
	}
	older, _ := s.AuditLog(ctx, 10, logs[0].ID)
	if len(older) != 1 {
		t.Fatal("往前翻頁")
	}
}
