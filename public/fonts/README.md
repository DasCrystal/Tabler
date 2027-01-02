Noto Sans TC（400、700）和 Noto Serif TC（700、900），SIL Open Font License 1.1，取自 Google Fonts。
放在自己的網站上，是因為 Google Fonts 的樣式表每次內容不同、不能加 Subresource Integrity，CSP 也就得放行外部網站。
檔案依字元範圍切成 216 個 woff2，瀏覽器只下載畫面用到的字。樣式表是 public/css/fonts.css。

重新產生：用 Chrome 的 User-Agent 下載
https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@700;900&family=Noto+Sans+TC:wght@400;700&display=swap
把裡面每個 fonts.gstatic.com 的網址下載成 fonts/<字型>-<序號>.woff2（依第一次出現的順序編號），再把網址換成 /fonts/ 開頭。
這個資料夾不在 Service Worker 的清單裡，字型由瀏覽器的快取保存。
