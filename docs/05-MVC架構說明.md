# MVC 架構說明

這份文件說明重構後的程式結構：分成哪幾層、每層負責什麼、一個操作怎麼走完一圈、怎麼確認規則沒被破壞，以及重構時順手修正的問題。建置、部署與測試指令見 `04-技術說明與部署.md`。

## 為什麼重構

重構前全部邏輯在 `src/app.js` 一個 IIFE（約 1,000 行）裡：狀態物件 `S`、HTML 字串、事件處理、localStorage 混在一起，改一處很難知道會影響哪裡，也沒辦法自動測試。

重構後拆成 73 個原生 ES Module（不需要任何套件），畫面與操作和重構前一致：15 個操作情境共 190 步逐步比對相同，15 個畫面逐像素截圖相同（差異只有下面列出的修正）。

- Model 完全不碰瀏覽器，可以直接在 Node 裡測試。
- View 只負責畫面，並把使用者的操作翻成「動作」；不知道資料怎麼存、規則怎麼算。
- Controller 處理動作：改 Model、請 View 開選單或顯示訊息。
- 相依方向由 `tools/check-architecture.js` 檢查，違反就失敗。

## 分層與相依規則

| 層 | 資料夾 | 負責 | 可以 import | 不能使用 |
| --- | --- | --- | --- | --- |
| Core | `src/js/core/` | 通知機制 `Observable`、動作路由 `ActionRouter` | core | 瀏覽器 API、計時器 |
| Model | `src/js/model/` | 資料與規則：課程、搜尋、預選方案、收藏、登入、畢業門檻、遊戲規則 | core、model | DOM、儲存空間、網路、計時器 |
| View | `src/js/view/` | 產生 HTML、浮層、動畫；把點擊、輸入、拖曳翻成動作 | view | 儲存空間、網路 |
| Controller | `src/js/controller/` | 處理動作、組畫面資料、決定何時重畫 | core、model、controller、`view/format.js` | DOM、儲存空間、網路 |
| Infra | `src/js/infra/` | localStorage、讀取課程資料、註冊 Service Worker | core、infra | 不限 |
| 組裝 | `src/js/main.js` | 建立所有物件並接線，唯一同時認識三層的地方 | 全部 | 不限 |

- `view/format.js` 是把星期、節次、學分組成文字的純函式。Controller 組訊息（例如「改為 護四二Ｂ（週一 3–4 節）」）時要用，所以允許 import；它本身也被檢查不能碰瀏覽器。Controller 不 import 任何 View 類別，View 物件由 main.js 傳入。
- Model 需要存檔時（登入狀態、收藏、方案、最高分、花紋方向），用 main.js 注入的 `KeyValueStore`（`infra/storage.js`）；測試時換成記憶體版本。
- View 拿到的課程是凍結的唯讀物件，只讀不改。
- 不能 import 外部套件。

## 一個操作的流程

以「在查課結果按加入課表」為例：

```mermaid
sequenceDiagram
  actor U as 使用者
  participant V as AppView
  participant R as ActionRouter
  participant C as PlanController
  participant M as PlanBook
  participant A as AppController
  U->>V: 點「加入課表」（data-act="plan.add"）
  V->>R: plan.add {id}
  R->>C: add({id})
  C->>M: add(id)
  M-->>A: 通知 {type: 'plan'}，記下「課表變了」
  C->>A: notice("已加入 生理學") 先 flush()
  A->>V: render(畫面資料)、renderBar(導覽列資料)
  C->>V: toast("已加入 生理學")
  R->>A: afterDispatch → flush()（已畫過，略過）
```

1. View 把 DOM 事件翻成「動作名稱＋參數」：有 `data-act` 的按鈕、表單送出、輸入框、拖曳、鍵盤。
2. main.js 把 View 的動作接到 `ActionRouter`，交給登記這個動作的 Controller。
3. Controller 改 Model；Model 用 `notify()` 通知訂閱者。
4. `AppController` 訂閱了 Model，收到通知只記下「哪一類資料變了」。
5. 每個動作處理完，`ActionRouter` 呼叫 `afterDispatch` → `AppController.flush()`，依變更一次畫完。
6. View 依畫面資料產生 HTML，保留焦點與輸入游標。

## 畫面更新規則

由 `AppController` 統一決定：

| 這次動作的變更 | 做法 |
| --- | --- |
| 只有關鍵字 | 只重畫查課結果，不重建輸入框，不會打斷中文輸入法 |
| 詳細資料分頁、結果載入段數 | 不重畫整頁；Controller 直接請 View 切換分頁或接上下一段卡片 |
| 其他（條件、課表、收藏、登入、換頁） | 重畫整頁與導覽列；詳細資料彈窗開著時同步更新它的按鈕 |
| 彩蛋進行中 | 暫停重畫，離開後一次補畫 |

