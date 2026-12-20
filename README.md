# 大表哥

北護的課程查詢、預選課表與校園公告。學生與教職員用的 App 是可安裝、可離線的 PWA（排版 C「今天首頁」），校方各部門與管理者另有管理頁。

架構依專案的 MVC 定義：

- 後端 Model：Go 編成 WebAssembly，在 Cloudflare Workers 執行，資料在 D1。只做兩件事：提供資料（課程、代碼表、公告）與驗證（登入、權限、寫入時的檢查）。
- 前端 Model：JavaScript，在使用者的裝置上執行。查課、衝堂、學分上限、換班與空堂找課、畢業門檻、河道排序都在這裡算；預選課表、收藏、修課紀錄、已讀、待辦、學校帳密只存在裝置，不會送到伺服器。學生與教職員在伺服器上沒有任何紀錄。
- View：Web（原生 JavaScript，不用套件）；之後的手機 App 用 Flutter。
- Controller：一份定義檔（`controller/protocol/openapi.yaml`，61 個操作）加上前後端各一半。View 只能透過它和兩個 Model 溝通。

## 快速開始

需要 Go 1.26、Node.js 22、Python 3。

```
npm run dev       # 建置前端並啟動開發伺服器 http://127.0.0.1:8787/
npm test          # 前端測試（Controller、前端 Model、View）
npm run test:go   # 後端測試（後端 Model、Controller 後端、定義檔）
npm run check     # 分層檢查
npm run e2e       # 端對端測試（先 npm i --no-save playwright@1 && npx playwright install chromium）
```

開發伺服器有示範資料。管理頁在 http://127.0.0.1:8787/console.html ，帳號 `root`（管理者）或 `nursing`、`registrar` 等（公告帳號），密碼都是 `DemoPass2026`。

部署到 Cloudflare 是手動的，指令見 `docs/04-技術說明與部署.md`。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `model/backend/` | 後端 Model（Go） |
| `model/frontend/` | 前端 Model（JavaScript） |
| `view/web/` | View：學生用的 App、管理頁、建置腳本 `build.py` |
| `controller/protocol/` | Controller 定義檔與由它產生的操作表 |
| `controller/backend/` | Controller 的後端一半：HTTPS 介面、Workers 進入點、本機開發伺服器 |
| `controller/frontend/` | Controller 的前端一半：View 唯一的入口、HTTPS 呼叫、離線快取 |
| `tests/` | 端對端測試與測試共用的工具 |
| `tools/` | 分層檢查、Worker 建置腳本 |
| `.github/workflows/` | 測試（每次推送與 PR） |
| `wrangler.jsonc` | Cloudflare Workers 設定 |
| `reference/` | 第一版的單檔原型與使用者附圖 |

## 文件

| 文件 | 內容 |
| --- | --- |
| `docs/00-專案指示.md` | 貼到 claude.ai Project「Instructions」的內容 |
| `docs/01-需求規格說明書.md` | 需求規格 |
| `docs/02-設計語言.md` | 版面、色彩、互動與避免清單 |
| `docs/03-對話整理.md` | 依時間排列的需求、做法、錯誤與修正、未解事項 |
| `docs/04-技術說明與部署.md` | 技術、開發、測試、建置、部署、課程資料維護 |
| `docs/05-MVC架構說明.md` | M、V、C 的定義、和傳統 MVC 的比較、資料夾、規則放哪邊、自動檢查 |
| `docs/06-公告系統與帳號.md` | yggdrasil、poster、user 三種帳號，公告的狀態，河道排序演算法，學校帳密的保護，管理頁 |

## 連結

- 第一版網頁原型 artifact：https://claude.ai/artifact/2uUEnpVkBxE6NUvur6Jsyg
- 排版 C「今天首頁」設計稿 artifact：https://claude.ai/artifact/BJj4dDJY9omxFjaCbd9TzD
- 目前的部署（第一版靜態原型）：https://tabler.chillcrystal.workers.dev/
