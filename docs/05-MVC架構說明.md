# MVC 架構說明

這份文件說明大表哥第三版（2026-12-18 起）的結構：M、V、C 各是什麼，和傳統 MVC 差在哪，程式放在哪裡，一個操作怎麼走完一圈，以及這些規則怎麼自動檢查。公告與帳號的規則見 `06-公告系統與帳號.md`；開發、測試、部署的指令見 `04-技術說明與部署.md`。

## 定義

使用者在 2026-12-18 定下、再細分後的定義：

| | 負責什麼 | 技術 | 程式在 |
| --- | --- | --- | --- |
| 後端 Model | 只做兩件事：提供大家共用的資料（課程、系所與節次、門檻規則、公告），以及驗證（登入、權限、寫入時的檢查）；另外管 yggdrasil 與 poster 帳號、異動紀錄 | Go，編成 WebAssembly，在 Cloudflare Workers 執行；資料在 D1 | `model/backend/` |
| 前端 Model | 所有計算：查課、衝堂、學分上限、換班與空堂找課、畢業門檻、河道排序；以及只屬於使用者的資料：預選課表、收藏、修課紀錄、已讀、追蹤與靜音的單位、待辦打勾、身分與系級、學校單一簽入的帳密 | JavaScript；資料存在使用者的裝置（localStorage、IndexedDB） | `model/frontend/` |
| View | 畫面：學生用的 App（排版 C「今天首頁」）與管理頁 | Web（原生 JavaScript，不用套件）；之後的手機 App 用 Flutter | `view/web/` |
| Controller | 兩個 Model 和 View 之間唯一的溝通方式：一份定義檔，加上前後端各一半的實作 | 定義檔是 OpenAPI 3.1；後端操作走 HTTPS，前端操作在 App 裡呼叫，兩種格式相同 | `controller/` |

五條規則：

1. View 只呼叫 Controller 的操作：`call('操作名稱', 輸入)`。View 不知道答案來自哪一個 Model。
2. 每個操作在定義檔裡用 `x-model` 標明由哪一個 Model 回答（`backend` 或 `frontend`）。
3. 前端 Model 要用共用的資料時，也是透過 Controller，而且只能呼叫後端操作。後端 Model 不會反過來呼叫前端。
4. 同一條規則只放一邊（見「規則放哪邊」）。
5. 學生與教職員在伺服器上沒有帳號，也不留紀錄。課表、修課紀錄、已讀這些資料不會送到伺服器：前端 Model 下載共用的資料，在裝置上算。

## 和傳統 MVC 的差別

傳統 MVC 指 1979 年 Smalltalk-80 的做法，之後的桌面 GUI 框架多半照這個分法。三者都在同一支程式裡：

- Model：資料與規則。資料變了就通知訂閱它的 View。
- View：把 Model 畫出來，並訂閱 Model 的變化。
- Controller：接收使用者的輸入（滑鼠、鍵盤），據此修改 Model 或切換 View。

後來 Rails、Django 這類網站框架把三者都搬到伺服器：Controller 是處理 HTTP 請求的函式，Model 對應資料表，View 是產生 HTML 的樣板。

大表哥的定義和這兩種都不同：

| | 傳統 MVC | 網站框架的 MVC | 大表哥 |
| --- | --- | --- | --- |
| 三者在哪裡 | 同一支程式 | 都在伺服器 | Model 一半在伺服器、一半在裝置；View 在裝置；Controller 橫跨兩邊 |
| Model 有幾個 | 一個 | 一個（資料庫） | 兩個，依「資料屬於誰」切開 |
| Controller 是什麼 | 處理輸入的物件 | 處理請求的函式 | 一份協定（定義檔）與兩端的轉接程式，本身沒有業務規則 |
| 誰處理使用者的輸入 | Controller | 瀏覽器把表單送給 Controller | View：把點擊、輸入翻成操作呼叫 |
| View 怎麼知道資料變了 | 訂閱 Model（觀察者模式） | 每個請求重新產生 | 不訂閱。操作回來的結果就是新的畫面資料，View 依結果重畫 |
| View 看得到 Model 嗎 | 看得到，直接讀 Model 物件 | 樣板拿到 Model 物件 | 看不到，只拿到經過 JSON 轉換的結果 |
| 斷線時 | 不適用 | 不能用 | 前端 Model 照常運作；標了 `x-offline` 的後端操作回上次的結果 |

最大的差別有兩個。

