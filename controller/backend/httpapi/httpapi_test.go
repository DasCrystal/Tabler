package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/DasCrystal/Tabler/controller/backend/httpapi"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/service"
	"github.com/DasCrystal/Tabler/model/backend/store"
	"github.com/DasCrystal/Tabler/model/backend/store/sqlite"
)

const setupToken = "test-setup-token-0123456789"

// clock 是測試用的時間，可以往前撥。
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.t }
func (c *clock) Add(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

type env struct {
	t     *testing.T
	srv   *httptest.Server
	svc   *service.Service
	clock *clock
}

func newEnv(t *testing.T) *env {
	t.Helper()
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	clk := &clock{t: time.Date(2026, 9, 14, 1, 0, 0, 0, time.UTC)}
	svc := service.New(store.New(db), service.Config{SetupToken: setupToken})
	svc.Now = clk.Now
	recs, err := fixture.Records()
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.SeedTerm(ctx, fixture.Term, recs, true); err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(validating(t, httpapi.New(svc, httpapi.Options{Insecure: true})))
	t.Cleanup(srv.Close)
	return &env{t: t, srv: srv, svc: svc, clock: clk}
}

// client 模擬一個瀏覽器：有自己的 Cookie，會改資料的請求帶 X-Dbg-Csrf。
type client struct {
	e    *env
	http *http.Client
}

func (e *env) client() *client {
	jar, _ := cookiejar.New(nil)
	return &client{e: e, http: &http.Client{Jar: jar}}
}

type reply struct {
	status int
	header http.Header
	body   []byte
}

func (r reply) decode(t *testing.T, v any) {
	t.Helper()
	if err := json.Unmarshal(r.body, v); err != nil {
		t.Fatalf("回應不是 JSON：%v\n%s", err, r.body)
	}
}

func (r reply) errorCode(t *testing.T) string {
	t.Helper()
	var e struct {
		Error struct {
			Code    string            `json:"code"`
			Message string            `json:"message"`
			Fields  map[string]string `json:"fields"`
		} `json:"error"`
	}
	r.decode(t, &e)
	if e.Error.Message == "" {
		t.Fatalf("錯誤回應沒有說明：%s", r.body)
	}
	return e.Error.Code
}

func (c *client) send(method, path string, body any, header map[string]string) reply {
	c.e.t.Helper()
	var rd io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			c.e.t.Fatal(err)
		}
		rd = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, c.e.srv.URL+path, rd)
	if err != nil {
		c.e.t.Fatal(err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if method != http.MethodGet {
		req.Header.Set("X-Dbg-Csrf", "1")
	}
	for k, v := range header {
		if v == "" {
			req.Header.Del(k)
		} else {
			req.Header.Set(k, v)
		}
	}
	res, err := c.http.Do(req)
	if err != nil {
		c.e.t.Fatal(err)
	}
	defer res.Body.Close()
	b, _ := io.ReadAll(res.Body)
	return reply{status: res.StatusCode, header: res.Header, body: b}
}

func (c *client) do(method, path string, body any) reply {
	c.e.t.Helper()
	return c.send(method, path, body, nil)
}

// expect 檢查狀態碼，並把回應解到 out。
func (c *client) expect(status int, method, path string, body, out any) reply {
	c.e.t.Helper()
	r := c.do(method, path, body)
	if r.status != status {
		c.e.t.Fatalf("%s %s：狀態 %d，預期 %d\n%s", method, path, r.status, status, r.body)
	}
	if out != nil {
		r.decode(c.e.t, out)
	}
	return r
}

func TestCatalogOperations(t *testing.T) {
	e := newEnv(t)
	c := e.client()

	var meta service.Meta
	r := c.expect(200, "GET", "/api/v1/meta", nil, &meta)
	if meta.DefaultTerm != "1151" || len(meta.Terms) != 1 || !strings.HasPrefix(meta.Terms[0].ETag, `"1151-1-`) {
		t.Fatalf("meta = %+v", meta.Terms)
	}
	if len(meta.Periods) != 14 || meta.CreditCap != 25 || len(meta.Categories) == 0 {
		t.Fatalf("代碼表不完整：%+v", meta)
	}
	if r.header.Get("Cache-Control") != "no-cache" || r.header.Get("ETag") == "" {
		t.Fatalf("meta 的快取標頭：%v", r.header)
	}
	if again := c.send("GET", "/api/v1/meta", nil, map[string]string{"If-None-Match": r.header.Get("ETag")}); again.status != 304 {
		t.Fatalf("內容沒變應回 304，得到 %d", again.status)
	}

	// 查課：關鍵字
	var res struct {
		Total int `json:"total"`
		Items []struct {
			Course        catalog.Course `json:"course"`
			InPlan        bool           `json:"inPlan"`
			ConflictsWith []string       `json:"conflictsWith"`
		} `json:"items"`
		ETag string `json:"etag"`
	}
	r = c.expect(200, "POST", "/api/v1/terms/current/search", map[string]any{"criteria": map[string]any{"q": "解剖"}}, &res)
	if res.Total != 19 || res.ETag != meta.Terms[0].ETag || r.header.Get("Cache-Control") != "no-store" {
		t.Fatalf("查「解剖」：total=%d etag=%s cache=%s", res.Total, res.ETag, r.header.Get("Cache-Control"))
	}

	// 帶課表與學生資料：伺服器只計算，不保存
	cat, _ := fixture.Catalog()
	plan := fixture.DemoPlan(cat)
	student := fixture.Student(cat)
	c.expect(200, "POST", "/api/v1/terms/1151/search", map[string]any{
		"criteria": map[string]any{"types": []string{"專業必修"}, "dept": fixture.NursingDept, "grades": []int{2}, "limit": 50},
		"context":  map[string]any{"plan": plan, "student": student},
	}, &res)
	inPlan, conflicted := 0, 0
	for _, it := range res.Items {
		if it.InPlan {
			inPlan++
		}
		if len(it.ConflictsWith) > 0 {
			conflicted++
		}
	}
	if inPlan == 0 || conflicted == 0 {
		t.Fatalf("查詢結果應標出已在課表與衝堂的課：inPlan=%d conflicted=%d", inPlan, conflicted)
	}

	// 一門課的詳細資料
	var detail service.CourseDetail
	r = c.expect(200, "GET", "/api/v1/terms/1151/courses/"+plan[3], nil, &detail)
	if detail.Course.Name != "身體評估與實作" || len(detail.Alternatives) != 5 || detail.Course.Abstract == "" {
		t.Fatalf("課程詳細資料：%s 其他班 %d", detail.Course.Name, len(detail.Alternatives))
	}
	if !strings.Contains(r.header.Get("Cache-Control"), "max-age=60") {
		t.Fatalf("課程詳細資料的快取標頭：%s", r.header.Get("Cache-Control"))
	}
	if code := c.expect(404, "GET", "/api/v1/terms/1151/courses/NOPE00000000000", nil, nil).errorCode(t); code != "not_found" {
		t.Fatalf("找不到的課：%s", code)
	}
	if code := c.expect(404, "GET", "/api/v1/terms/1149/courses/"+plan[0], nil, nil).errorCode(t); code != "not_found" {
		t.Fatalf("沒有資料的學期：%s", code)
	}

	// 一次查多門課（收藏、課表）
	var look service.LookupResult
	c.expect(200, "POST", "/api/v1/terms/current/courses/lookup", map[string]any{"ids": append([]string{"NOPE"}, plan...), "plan": plan}, &look)
	if len(look.Items) != 5 || len(look.Missing) != 1 || look.Missing[0] != "NOPE" {
		t.Fatalf("lookup：%d 門、缺 %v", len(look.Items), look.Missing)
	}

	// 開課單位（使用者選自己的系級）
	var units struct {
		Items []service.Unit `json:"items"`
	}
	c.expect(200, "GET", "/api/v1/terms/current/units", nil, &units)
	nursing := false
	for _, u := range units.Items {
		if u.Code == fixture.NursingDept && u.Name == "護理系 四技" {
			nursing = true
		}
	}
	if !nursing || len(units.Items) < 20 {
		t.Fatalf("開課單位：%d 個，有護理系四技 %v", len(units.Items), nursing)
	}

	// 課表評估：衝堂、學分、門檻
	var ev service.PlanEvaluation
	c.expect(200, "POST", "/api/v1/terms/current/plan/evaluate", map[string]any{"plan": plan, "student": student}, &ev)
	if ev.Count != 5 || ev.Credits != 13 || len(ev.ConflictSlots) != 4 || len(ev.Progress) == 0 || len(ev.Week) != 5 {
		t.Fatalf("課表評估：%+v 門檻 %d 項、%d 天", ev.Summary, len(ev.Progress), len(ev.Week))
	}

	// 空堂候選與換班
	var cand struct {
		Items []struct {
			Course        catalog.Course `json:"course"`
			ConflictsWith []string       `json:"conflictsWith"`
		} `json:"items"`
	}
	c.expect(200, "POST", "/api/v1/terms/current/plan/candidates", map[string]any{"plan": plan, "student": student, "slot": "4-6"}, &cand)
	if len(cand.Items) == 0 {
		t.Fatal("週四第 6 節應有候選課")
	}
	c.expect(200, "POST", "/api/v1/terms/current/plan/candidates", map[string]any{"plan": plan, "swap": plan[3]}, &cand)
	if len(cand.Items) == 0 || len(cand.Items[0].ConflictsWith) != 0 {
		t.Fatalf("換班第一個候選應該不衝堂：%+v", cand.Items)
	}
}

func TestProtocolErrors(t *testing.T) {
	e := newEnv(t)
	c := e.client()
	search := map[string]any{"criteria": map[string]any{"q": "解剖"}}

	// 沒有 X-Dbg-Csrf 的寫入請求（例如其他網站的表單）一律拒絕
	if r := c.send("POST", "/api/v1/terms/current/search", search, map[string]string{"X-Dbg-Csrf": ""}); r.status != 403 {
		t.Fatalf("沒有 CSRF 標頭：%d", r.status)
	}
	if r := c.send("POST", "/api/v1/terms/current/search", search, map[string]string{"Sec-Fetch-Site": "cross-site"}); r.status != 403 {
		t.Fatalf("跨站請求：%d", r.status)
	}
	if r := c.send("POST", "/api/v1/terms/current/search", search, map[string]string{"Origin": "https://evil.example"}); r.status != 403 {
		t.Fatalf("其他來源：%d", r.status)
	}
	if r := c.send("POST", "/api/v1/terms/current/search", search, map[string]string{"Origin": e.srv.URL}); r.status != 200 {
		t.Fatalf("同一來源應該可以：%d %s", r.status, r.body)
	}

	// 格式錯誤
	if r := c.send("POST", "/api/v1/terms/current/search", search, map[string]string{"Content-Type": "text/plain"}); r.status != 415 {
		t.Fatalf("不是 JSON：%d", r.status)
	}
	r := c.do("POST", "/api/v1/terms/current/search", map[string]any{"criteria": map[string]any{"query": "解剖"}})
	if r.status != 400 || !strings.Contains(string(r.body), "query") {
		t.Fatalf("不認識的欄位：%d %s", r.status, r.body)
	}
	r = c.do("POST", "/api/v1/terms/current/search", map[string]any{"criteria": map[string]any{"limit": "很多"}})
	if r.status != 400 || r.errorCode(t) != "invalid" {
		t.Fatalf("型別錯誤：%d %s", r.status, r.body)
	}
	r = c.do("POST", "/api/v1/terms/current/search", map[string]any{"criteria": map[string]any{"grades": []int{9}}})
	if r.status != 400 {
		t.Fatalf("年級超出範圍：%d %s", r.status, r.body)
	}
	big := map[string]any{"plan": []string{strings.Repeat("x", 300<<10)}}
	if r := c.do("POST", "/api/v1/terms/current/plan/evaluate", big); r.status != 413 {
		t.Fatalf("太大的請求：%d", r.status)
	}

	// 不存在的操作與錯的方法
	if r := c.do("GET", "/api/v1/nothing", nil); r.status != 404 || r.errorCode(t) != "not_found" {
		t.Fatalf("不存在的操作：%d %s", r.status, r.body)
	}
	r = c.do("DELETE", "/api/v1/meta", nil)
	if r.status != 405 || r.header.Get("Allow") != "GET" {
		t.Fatalf("錯的方法：%d Allow=%q", r.status, r.header.Get("Allow"))
	}
	if r := c.do("GET", "/api/v1/announcements/abc", nil); r.status != 400 {
		t.Fatalf("網址裡的編號不正確：%d", r.status)
	}

	// 安全標頭
	r = c.do("GET", "/api/v1/meta", nil)
	for _, h := range []string{"X-Content-Type-Options", "Content-Security-Policy", "X-Frame-Options", "Referrer-Policy"} {
		if r.header.Get(h) == "" {
			t.Errorf("缺少 %s", h)
		}
	}
}

// 帳號、登入與公告河道的完整流程。
func TestAccountsAndFeed(t *testing.T) {
	e := newEnv(t)
	admin := e.client()

	// 第一次設定：權杖錯誤、正確、重複
	setup := map[string]any{"token": "wrong", "username": "chief", "displayName": "系統管理者", "password": "Yggdrasil2026x"}
	if code := admin.expect(403, "POST", "/api/v1/setup", setup, nil).errorCode(t); code != "forbidden" {
		t.Fatal(code)
	}
	setup["token"] = setupToken
	admin.expect(201, "POST", "/api/v1/setup", setup, nil)
	admin.expect(409, "POST", "/api/v1/setup", setup, nil)

	// 還沒登入
	admin.expect(401, "GET", "/api/v1/auth/me", nil, nil)
	admin.expect(401, "GET", "/api/v1/console/accounts", nil, nil)

	var login struct {
		Account struct {
			Role               string `json:"role"`
			MustChangePassword bool   `json:"mustChangePassword"`
			PasswordHash       string `json:"passwordHash"`
		} `json:"account"`
		ExpiresAt time.Time `json:"expiresAt"`
	}
	r := admin.expect(200, "POST", "/api/v1/auth/login", map[string]any{"username": " CHIEF ", "password": "Yggdrasil2026x"}, &login)
	if login.Account.Role != "yggdrasil" || login.Account.PasswordHash != "" || strings.Contains(string(r.body), "pbkdf2") {
		t.Fatalf("登入回應：%s", r.body)
	}
	setCookie := r.header.Get("Set-Cookie")
	if !strings.Contains(setCookie, "HttpOnly") || !strings.Contains(setCookie, "SameSite=Strict") || strings.Contains(string(r.body), "token") {
		t.Fatalf("登入 Cookie：%s", setCookie)
	}
	admin.expect(200, "GET", "/api/v1/auth/me", nil, nil)

	// 建立兩個 poster 帳號
	var created service.NewAccount
	admin.expect(201, "POST", "/api/v1/console/accounts", map[string]any{"username": "academic", "displayName": "教務處", "role": "poster", "dept": ""}, &created)
	if created.TempPassword == "" || !created.Account.MustChangePassword {
		t.Fatalf("新帳號：%+v", created)
	}
	tempPassword := created.TempPassword
	var other service.NewAccount
	admin.expect(201, "POST", "/api/v1/console/accounts", map[string]any{"username": "nursing", "displayName": "護理系", "role": "poster", "dept": "11"}, &other)
	admin.expect(409, "POST", "/api/v1/console/accounts", map[string]any{"username": "academic", "displayName": "重複", "role": "poster"}, nil)
	admin.expect(400, "POST", "/api/v1/console/accounts", map[string]any{"username": "x", "displayName": "", "role": "boss"}, nil)

	// poster 第一次登入要先改密碼
	poster := e.client()
	poster.expect(200, "POST", "/api/v1/auth/login", map[string]any{"username": "academic", "password": tempPassword}, &login)
	if !login.Account.MustChangePassword {
		t.Fatal("臨時密碼登入後應要求修改密碼")
	}
	draft := map[string]any{"title": "115-1 加退選時間", "body": "9 月 15 日起開放加退選。", "category": "課務", "priority": 1,
		"audience": map[string]any{"roles": []string{"student"}}, "deadlineAt": e.clock.Now().Add(3 * 24 * time.Hour), "publish": true}
	if code := poster.expect(403, "POST", "/api/v1/console/announcements", draft, nil).errorCode(t); code != "forbidden" {
		t.Fatal(code)
	}
	poster.expect(400, "POST", "/api/v1/auth/password", map[string]any{"current": "wrong-password1", "next": "Registrar2026ok"}, nil)
	poster.expect(400, "POST", "/api/v1/auth/password", map[string]any{"current": tempPassword, "next": "short1"}, nil)
	poster.expect(200, "POST", "/api/v1/auth/password", map[string]any{"current": tempPassword, "next": "Registrar2026ok"}, nil)

	// 發布公告
	var ann struct {
		ID     int64  `json:"id"`
		Rev    int    `json:"rev"`
		Status string `json:"status"`
	}
	poster.expect(201, "POST", "/api/v1/console/announcements", draft, &ann)
	if ann.Status != "published" {
		t.Fatalf("公告狀態：%s", ann.Status)
	}
	bad := map[string]any{"title": "", "body": "x", "category": "八卦", "link": "http://not-https.example"}
	r = poster.expect(400, "POST", "/api/v1/console/announcements", bad, nil)
	var fe struct {
		Error struct {
			Fields map[string]string `json:"fields"`
		} `json:"error"`
	}
	r.decode(t, &fe)
	if fe.Error.Fields["title"] == "" || fe.Error.Fields["category"] == "" || fe.Error.Fields["link"] == "" {
		t.Fatalf("欄位錯誤：%v", fe.Error.Fields)
	}
	var second struct {
		ID  int64 `json:"id"`
		Rev int   `json:"rev"`
	}
	poster.expect(201, "POST", "/api/v1/console/announcements", map[string]any{"title": "期中考週圖書館延長開放", "body": "考試週延長到 23 點。", "category": "生活", "publish": true}, &second)

	// 修改自己的公告：帶讀到的版本；舊版本回 409
	var edited struct {
		ID    int64  `json:"id"`
		Rev   int    `json:"rev"`
		Title string `json:"title"`
	}
	secondPath := fmt.Sprintf("/api/v1/console/announcements/%d", second.ID)
	poster.expect(200, "PUT", secondPath, map[string]any{"rev": second.Rev, "title": "期中考週圖書館延長開放到 23 點", "body": "考試週延長到 23 點。", "category": "生活"}, &edited)
	if edited.Rev != second.Rev+1 || edited.Title != "期中考週圖書館延長開放到 23 點" {
		t.Fatalf("修改後的公告：%+v", edited)
	}
	poster.expect(409, "PUT", secondPath, map[string]any{"rev": second.Rev, "title": "又改", "body": "x", "category": "生活"}, nil)
	second.Rev = edited.Rev

	// 草稿可以刪；刪掉後就找不到
	var scrap struct {
		ID     int64  `json:"id"`
		Rev    int    `json:"rev"`
		Status string `json:"status"`
	}
	poster.expect(201, "POST", "/api/v1/console/announcements", map[string]any{"title": "寫錯的草稿", "body": "x", "category": "活動"}, &scrap)
	if scrap.Status != "draft" {
		t.Fatalf("沒有 publish 應為草稿：%s", scrap.Status)
	}

	// 管理頁照後端給的「能做的事」顯示按鈕：自己的草稿能發布、收回、刪除；已發布的能收回或改回草稿，不能刪、不能置頂
	var mine service.AnnouncementList
	poster.expect(200, "GET", "/api/v1/console/announcements?limit=10", nil, &mine)
	byID := map[int64]service.ConsoleAnnouncement{}
	for _, x := range mine.Items {
		byID[x.ID] = x
	}
	if d := byID[scrap.ID]; fmt.Sprint(d.Next) != "[published archived]" || !d.CanEdit || !d.CanDelete || d.CanPin {
		t.Fatalf("草稿能做的事：%+v", d)
	}
	if pub := byID[ann.ID]; fmt.Sprint(pub.Next) != "[draft archived]" || !pub.CanEdit || pub.CanDelete || pub.CanPin {
		t.Fatalf("已發布能做的事：%+v", pub)
	}
	var modView service.AnnouncementList
	admin.expect(200, "GET", "/api/v1/console/announcements?status=published", nil, &modView)
	for _, x := range modView.Items {
		if x.ID == ann.ID && (fmt.Sprint(x.Next) != "[draft archived hidden]" || x.CanEdit || x.CanDelete || !x.CanPin) {
			t.Fatalf("yggdrasil 看別人的公告能做的事：%+v", x)
		}
	}
	scrapPath := fmt.Sprintf("/api/v1/console/announcements/%d", scrap.ID)
	poster.expect(409, "DELETE", fmt.Sprintf("%s?rev=%d", scrapPath, scrap.Rev+1), nil, nil)
	poster.expect(204, "DELETE", fmt.Sprintf("%s?rev=%d", scrapPath, scrap.Rev), nil, nil)
	poster.expect(404, "DELETE", fmt.Sprintf("%s?rev=%d", scrapPath, scrap.Rev), nil, nil)

	// 另一個 poster 改不到別人的公告
	nurse := e.client()
	nurse.expect(200, "POST", "/api/v1/auth/login", map[string]any{"username": "nursing", "password": other.TempPassword}, nil)
	nurse.expect(200, "POST", "/api/v1/auth/password", map[string]any{"current": other.TempPassword, "next": "Wards2026okay"}, nil)
	nurse.expect(403, "PUT", fmt.Sprintf("/api/v1/console/announcements/%d", ann.ID), map[string]any{"rev": ann.Rev, "title": "改掉", "body": "x", "category": "課務"}, nil)
	var nurseList service.AnnouncementList
	nurse.expect(200, "GET", "/api/v1/console/announcements", nil, &nurseList)
	if nurseList.Total != 0 {
		t.Fatalf("護理系應該只看到自己的公告：%d", nurseList.Total)
	}

	// 學生看河道：不用登入，帶自己的系級與已讀（不會存在伺服器）
	student := e.client()
	var feed service.FeedPage
	reader := map[string]any{"dept": "11140", "grade": 2, "role": "student"}
	student.expect(200, "POST", "/api/v1/feed", map[string]any{"reader": reader}, &feed)
	if len(feed.Items) != 2 || feed.Items[0].ID != ann.ID || feed.Unread != 2 {
		t.Fatalf("河道：%d 則、第一則 %d、未讀 %d", len(feed.Items), feed.Items[0].ID, feed.Unread)
	}
	if !strings.Contains(strings.Join(feed.Items[0].Reasons, "、"), "3 天後截止") {
		t.Fatalf("排序理由：%v", feed.Items[0].Reasons)
	}
	reader["read"] = []int64{ann.ID}
	student.expect(200, "POST", "/api/v1/feed", map[string]any{"reader": reader}, &feed)
	if feed.Unread != 1 || feed.Items[0].ID != second.ID {
		t.Fatalf("讀過的公告應往後排：第一則 %d、未讀 %d", feed.Items[0].ID, feed.Unread)
	}
	// 教職員看不到只給學生的公告
	student.expect(200, "POST", "/api/v1/feed", map[string]any{"reader": map[string]any{"role": "staff"}}, &feed)
	if len(feed.Items) != 1 {
		t.Fatalf("教職員河道：%d 則", len(feed.Items))
	}
	student.expect(200, "GET", fmt.Sprintf("/api/v1/announcements/%d", ann.ID), nil, nil)
	var posters struct {
		Items []store.Poster `json:"items"`
	}
	student.expect(200, "GET", "/api/v1/posters", nil, &posters)
	if len(posters.Items) != 1 || posters.Items[0].Name != "教務處" {
		t.Fatalf("發布單位：%+v", posters.Items)
	}
	// 學生（沒有伺服器帳號）進不了管理頁
	student.expect(401, "GET", "/api/v1/console/announcements", nil, nil)

	// yggdrasil 下架公告：要寫原因；下架後河道與公開網址都看不到
	path := fmt.Sprintf("/api/v1/console/announcements/%d/status", ann.ID)
	admin.expect(400, "POST", path, map[string]any{"rev": ann.Rev, "status": "hidden"}, nil)
	admin.expect(409, "POST", path, map[string]any{"rev": ann.Rev + 5, "status": "hidden", "reason": "內容有誤"}, nil)
	admin.expect(200, "POST", path, map[string]any{"rev": ann.Rev, "status": "hidden", "reason": "內容有誤"}, &ann)
	student.expect(200, "POST", "/api/v1/feed", map[string]any{"reader": map[string]any{"dept": "11140", "grade": 2, "role": "student"}}, &feed)
	if len(feed.Items) != 1 {
		t.Fatalf("下架後河道：%d 則", len(feed.Items))
	}
	student.expect(404, "GET", fmt.Sprintf("/api/v1/announcements/%d", ann.ID), nil, nil)
	// poster 不能自己重新上架被下架的公告
	poster.expect(409, "POST", path, map[string]any{"rev": ann.Rev, "status": "published"}, nil)

	// 草稿才能刪
	poster.expect(409, "DELETE", fmt.Sprintf("/api/v1/console/announcements/%d?rev=%d", second.ID, second.Rev), nil, nil)

	// 異動紀錄
	var logs struct {
		Items []store.LogEntry `json:"items"`
	}
	admin.expect(200, "GET", "/api/v1/console/audit-log?limit=100", nil, &logs)
	actions := map[string]bool{}
	for _, l := range logs.Items {
		actions[l.Action] = true
	}
	for _, want := range []string{"system.setup", "auth.login", "account.create", "account.password_changed", "announcement.create", "announcement.status"} {
		if !actions[want] {
			t.Errorf("異動紀錄缺少 %s（有 %v）", want, actions)
		}
	}
	poster.expect(403, "GET", "/api/v1/console/audit-log", nil, nil)
	poster.expect(403, "GET", "/api/v1/console/accounts", nil, nil)
	var accounts struct {
		Items []struct {
			Username     string `json:"username"`
			Role         string `json:"role"`
			PasswordHash string `json:"passwordHash"`
		} `json:"items"`
	}
	r = admin.expect(200, "GET", "/api/v1/console/accounts", nil, &accounts)
	if len(accounts.Items) != 3 || strings.Contains(string(r.body), "pbkdf2") {
		t.Fatalf("帳號清單：%s", r.body)
	}

	// 停用帳號：要寫原因，停用後那個帳號立刻登出
	acc := fmt.Sprintf("/api/v1/console/accounts/%d", other.Account.ID)
	admin.expect(400, "PATCH", acc, map[string]any{"status": "disabled"}, nil)
	admin.expect(200, "PATCH", acc, map[string]any{"status": "disabled", "reason": "單位改組"}, nil)
	nurse.expect(401, "GET", "/api/v1/auth/me", nil, nil)

	// 重設密碼：拿到新的臨時密碼
	var reset service.NewAccount
	admin.expect(200, "POST", fmt.Sprintf("/api/v1/console/accounts/%d/reset-password", created.Account.ID), nil, &reset)
	if reset.TempPassword == "" || reset.TempPassword == tempPassword {
		t.Fatal("重設密碼應產生新的臨時密碼")
	}

	// 登出
	admin.expect(204, "POST", "/api/v1/auth/logout", nil, nil)
	admin.expect(401, "GET", "/api/v1/auth/me", nil, nil)
}

func TestLoginLockoutAndSessionTimeout(t *testing.T) {
	e := newEnv(t)
	c := e.client()
	c.expect(201, "POST", "/api/v1/setup", map[string]any{"token": setupToken, "username": "chief", "displayName": "管理者", "password": "Yggdrasil2026x"}, nil)

	// 不存在的帳號和錯的密碼，回應一樣
	a := c.expect(401, "POST", "/api/v1/auth/login", map[string]any{"username": "nobody", "password": "whatever123"}, nil)
	b := c.expect(401, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "whatever123"}, nil)
	if string(a.body) != string(b.body) {
		t.Fatalf("帳號不存在與密碼錯誤的回應不同：%s / %s", a.body, b.body)
	}
	for i := 2; i < 5; i++ {
		c.expect(401, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "whatever123"}, nil)
	}
	// 第 5 次錯誤就鎖定，之後正確密碼也進不去
	c.expect(423, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "whatever123"}, nil)
	if code := c.expect(423, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "Yggdrasil2026x"}, nil).errorCode(t); code != "locked" {
		t.Fatal(code)
	}
	e.clock.Add(16 * time.Minute)
	c.expect(200, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "Yggdrasil2026x"}, nil)

	// 有動作就延長；閒置 30 分鐘自動登出，Cookie 一併清掉
	e.clock.Add(20 * time.Minute)
	c.expect(200, "GET", "/api/v1/auth/me", nil, nil)
	e.clock.Add(20 * time.Minute)
	c.expect(200, "GET", "/api/v1/auth/me", nil, nil)
	e.clock.Add(31 * time.Minute)
	r := c.expect(401, "GET", "/api/v1/auth/me", nil, nil)
	if !strings.Contains(r.header.Get("Set-Cookie"), "Max-Age=0") {
		t.Fatalf("登入失效時應清掉 Cookie：%q", r.header.Get("Set-Cookie"))
	}
}

