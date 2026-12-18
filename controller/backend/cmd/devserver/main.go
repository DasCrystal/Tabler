//go:build !(js && wasm)

// devserver 是本機開發與自動測試用的伺服器：用 SQLite 代替 D1，同時提供 API 與前端檔案，
// 行為和正式環境的 Worker 一樣（同一套 httpapi 與後端 Model）。
//
//	python3 view/web/build.py
//	go run ./controller/backend/cmd/devserver
//
// 預設資料庫只放在記憶體，每次啟動都是乾淨的 115-1 課程與示範帳號（密碼見 fixture.DemoPassword）。
package main

import (
	"context"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/controller/backend/httpapi"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/service"
	"github.com/DasCrystal/Tabler/model/backend/store"
	"github.com/DasCrystal/Tabler/model/backend/store/sqlite"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8787", "監聽位址")
	dbPath := flag.String("db", ":memory:", "SQLite 檔案；:memory: 表示只放在記憶體")
	web := flag.String("web", "view/web/dist", "前端檔案目錄（python3 view/web/build.py 產生）")
	demo := flag.Bool("demo", true, "建立示範帳號與公告")
	setupToken := flag.String("setup-token", os.Getenv("SETUP_TOKEN"), "第一次建立 yggdrasil 用的權杖（-demo=false 時才用得到）")
	quiet := flag.Bool("quiet", false, "不印每個請求")
	flag.Parse()

	ctx := context.Background()
	db, err := sqlite.Open(ctx, *dbPath)
	if err != nil {
		log.Fatal(err)
	}
	st := store.New(db)
	svc := service.New(st, service.Config{SetupToken: *setupToken, CacheCatalog: true})
	recs, err := fixture.Records()
	if err != nil {
		log.Fatal(err)
	}
	if err := svc.SeedTerm(ctx, fixture.Term, recs, true); err != nil {
		log.Fatal(err)
	}
	if *demo {
		if err := fixture.SeedDemo(ctx, st, time.Now()); err != nil {
			log.Fatal(err)
		}
	}
	opt := httpapi.Options{Insecure: true}
	if !*quiet {
		opt.Logger = log.Default()
	}
	mux := http.NewServeMux()
	mux.Handle("/api/", httpapi.New(svc, opt))
	mux.Handle("/", static(*web))

	go func() {
		for range time.Tick(time.Hour) {
			if err := svc.Housekeep(ctx); err != nil {
				log.Printf("定期清理失敗：%v", err)
			}
		}
	}()
	ln, err := net.Listen("tcp", *addr) // -addr 127.0.0.1:0 會挑一個空的埠（自動測試用），實際位址印在下一行
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("大表哥開發伺服器：http://%s （前端 %s）", ln.Addr(), *web)
	if *demo {
		log.Printf("示範帳號：root（yggdrasil）、registrar、nursing 等（poster），密碼 %s；管理頁 http://%s/console.html", fixture.DemoPassword, ln.Addr())
	}
	log.Fatal(http.Serve(ln, mux))
}

// static 提供前端檔案，並套用和正式環境 _headers 一樣的標頭。
func static(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	headers := parseHeaders(filepath.Join(dir, "_headers"))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/_headers" {
			http.NotFound(w, r)
			return
		}
		for _, rule := range headers {
			if rule.match(r.URL.Path) {
				for k, v := range rule.values {
					w.Header().Set(k, v)
				}
			}
		}
		files.ServeHTTP(w, r)
	})
}

type headerRule struct {
	pattern string
	values  map[string]string
}

func (h headerRule) match(path string) bool {
	if strings.HasSuffix(h.pattern, "*") {
		return strings.HasPrefix(path, strings.TrimSuffix(h.pattern, "*"))
	}
	return path == h.pattern
}

// parseHeaders 讀 Cloudflare 靜態資源的 _headers 檔（網址樣式一行，底下縮排的是標頭）。
func parseHeaders(path string) []headerRule {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil
	}
	var rules []headerRule
	for _, line := range strings.Split(string(b), "\n") {
		if strings.TrimSpace(line) == "" || strings.HasPrefix(strings.TrimSpace(line), "#") {
			continue
		}
		if line[0] != ' ' && line[0] != '\t' {
			rules = append(rules, headerRule{pattern: strings.TrimSpace(line), values: map[string]string{}})
			continue
		}
		if k, v, ok := strings.Cut(strings.TrimSpace(line), ":"); ok && len(rules) > 0 {
			rules[len(rules)-1].values[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}
	return rules
}
