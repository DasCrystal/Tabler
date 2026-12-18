package httpapi

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/DasCrystal/Tabler/model/backend/announce"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/search"
	"github.com/DasCrystal/Tabler/model/backend/service"
)

// Route 是一個後端操作。Op 就是 controller/protocol/openapi.yaml 裡的 operationId，
// 契約測試會逐一比對這張表和定義檔，兩邊不一致就失敗。
type Route struct {
	Op     string
	Method string
	Path   string
	h      func(w http.ResponseWriter, r *http.Request) error
}

// Routes 列出所有後端操作。
func (a *API) Routes() []Route {
	return []Route{
		// 查課與公告：任何人都能用。使用者自己的課表與修課紀錄只放在請求裡，伺服器算完就丟。
		{"getMeta", "GET", "/api/v1/meta", a.getMeta},
		{"searchCourses", "POST", "/api/v1/terms/{term}/search", a.searchCourses},
		{"getCourse", "GET", "/api/v1/terms/{term}/courses/{id}", a.getCourse},
		{"lookupCourses", "POST", "/api/v1/terms/{term}/courses/lookup", a.lookupCourses},
		{"listUnits", "GET", "/api/v1/terms/{term}/units", a.listUnits},
		{"evaluatePlan", "POST", "/api/v1/terms/{term}/plan/evaluate", a.evaluatePlan},
		{"getCandidates", "POST", "/api/v1/terms/{term}/plan/candidates", a.getCandidates},
		{"getFeed", "POST", "/api/v1/feed", a.getFeed},
		{"getAnnouncement", "GET", "/api/v1/announcements/{id}", a.getAnnouncement},
		{"listPosters", "GET", "/api/v1/posters", a.listPosters},

		// 登入：只有 yggdrasil 與 poster 有伺服器帳號。
		{"login", "POST", "/api/v1/auth/login", a.login},
		{"logout", "POST", "/api/v1/auth/logout", a.logout},
		{"getMe", "GET", "/api/v1/auth/me", a.getMe},
		{"changePassword", "POST", "/api/v1/auth/password", a.changePassword},
		{"setup", "POST", "/api/v1/setup", a.setup},

		// 管理頁：公告
		{"listConsoleAnnouncements", "GET", "/api/v1/console/announcements", a.listConsoleAnnouncements},
		{"createAnnouncement", "POST", "/api/v1/console/announcements", a.createAnnouncement},
		{"updateAnnouncement", "PUT", "/api/v1/console/announcements/{id}", a.updateAnnouncement},
		{"deleteAnnouncement", "DELETE", "/api/v1/console/announcements/{id}", a.deleteAnnouncement},
		{"setAnnouncementStatus", "POST", "/api/v1/console/announcements/{id}/status", a.setAnnouncementStatus},

		// 管理頁：帳號與紀錄（yggdrasil）
		{"listAccounts", "GET", "/api/v1/console/accounts", a.listAccounts},
		{"createAccount", "POST", "/api/v1/console/accounts", a.createAccount},
		{"updateAccount", "PATCH", "/api/v1/console/accounts/{id}", a.updateAccount},
		{"resetPassword", "POST", "/api/v1/console/accounts/{id}/reset-password", a.resetPassword},
		{"getAuditLog", "GET", "/api/v1/console/audit-log", a.getAuditLog},

		// 管理頁：課程資料（yggdrasil）
		{"stageImport", "POST", "/api/v1/console/terms/{term}/imports", a.stageImport},
		{"commitImport", "POST", "/api/v1/console/imports/{id}/commit", a.commitImport},
		{"discardImport", "DELETE", "/api/v1/console/imports/{id}", a.discardImport},
		{"rollbackTerm", "POST", "/api/v1/console/terms/{term}/rollback", a.rollbackTerm},
		{"setDefaultTerm", "POST", "/api/v1/console/terms/{term}/default", a.setDefaultTerm},
		{"listVersions", "GET", "/api/v1/console/terms/{term}/versions", a.listVersions},
		{"getAdminCourse", "GET", "/api/v1/console/terms/{term}/courses/{id}", a.getAdminCourse},
		{"updateCourse", "PUT", "/api/v1/console/terms/{term}/courses/{id}", a.updateCourse},
		{"createCourse", "POST", "/api/v1/console/terms/{term}/courses", a.createCourse},
		{"setCourseWithdrawn", "POST", "/api/v1/console/terms/{term}/courses/{id}/withdrawn", a.setCourseWithdrawn},
	}
}

