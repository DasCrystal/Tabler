#!/bin/sh
# 在 Node 上執行 GOOS=js GOARCH=wasm 編出的測試。Go 的 wasm 執行器限制環境變數總長度，
# 所以只留下最基本的變數。用法：GOOS=js GOARCH=wasm go test -exec=tools/go_js_wasm_exec.sh ./...
exec env -i PATH="$PATH" HOME="$HOME" node "$(go env GOROOT)/lib/wasm/wasm_exec_node.js" "$@"
