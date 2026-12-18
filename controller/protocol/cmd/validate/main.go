// validate 用 Controller 的定義檔檢查一批回應，給 JavaScript 的測試用（前端 Model 的輸出也要符合定義檔）。
//
//	go run ./controller/protocol/cmd/validate < responses.json
//
// 輸入是 JSON 陣列：[{"op": "getHome", "status": 200, "body": {...}}, ...]。
// 每個不符合的回應印一行 JSON（{"index", "op", "error"}）；全部符合時不印東西、結束碼 0。
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"os"

	"github.com/DasCrystal/Tabler/controller/protocol"
)

func main() {
	spec, err := protocol.Load()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	in, err := io.ReadAll(os.Stdin)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	var batch []struct {
		Op     string          `json:"op"`
		Status int             `json:"status"`
		Body   json.RawMessage `json:"body"`
	}
	if err := json.Unmarshal(in, &batch); err != nil {
		fmt.Fprintln(os.Stderr, "輸入格式錯誤：", err)
		os.Exit(2)
	}
	failed := false
	enc := json.NewEncoder(os.Stdout)
	for i, r := range batch {
		body := []byte(r.Body)
		if string(body) == "null" {
			body = nil
		}
		if err := spec.ValidateResponse(r.Op, r.Status, body); err != nil {
			failed = true
			_ = enc.Encode(map[string]any{"index": i, "op": r.Op, "error": err.Error()})
		}
	}
	if failed {
		os.Exit(1)
	}
}
