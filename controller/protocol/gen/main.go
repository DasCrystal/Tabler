// gen 從 openapi.yaml 產生前端用的操作表 operations.js。
package main

import (
	"log"
	"os"

	"github.com/DasCrystal/Tabler/controller/protocol"
)

func main() {
	spec, err := protocol.Load()
	if err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile("operations.js", spec.OperationsJS(), 0o644); err != nil {
		log.Fatal(err)
	}
	log.Printf("寫入 operations.js：%d 個操作", len(spec.Operations()))
}
