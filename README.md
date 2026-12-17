# 大表哥 課程查詢原型：專案包

北護「大表哥」課程查詢與預選系統的行動優先網頁原型（1,274 門課、示範帳號 林小安）。這個資料夾整理了本次對話建立的所有檔案與決策，可直接當作 claude.ai Project 的知識庫。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `docs/00-專案指示.md` | 貼到 Project「Instructions」的內容 |
| `docs/01-需求規格說明書.md` | 使用者提供的需求規格（桌面版版面的依據） |
| `docs/02-設計語言.md` | 版面、色彩、互動、動態、避免清單（含最新 OKLCH 配色） |
| `docs/03-對話整理.md` | 依時間排列的全部需求、做法、錯誤與修正、未解事項 |
| `docs/04-技術說明與部署.md` | 程式結構、建置、PWA 與 Cloudflare Workers 部署、測試方法 |
| `src/` | 原始碼：`app.js`、`app.css`、`data.json`（課程資料）、`template.html`、`build.py` |
| `dist/` | 可部署成品：`index.html`、`manifest.json`、`sw.js`、`icons/` |
| `reference/` | 原始單檔原型 `original-prototype.html` 與使用者附圖 |

## 建立 Project 的步驟

1. 在 claude.ai 建立新 Project，名稱例如「大表哥」。
2. 把 `docs/00-專案指示.md` 的內容貼到 Project 的 Instructions。
3. 把 `docs/` 內的 01–04 與 `src/app.js`、`src/app.css` 加入 Project knowledge。`data.json`（約 1 MB）與 `reference/original-prototype.html`（約 1 MB）太大，需要時再單獨上傳。
4. 之後在該 Project 內開新對話，就能延續這次的設計與程式。

## 重新建置

```
cd src && python3 build.py     # 輸出 ../dist/index.html
```

目前 `dist/index.html` 與重新建置的結果逐位元相同。部署時把整個 `dist/` 放到靜態主機的根目錄。

## 目前版本

- 網頁原型 artifact：https://claude.ai/artifact/2uUEnpVkBxE6NUvur6Jsyg
- 設計語言文件：https://claude.ai/artifact/U7EB6k3SGUQG6qPx5vXbiN（配色表仍是舊的 HSL 版，以本包的 `docs/02-設計語言.md` 為準）
- 部署範例：https://tabler.chillcrystal.workers.dev/
