# 北護 NOW

系統分析課程的期末專題：以大表哥（課程查詢系統）為基礎改進的校內論壇。用類似社群媒體的動態消息與訊息，讓學生更容易看到和自己有關的公告，也更容易直接問單位、報名。

設計依照「桂冠」第四版原型（設計語言文件與品牌素材另外提供）。

## 架構

- **後端**：Cloudflare Worker（JavaScript），資料和附件都在 D1（附件切成 1 MB 一塊存，單檔 10 MB 以內），不用 R2。後端只做兩件事：提供資料、驗證（登入、權限、輸入檢查）。
- **前端**：Alpine.js 加 Web Components，不用 npm 或任何建置工具。`public/js/api.js` 是畫面和後端之間唯一的通道。
- **在瀏覽器裡算的**：動態的推薦排序、查課與篩選、衝堂、學分上限、行程合併與空檔、表單跳題。
- 整個 repo 就是一個 Worker 專案，在最外層就能直接部署。第三版（Go 與 WebAssembly）已經移除，要看可以到 Git 歷史裡找 22484e6 以前的版本。

| 路徑 | 內容 |
| --- | --- |
| `src/worker.js` | Worker 進入點與路由 |
| `src/routes.js` | 所有 API |
| `src/lib.js` | 登入、授權、輸入檢查 |
| `src/schema.js` | 資料表 |
| `src/setup.js` | 第一次收到請求時建立資料表與示範資料 |
| `seed/demo.json` | 示範資料 |
| `public/index.html` | 所有頁面（Alpine 模板） |
| `public/js/app.js`、`pages.js` | 頁面狀態與操作 |
| `public/js/components.js` | Web Components：公告、課表、桂枝、Markdown、附件 |
| `public/js/api.js` | 呼叫後端 |
| `public/data/` | 課程目錄（115-1）、單位與服務、學校行事曆 |
| `dev/server.mjs` | 本機開發伺服器（用 Node 內建的 SQLite 模擬 D1） |

## 角色與授權

身分組：root、業務單位、社團、合作單位、老師、助教、職員、學生。每個身分組有九項授權（發布公告、放上跑馬燈、開放給校外人士、建立表單、看回覆裡的個資、通知修課學生、放教材、管理課程資料、管理帳號），範圍是不允許、自己的、授課班級、所屬單位或全校。root 可以改身分組的授權，也可以替單一帳號另外設定，每次修改都會記錄。

## 本機執行

需要 Node.js 22 以上，不用安裝套件。

```
node dev/server.mjs
```

打開 http://127.0.0.1:8788/ 。示範帳號：`an.lin`（學生）、`fang`（老師）、`wu.t`（助教）、`ntunhs.dance`（熱舞社）、`reg`（註冊組）、`root`，本機的密碼都是 `DemoPass2026`。刪掉 `dev/.data/` 會重新建立示範資料。

## 部署到 Cloudflare

不用先建資料庫，也不用跑 migration。

1. 在 Workers 的建置設定裡，根目錄留在最外層，Build command 留空或填 `npm run build`，Deploy command 用 `npx wrangler deploy`（要 Wrangler 4.45 以上）。也可以在自己電腦執行 `npx wrangler@4 deploy`。
2. 第一次部署時，Wrangler 會自動在你的帳號建立名叫 `now` 的 D1 資料庫並連上 Worker。
3. 到這個 Worker 的 Settings → Variables and Secrets，新增兩個 **Secret**：`DEMO_PASSWORD`（所有示範帳號的密碼）、`ROOT_PASSWORD`（root 的密碼，至少 10 個字）。
4. 打開網站，第一次請求會自動建立資料表並放入示範資料。還沒設定這兩個 Secret 時，網站會顯示要先設定。

密碼只存在 Secrets 和資料庫裡的雜湊值，不會出現在 GitHub。資料庫 ID 不是機密，沒有你的 Cloudflare 帳號拿到也沒用，所以不需要藏。網址是 `now.<你的子網域>.workers.dev`；想沿用舊網址，把 `wrangler.jsonc` 的 `name` 改成 `tabler`，部署時會蓋掉現在的網站。

示範資料只會建立一次。要重來，在 D1 的 Console 刪掉所有資料表後重新整理網站。

## 還沒做的

- 學校的單一登入、iClass、選課系統、e-Portfolio：只放了按鈕，要學校開放介接。
- 單位的常用回覆、轉件給其他單位、課程資料匯入：原型有，正式版還沒做。
- 端對端測試：目前用 jsdom 跑過每一頁，沒有在真的瀏覽器測過。
