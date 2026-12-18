package importer_test

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/importer"
)

func TestDiff(t *testing.T) {
	recs, err := fixture.Records()
	if err != nil {
		t.Fatal(err)
	}
	current := recs[:5]
	incoming := []catalog.Record{recs[0], recs[1], recs[2], recs[5]}
	incoming[1].Credits = 99
	withdrawn := map[string]bool{recs[3].ID: true, recs[2].ID: true}
	p := importer.Diff(current, withdrawn, incoming, []catalog.RowError{{Line: 9, Message: "x"}})
	want := importer.Counts{Added: 1, Changed: 2, Unchanged: 1, Removed: 1, Errors: 1}
	if p.Counts != want {
		t.Fatalf("統計 %+v，應為 %+v", p.Counts, want)
	}
	if p.Removed[0].ID != recs[4].ID || p.Added[0].ID != recs[5].ID {
		t.Fatalf("清單：%+v", p)
	}
	for _, c := range p.Changed {
		if c.ID == recs[1].ID && c.Fields["credits"][1] != 99 {
			t.Fatalf("異動欄位：%v", c.Fields)
		}
		if c.ID == recs[2].ID && c.Fields["withdrawn"] != [2]any{true, false} {
			t.Fatalf("重新上架：%v", c.Fields)
		}
	}
}

func TestParseJSONSeed(t *testing.T) {
	recs, _ := fixture.Records()
	rows := make([]any, 0, 3)
	for _, r := range recs[:3] {
		rows = append(rows, r.Row())
	}
	body, _ := json.Marshal(rows)
	got, errs, err := importer.Parse("json", append([]byte("\xef\xbb\xbf"), body...))
	if err != nil || len(errs) != 0 || len(got) != 3 || !got[2].Equal(recs[2]) {
		t.Fatalf("%v %v %d", err, errs, len(got))
	}
	if _, _, err := importer.Parse("xlsx", body); err == nil {
		t.Fatal("不支援的格式應回報錯誤")
	}
	if _, _, err := importer.Parse("json", []byte{0xff, 0xfe, 0x00}); err == nil || !strings.Contains(err.Error(), "UTF-8") {
		t.Fatalf("非 UTF-8 應回報：%v", err)
	}
}

func TestParseCSV(t *testing.T) {
	csv := "課號,班組,班級,課名,英文課名,系所代碼,年級,課別,學分,人數,週次,時數,教師,上課時間,備註,摘要\n" +
		"11140105501111,11,護英一11,英文一,Freshman English I,11140,1,通識必修,2,44,全18週,2.00,臺淑娟,週一 1-2 @G108,,\n" +
		"11140105601111,11,護英一11,英語聽講練習一,Lab,11140,1,通識必修,1,44,全18週,2.00,臺淑娟,\"[[1,[3,4],\"\"G108\"\"]]\",,\n" +
		"BAD,,,,x,11,1,必修,two,0,,,,週八 1,,\n" +
		"11140105701121,21,護英一21,英文二,E2,11140,1,通識必修,2,42,全18週,2.00,蘇琬婷,三6、7；五1~2(F605),,\n"
	got, errs, err := importer.Parse("csv", []byte(csv))
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 3 {
		t.Fatalf("應讀到 3 門，實際 %d；錯誤 %v", len(got), errs)
	}
	if len(errs) == 0 || errs[0].Line != 4 {
		t.Fatalf("第 4 列應有錯誤：%v", errs)
	}
	if !reflect.DeepEqual(got[0].Meetings, []catalog.Meeting{{Day: 1, Periods: []int{1, 2}, Room: "G108"}}) {
		t.Errorf("文字上課時間：%+v", got[0].Meetings)
	}
	if !reflect.DeepEqual(got[2].Meetings, []catalog.Meeting{{Day: 3, Periods: []int{6, 7}}, {Day: 5, Periods: []int{1, 2}, Room: "F605"}}) {
		t.Errorf("多段上課時間：%+v", got[2].Meetings)
	}
	if _, _, err := importer.Parse("csv", []byte("課名,學分\n英文,2\n")); err == nil || !strings.Contains(err.Error(), "開課代碼") {
		t.Fatalf("缺欄位應列出名稱：%v", err)
	}
}
