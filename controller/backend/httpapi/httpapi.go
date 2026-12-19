// Package httpapi 是 Controller 在後端的那一半：把 HTTPS 請求轉成後端 Model（service）的操作，
// 再把結果與錯誤轉回 HTTP。路徑、請求與回應格式以 controller/protocol/openapi.yaml 為準。
//
// 這裡只做協定層的事：解析 JSON、讀登入 Cookie、防跨站請求、決定狀態碼與快取標頭。
// 權限與業務規則全部在後端 Model 檢查。
package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"mime"
	"net/http"
	"net/url"
	"runtime/debug"
	"strconv"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/service"
)

// Options 是 HTTP 層的設定。
type Options struct {
	// CookieName 登入 Cookie 的名稱。正式環境用 __Host- 開頭（瀏覽器會強制 Secure、Path=/、不能指定網域）。
	CookieName string
	// Insecure 本機 http 開發時不加 Secure 屬性。
	Insecure bool
	// Logger 每個請求記一行（方法、路徑、狀態、耗時）；不記錄請求內容，因為裡面可能有使用者的課表與修課紀錄。
	Logger *log.Logger
}

// API 是後端 HTTPS 介面。
type API struct {
	svc *service.Service
	opt Options
	mux *http.ServeMux
}

// 請求大小上限
const (
	maxBody   = 256 << 10 // 一般請求 256 KB
	maxImport = 16 << 20  // 匯入檔 16 MB（約 5,000 門課含摘要）
)

// New 建立後端 HTTPS 介面。
func New(svc *service.Service, opt Options) *API {
	if opt.CookieName == "" {
		// __Host- 開頭的 Cookie 一定要 Secure；本機 http 開發時改用一般名稱。
		opt.CookieName = "__Host-dbg_session"
		if opt.Insecure {
			opt.CookieName = "dbg_session"
		}
	}
	a := &API{svc: svc, opt: opt, mux: http.NewServeMux()}
	a.routes()
	return a
}

// ServeHTTP 處理 /api/ 底下的請求。
func (a *API) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
	h := rec.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "same-origin")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
	if !a.sameOrigin(r) {
		writeError(rec, &service.Error{Kind: service.Forbidden, Message: "不接受從其他網站送來的請求"})
	} else {
		a.serve(rec, r)
	}
	if a.opt.Logger != nil {
		a.opt.Logger.Printf("%s %s %d %dms", r.Method, r.URL.Path, rec.status, time.Since(start).Milliseconds())
	}
}

// serve 執行操作；程式錯誤（panic）只影響這個請求，回 500 並寫進記錄。
func (a *API) serve(w *statusRecorder, r *http.Request) {
	defer func() {
		if v := recover(); v != nil {
			log.Printf("處理 %s %q 時發生 panic：%v\n%s", r.Method, r.URL.Path, v, debug.Stack())
			if !w.wrote {
				writeError(w, fmt.Errorf("panic: %v", v))
			}
		}
	}()
	a.mux.ServeHTTP(w, r)
}

type statusRecorder struct {
	http.ResponseWriter
	status int
	wrote  bool
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status, s.wrote = code, true
	s.ResponseWriter.WriteHeader(code)
}

func (s *statusRecorder) Write(b []byte) (int, error) {
	s.wrote = true
	return s.ResponseWriter.Write(b)
}

// sameOrigin 防跨站請求偽造：會改資料的請求必須帶 X-Dbg-Csrf 標頭（其他網站的表單與一般連結帶不了），
// 瀏覽器標示為跨站的請求、或 Origin 和網站不同的請求一律拒絕。讀取的請求不受限制。
func (a *API) sameOrigin(r *http.Request) bool {
	if r.Method == http.MethodGet || r.Method == http.MethodHead || r.Method == http.MethodOptions {
		return true
	}
	if r.Header.Get("X-Dbg-Csrf") != "1" {
		return false
	}
	if site := r.Header.Get("Sec-Fetch-Site"); site == "cross-site" {
		return false
	}
	if origin := r.Header.Get("Origin"); origin != "" {
		u, err := url.Parse(origin)
		if err != nil || !strings.EqualFold(u.Host, r.Host) {
			return false
		}
	}
	return true
}

// errorBody 是錯誤回應：{"error": {"code": "...", "message": "...", "fields": {...}}}
type errorBody struct {
	Error *service.Error `json:"error"`
}

var statusOf = map[service.Kind]int{
	service.Invalid:      http.StatusBadRequest,
	service.Unauthorized: http.StatusUnauthorized,
	service.Forbidden:    http.StatusForbidden,
	service.NotFound:     http.StatusNotFound,
	service.Conflict:     http.StatusConflict,
	service.Locked:       http.StatusLocked,
	service.Unavailable:  http.StatusServiceUnavailable,
	"too_large":          http.StatusRequestEntityTooLarge,
	"unsupported":        http.StatusUnsupportedMediaType,
	"method":             http.StatusMethodNotAllowed,
}

func writeError(w http.ResponseWriter, err error) {
	var e *service.Error
	if !errors.As(err, &e) {
		// 非預期的錯誤：細節只寫進記錄，不回給使用者。
		log.Printf("內部錯誤：%v", err)
		e = &service.Error{Kind: "internal", Message: "伺服器發生錯誤，請稍後再試；一直發生的話請聯絡管理者"}
	}
	status, ok := statusOf[e.Kind]
	if !ok {
		status = http.StatusInternalServerError
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, status, errorBody{Error: e})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if w.Header().Get("Cache-Control") == "" {
		w.Header().Set("Cache-Control", "no-store")
	}
	w.WriteHeader(status)
	enc := json.NewEncoder(w)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v)
}

// decode 讀 JSON 請求：一定要是 application/json、不能有未知欄位、不能超過大小上限。
func decode(w http.ResponseWriter, r *http.Request, dst any, limit int64) error {
	mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mt != "application/json" {
		return &service.Error{Kind: "unsupported", Message: "請求內容要是 JSON"}
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			return &service.Error{Kind: "too_large", Message: fmt.Sprintf("請求太大（上限 %d KB）", limit>>10)}
		}
		return &service.Error{Kind: service.Invalid, Message: "請求格式不正確：" + jsonProblem(err)}
	}
	if _, err := dec.Token(); err != io.EOF {
		return &service.Error{Kind: service.Invalid, Message: "請求格式不正確：JSON 後面還有多餘的內容"}
	}
	return nil
}

func jsonProblem(err error) string {
	var typeErr *json.UnmarshalTypeError
	switch {
	case errors.As(err, &typeErr):
		return fmt.Sprintf("欄位 %s 的型別應為 %s", typeErr.Field, typeErr.Type)
	case strings.HasPrefix(err.Error(), "json: unknown field "):
		return "不認識的欄位 " + strings.TrimPrefix(err.Error(), "json: unknown field ")
	case errors.Is(err, io.EOF):
		return "沒有內容"
	}
	return "JSON 語法錯誤"
}

func pathInt(r *http.Request, name string) (int64, error) {
	n, err := strconv.ParseInt(r.PathValue(name), 10, 64)
	if err != nil || n <= 0 {
		return 0, &service.Error{Kind: service.Invalid, Message: "網址裡的編號不正確"}
	}
	return n, nil
}

func queryInt(r *http.Request, name string) int {
	n, _ := strconv.Atoi(r.URL.Query().Get(name))
	return n
}

// term 網址裡的學期；current 代表預設學期。
func term(r *http.Request) string {
	t := r.PathValue("term")
	if t == "current" {
		return ""
	}
	return t
}