- 同一個動作改了好幾個 Model，只重畫一次。
- 換頁時背景花紋轉 45 度；從導覽列換頁時新舊頁面左右滑動。
- 操作後的強調動畫（課表方塊閃一下、愛心彈一下、數字跳一下）1.3 秒後清掉，清掉時不重畫（和重構前相同）。
- `Controller.notice(訊息)` 先畫完再顯示訊息，訊息的配色跟著新頁面。

## 類別圖

三層怎麼接在一起：

```mermaid
classDiagram
  direction LR
  class AppView {
    +onAction(handler)
    +render(screen, options)
    +renderResults(data)
    +toast(message)
  }
  class ActionRouter {
    +registerAll(actions)
    +dispatch(name, params)
    +afterDispatch(fn)
  }
  class Controller {
    +actions()
    +notice(message)
  }
  class AppController {
    +registerPages(pages, results)
    +flush()
  }
  class Observable {
    +subscribe(fn)
    +notify(change)
  }
  AppView ..> ActionRouter : 動作（main.js 接線）
  ActionRouter ..> Controller : 交給負責的 Controller
  ActionRouter ..> AppController : 處理完 flush()
  Controller --> Observable : 改 Model
  AppController ..> Observable : 訂閱變更
  AppController --> AppView : 重畫
  Controller --> AppView : 選單、彈窗、訊息
```

Model：

```mermaid
classDiagram
  direction LR
  class Observable {
    +subscribe(fn)
    +notify(change)
  }
  class CourseCatalog {
    +get(id)
    +otherSections(course)
    +sectionStartingAt(course, day, period)
  }
  Observable <|-- SearchCriteria
  Observable <|-- PlanBook
  Observable <|-- Favorites
  Observable <|-- Session
  Observable <|-- UiState
  Observable <|-- PatternDirection
  Observable <|-- GameModel
  GameModel <|-- LensGame
  GameModel <|-- CatchGame
  GameModel <|-- BeatGame
  GameModel <|-- RoamGame
  GameModel <|-- MemoryGame
  GameModel <|-- StackGame
  GameModel <|-- BreakoutGame
  PlanBook --> CourseCatalog
  Favorites --> CourseCatalog
  GraduationAudit --> Session
  UserDataStore ..> PlanBook : 存檔
  UserDataStore ..> Favorites : 存檔
  UserDataStore ..> Session : 存檔
```

Controller 與 View：

```mermaid
classDiagram
  direction LR
  Controller <|-- QueryController
  Controller <|-- PlanController
  Controller <|-- FavoritesController
  Controller <|-- AuthController
  Controller <|-- AccountController
  Controller <|-- NavigationController
  Controller <|-- IClassController
  Controller <|-- PortfolioController
  Controller <|-- EggController
  AppView *-- NavBar
  AppView *-- Popover
  AppView *-- SheetHost
  AppView *-- Toast
  AppView *-- Background
  AppView *-- PageTransition
  AppView *-- BoardDrag
  AppView *-- EggView
```

AppController 不繼承 Controller：它不處理使用者的操作（只有系統切換深淺色的 `app.refresh`），負責的是重畫。

## 資料夾地圖