第一，Controller 從「處理輸入的程式」變成「協定」。傳統 Controller 要讀輸入、做判斷、改 Model；這裡的 Controller 只管「有哪些操作、每個操作長什麼樣子、由誰回答、怎麼送過去」，不做任何業務判斷。處理輸入的工作移到了 View。這比較接近六角形架構（ports and adapters）：定義檔是 port，HTTPS 與 App 內呼叫是兩個 adapter。

第二，Model 依資料的擁有者切開。好處是使用者的資料不必上伺服器，這正是「user 在伺服器上不留紀錄」需要的；後端只服務 yggdrasil 與 poster 兩種帳號。代價是計算都要放在前端 Model（例如查課與衝堂要先把整學期的課程下載到裝置），好處是伺服器的 CPU 用量很低，而且下載過一次之後離線也能查課與檢查衝堂。

相近的模式還有 MVP（View 是被動的，由中間層把資料交給它）與 BFF（後端為前端量身做 API）。不同的是，大表哥的 Controller 不組畫面資料；像首頁這種要合併很多資料的畫面，由前端 Model 的操作一次回答（`getHome`），View 不自己拼湊。

## 資料夾

```
model/
  backend/                後端 Model（Go）
    catalog/              課程欄位、匯入格式的檢查、系所代碼、學制、節次
    announce/             公告的欄位檢查、狀態轉換、此刻看不看得到
    account/              yggdrasil 與 poster 帳號、密碼雜湊
    importer/             匯入原系統的課程檔：驗證、和目前資料比對
    service/              後端 Model 對外的操作：權限檢查都在這裡，Controller 只呼叫這一層
    store/                資料存取：同一套 SQL 在 D1（正式）與 SQLite（本機、測試）執行
    migrations/           資料庫結構（.sql）
    fixture/、seed/        本機與測試用的示範資料、115-1 全校課程
    cmd/seedsql/          產生部署時寫入初始課程資料的 SQL
  frontend/               前端 Model（JavaScript）
    index.js              回答定義檔裡 x-model: frontend 的操作
    home.js、courses.js、plan.js、feed.js、device.js
    context.js            共用的資料：下載並記住課程資料表、代碼表
    rules/                計算：catalog（推導課程欄位）、search（查課）、planner（衝堂、學分、換班、空堂找課）、
                          audit（畢業門檻）、ranking（河道排序）
    store.js              裝置上的儲存空間
    vault.js              學校帳密的加密保存
view/
  web/                    View（Web）
    src/index.html        學生用的 App
    src/console.html      管理頁（yggdrasil、poster）
    src/js/app/           App 的各頁：首頁、課表、找課、公告、帳號、最愛、畢業門檻、iClass 待辦、e-profolio
    src/js/console/       管理頁的各區：公告、帳號、課程資料、異動紀錄
    src/js/ui/            共用的畫面元件：圖示、浮層、提示、日期與節次格式
    src/js/main.js        組裝 App：建立 Controller 與前端 Model，交給 View
    src/js/console-main.js  組裝管理頁：只有 Controller，沒有前端 Model
    src/css/、sw.js、manifest.json、icons/
    build.py              建置 → view/web/dist/
controller/
  protocol/               定義檔 openapi.yaml，與由它產生的 operations.js、Go 的檢查工具
  backend/                Controller 的後端一半（Go）
    httpapi/              HTTPS ⇄ service：解析 JSON、登入 Cookie、防跨站請求、狀態碼
    cmd/worker/           Cloudflare Workers 進入點（WebAssembly）與 worker.mjs（同一個 isolate 共用已啟動的 Go）
    cmd/devserver/        本機開發伺服器（SQLite）
  frontend/               Controller 的前端一半（JavaScript）
    controller.js         View 唯一的入口：依定義檔把操作交給 HTTPS 或前端 Model
    https.js              把後端操作變成 HTTPS 請求
    offline-cache.js      離線時用的回應快取
    errors.js             共通的錯誤格式
tests/
  e2e/                    端對端測試（瀏覽器實際操作 App 與管理頁）
  support/                測試共用：啟動真的後端
tools/                    分層檢查、Worker 建置腳本
```

最上層只有 `model/`、`view/`、`controller/` 三個放程式的資料夾，其餘是文件、測試與工具。

## 規則放哪邊

判斷原則（2026-12-19 使用者定下）：後端只做「提供資料」與「驗證」，不放運算。計算一律放前端 Model；後端只在寫入時做必要的檢查。

