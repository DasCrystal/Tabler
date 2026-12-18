package search_test

import (
	"slices"
	"strings"
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/search"
)

func load(t *testing.T) *catalog.Catalog {
	t.Helper()
	cat, err := fixture.Catalog()
	if err != nil {
		t.Fatal(err)
	}
	return cat
}

func all(t *testing.T, cat *catalog.Catalog, cr search.Criteria, ctx search.Context) []search.Item {
	t.Helper()
	cr.Limit = search.MaxLimit
	var out []search.Item
	for {
		r := search.Run(cat, cr, ctx)
		out = append(out, r.Items...)
		if len(out) >= r.Total || len(r.Items) == 0 {
			return out
		}
		cr.Offset += len(r.Items)
	}
}

func TestKeywordSearchesEverywhere(t *testing.T) {
	cat := load(t)
	got := all(t, cat, search.Criteria{Q: "解剖", Dept: "99", Grades: []int{4}}, search.Context{})
	if len(got) != 19 {
		t.Fatalf("關鍵字「解剖」應忽略系所年級、找到 19 門，實際 %d", len(got))
	}
	two := all(t, cat, search.Criteria{Q: "解剖 實驗"}, search.Context{})
	for _, it := range two {
		if !strings.Contains(it.Course.SearchText(), "實驗") {
			t.Fatalf("多個關鍵字要全部符合：%s", it.Course.Name)
		}
	}
	if len(two) == 0 || len(two) >= len(got) {
		t.Fatalf("「解剖 實驗」應比「解剖」少：%d", len(two))
	}
	room := all(t, cat, search.Criteria{Q: "b113"}, search.Context{})
	if len(room) == 0 {
		t.Fatal("可以用教室（不分大小寫）找課")
	}
}

func TestGeneralCoursesIgnoreDeptWhenTypeSelected(t *testing.T) {
	cat := load(t)
	mine := all(t, cat, search.Criteria{Dept: "11140", Grades: []int{2}}, search.Context{})
	for _, it := range mine {
		if it.Course.DeptCode != "11140" || it.Course.Grade != 2 {
			t.Fatalf("本系二年級不該出現 %s", it.Course.Name)
		}
	}
	ge := all(t, cat, search.Criteria{Dept: "11140", Grades: []int{2}, Types: []string{"通識選修"}}, search.Context{})
	if len(ge) != 22 {
		t.Fatalf("選了通識選修時應列出全校 22 門通識選修，實際 %d", len(ge))
	}
}

func TestForMeNeedsStudent(t *testing.T) {
	cat := load(t)
	if r := search.Run(cat, search.Criteria{ForMe: true}, search.Context{}); r.Total != 0 {
		t.Fatalf("沒有學生資料時「適合我」應為空：%d", r.Total)
	}
	student := fixture.Student(cat)
	plan := fixture.DemoPlan(cat)
	got := all(t, cat, search.Criteria{ForMe: true}, search.Context{Plan: plan, Student: student})
	if len(got) == 0 {
		t.Fatal("示範學生應有適合的課")
	}
	for _, it := range got {
		if it.InPlan || slices.Contains(student.Passed, it.Course.Name) || it.Contribution == nil {
			t.Fatalf("%s 不該出現或缺少門檻貢獻", it.Course.Name)
		}
	}
}

func TestNoConflictKeepsPlannedCourses(t *testing.T) {
	cat := load(t)
	plan := fixture.DemoPlan(cat)
	got := all(t, cat, search.Criteria{Dept: "11140", Grades: []int{2}, NoConflict: true}, search.Context{Plan: plan})
	inPlan := 0
	for _, it := range got {
		if it.InPlan {
			inPlan++
			continue
		}
		if len(it.ConflictsWith) > 0 {
			t.Fatalf("%s 會衝堂", it.Course.Name)
		}
	}
	if inPlan != 5 { // 示範課表的 5 門都是護理系四技二年級開的課
		t.Fatalf("課表裡的課應保留：%d", inPlan)
	}
}

func TestSlotDayAndWithin(t *testing.T) {
	cat := load(t)
	for _, it := range all(t, cat, search.Criteria{Slot: "3-6"}, search.Context{}) {
		if !it.Course.HasSlot("3-6") {
			t.Fatalf("%s 沒有週三第 6 節", it.Course.Name)
		}
	}
	r := search.Run(cat, search.Criteria{Day: 2, Sort: "time"}, search.Context{})
	sum := 0
	for d := 1; d <= 7; d++ {
		sum += r.DayCounts[d]
	}
	if r.DayCounts[2] != r.Total || sum < cat.Len() {
		t.Fatalf("每天的門數：%v，週二 %d 門", r.DayCounts, r.Total)
	}
	within := []string{"1-1", "1-2", "1-3", "1-4"}
	for _, it := range all(t, cat, search.Criteria{Within: within}, search.Context{}) {
		for _, k := range it.Course.Slots {
			if !slices.Contains(within, k) {
				t.Fatalf("%s 超出選取的時段", it.Course.Name)
			}
		}
	}
}

func TestSortAndPaging(t *testing.T) {
	cat := load(t)
	r := search.Run(cat, search.Criteria{Sort: "credits", Limit: 20}, search.Context{})
	for i := 1; i < len(r.Items); i++ {
		if r.Items[i-1].Course.Credits < r.Items[i].Course.Credits {
			t.Fatal("學分多的應在前面")
		}
	}
	page2 := search.Run(cat, search.Criteria{Sort: "credits", Limit: 20, Offset: 20}, search.Context{})
	if page2.Total != r.Total || page2.Items[0].Course.ID == r.Items[0].Course.ID {
		t.Fatal("第二頁應接在第一頁後面")
	}
	past := search.Run(cat, search.Criteria{Offset: 99999}, search.Context{})
	if len(past.Items) != 0 || past.Total != cat.Len() {
		t.Fatalf("超過最後一頁應回傳空的一頁：%d/%d", len(past.Items), past.Total)
	}
	big := search.Run(cat, search.Criteria{Limit: 5000, Sort: "nope"}, search.Context{})
	if big.Limit != search.MaxLimit || len(big.Items) != search.MaxLimit {
		t.Fatalf("每頁上限 %d：%d", search.MaxLimit, big.Limit)
	}
	day := search.Run(cat, search.Criteria{Day: 3, Sort: "time", Limit: 100}, search.Context{})
	first := func(c *catalog.Course) int {
		best := 99
		for _, m := range c.Meetings {
			if m.Day == 3 {
				best = min(best, slices.Min(m.Periods))
			}
		}
		return best
	}
	for i := 1; i < len(day.Items); i++ {
		if first(day.Items[i-1].Course) > first(day.Items[i].Course) {
			t.Fatal("依星期列出時要照那天的節次排序")
		}
	}
}

func TestWithdrawnHidden(t *testing.T) {
	recs, _ := fixture.Records()
	courses := []*catalog.Course{catalog.New("1151", recs[0], true, 2), catalog.New("1151", recs[1], false, 1)}
	cat := catalog.NewCatalog("1151", 1, 1, courses)
	if r := search.Run(cat, search.Criteria{}, search.Context{}); r.Total != 1 {
		t.Fatalf("已下架的課不該出現：%d", r.Total)
	}
	if r := search.Run(cat, search.Criteria{IncludeWithdrawn: true}, search.Context{}); r.Total != 2 {
		t.Fatalf("管理用查詢要含已下架：%d", r.Total)
	}
}
