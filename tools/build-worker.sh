#!/bin/sh
# 建置後端 Worker：Go → WebAssembly，以及部署時寫入初始課程資料的 SQL。輸出到 build/。
#
#   sh tools/build-worker.sh
#
# build/runtime.mjs、wasm_exec.js              workers-go 產生的 Worker 外殼
# build/worker.mjs                             controller/backend/cmd/worker/worker.mjs（同一個 isolate 共用已啟動的 Go）
# build/app.wasm                               controller/backend/cmd/worker（後端 Model＋Controller 後端）
# build/seed.sql                               model/backend/cmd/seedsql（資料庫是空的時才會寫入）
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
go run github.com/syumai/workers-go/cmd/workers-assets-gen -mode=go -o build
cp controller/backend/cmd/worker/worker.mjs build/worker.mjs
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o build/app.wasm ./controller/backend/cmd/worker
go run ./model/backend/cmd/seedsql -o build/seed.sql
echo "Worker：build/app.wasm $(du -h build/app.wasm | cut -f1)（壓縮後約 $(gzip -c build/app.wasm | wc -c | awk '{printf "%.1f MB", $1/1048576}')）"