| 資料或規則 | 放在 | 說明 |
| --- | --- | --- |
| 課程資料 | 後端提供（`listCourses`、`getCourse`） | 由 yggdrasil 在管理頁維護；整學期一次下載，沒變時回 304 |
| 系所、學制、節次、學分上限、公告分類 | 後端提供（`getMeta`） | |
| 查課的篩選與排序 | 前端（rules/search.js） | |
| 衝堂、學分上限、換班、空堂找課 | 前端（rules/planner.js） | 課表不送到伺服器 |
| 畢業門檻 | 前端（rules/audit.js） | 修課紀錄不送到伺服器 |
| 公告 | 後端提供（`listAnnouncements`、`getAnnouncement`） | 後端決定哪些已發布、看得到 |
| 河道排序 | 前端（rules/ranking.js） | 系級、已讀、追蹤、靜音不送到伺服器 |
| 登入、權限、寫入的檢查 | 後端（account、service、importer） | 匯入格式、公告欄位、同時修改；同教室同時段的提醒也是寫入時的檢查 |
| 公告狀態能怎麼變、管理頁能按哪些按鈕 | 後端（announce、service） | 管理頁的按鈕照後端回的 `next`、`canEdit`、`canDelete`、`canPin` 顯示 |
| 預選課表、收藏、修課紀錄、已讀、追蹤、靜音、待辦打勾、設定、身分 | 前端（store.js） | 只存在這台裝置 |
| 學校單一簽入的帳密 | 前端（vault.js） | 加密後才存，見 `06-公告系統與帳號.md` |
| 首頁要顯示哪些東西 | 前端（home.js） | 只負責組合 |

為什麼這樣分：Workers 免費方案每個請求只有 10 ms CPU。把查課放在後端時，每次都要解開整學期的課程，加上每個請求重新啟動 Go，合計 22–28 ms；改成後端只給資料、而且共用已啟動的 Go 之後，每個請求約 1–3 ms（量法見 `04-技術說明與部署.md`）。

## 一個操作怎麼走

### 前端操作：找課

```mermaid
sequenceDiagram
  actor U as 使用者
  participant V as View（app/query.js）
  participant C as Controller（controller.js）
  participant FM as 前端 Model（courses.js）
  participant H as https.js
  participant API as Controller 後端（httpapi）
  participant BM as 後端 Model（service）
  U->>V: 輸入「解剖」
  V->>C: call('findCourses', {criteria})
  C->>FM: findCourses（x-model: frontend）
  FM->>C: call('getMeta')
  C->>H: 後端操作
  H->>API: GET /api/v1/meta
  API-->>FM: 代碼表與各學期課程資料的版本（etag）
  Note over FM: 版本和手上的課程資料一樣就不下載
  FM->>C: call('listCourses', {term})（版本不同或還沒有時）
  C->>H: 後端操作
  H->>API: GET /api/v1/terms/1151/courses（If-None-Match）
  API->>BM: CourseVersion、CourseRows
  BM-->>API: 存好的快照字串（不解開）
  API-->>H: 200 JSON 或 304
  H-->>FM: 課程資料表（同時存進離線快取）
  FM->>FM: rules/search.js 用裝置上的課表與修課紀錄查課
  FM-->>C: 結果
  C-->>V: 結果（經過 JSON 轉換）
  V->>V: 重畫結果清單
```

使用者的課表與修課紀錄一直留在裝置上。如果 View 不需要裝置上的資料，就直接呼叫後端操作（例如管理頁全部都是後端操作）。

### 前端操作：加入課表

1. View 呼叫 `call('addToPlan', {id})`。
2. 前端 Model（plan.js）用手上的課程資料，算這門課和「課表扣掉這門課」會不會衝堂。
3. 前端 Model 把新的課表存在裝置上，回傳新課表與衝堂的課名。
4. View 顯示「已加入 生理學，與 基本護理學與實作 衝堂」。

離線時用上次下載的課程資料照樣檢查。只有這台裝置從沒下載過課程資料時，課照樣加進課表、標成「還沒檢查」，連線後再檢查；View 顯示「已加入 這門課，連上網路後再檢查衝堂」。

## Controller 定義檔

`controller/protocol/openapi.yaml` 是唯一的定義。檔案開頭寫了完整的呼叫慣例，重點如下：

