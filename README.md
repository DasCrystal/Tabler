# 大表哥 課程查詢原型

北護「大表哥」課程查詢與預選系統的行動優先網頁原型（1,274 門課、示範帳號 林小安），也是可安裝、可離線使用的 PWA。

程式依嚴格 MVC 分層，用原生 JavaScript ES Modules 撰寫，不需要任何套件；分層規則有自動檢查，行為與重構前的單檔版本逐步比對一致。

## 快速開始

```
python3 -m http.server 8000 -d src    # 開發：瀏覽 http://localhost:8000/
python3 build.py                      # 建置 → dist/
npm test                              # 單元測試（Node 20 以上）
npm run check                         # 分層規則檢查
```

部署時把整個 `dist/` 放到靜態主機的根目錄。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `src/` | 原始碼：`index.html`、`css/app.css`、`data/courses.json`（課程資料）、`js/`（Model、View、Controller）、`sw.js`、`manifest.json`、`icons/` |
| `dist/` | 建置結果，可直接部署 |
| `build.py` | 建置腳本（只用 Python 標準函式庫） |
| `tools/check-architecture.js` | 分層規則檢查 |
| `tests/unit/` | 單元測試：Model、Controller、彩蛋遊戲、建置腳本 |
| `tests/e2e/` | 與重構前逐步比對、逐像素截圖比對、離線測試（Playwright） |
| `docs/00-專案指示.md` | 貼到 claude.ai Project「Instructions」的內容 |
| `docs/01-需求規格說明書.md` | 使用者提供的需求規格（桌面版版面的依據） |
| `docs/02-設計語言.md` | 版面、色彩、互動、動態、避免清單（含最新 OKLCH 配色） |
| `docs/03-對話整理.md` | 依時間排列的全部需求、做法、錯誤與修正、未解事項 |
| `docs/04-技術說明與部署.md` | 檔案結構、開發、建置、PWA 與 Cloudflare Workers 部署、測試 |
| `docs/05-MVC架構說明.md` | 分層與相依規則、操作流程、畫面更新規則、類別圖、動作一覽、修正的問題 |
| `reference/` | 原始單檔原型 `original-prototype.html` 與使用者附圖 |

## 在 claude.ai Project 延續開發

1. 建立 Project，把 `docs/00-專案指示.md` 的內容貼到 Instructions。
2. 把 `docs/` 內的 01–05 加入 Project knowledge。程式檔案較多，需要時再上傳相關的模組；`src/data/courses.json`（約 1 MB）與 `reference/original-prototype.html`（約 1 MB）太大，需要時再單獨上傳。

## 連結

- 網頁原型 artifact（重構前的版本）：https://claude.ai/artifact/2uUEnpVkBxE6NUvur6Jsyg
- 設計語言文件：https://claude.ai/artifact/U7EB6k3SGUQG6qPx5vXbiN（配色表仍是舊的 HSL 版，以 `docs/02-設計語言.md` 為準）
- 部署範例：https://tabler.chillcrystal.workers.dev/
