package store_test

import (
	"context"
	"reflect"
	"testing"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
	"github.com/DasCrystal/Tabler/model/backend/fixture"
	"github.com/DasCrystal/Tabler/model/backend/store"
)

func TestSeedSQL(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	recs, err := fixture.Records()
	if err != nil {
		t.Fatal(err)
	}
	stmts, err := store.SeedSQL("1151", recs, now)
	if err != nil {
		t.Fatal(err)
	}
	for i, q := range stmts {
		if len(q) > 100_000 {
			t.Fatalf("第 %d 句 %d 位元組，超過 D1 上限", i, len(q))
		}
	}
	apply := func(stmts []string) {
		for i, q := range stmts {
			if _, err := s.SQL().ExecContext(ctx, q); err != nil {
				t.Fatalf("第 %d 句：%v", i, err)
			}
		}
	}

	// 中途失敗：只寫了一半的課程，學期還沒有資料
	apply(stmts[:len(stmts)/2])
	if tm, err := s.Term(ctx, "1151"); err != nil || tm.CurrentVersion != 0 {
		t.Fatalf("寫到一半不應生效：%+v %v", tm, err)
	}
	// 再執行一次完整的 SQL 會接著寫完
	apply(stmts)
	tm, err := s.Term(ctx, "1151")
	if err != nil || tm.CurrentVersion == 0 || !tm.IsDefault || tm.Rev != 1 {
		t.Fatalf("學期：%+v %v", tm, err)
	}
	rows, err := s.Courses(ctx, tm.CurrentVersion, true)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != len(recs) {
		t.Fatalf("課程數 %d，預期 %d", len(rows), len(recs))
	}
	for i := range recs {
		if !reflect.DeepEqual(rows[i].Record, recs[i]) {
			t.Fatalf("第 %d 門課不同：\n%+v\n%+v", i, rows[i].Record, recs[i])
		}
	}
	v, err := s.Version(ctx, tm.CurrentVersion)
	if err != nil || v.Status != "committed" || v.RowCount != len(recs) {
		t.Fatalf("版本：%+v %v", v, err)
	}

	// 已經有資料時再執行，什麼都不變
	apply(stmts)
	again, _ := s.Term(ctx, "1151")
	if again.CurrentVersion != tm.CurrentVersion || again.Rev != tm.Rev {
		t.Fatalf("重複執行改變了資料：%+v", again)
	}
	vs, _ := s.Versions(ctx, "1151", 10)
	if len(vs) != 1 {
		t.Fatalf("版本數 %d", len(vs))
	}
}

// 解碼課程目錄：含跳脫字元、emoji、數字字串、null 的資料都要和寫進去的一樣。
func TestCourseRowsRoundTrip(t *testing.T) {
	ctx := context.Background()
	s := open(t)
	recs, _ := fixture.Records()
	odd := recs[0]
	odd.ID = "ODD00000000000"
	odd.Name = `引號"與反斜線\以及 tab	和換行` + "\n" + `😀 與 \u 字樣`
	odd.Abstract = "</script> & <b>粗體</b> 'single' \x01"
	odd.Meetings = nil
	all := append([]catalog.Record{odd}, recs[:50]...)
	if err := s.EnsureTerm(ctx, "1151", "x", true, now); err != nil {
		t.Fatal(err)
	}
	v, err := s.CreateVersion(ctx, "1151", "test", 0, all, nil, now)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := s.Courses(ctx, v, true)
	if err != nil {
		t.Fatal(err)
	}
	for i := range all {
		want := all[i]
		if want.Meetings == nil {
			want.Meetings = []catalog.Meeting{}
		}
		if !reflect.DeepEqual(rows[i].Record, want) {
			t.Fatalf("第 %d 門課不同：\n%#v\n%#v", i, rows[i].Record, want)
		}
	}
	// 格式錯誤要回錯誤，不能 panic
	for _, bad := range []string{``, `[`, `[[`, `[["a"]]`, `[1]`, `{"a":1}`, `[["a","b","c","d","e","f",1,"t",1,1,"w","h","x",[[1,[1],"r"]],"n","a",0,1,null]] x`} {
		if _, err := store.DecodeCourses(bad); err == nil {
			t.Errorf("%q 應該回錯誤", bad)
		}
	}
	good := `[["a","b","c","d","e","f","2","t",1.0,null,"w","h","x",[[1,[3,1,3],"r"],[2,[]]],"n","a",1,3,"2026-12-18T10:00:00Z"]]`
	got, err := store.DecodeCourses(good)
	if err != nil || len(got) != 1 || got[0].Record.Grade != 2 || !got[0].Withdrawn || got[0].Rev != 3 || got[0].UpdatedAt == nil ||
		!reflect.DeepEqual(got[0].Record.Meetings[0].Periods, []int{1, 3}) || got[0].Record.Meetings[1].Room != "" {
		t.Fatalf("%+v %v", got, err)
	}
}