func (a *API) routes() {
	for _, rt := range a.Routes() {
		h := rt.h
		a.mux.HandleFunc(rt.Method+" "+rt.Path, func(w http.ResponseWriter, r *http.Request) {
			if err := h(w, r); err != nil {
				writeError(w, err)
			}
		})
	}
	a.mux.HandleFunc("/api/", a.unknown)
}

// unknown 不存在的操作回 404；路徑對、方法錯回 405，兩者都用 JSON 錯誤格式。
func (a *API) unknown(w http.ResponseWriter, r *http.Request) {
	var allow []string
	for _, m := range []string{"GET", "POST", "PUT", "PATCH", "DELETE"} {
		probe := r.Clone(r.Context())
		probe.Method = m
		if _, pattern := a.mux.Handler(probe); pattern != "/api/" && pattern != "" {
			allow = append(allow, m)
		}
	}
	if len(allow) > 0 {
		w.Header().Set("Allow", strings.Join(allow, ", "))
		writeError(w, &service.Error{Kind: "method", Message: "這個網址不接受 " + r.Method + " 請求"})
		return
	}
	writeError(w, &service.Error{Kind: service.NotFound, Message: "沒有這個操作，請確認網址"})
}

// ---- 登入 Cookie ----

func (a *API) setSession(w http.ResponseWriter, token string) {
	// 不設到期時間：關掉瀏覽器就失效；伺服器另外限制閒置 30 分鐘、最長 12 小時。
	http.SetCookie(w, &http.Cookie{Name: a.opt.CookieName, Value: token, Path: "/", HttpOnly: true,
		Secure: !a.opt.Insecure, SameSite: http.SameSiteStrictMode})
}

func (a *API) clearSession(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: a.opt.CookieName, Value: "", Path: "/", MaxAge: -1, HttpOnly: true,
		Secure: !a.opt.Insecure, SameSite: http.SameSiteStrictMode})
}

// principal 一定要登入的操作：沒有或失效的 Cookie 回 401。
func (a *API) principal(w http.ResponseWriter, r *http.Request) (*service.Principal, error) {
	c, err := r.Cookie(a.opt.CookieName)
	if err != nil || c.Value == "" {
		return nil, &service.Error{Kind: service.Unauthorized, Message: "請先登入"}
	}
	p, err := a.svc.Authenticate(r.Context(), c.Value)
	if err != nil {
		var e *service.Error
		if errors.As(err, &e) && e.Kind == service.Unauthorized {
			a.clearSession(w)
		}
		return nil, err
	}
	return p, nil
}

// maybePrincipal 不登入也能用的操作：有有效的 Cookie 才帶上登入者（例如管理者查課可以看已下架的課）。
func (a *API) maybePrincipal(r *http.Request) *service.Principal {
	c, err := r.Cookie(a.opt.CookieName)
	if err != nil || c.Value == "" {
		return nil
	}
	p, err := a.svc.Authenticate(r.Context(), c.Value)
	if err != nil {
		return nil
	}
	return p
}

// ---- 可快取的讀取 ----

// writeCached 回應公開資料：附 ETag，內容沒變時回 304。cacheControl 決定瀏覽器可以存多久。
func writeCached(w http.ResponseWriter, r *http.Request, v any, cacheControl string) error {
	body, err := json.Marshal(v)
	if err != nil {
		return err
	}
	sum := sha256.Sum256(body)
	etag := `"` + hex.EncodeToString(sum[:8]) + `"`
	h := w.Header()
	h.Set("ETag", etag)
	h.Set("Cache-Control", cacheControl)
	if match := r.Header.Get("If-None-Match"); match != "" && etagMatches(match, etag) {
		w.WriteHeader(http.StatusNotModified)
		return nil
	}
	h.Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(append(body, '\n'))
	return nil
}