- 61 個操作：後端 32 個（路徑 `/api/v1/…`），前端 29 個（路徑 `/app/v1/…` 只是名字，不會送出網路請求）。
- `x-model`：由哪一個 Model 回答。
- `x-safe: true`：這個 POST 不會改資料（目前沒有這種操作，查詢一律用 GET）。
- `x-offline: true`：離線時可以回最近一次的結果，回應會加上 `"stale": true`。
- 路徑裡的 `{參數}` 取自輸入的同名欄位；GET、DELETE 其餘欄位放網址參數，其他方法放 JSON 內容。
- GET 以外的請求都要帶 `X-Dbg-Csrf: 1`（防跨站請求）；登入狀態放在 HttpOnly Cookie。
- 錯誤一律是 `{"error": {"code", "message", "fields"}}`。前端 Model 丟出的錯誤也轉成同樣的格式。

改了定義檔之後執行 `npm run protocol`，重新產生 `controller/protocol/operations.js`（前端用的操作表）。

前端 Controller 對前端操作也做一次 JSON 轉換，所以 View 拿到的結果和走 HTTPS 時完全一樣：日期變字串、沒有 `undefined`、不會和 Model 共用物件。管理頁的 Controller 沒有前端 Model（`frontend: null`），呼叫前端操作會得到 `not_found`。

## 規則怎麼檢查

| 檢查 | 指令 | 內容 |
| --- | --- | --- |
| 分層 | `npm run check` | 見下方 |
| 定義檔與後端一致 | `go test ./controller/...` | 每個後端操作都有路由，路由也不能多；每個回應的狀態碼與格式都要符合定義檔，不能多出沒定義的欄位；每個後端操作至少有一個成功的回應被檢查過；`operations.js` 要和定義檔同步 |
| 定義檔與前端一致 | `npm test` | 前端 Model 的每個操作都要有實作，也不能多；每個前端操作的輸出（含錯誤）都要符合定義檔 |

`tools/check-architecture.js`（`npm run check`）檢查：

- import 方向：View 只能 import View；Controller 前端只能 import 自己；前端 Model 只能 import 自己與 Controller 的錯誤格式；只有 `main.js`、`console-main.js` 這兩個組裝檔可以同時認識三者，而且管理頁不能 import 前端 Model。
- 瀏覽器 API：只有 `https.js` 能連網，只有前端 Model 能用 localStorage 與 IndexedDB，只有離線快取與 Service Worker 能用 Cache Storage；Model 與 Controller 不能碰畫面。
- 操作名稱：View 與前端 Model 呼叫的每個操作都要在定義檔裡；管理頁與前端 Model 只能呼叫後端操作。
- Go 的 import 方向：後端 Model 不能依賴 Controller 或 View；定義檔不依賴任何一邊；`httpapi` 只能透過 `service` 使用後端 Model，不能直接碰資料庫，所以權限檢查不會被繞過。
- 不能用外部套件與動態 `import()`（建置只追蹤靜態 import）。

GitHub Actions 的「測試」流程在每次推送到 main 與每個 PR 都會跑上面全部的檢查與端對端測試。

## 怎麼新增功能

1. 在 `openapi.yaml` 加操作，決定 `x-model`：提供共用資料或需要驗證（登入、權限、寫入）的放後端，計算與只用裝置上資料的放前端。
2. `npm run protocol`。
3. 後端操作：在 `model/backend/service` 加方法（權限在這裡檢查），在 `controller/backend/httpapi/routes.go` 加路由，並在 `httpapi_test.go` 至少測一次成功的回應。前端操作：在 `model/frontend` 加實作，並在 `model/frontend/tests` 測試。
4. View 用 `call('新操作', 輸入)` 取得結果、重畫。
5. `npm run check`、`npm test`、`go test ./...`，畫面有變動時再跑 `npm run e2e`。

## 和第二版的差別

第一版是單檔的網頁原型。2026-12-17 的第二版把它重構成純前端的 MVC：Model、View、Controller 都是瀏覽器裡的 JavaScript 類別，課程資料是靜態 JSON（commit `982c09d`）。第三版改成上面的定義後：

- 課程資料搬到後端（Go＋D1），改由管理頁維護；查課、衝堂、門檻與河道排序在前端 Model 計算（2026-12-19 起，之前一度放在後端）。
- View 換成排版 C「今天首頁」，並新增公告河道與管理頁。
- 舊版的類別、彩蛋遊戲與逐步比對測試（`tests/e2e/parity.py` 等）已移除，改用 `tests/e2e/app.test.js`。
- 舊版存在瀏覽器裡的課表與收藏不會搬過來，第一次打開會是示範資料。
