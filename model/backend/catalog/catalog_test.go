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
	if !reflect.DeepEqual(r.Meetings[0].Periods, []int{1, 2}) || len(r.Validate()) != 0 {
		t.Errorf("同時用兩間教室的課應整理成不重複的節次：%v %v", r.Meetings[0].Periods, r.Validate())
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

func TestCodesAndETag(t *testing.T) {
	if got := catalog.DepartmentName("11140"); got != "護理系" {
		t.Errorf("系所：%s", got)
	}
	if got := catalog.SystemName("11140"); got != "四技" {
		t.Errorf("學制：%s", got)
	}
	depts, systems := catalog.Departments(), catalog.SystemCodes()
	if len(depts) != 16 || depts[0] != (catalog.Code{Code: "11", Name: "護理系"}) {
		t.Errorf("系所代碼表：%v", depts)
	}
	if len(systems) != 9 || systems[3] != (catalog.Code{Code: "4", Name: "四技"}) {
		t.Errorf("學制代碼表：%v", systems)
	}
	if got := catalog.ETag("1151", 1, 0); got != `"1151-1-0"` {
		t.Errorf("ETag %s", got)
	}
	if got := catalog.SlotText([]string{"3-7", "3-6", "1-2", "x"}); got != "週一第 2 節、週三第 6–7 節" {
		t.Errorf("時段文字：%s", got)
	}
}