// 課程資料維護：匯入、確認、回復、逐筆修改與下架。
func TestCourseDataMaintenance(t *testing.T) {
	e := newEnv(t)
	admin := e.client()
	admin.expect(201, "POST", "/api/v1/setup", map[string]any{"token": setupToken, "username": "chief", "displayName": "管理者", "password": "Yggdrasil2026x"}, nil)
	admin.expect(200, "POST", "/api/v1/auth/login", map[string]any{"username": "chief", "password": "Yggdrasil2026x"}, nil)
	anon := e.client()

	recs, _ := fixture.Records()
	cat, _ := fixture.Catalog()
	plan := fixture.DemoPlan(cat)

	// 新的匯入檔：拿掉一門、改一門的教師、加一門
	var rows []any
	removed := recs[0].ID
	for _, r := range recs[1:] {
		if r.ID == plan[0] {
			r.Teacher = "新老師"
		}
		rows = append(rows, r.Row())
	}
	extra := recs[1]
	extra.ID = "99999000000000"
	extra.Name = "新開的課"
	rows = append(rows, extra.Row(), []any{"BROKEN"})
	body, _ := json.Marshal(rows)

	var preview service.ImportPreview
	admin.expect(201, "POST", "/api/v1/console/terms/1151/imports", map[string]any{"filename": "1151.json", "body": string(body)}, &preview)
	if preview.Counts.Added != 1 || preview.Counts.Changed != 1 || preview.Counts.Removed != 1 || preview.Counts.Errors != 1 {
		t.Fatalf("匯入預覽：%+v", preview.Counts)
	}
	// 還沒確認之前，學生看到的還是舊資料
	var detail service.CourseDetail
	anon.expect(200, "GET", "/api/v1/terms/1151/courses/"+plan[0], nil, &detail)
	if detail.Course.Teacher == "新老師" {
		t.Fatal("確認前不應生效")
	}
	commit := fmt.Sprintf("/api/v1/console/imports/%d/commit", preview.VersionID)
	admin.expect(409, "POST", commit, map[string]any{}, nil) // 有錯誤列要明確略過
	var before service.Meta
	anon.expect(200, "GET", "/api/v1/meta", nil, &before)
	var info service.TermInfo
	admin.expect(200, "POST", commit, map[string]any{"skipErrors": true}, &info)
	if info.ETag == before.Terms[0].ETag {
		t.Fatalf("匯入後版本應改變：%s", info.ETag)
	}
	anon.expect(200, "GET", "/api/v1/terms/1151/courses/"+plan[0], nil, &detail)
	if detail.Course.Teacher != "新老師" {
		t.Fatalf("匯入後教師：%s", detail.Course.Teacher)
	}
	// 檔案裡沒有的課變成已下架：一般查詢看不到，課表查得到並標示下架
	var look service.LookupResult
	anon.expect(200, "POST", "/api/v1/terms/1151/courses/lookup", map[string]any{"ids": []string{removed}}, &look)
	if len(look.Items) != 1 || !look.Items[0].Course.Withdrawn {
		t.Fatalf("下架的課：%+v", look.Items)
	}
	var meta service.Meta
	anon.expect(200, "GET", "/api/v1/meta", nil, &meta)
	if meta.Terms[0].ETag != info.ETag {
		t.Fatalf("meta 的版本：%s，預期 %s", meta.Terms[0].ETag, info.ETag)
	}
	admin.expect(409, "POST", commit, map[string]any{"skipErrors": true}, nil) // 不能確認兩次

	// 回復上一版
	admin.expect(200, "POST", "/api/v1/console/terms/1151/rollback", nil, &info)
	anon.expect(200, "GET", "/api/v1/terms/1151/courses/"+plan[0], nil, &detail)
	if detail.Course.Teacher == "新老師" {
		t.Fatal("回復後應是舊資料")
	}
	admin.expect(409, "POST", "/api/v1/console/terms/1151/rollback", nil, nil) // 只能回復一次
	var versions service.TermVersions
	admin.expect(200, "GET", "/api/v1/console/terms/1151/versions", nil, &versions)
	if len(versions.Versions) != 2 {
		t.Fatalf("版本數：%d", len(versions.Versions))
	}

	// 放棄暫存的匯入
	admin.expect(201, "POST", "/api/v1/console/terms/1151/imports", map[string]any{"filename": "again.json", "body": string(body)}, &preview)
	admin.expect(204, "DELETE", fmt.Sprintf("/api/v1/console/imports/%d", preview.VersionID), nil, nil)

	// 逐筆修改：要帶讀到的版本，別人先改過就回 409
	var course struct {
		Course catalog.Course `json:"course"`
	}
	admin.expect(200, "GET", "/api/v1/console/terms/1151/courses/"+plan[1], nil, &course)
	rec := course.Course.Record
	rec.Note = "改到 F906 上課"
	var saved service.CourseSaved
	admin.expect(200, "PUT", "/api/v1/console/terms/1151/courses/"+plan[1], map[string]any{"rev": course.Course.Rev, "record": rec}, &saved)
	if saved.Course.Note != "改到 F906 上課" || saved.Course.Rev != course.Course.Rev+1 {
		t.Fatalf("修改後：%+v", saved.Course)
	}
	admin.expect(409, "PUT", "/api/v1/console/terms/1151/courses/"+plan[1], map[string]any{"rev": course.Course.Rev, "record": rec}, nil)
	rec.Credits = 99
	admin.expect(400, "PUT", "/api/v1/console/terms/1151/courses/"+plan[1], map[string]any{"rev": saved.Course.Rev, "record": rec}, nil)

	// 新增一門課；重複的代碼不行
	newRec := recs[5]
	newRec.ID = "88888000000000"
	newRec.Name = "臨時加開"
	admin.expect(201, "POST", "/api/v1/console/terms/1151/courses", newRec, &saved)
	admin.expect(409, "POST", "/api/v1/console/terms/1151/courses", newRec, nil)

	// 下架：學生查不到，管理者查課時可以選擇看已下架
	admin.expect(200, "POST", "/api/v1/console/terms/1151/courses/88888000000000/withdrawn", map[string]any{"rev": saved.Course.Rev, "withdrawn": true}, nil)
	q := map[string]any{"criteria": map[string]any{"q": "臨時加開", "includeWithdrawn": true}}
	var res service.SearchResult
	anon.expect(200, "POST", "/api/v1/terms/1151/search", q, &res)
	if res.Total != 0 {
		t.Fatalf("學生不應查到已下架的課：%d", res.Total)
	}
	admin.expect(200, "POST", "/api/v1/terms/1151/search", q, &res)
	if res.Total != 1 {
		t.Fatalf("管理者應可查到已下架的課：%d", res.Total)
	}

	// 預設學期：沒有資料的學期不能設
	admin.expect(404, "POST", "/api/v1/console/terms/1152/default", nil, nil)
	admin.expect(200, "POST", "/api/v1/console/terms/1151/default", nil, &info)
	if !info.IsDefault {
		t.Fatal("應為預設學期")
	}

	// 學生不能碰課程資料
	anon.expect(401, "POST", "/api/v1/console/terms/1151/rollback", nil, nil)
}