```
src/
  index.html              外殼（開發時直接開 src/；建置時改寫成 dist/index.html）
  css/app.css             全部樣式（重構沒有改）
  data/courses.json       1,274 門課（重構沒有改）
  sw.js                   Service Worker 範本（建置時填入版本與快取清單）
  manifest.json、icons/   PWA
  js/
    main.js               組裝
    core/                 Observable、ActionRouter
    infra/                storage（localStorage／記憶體）、courseSource（讀課程資料）、serviceWorker
    model/
      Course.js           一門課：解析時段、教師、教室
      CourseCatalog.js    全校課程：查詢、同科目其他班、拖曳換班的目標格子
      schedule.js         星期、節次、上課時間
      codes.js            學期、系所、學制、年級、課別的代碼與選項
      SearchCriteria.js   查課條件：多選、時段、空堂、關鍵字、排序
      courseSearch.js     依條件篩選與排序；某一節可修的課
      PlanBook.js         預選方案：加入、換班、衝堂、學分、複製、刪除
      Favorites.js        我的最愛：待移除、復原、永久移除
      Session.js          登入、訪客、聯絡信箱、密碼規則
      GraduationAudit.js  畢業門檻與每門課的貢獻
      UiState.js          目前頁面、iClass 課程、手機課表的星期、詳細資料分頁、載入段數、強調動畫
      IClassFeed.js       iClass 摘要（示範資料）
      PortfolioDirectory.js  e-profolio 項目（示範資料）
      PatternDirection.js 背景花紋方向
      EggScores.js        彩蛋最高分
      UserDataStore.js    存檔（沿用重構前的鍵與格式）
      demo/               示範學生、iClass、e-profolio 資料
      games/              7 款彩蛋遊戲的規則（GameModel 與子類別）
    view/
      AppView.js          View 的入口：畫頁面、浮層；事件 → 動作
      pages/              7 個頁面模板：輸入畫面資料，輸出 HTML
      components/         導覽列、課程卡片、共用元件
      overlays/           下拉選單、底部彈窗、訊息
      sheets/             詳細資料、空堂找課、永久刪除確認、時段選擇器
      effects/            背景花紋、換頁轉場、週課表拖曳
      egg/                彩蛋畫布與各遊戲的畫法
      format.js、icons.js、html.js   文字格式、圖示、跳脫
    controller/           10 個 Controller 與畫面資料組裝（viewData.js）
tools/check-architecture.js   分層規則檢查
tests/unit/                   Node 單元測試
tests/e2e/                    與重構前逐步比對、截圖比對、離線測試
build.py                      建置 → dist/
```

## 使用案例與 Controller

| 使用案例（需求規格） | Controller | 主要的 Model |
| --- | --- | --- |
| UC-01 登入與管理個人帳號 | AuthController、AccountController | Session |
| UC-05 查詢課程 | QueryController | SearchCriteria、courseSearch、CourseCatalog |
| UC-06 看大綱與畢業門檻貢獻 | QueryController（詳細資料） | CourseCatalog、GraduationAudit |
| UC-07 收藏課程 | FavoritesController | Favorites |
| UC-08 預選課模擬 | PlanController | PlanBook、CourseCatalog |
| UC-09 行動版跨系統切換 | NavigationController、IClassController、PortfolioController | UiState、IClassFeed、PortfolioDirectory |
| 彩蛋遊戲（設計語言） | EggController | games/、EggScores |
| 畫面更新、深淺色切換 | AppController | 全部 |

UC-02～UC-04（管理者）不在原型範圍內。

## 動作一覽

View 送出的 49 個動作。按鈕上的 `data-act` 就是動作名稱，其他 `data-*` 屬性是參數。

| 動作 | 參數 | 說明 |
| --- | --- | --- |
| `nav.go` | `v`、`source` | 換頁；從導覽列點時 `source` 為 `bar`（滑動轉場、再點一次捲回頂端） |
| `app.refresh` | | 系統切換深淺色，整頁重畫 |
| `query.select` | `k` | 開啟條件的下拉選單 |
| `query.choose` | `key`、`value`、`toggle` | 選了選單的選項；多選條件點勾選框時 `toggle` 為 true，選單不關 |
| `query.picker` | | 開啟時段選擇器 |
| `query.applyTime` | `slots`、`mode` | 套用時段（不限／我的空堂／指定時段） |
| `query.keyword` | `value` | 關鍵字（輸入停 150 毫秒或選字完成後送出） |
| `query.more` | | 捲到結果底部，再載入 10 門 |
| `query.focusSlot` | `d`、`p` | 迷你課表點空堂：只看那一節 |
| `query.clearSlot` | | 取消只看那一節 |
| `course.open` | `id` | 開啟課程詳細資料 |
| `course.tab` | `id`、`tab` | 切換詳細資料分頁（`abs`、`note`、`info`） |
| `course.search` | `kw` | 在詳細資料點班級、教師或教室：用它搜尋 |
| `fav.toggle` | `id` | 收藏或取消收藏 |
| `fav.pend` | `id` | 標為待移除 |
| `fav.undo` | `id` | 復原待移除 |
| `fav.confirmPurge` | | 永久刪除前的確認彈窗 |
| `fav.purge` | | 永久刪除待移除的收藏 |
| `fav.addAll` | | 收藏全部加入目前方案 |
| `fav.copy` | | 複製收藏的課號 |
| `plan.add` | `id` | 加入課表（同科目的其他班會被換掉） |
| `plan.remove` | `id` | 移出課表 |
| `plan.clear` | | 清空目前方案 |
| `plan.select` | `v` | 切換方案 |
| `plan.duplicate` | | 複製成新方案 |
| `plan.delete` | | 刪除目前方案 |
| `plan.move` | `id` | 開啟換班選單 |
| `plan.swap` | `from`、`to` | 換到同科目其他班 |
| `plan.drop` | `id`、`d`、`p` | 週課表拖曳放下 |
| `plan.day` | `v` | 手機版課表切換星期 |
| `plan.emptySlot` | `d`、`p` | 點空堂：列出那一節可修的課 |
| `plan.copy` | | 複製課號 |
| `iclass.open` | `id` | 進入 iClass 某門課 |
| `iclass.all` | | 回到全部課程 |
| `portfolio.open` | `t`、`go` | e-profolio 項目；有 `go` 就跳到該頁，否則提示正式版會開啟的系統 |
| `auth.showLogin` | | 前往登入頁 |
| `auth.login` | `id`、`password` | 登入 |
| `auth.guest` | | 以訪客身分查課 |
| `auth.logout` | | 登出 |
| `account.email` | `value` | 儲存聯絡信箱 |
| `account.password` | `current`、`next`、`confirm` | 修改密碼（原型不會真的改） |
| `egg.toggle` | | 點頁首大圖示：進入或離開彩蛋 |
| `egg.exit` | | Esc、返回手勢 |
| `egg.frame` | `dt`、`drag` | 每一幀：經過秒數、這一幀的滑動距離 |
| `egg.tap` | `x`、`y` | 單點 |
| `egg.hold` | `on` | 原地長按開始或結束 |
| `egg.pause` | | 暫停鍵 |
| `egg.resume` | | 暫停時點畫面繼續 |
| `egg.restart` | | 結束後點畫面重新開始 |

