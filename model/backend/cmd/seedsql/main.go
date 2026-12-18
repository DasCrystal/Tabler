// seedsql 產生部署時寫入初始課程資料的 SQL，給 wrangler d1 execute --file 用。可以重複執行：已經有資料就不動。
//
//	go run ./model/backend/cmd/seedsql -o build/seed.sql
//	npx wrangler d1 execute tabler --remote --file build/seed.sql
package main

import (
	"flag"
	"log"
	"os"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

func main() {
	term := flag.String("term", fixture.Term, "學期代碼")
	in := flag.String("in", fixture.SeedPath(), "課程檔（原系統的 16 欄 JSON）")
	out := flag.String("o", "", "輸出檔；空白時印到標準輸出")
	flag.Parse()

	f, err := os.Open(*in)
	if err != nil {
		log.Fatal(err)
	}
	recs, rowErrs, err := catalog.ParseRows(f)
	f.Close()
	if err != nil {
		log.Fatal(err)
	}
	if len(rowErrs) > 0 {
		log.Fatalf("課程檔有 %d 列錯誤，第一個：%v", len(rowErrs), rowErrs[0])
	}
	stmts, err := store.SeedSQL(*term, recs, time.Now())
	if err != nil {
		log.Fatal(err)
	}
	var b strings.Builder
	b.WriteString("-- 大表哥 " + catalog.TermName(*term) + " 課程種子資料（" + time.Now().UTC().Format(time.RFC3339) + " 產生）\n")
	for _, s := range stmts {
		b.WriteString(s)
		b.WriteString(";\n")
	}
	if *out == "" {
		os.Stdout.WriteString(b.String())
		return
	}
	if err := os.WriteFile(*out, []byte(b.String()), 0o644); err != nil {
		log.Fatal(err)
	}
	log.Printf("寫入 %s：%d 門課、%d 句 SQL", *out, len(recs), len(stmts))
}
