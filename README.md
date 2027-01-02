# 北護 NOW

系統分析課程的期末專題：以大表哥（課程查詢系統）為基礎改進的校內論壇。用類似社群媒體的動態消息與訊息，讓學生更容易看到和自己有關的公告，也更容易直接問單位、報名。

設計依照「桂冠」第四版原型（設計語言文件與品牌素材另外提供）。

## 系統架構

```mermaid
flowchart TB
  subgraph browser["瀏覽器"]
    ui["畫面<br/>index.html、Alpine.js、Web Components"]
    rules["前端規則<br/>推薦排序、查課、衝堂、學分上限、跳題"]
    api["api.js<br/>呼叫後端的唯一通道"]
    cache["cache.js<br/>裝置上的資料快取"]
    sw["Service Worker<br/>離線可用的網站檔案"]
    ui --> rules
    ui --> api
    api --> cache
    ui -.-> sw
  end

  subgraph cf["Cloudflare"]
    assets["靜態資源<br/>public/"]
    subgraph worker["Worker（src/）"]
      entry["worker.js<br/>路由、來源檢查、例外處理、安全標頭"]
      auth["lib.js<br/>登入、授權、輸入檢查"]
      mods["功能模組<br/>routes、forms、messages、courses、<br/>admin、signup、apply、school"]
      cron["每日排程<br/>清過期資料、檢查行事曆"]
      entry --> auth --> mods
    end
    hub["Durable Object：Hub<br/>更新通知"]
    db[("D1 資料庫<br/>資料與附件")]
  end

  school["學校網站<br/>行事曆檔案"]
  smtp["SMTP 郵件伺服器<br/>驗證信"]

  sw -->|HTTPS| assets
  cache -->|"HTTPS /api/"| entry
  hub <-->|"WebSocket /api/live"| cache
  mods --> db
  entry -->|通知哪一筆變了| hub
  cron --> db
  cron --> school
  mods --> school
  mods --> smtp
```

一個改資料的請求會依序經過：`api.js` → `worker.js`（檢查來源、找到路由、讀出登入的帳號）→ 功能模組（用 `lib.js` 檢查權限與輸入，再讀寫 D1）→ 回應，最後由 Hub 通知其他開著的分頁。處理函式用 `fail(狀態碼, 說明)` 丟出可以給使用者看的錯誤，由 `worker.js` 統一轉成 JSON；其他沒預期的錯誤只記在伺服器紀錄，對外一律回 500 和固定的說明。

- **後端**：Cloudflare Worker（JavaScript），資料和附件都在 D1（附件切成 1 MB 一塊存，單檔 10 MB 以內），不用 R2。後端只做兩件事：提供資料、驗證（登入、權限、輸入檢查）。
- **前端**：Alpine.js（CSP 版本）加 Web Components，不用 npm 或任何建置工具。`public/js/api.js` 是畫面和後端之間唯一的通道。
- **在瀏覽器裡算的**：動態的推薦排序、查課與篩選、衝堂、學分上限、行程合併與空檔、表單跳題。
- 整個 repo 就是一個 Worker 專案，在最外層就能直接部署。第三版（Go 與 WebAssembly）已經移除，要看可以到 Git 歷史裡找 22484e6 以前的版本。

