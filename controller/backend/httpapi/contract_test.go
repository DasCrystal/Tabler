package httpapi_test

import (
	"flag"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"sort"
	"sync"
	"testing"

	"github.com/DasCrystal/Tabler/controller/backend/httpapi"
	"github.com/DasCrystal/Tabler/controller/protocol"
)

// 這個檔案讓每個測試的每個回應都對照 Controller 的定義檔（controller/protocol/openapi.yaml）：
// 狀態碼要是那個操作列出的（或共通錯誤），內容要符合定義的格式，不能多出定義檔沒寫的欄位。
// 跑完全部測試後，再確認每個後端操作至少有一個成功的回應被檢查過。

var contract struct {
	spec      *protocol.Spec
	find      *http.ServeMux
	byPattern map[string]string
	mu        sync.Mutex
	covered   map[string]bool
}

func TestMain(m *testing.M) {
	spec, err := protocol.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	contract.spec = spec
	contract.find = http.NewServeMux()
	contract.byPattern = map[string]string{}
	contract.covered = map[string]bool{}
	for _, rt := range httpapi.New(nil, httpapi.Options{}).Routes() {
		pattern := rt.Method + " " + rt.Path
		contract.find.Handle(pattern, http.NotFoundHandler())
		contract.byPattern[pattern] = rt.Op
	}

	code := m.Run()

	// 只有跑全部測試時才檢查涵蓋率（用 -run 挑測試時跳過）
	if code == 0 && flag.Lookup("test.run").Value.String() == "" && flag.Lookup("test.skip").Value.String() == "" {
		var missing []string
		for _, o := range spec.Operations() {
			if o.Model == "backend" && !contract.covered[o.ID] {
				missing = append(missing, o.ID)
			}
		}
		sort.Strings(missing)
		if len(missing) > 0 {
			fmt.Fprintf(os.Stderr, "這些後端操作沒有測到成功的回應：%v\n", missing)
			code = 1
		}
	}
	os.Exit(code)
}

// validating 包住後端 Controller，檢查每個回應都符合定義檔。
func validating(t *testing.T, h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		body := rec.Body.Bytes()

		_, pattern := contract.find.Handler(r)
		op, ok := contract.byPattern[pattern]
		switch {
		case ok:
			if err := contract.spec.ValidateResponse(op, rec.Code, body); err != nil {
				t.Errorf("%s %s 不符合定義檔：%v\n%s", r.Method, r.URL.Path, err, body)
			} else if rec.Code >= 200 && rec.Code < 300 {
				contract.mu.Lock()
				contract.covered[op] = true
				contract.mu.Unlock()
			}
		case rec.Code < 400:
			t.Errorf("%s %s 不是定義檔裡的操作，卻回了 %d", r.Method, r.URL.Path, rec.Code)
		default:
			if err := contract.spec.ValidateError(body); err != nil {
				t.Errorf("%s %s 的錯誤格式不對：%v\n%s", r.Method, r.URL.Path, err, body)
			}
		}

		for k, v := range rec.Header() {
			w.Header()[k] = v
		}
		w.WriteHeader(rec.Code)
		w.Write(body)
	})
}
