package planner_test

import (
	"slices"
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/audit"
	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/planner"
)

func setup(t *testing.T) (*catalog.Catalog, *audit.Audit, []string) {
	t.Helper()
	cat, err := fixture.Catalog()
	if err != nil {
		t.Fatal(err)
	}
	return cat, audit.New(fixture.Student(cat)), fixture.DemoPlan(cat)
}

func TestEvaluateDemoPlan(t *testing.T) {
	cat, a, ids := setup(t)
	ev := planner.Evaluate(cat, append(slices.Clone(ids), "nope", ids[0]), a)
	if ev.Count != 5 || ev.Credits != 13 || ev.OverCap {
		t.Fatalf("統計：%+v", ev.Summary)
	}
	if !slices.Equal(ev.Missing, []string{"nope"}) || len(ev.IDs) != 5 {
		t.Fatalf("找不到的課：%v，有效：%v", ev.Missing, ev.IDs)
	}
	if !slices.Equal(ev.ConflictSlots, []string{"4-1", "4-2", "4-3", "4-4"}) {
		t.Fatalf("衝堂時段：%v", ev.ConflictSlots)
	}
	if len(ev.Conflicts) != 1 || len(ev.ConflictIDs) != 2 {
		t.Fatalf("衝堂：%+v", ev.Conflicts)
	}
	if len(ev.Progress) != 4 || ev.Progress[0].Add != 11 {
		t.Fatalf("門檻：%+v", ev.Progress)
	}
	if len(ev.Week) != 5 {
		t.Fatalf("每週：%+v", ev.Week)
	}
	thu := ev.Week[3]
	if thu.Day != 4 || thu.Free != 2 || thu.Classes != 3 {
		t.Errorf("週四：%+v", thu)
	}
}

func TestEvaluateWithoutStudent(t *testing.T) {
	cat, _, ids := setup(t)
	ev := planner.Evaluate(cat, ids, nil)
	if ev.Progress != nil || ev.Week != nil {
		t.Fatal("訪客不算門檻與每週狀況")
	}
}

func TestOverCap(t *testing.T) {
	cat, _, _ := setup(t)
	var ids []string
	for _, c := range cat.All() {
		if c.Credits >= 3 {
			ids = append(ids, c.ID)
		}
		if len(ids) == 9 {
			break
		}
	}
	if ev := planner.Evaluate(cat, ids, nil); !ev.OverCap {
		t.Fatalf("27 學分以上應超過上限：%d", ev.Credits)
	}
}

func TestSlotCandidates(t *testing.T) {
	cat, a, ids := setup(t)
	plan, _ := planner.Resolve(cat, ids)
	got := planner.SlotCandidates(cat, plan, a, "2-6")
	if len(got) == 0 || len(got) > planner.MaxCandidates {
		t.Fatalf("候選數 %d", len(got))
	}
	sawConflict := false
	for _, c := range got {
		if !c.Course.HasSlot("2-6") || slices.Contains(ids, c.Course.ID) || !a.IsForMe(c.Course) {
			t.Fatalf("%s 不該是候選", c.Course.Name)
		}
		if len(c.ConflictsWith) > 0 {
			sawConflict = true
		} else if sawConflict {
			t.Fatal("不會衝堂的課應排在前面")
		}
		if c.After.Count != 6 {
			t.Fatalf("加入後應有 6 門：%+v", c.After)
		}
	}
}

func TestSwapCandidatesResolveConflict(t *testing.T) {
	cat, a, ids := setup(t)
	plan, _ := planner.Resolve(cat, ids)
	from, _ := cat.Get("111400303012B0")
	got := planner.SwapCandidates(cat, plan, a, from)
	if len(got) != 5 {
		t.Fatalf("身體評估與實作應有 5 個其他班，實際 %d", len(got))
	}
	best := got[0]
	if len(best.ConflictsWith) != 0 || len(best.After.ConflictSlots) != 0 || best.After.Count != 5 {
		t.Fatalf("第一個候選應能解決衝堂：%+v", best)
	}
	for _, c := range got {
		if c.Course.Name != from.Name || c.Course.ID == from.ID {
			t.Fatalf("候選 %s %s", c.Course.Name, c.Course.ID)
		}
	}
}

func TestSlotText(t *testing.T) {
	if got := planner.SlotText([]string{"3-7", "3-6", "1-1", "3-9"}); got != "週一第 1 節、週三第 6–7、9 節" {
		t.Errorf("SlotText：%s", got)
	}
}