| 路徑 | 內容 |
| --- | --- |
| `src/worker.js` | Worker 進入點與路由 |
| `src/routes.js` | 公告、課表、行程、表單等 API |
| `src/school.js` | 學期、行事曆、系所代碼等學校設定 |
| `src/official.js` | 從學校網站抓行事曆檔案，每天檢查有沒有更新 |
| `src/forms.js` | 表單、回覆、名額與候補、訪客填寫 |
| `src/maintenance.js` | 維護模式的判斷與開關 |
| `src/messages.js` | 訊息、轉單位、自動回覆、代表單位 |
| `src/courses.js` | 課程異動與版本、通知修課學生、助教、教材 |
| `src/admin.js` | 帳號、身分組、申請核准、紀錄 |
| `src/signup.js` | 學生註冊、忘記密碼、驗證碼與寄信次數限制 |
| `src/mail.js` | 用 SMTP 寄信 |
| `src/apply.js` | 送出、查看與取消申請 |
| `src/lib.js` | 登入、授權、輸入檢查 |
| `src/schema.js` | 資料表與升級步驟 |
| `src/setup.js` | 第一次收到請求時建立資料表、單位與 root |
| `seed/base.json` | 第一次建立時需要的身分組與單位 |
| `public/index.html` | 所有頁面（Alpine 模板） |
| `public/js/app.js` | 登入、導覽、動態、發公告與共用操作 |
| `public/js/*.js` | 每個功能一個檔：表單、訊息、課程、教材、行程、單位、課程資料管理、帳號管理 |
| `public/js/components.js` | Web Components：公告、課表、桂枝、Markdown、附件 |
| `public/js/api.js`、`net.js`、`cache.js` | 呼叫後端；`cache.js` 管手上的資料：進站時由 `preload.js` 一次載完並存在裝置上，超過一小時或收到通知才更新 |
| `public/sw.js` | Service Worker：網站檔案與圖片可離線使用。`public/` 增減檔案時要改裡面的清單，CI 會比對 |
| `src/hub.js` | 更新通知：一個 Durable Object 保持登入分頁的 WebSocket，只通知哪一筆變了，並留兩小時紀錄給回來的人補收 |
| `public/data/codes.json` | 預存的系所與學制代碼、名稱，當作學期設定的建議 |
| `public/data/org.json` | 組織規程裡的單位名稱與隸屬 |
| `public/img/icon-sea.svg` | 全站背景的圖示海，由 `tools/icon-sea.py` 從北護圖示集產生 |
| `dev/server.mjs` | 本機開發伺服器（用 Node 內建的 SQLite 模擬 D1） |

## 角色與授權

身分組：root、業務單位、社團、合作單位、老師、助教、職員、學生。每個身分組有九項授權（發布公告、放上跑馬燈、開放給校外人士、建立表單、看回覆裡的個資、通知修課學生、放教材、管理課程資料、管理帳號），範圍是不允許、自己的、授課班級、所屬單位或全校。root 可以改身分組的授權，也可以替單一帳號另外設定，每次修改都會記錄。

## 註冊、忘記密碼與申請

- **學生註冊**：在登入視窗按「學生註冊」，輸入學號，驗證碼會寄到 `學號@ntunhs.edu.tw`（學校 webmail）。輸入正確才能設定密碼，身分組固定是學生。管理者先建好、還沒設密碼的學生帳號也可以這樣啟用。
- **忘記密碼**：驗證碼寄到帳號登記的信箱，學生沒有登記時寄到學校信箱。沒有信箱的帳號，或網站還沒設定寄信時，會變成一筆申請，由 root 確認身分後設定新密碼。重設後所有裝置都要重新登入。
- **申請**：帳戶選單的「申請」。可以申請代表單位或社團、更換社團負責人、新增社團或合作單位、使用跑馬燈、開放給校外人士。root 在「帳號與身分 → 申請」核准或退回，結果用訊息通知。
- 驗證碼一小時內有效，重寄後前幾封也還能用，最多試五次，只能用一次。同一個帳號一分鐘一封、一天五封；同一個網路一小時 40 封；全站一天 400 封。

本機不會真的寄信，信的內容印在終端機，也存在 `dev/.data/mail.txt`。

## 本機執行

需要 Node.js 22 以上，不用安裝套件。

```
node dev/server.mjs
```

打開 http://127.0.0.1:8788/ ，用 `root` 登入。密碼在第一次啟動時隨機產生，存在 `dev/.data/root-password`（不會進 Git）；想自己決定，就在第一次啟動前設定環境變數 `ROOT_PASSWORD`（至少 10 個字）。刪掉 `dev/.data/` 會回到空白網站，也會換一組密碼。更新前就有的 `dev/.data/` 沿用原本的密碼，不記得就刪掉重來。

## 從空白開始建立內容

網站一開始只有身分組、組織規程裡的單位（還不能登入）和 root，沒有任何貼文、訊息、表單或人員。