func etagMatches(header, etag string) bool {
	for _, part := range strings.Split(header, ",") {
		part = strings.TrimPrefix(strings.TrimSpace(part), "W/")
		if part == etag || part == "*" {
			return true
		}
	}
	return false
}

// ---- 查課與公告 ----

func (a *API) getMeta(w http.ResponseWriter, r *http.Request) error {
	m, err := a.svc.Meta(r.Context())
	if err != nil {
		return err
	}
	return writeCached(w, r, m, "no-cache")
}

type searchRequest struct {
	Criteria search.Criteria `json:"criteria"`
	Context  search.Context  `json:"context"`
}

func (a *API) searchCourses(w http.ResponseWriter, r *http.Request) error {
	var in searchRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.Search(r.Context(), term(r), in.Criteria, in.Context, a.maybePrincipal(r))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) getCourse(w http.ResponseWriter, r *http.Request) error {
	d, err := a.svc.Course(r.Context(), term(r), r.PathValue("id"))
	if err != nil {
		return err
	}
	return writeCached(w, r, d, "public, max-age=60")
}

func (a *API) listUnits(w http.ResponseWriter, r *http.Request) error {
	u, err := a.svc.Units(r.Context(), term(r))
	if err != nil {
		return err
	}
	return writeCached(w, r, u, "public, max-age=300")
}

