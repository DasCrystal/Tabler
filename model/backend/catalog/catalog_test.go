package catalog_test

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
)

func TestSeedLoads(t *testing.T) {
	recs, err := fixture.Records()
	if err != nil {
		t.Fatal(err)
	}
	if len(recs) != 1274 {
		t.Fatalf("種子課程應有 1274 門，實際 %d", len(recs))
	}
}

func TestNewDerivesFields(t *testing.T) {
	r := catalog.Record{ID: "11140039401200", Name: "基本護理學與實作", DeptCode: "11140", Type: "專業必修", Grade: 2,
		Teacher: "王小明、陳大華", Meetings: []catalog.Meeting{{Day: 4, Periods: []int{1, 2, 4}, Room: "S401"}, {Day: 5, Periods: []int{6, 7}, Room: ""}}}
	c := catalog.New("1151", r, false, 1)
	if c.DeptName != "護理系" || c.System != "四技" {
		t.Errorf("系所與學制：%s %s", c.DeptName, c.System)
	}
	if !reflect.DeepEqual(c.Teachers, []string{"王小明", "陳大華"}) {
		t.Errorf("教師：%v", c.Teachers)
	}
	if !reflect.DeepEqual(c.Slots, []string{"4-1", "4-2", "4-4", "5-6", "5-7"}) {
		t.Errorf("時段：%v", c.Slots)
	}
	want := []catalog.Segment{{Day: 4, From: 1, To: 2, Room: "S401"}, {Day: 4, From: 4, To: 4, Room: "S401"}, {Day: 5, From: 6, To: 7}}
	if !reflect.DeepEqual(c.Segments, want) {
		t.Errorf("方塊：%v", c.Segments)
	}
	if !reflect.DeepEqual(c.Rooms, []string{"S401"}) {
		t.Errorf("教室：%v", c.Rooms)
	}
	if c.FirstMeetingOrder() != 401 {
		t.Errorf("排序值 %d", c.FirstMeetingOrder())
	}
}

func TestRunsAndSlotKeys(t *testing.T) {
	if got := catalog.Runs([]int{5, 1, 2, 3, 3}); !reflect.DeepEqual(got, [][2]int{{1, 3}, {5, 5}}) {
		t.Errorf("Runs %v", got)
	}
	if d, p, ok := catalog.ParseSlotKey("3-14"); !ok || d != 3 || p != 14 {
		t.Errorf("ParseSlotKey 3-14 → %d %d %v", d, p, ok)
	}
	for _, bad := range []string{"8-1", "1-15", "x", "1-0"} {
		if _, _, ok := catalog.ParseSlotKey(bad); ok {
			t.Errorf("%s 不應是合法時段", bad)
		}
	}
}

func TestRepeatedPeriodsForTwoRooms(t *testing.T) {
	r, err := catalog.ParseRow(json.RawMessage(`["211201769011C0","C0","x","環境永續與資訊科學","E","21120",1,"通識選修",2,40,"全18週","2.00","某師",[[2,[1,1,2,2],"F410,F602"]],"",""]`))
	if err != nil {
		t.Fatal(err)
	}
	c := catalog.New("1151", r, false, 1)
	if !reflect.DeepEqual(c.Slots, []string{"2-1", "2-2"}) || len(r.Validate()) != 0 {
		t.Errorf("同時用兩間教室的課應整理成不重複的節次：%v %v", c.Slots, r.Validate())
	}
}

func TestRowRoundTrip(t *testing.T) {
	recs, _ := fixture.Records()
	for _, r := range recs[:50] {
		raw, _ := json.Marshal(r.Row())
		back, err := catalog.ParseRow(raw)
		if err != nil {
			t.Fatal(err)
		}
		if !r.Equal(back) {
			t.Fatalf("%s 轉回來不同：%v", r.ID, r.Diff(back))
		}
	}
}

func TestParseRowErrors(t *testing.T) {
	cases := map[string]string{
		`[1,2,3]`: "16 個欄位",
		`["11140105501111","11","護英一11","英文一","E","11140","一","通識必修",2,44,"全18週","2.00","臺淑娟",[[1,[1,2],"G108"]],"",""]`: "年級",
		`["11140105501111","11","護英一11","英文一","E","11140",1,"通識必修",2,44,"全18週","2.00","臺淑娟",[[1,"1-2","G108"]],"",""]`:   "節次",
	}
	for in, want := range cases {
		_, err := catalog.ParseRow(json.RawMessage(in))
		if err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%s：錯誤應提到「%s」，實際 %v", in[:20], want, err)
		}
	}
}

func TestValidate(t *testing.T) {
	r := catalog.Record{ID: "1", Name: "", DeptCode: "111", Type: "必修", Credits: 30,
		Meetings: []catalog.Meeting{{Day: 9, Periods: []int{0}}, {Day: 1}}}
	problems := strings.Join(r.Validate(), "\n")
	for _, want := range []string{"開課代碼", "課名", "系所代碼", "課別", "學分", "星期 9", "節次 0", "缺少節次"} {
		if !strings.Contains(problems, want) {
			t.Errorf("應指出「%s」：\n%s", want, problems)
		}
	}
}

func TestParseRowsReportsDuplicates(t *testing.T) {
	row := `["11140105501111","11","護英一11","英文一","E","11140",1,"通識必修",2,44,"全18週","2.00","臺淑娟",[[1,[1,2],"G108"]],"",""]`
	recs, errs, err := catalog.ParseRows(strings.NewReader("[" + row + "," + row + "]"))
	if err != nil || len(recs) != 1 || len(errs) != 1 || errs[0].Line != 2 {
		t.Fatalf("recs=%d errs=%v err=%v", len(recs), errs, err)
	}
}

func TestDiff(t *testing.T) {
	a := catalog.Record{ID: "x", Name: "A", Credits: 2, Meetings: []catalog.Meeting{{Day: 1, Periods: []int{1}}}}
	b := a
	b.Credits = 3
	b.Meetings = []catalog.Meeting{{Day: 2, Periods: []int{1}}}
	d := a.Diff(b)
	if len(d) != 2 || d["credits"] != [2]any{2, 3} {
		t.Errorf("差異：%v", d)
	}
}

func TestCatalogLookups(t *testing.T) {
	cat, err := fixture.Catalog()
	if err != nil {
		t.Fatal(err)
	}
	c, ok := cat.Get("111400303012B0")
	if !ok || c.Name != "身體評估與實作" {
		t.Fatalf("找不到身體評估與實作（二Ｂ）")
	}
	alts := cat.Alternatives(c)
	if len(alts) != 5 {
		t.Errorf("身體評估與實作應有 5 個其他班，實際 %d", len(alts))
	}
	if cat.ETag() != `"1151-1-0"` {
		t.Errorf("ETag %s", cat.ETag())
	}
}
