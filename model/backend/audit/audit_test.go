package audit_test

import (
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
)

func course(id, name, dept, typ string, grade, credits int) *catalog.Course {
	return catalog.New("1151", catalog.Record{ID: id, Name: name, DeptCode: dept, Type: typ, Grade: grade, Credits: credits,
		Meetings: []catalog.Meeting{{Day: 1, Periods: []int{1}}}}, false, 1)
}

func TestNilProfileIsGuest(t *testing.T) {
	if audit.New(nil) != nil {
		t.Fatal("沒有學生資料時應為 nil")
	}
	var a *audit.Audit
	if a.IsPassed(course("1", "x", "11140", "專業必修", 1, 2)) || a.IsForMe(course("1", "x", "11140", "專業必修", 1, 2)) {
		t.Fatal("訪客不應有修課紀錄")
	}
}

func TestCategoryAndContribution(t *testing.T) {
	a := audit.New(&audit.Profile{Dept: "11140", Grade: 2, Passed: []string{"化學"},
		Requirements: []audit.Requirement{{Category: "專業必修", Have: 30, Need: 84}, {Category: "專業選修", Have: 16, Need: 16},
			{Category: "通識", Have: 14, Need: 30}, {Category: "自由選修", Have: 4, Need: 10}}})
	cases := []struct {
		c        *catalog.Course
		status   audit.Status
		category string
		need     int
	}{
		{course("1", "化學", "11140", "專業必修", 1, 2), audit.StatusPassed, "", 0},
		{course("2", "病理學", "11140", "專業必修", 2, 2), audit.StatusCounts, "專業必修", 54},
		{course("3", "性別與健康照護", "11140", "專業選修", 1, 2), audit.StatusComplete, "專業選修", 0},
		{course("4", "國防科技", "22140", "通識選修", 2, 2), audit.StatusCounts, "通識", 16},
		{course("5", "R語言", "43160", "專業選修", 1, 2), audit.StatusCounts, "自由選修", 6},
		{course("6", "護理學導論", "11120", "專業必修", 1, 2), audit.StatusCounts, "專業必修", 54}, // 同系不同學制仍算本系
	}
	for _, tc := range cases {
		got := a.ContributionOf(tc.c)
		if got.Status != tc.status || got.Category != tc.category || got.Need != tc.need {
			t.Errorf("%s：%+v", tc.c.Name, got)
		}
	}
}

func TestProgressCountsSameNameOnce(t *testing.T) {
	a := audit.New(&audit.Profile{Dept: "11140", Grade: 2, Requirements: []audit.Requirement{{Category: "專業必修", Have: 30, Need: 84}, {Category: "通識", Have: 14, Need: 30}}})
	plan := []*catalog.Course{course("1", "病理學", "11140", "專業必修", 2, 2), course("2", "病理學", "11140", "專業必修", 2, 2),
		course("3", "藥理學", "11140", "專業必修", 2, 3), course("4", "環境教育", "11140", "通識必修", 2, 2)}
	got := a.Progress(plan)
	if got[0].Add != 5 || got[1].Add != 2 {
		t.Errorf("進度：%+v", got)
	}
}

func TestForMe(t *testing.T) {
	cat, err := fixture.Catalog()
	if err != nil {
		t.Fatal(err)
	}
	a := audit.New(fixture.Student(cat))
	n := 0
	for _, c := range cat.All() {
		if a.IsForMe(c) {
			n++
			if a.IsPassed(c) || !(c.Type == "通識選修" || (c.DeptCode == "11140" && c.Grade == 2)) {
				t.Fatalf("%s 不該算適合我", c.Name)
			}
		}
	}
	if n == 0 {
		t.Fatal("示範學生應有適合的課")
	}
}