func (a *API) lookupCourses(w http.ResponseWriter, r *http.Request) error {
	var in service.LookupInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.Lookup(r.Context(), term(r), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) evaluatePlan(w http.ResponseWriter, r *http.Request) error {
	var in service.PlanInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.EvaluatePlan(r.Context(), term(r), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) getCandidates(w http.ResponseWriter, r *http.Request) error {
	var in service.CandidateInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.Candidates(r.Context(), term(r), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": res})
	return nil
}

func (a *API) getFeed(w http.ResponseWriter, r *http.Request) error {
	var in service.FeedInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.Feed(r.Context(), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) getAnnouncement(w http.ResponseWriter, r *http.Request) error {
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	x, err := a.svc.PublicAnnouncement(r.Context(), id)
	if err != nil {
		return err
	}
	return writeCached(w, r, x, "no-cache")
}

func (a *API) listPosters(w http.ResponseWriter, r *http.Request) error {
	ps, err := a.svc.Posters(r.Context())
	if err != nil {
		return err
	}
	return writeCached(w, r, map[string]any{"items": ps}, "no-cache")
}

// ---- 登入 ----

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (a *API) login(w http.ResponseWriter, r *http.Request) error {
	var in loginRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.Login(r.Context(), in.Username, in.Password)
	if err != nil {
		return err
	}
	a.setSession(w, res.Token)
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) logout(w http.ResponseWriter, r *http.Request) error {
	if err := a.svc.Logout(r.Context(), a.maybePrincipal(r)); err != nil {
		return err
	}
	a.clearSession(w)
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (a *API) getMe(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"account": p.Account})
	return nil
}

type passwordRequest struct {
	Current string `json:"current"`
	Next    string `json:"next"`
}

func (a *API) changePassword(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in passwordRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	if err := a.svc.ChangePassword(r.Context(), p, in.Current, in.Next); err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"account": p.Account})
	return nil
}

func (a *API) setup(w http.ResponseWriter, r *http.Request) error {
	var in service.SetupInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	acc, err := a.svc.Setup(r.Context(), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, map[string]any{"account": acc})
	return nil
}

// ---- 管理頁：公告 ----

func (a *API) listConsoleAnnouncements(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	q := r.URL.Query()
	res, err := a.svc.ListAnnouncements(r.Context(), p, int64(queryInt(r, "poster")), q.Get("status"), queryInt(r, "offset"), queryInt(r, "limit"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

type announcementRequest struct {
	announce.Input
	Rev     int  `json:"rev"`     // 修改時：讀到的版本
	Publish bool `json:"publish"` // 新增時：直接發布
}

func (a *API) createAnnouncement(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in announcementRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	x, err := a.svc.CreateAnnouncement(r.Context(), p, in.Input, in.Publish)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, x)
	return nil
}

func (a *API) updateAnnouncement(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	var in announcementRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	x, err := a.svc.UpdateAnnouncement(r.Context(), p, id, in.Rev, in.Input)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, x)
	return nil
}

func (a *API) deleteAnnouncement(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	if err := a.svc.DeleteAnnouncement(r.Context(), p, id, queryInt(r, "rev")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (a *API) setAnnouncementStatus(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	var in service.StatusInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	x, err := a.svc.SetAnnouncementStatus(r.Context(), p, id, in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, x)
	return nil
}

// ---- 管理頁：帳號與紀錄 ----

func (a *API) listAccounts(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	items, err := a.svc.ListAccounts(r.Context(), p)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
	return nil
}

func (a *API) createAccount(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in service.AccountInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.CreateAccount(r.Context(), p, in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, res)
	return nil
}

func (a *API) updateAccount(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	var in service.AccountInput
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	acc, err := a.svc.UpdateAccount(r.Context(), p, id, in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"account": acc})
	return nil
}

func (a *API) resetPassword(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	res, err := a.svc.ResetPassword(r.Context(), p, id)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) getAuditLog(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	items, err := a.svc.AuditLog(r.Context(), p, queryInt(r, "limit"), int64(queryInt(r, "before")))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
	return nil
}

// ---- 管理頁：課程資料 ----

func (a *API) stageImport(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in service.ImportInput
	if err := decode(w, r, &in, maxImport); err != nil {
		return err
	}
	res, err := a.svc.StageImport(r.Context(), p, r.PathValue("term"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, res)
	return nil
}

type commitRequest struct {
	SkipErrors bool `json:"skipErrors"`
}

func (a *API) commitImport(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	var in commitRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.CommitImport(r.Context(), p, id, in.SkipErrors)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) discardImport(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	id, err := pathInt(r, "id")
	if err != nil {
		return err
	}
	if err := a.svc.DiscardImport(r.Context(), p, id); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (a *API) rollbackTerm(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	res, err := a.svc.Rollback(r.Context(), p, r.PathValue("term"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) setDefaultTerm(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	res, err := a.svc.SetDefaultTerm(r.Context(), p, r.PathValue("term"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) listVersions(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	res, err := a.svc.Versions(r.Context(), p, r.PathValue("term"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) getAdminCourse(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	c, err := a.svc.AdminCourse(r.Context(), p, r.PathValue("term"), r.PathValue("id"))
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, map[string]any{"course": c})
	return nil
}

func (a *API) updateCourse(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in service.CourseEdit
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.UpdateCourse(r.Context(), p, r.PathValue("term"), r.PathValue("id"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}

func (a *API) createCourse(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in catalog.Record
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.CreateCourse(r.Context(), p, r.PathValue("term"), in)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusCreated, res)
	return nil
}

type withdrawnRequest struct {
	Rev       int  `json:"rev"`
	Withdrawn bool `json:"withdrawn"`
}

func (a *API) setCourseWithdrawn(w http.ResponseWriter, r *http.Request) error {
	p, err := a.principal(w, r)
	if err != nil {
		return err
	}
	var in withdrawnRequest
	if err := decode(w, r, &in, maxBody); err != nil {
		return err
	}
	res, err := a.svc.SetCourseWithdrawn(r.Context(), p, r.PathValue("term"), r.PathValue("id"), in.Rev, in.Withdrawn)
	if err != nil {
		return err
	}
	writeJSON(w, http.StatusOK, res)
	return nil
}
