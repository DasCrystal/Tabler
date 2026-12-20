//go:build js && wasm

// worker 是正式環境的進入點：在 Cloudflare Workers 上以 WebAssembly 執行。
//
// 只有 /api/ 會進到這裡（wrangler.jsonc 的 run_worker_first），其他網址由 Workers 靜態資源直接回前端檔案。
// 資料庫是 D1（綁定名稱 DB）；SETUP_TOKEN 是第一次建立 yggdrasil 帳號用的權杖，放在 Workers 的 secret。
//
// 同一個 isolate 只啟動一次 Go，之後的請求共用（見同目錄的 worker.mjs）。後端 Model 不在記憶體裡留資料，
// 所以哪個請求落在哪個 isolate 都一樣；SETUP_TOKEN 改了以後，新的 isolate 才會讀到。
package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"os"

	"github.com/syumai/workers-go"
	"github.com/syumai/workers-go/cloudflare"
	"github.com/syumai/workers-go/cloudflare/cron"
	_ "github.com/syumai/workers-go/cloudflare/d1"

	"github.com/DasCrystal/Tabler/controller/backend/httpapi"
	"github.com/DasCrystal/Tabler/model/backend/service"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

func main() {
	db, err := sql.Open("d1", "DB")
	if err != nil {
		log.Fatalf("開啟 D1 失敗：%v", err)
	}
	svc := service.New(store.New(db), service.Config{SetupToken: cloudflare.Getenv("SETUP_TOKEN")})
	api := httpapi.New(svc, httpapi.Options{Logger: log.New(os.Stdout, "", 0)})

	mux := http.NewServeMux()
	mux.Handle("/api/", api)
	mux.HandleFunc("/", http.NotFound)
	workers.ServeNonBlock(mux)
	// 每天清一次過期的登入狀態、舊的異動紀錄與放太久的匯入暫存（wrangler.jsonc 的 triggers.crons）。
	cron.ScheduleTaskNonBlock(func(ctx context.Context) error { return svc.Housekeep(ctx) })
	workers.Ready()
	select {}
}