1. **帳號**：root 在「管理」按「批次新增」，下載範本。範本裡已經列出所有單位，填上密碼就能啟用；學生、老師和社團另外加列。少量帳號可以直接按「新增帳號」。
2. **公告**：有發布權限的帳號按「發布公告」，可以套用活動、截止提醒、停課或異動、招募、服務時間調整等範本。
3. **單位介紹與服務**：單位帳號登入後，在自己的單位頁填分機、地點、服務時間和負責的事。
4. **表單**：建立表單時可以從範本開始。
5. **學期、行事曆、全校課表**：教學業務組（`curri`）或 root 在「管理 → 學期與課程」照「總覽」的順序做。
   - 從學校網站帶入：在「學期設定」選學期後按「抓取並預覽」，會直接抓註冊組公告的行事曆檔案（ods，不讀網頁），確認後一次填好學期名稱、開學日、結束日、行事曆與放假日。學校換檔名時貼上新的檔案網址。系統每天比對一次檔案內容，有更新或檔案不見會用訊息通知管理者，不會自動覆蓋。連不上時改用下面的手動方式。
   - 學期設定：學期名稱、開學日、結束日、節次時間、系所代碼、學分上限、畢業門檻。週次照開學日和結束日計算。系所與學制會先帶出 `public/data/codes.json` 預存的名稱，管理者逐列確認或修改，儲存後才生效。
   - 行事曆：匯入學校公告的行事曆（ods 或 pdf，照月曆版面判讀，紅字算放假），也可以用 xlsx、csv 或 ics。放假日那幾天課表不排課。開學日和結束日用目前學期的那一份，結束日是最後一個週次的週六。
   - 課表匯入：教務系統匯出的全校課程檔（xls 可直接用，一個上課時段一列會併成一門課；也可以是 xlsx、ods、csv、json）。找課和課表只用匯入的資料。

系統沒有內建任何學期、行事曆或課程資料。

## 維護模式

學期與節次、行事曆、全校課表三項備齊之前，網站會自動處於維護模式：任何網址都只顯示「系統維護中」，API 回 503，只有 root 能登入。第一次部署後請用 root 登入，到「管理 → 學期與課程」備齊資料（或套用下面示範資料的 1 和 2）。平時也可以在「管理 → 帳號與身分 → 維護模式」手動開啟。

## 示範資料（選用）

`db/demo/` 裡的 SQL 檔不會自動載入，需要哪一類再跑哪一個。網站要先被打開過一次（資料表和單位會在那時建好）。

| 檔案 | 內容 | 重跑 |
|---|---|---|
| `1_學期與行事曆.sql` | 115-1 學期、節次、系所代碼、行事曆、畢業門檻 | 覆蓋目前的學校設定 |
| `2_全校課表.sql` | 115-1 的 1,274 門課 | 多一個資料版本 |
| `3_單位服務.sql` | 各單位分機、地點、服務時間與服務項目 | 覆蓋單位自己改過的內容 |
| `4_社群示範.sql` | 虛構的帳號、公告、訊息、教材、表單、課表、行程與申請 | 已經有的列不會重複 |

```
npx wrangler d1 execute now --remote --file=db/demo/1_學期與行事曆.sql
```

本機測試可以用 `sqlite3 dev/.data/now.sqlite < db/demo/1_學期與行事曆.sql`。示範帳號沒有密碼，到「帳號與身分 → 批次新增」下載範本、填上密碼就能登入。4 要搭配課表才看得到課：空白的網站先跑 1 和 2；已經匯入 115-2 全校課表的網站不用跑 1 和 2，4 會自動改用 115-2 的課號。4 重跑時會把示範課表換回原本的內容。

## 部署到 Cloudflare

不用先建資料庫，也不用跑 migration。