## 存檔

沿用重構前的 localStorage 鍵與格式，舊版存下的收藏與課表照樣讀得到。

| 鍵 | 內容 | 負責的 Model |
| --- | --- | --- |
| `dabiaoge-proto-v4` | `{ user: 's' 或 null, favs, plans, plan, email }`（`email` 是新增的欄位） | UserDataStore |
| `bgstep` | 背景花紋方向（0–7） | PatternDirection |
| `egg-best` | 各頁彩蛋最高分 | EggScores |

## 怎麼新增功能

- **新的查課條件**：選項加在 `model/codes.js`，規則加在 `SearchCriteria` 與 `courseSearch`，先寫單元測試；`QueryController.pageData()` 帶出去，`view/pages/QueryPage.js` 畫出來。
- **新的按鈕**：View 在按鈕加 `data-act="功能.動詞"` 與參數；在負責的 Controller 的 `actions()` 登記同名的動作。`npm run check` 會確認兩邊對得上。
- **新的頁面**：`view/pages/` 加模板（輸入畫面資料、輸出 HTML），登記在 `AppView.js` 的 `TEMPLATES`；新增或沿用 Controller 提供 `pageData()`，在 main.js 的 `registerPages` 登記；`UiState` 的頁面順序決定導覽列與轉場方向。
- **要存檔的資料**：Model 透過注入的 `KeyValueStore` 讀寫，不要直接用 localStorage。

## 重構時修正的問題

逐步比對（`tests/e2e/parity.py`）把這些列為預期中的差異：

1. 刪除方案後再「複製成新方案」，新方案用「方案數＋1」的字母命名，會蓋掉還在的方案（例如刪掉方案 B 後新增，蓋掉方案 C）。現在用第一個沒用過的字母。
2. 關鍵字比對課號時沒有統一大小寫（課名、教室都有）。現在一律不分大小寫；目前資料的課號都是數字，畫面上看不出差別。
3. 永久刪除收藏的確認彈窗，「取消」按鈕沒有作用。現在會關閉彈窗。
4. 聯絡信箱儲存後重新整理就回到預設值。現在會存檔。
5. 時段選擇器打開時，焦點落在關閉鈕（設定焦點時其他按鈕還沒畫出來）。現在落在目前選的條件。
6. 背景花紋方向的存檔若是無效值，花紋方向會一直是 NaN。現在視為重新開始。
7. 系統設定「減少動態」時，從導覽列換頁不會捲回頂端。現在會。
8. `<html>` 沒有 `lang`，瀏覽器不知道是繁體中文，部分字形會用到其他語系的寫法。現在是 `lang="zh-Hant"`。
9. 收藏「全部加入課表」在沒有新加入時也重畫整頁，鍵盤焦點掉到頁面最上方。現在只顯示訊息。
10. 最愛頁彩蛋（愛心節拍）點錯時扣兩條命：點錯扣一次，圈又被當成逾時再扣一次。現在扣一條。
11. Service Worker 會把錯誤頁面（例如 404）存成離線頁面。現在只存成功的回應。

保留的行為：有關鍵字時，查課不看系所、學制、年級條件（搜尋全校），和重構前相同。