// 正式環境的 Cookie 一定要 Secure、HttpOnly、SameSite=Strict，名稱用 __Host- 開頭。
func TestSecureCookie(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	svc := service.New(store.New(db), service.Config{SetupToken: setupToken})
	api := validating(t, httpapi.New(svc, httpapi.Options{}))
	call := func(method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, "https://tabler.example"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Dbg-Csrf", "1")
		req.Header.Set("Origin", "https://tabler.example")
		w := httptest.NewRecorder()
		api.ServeHTTP(w, req)
		return w
	}
	if w := call("POST", "/api/v1/setup", `{"token":"`+setupToken+`","username":"chief","displayName":"管理者","password":"Yggdrasil2026x"}`); w.Code != 201 {
		t.Fatalf("setup：%d %s", w.Code, w.Body)
	}
	w := call("POST", "/api/v1/auth/login", `{"username":"chief","password":"Yggdrasil2026x"}`)
	if w.Code != 200 {
		t.Fatalf("login：%d %s", w.Code, w.Body)
	}
	c := w.Result().Cookies()
	if len(c) != 1 || c[0].Name != "__Host-dbg_session" || !c[0].Secure || !c[0].HttpOnly || c[0].SameSite != http.SameSiteStrictMode || c[0].Path != "/" || c[0].Domain != "" {
		t.Fatalf("Cookie：%+v", c)
	}
	// 沒有課程資料時，查課回 503 並說明原因
	if w := call("POST", "/api/v1/terms/current/search", `{}`); w.Code != 503 {
		t.Fatalf("沒有資料：%d %s", w.Code, w.Body)
	}
}