1. 在 Workers 的建置設定裡，根目錄留在最外層，Build command 留空或填 `npm run build`，Deploy command 用 `npx wrangler deploy`（要 Wrangler 4.45 以上）。也可以在自己電腦執行 `npx wrangler@4 deploy`。
2. 第一次部署時，Wrangler 會自動在你的帳號建立名叫 `now` 的 D1 資料庫並連上 Worker。
3. 到這個 Worker 的 Settings → Variables and Secrets，新增一個 **Secret**：`ROOT_PASSWORD`（root 的密碼，至少 10 個字）。
4. 打開網站，第一次請求會自動建立資料表、單位和 root。還沒設定這個 Secret 時，網站會顯示要先設定。
5. 要開放學生註冊和忘記密碼的驗證信，再加兩個 **Secret**：`SMTP_USER`（寄件的 Gmail 地址）和 `SMTP_PASS`（那個 Google 帳號的[應用程式密碼](https://myaccount.google.com/apppasswords)，要先開兩步驟驗證）。沒設定時不會出現「學生註冊」，忘記密碼改成送申請。用別家信箱時再加 `SMTP_HOST`，要支援 465 埠；寄件地址和登入帳號不同時加 `SMTP_FROM`。建議另外開一個專用的信箱，收件人會看到這個地址。不能用 Outlook.com 的個人信箱：微軟已經不讓程式用密碼登入寄信，只接受 OAuth2。

密碼只存在 Secrets 和資料庫裡的雜湊值，不會出現在 GitHub。資料庫 ID 不是機密，沒有你的 Cloudflare 帳號拿到也沒用，所以不需要藏。網址是 `now.<你的子網域>.workers.dev`；想沿用舊網址，把 `wrangler.jsonc` 的 `name` 改成 `tabler`，部署時會蓋掉現在的網站。

### 清掉舊版留下的示範資料

更新程式不會動到已經在資料庫裡的內容。舊版建立過示範資料的網站，要在 D1 的 Console 執行下面這段，再重新部署一次。**裡面所有資料都會刪掉，包括之後自己建立的帳號和貼文，不能復原。**

```sql
PRAGMA defer_foreign_keys = true;
DROP TABLE IF EXISTS sessions;
DROP TABLE IF EXISTS comments;
DROP TABLE IF EXISTS likes;
DROP TABLE IF EXISTS saves;
DROP TABLE IF EXISTS marks;
DROP TABLE IF EXISTS views;
DROP TABLE IF EXISTS follows;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS reads;
DROP TABLE IF EXISTS threads;
DROP TABLE IF EXISTS responses;
DROP TABLE IF EXISTS form_done;
DROP TABLE IF EXISTS forms;
DROP TABLE IF EXISTS posts;
DROP TABLE IF EXISTS timetables;
DROP TABLE IF EXISTS favs;
DROP TABLE IF EXISTS shared_in;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS materials;
DROP TABLE IF EXISTS requests;
DROP TABLE IF EXISTS audit;
DROP TABLE IF EXISTS media_chunks;
DROP TABLE IF EXISTS media;
DROP TABLE IF EXISTS units;
DROP TABLE IF EXISTS course_edits;
DROP TABLE IF EXISTS course_versions;
DROP TABLE IF EXISTS settings;
DROP TABLE IF EXISTS codes;
DROP TABLE IF EXISTS mails;
DROP TABLE IF EXISTS meta;
DROP TABLE IF EXISTS accounts;
DROP TABLE IF EXISTS roles;
```

## 資安掃描

- `.github/workflows/codeql.yml`：CodeQL 原始碼掃描，結果在 GitHub 的 Security 分頁。
- `.github/workflows/asvs.yml`：推上 main、每週一清晨與手動執行時，啟動開發伺服器，用 ZAP 加 [ZAP ASVS Checks](https://github.com/YaleUniversity/ZAP_ASVS_Checks)（OWASP ASVS 4.0 第 1 級的 36 支檢查腳本）掃描。報告是 ZAP 自己產出的 PDF 與 HTML，在該次執行的 artifact「asvs-report」。計畫檔與資料準備在 `.github/zap/`。
- 安全標頭：網站檔案的寫在 `public/_headers`（CSP、X-Frame-Options、nosniff 等），`/api/`、`/media/` 的由 `src/worker.js` 補上。CSP 不允許 `unsafe-eval`、`unsafe-inline`，所以 Alpine 用 CSP 版本、字型放在 `public/fonts/`、HTML 裡不寫 style 屬性與 onclick。寫法限制見 `public/js/vendor/README.md`；`index.html` 的內嵌 `<script>`、`<style>` 改了要更新 `_headers` 的 sha256，CI 會檢查。
- ZAP ASVS Checks 的 14.5.1 會把 HEAD 回 200 也算成問題，但那支腳本自己的說明寫 HEAD 應該允許，HTTP 也規定要支援 HEAD，所以 workflow 把 HEAD 從它測的方法裡拿掉。
- ASVS 大部分條目（權限、商業邏輯、密碼保存、記錄）工具查不到，這份報告不等於通過 ASVS 驗證。掃的是本機 http，所以 TLS 與 HSTS 兩項在正式站（Cloudflare 走 https）不適用。

## 程式碼排版

`src/`、`public/js/`、`public/sw.js` 與 `dev/` 用 Prettier 統一排版，設定在 `.prettierrc.json`。改完程式後執行：

```
npx prettier@3 --write src public/js public/sw.js dev
```

## 還沒做的

- 學校的單一登入、iClass、選課系統、e-Portfolio：只放了按鈕，要學校開放介接。
- 端對端測試沒有放進 repo：推上來之前用 Chromium 跑過每一頁，CI 只檢查語法與 API。
