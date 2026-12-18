// Package audit 是畢業門檻：一門課計入哪一類、還差多少學分（UC-06、FR-GRD）。
//
// 學生資料（系所、年級、已修課程、畢業條件）由前端從學校系統取得後隨請求送來，
// 伺服器只拿來計算，不保存。
package audit

import (
	"strings"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Requirement 是一類畢業條件。
type Requirement struct {
	Category string `json:"category"` // 專業必修、專業選修、通識、自由選修
	Have     int    `json:"have"`     // 已修學分
	Need     int    `json:"need"`     // 應修學分
}

// Profile 是計算門檻需要的學生資料。
type Profile struct {
	Dept         string        `json:"dept"`   // 學生所屬開課單位代碼（5 碼），例如護理系四技 11140
	Grade        int           `json:"grade"`  // 年級
	Passed       []string      `json:"passed"` // 已修過的課名
	Requirements []Requirement `json:"requirements"`
}

// Status 是一門課對門檻的貢獻種類。
type Status string

const (
	StatusPassed   Status = "passed"   // 已修過，不重複計入
	StatusComplete Status = "complete" // 該類已修滿
	StatusCounts   Status = "counts"   // 可計入該類
)

// Contribution 是一門課對門檻的貢獻。Rank 用來排序：尚缺越多越前面。
type Contribution struct {
	Status   Status `json:"status"`
	Category string `json:"category,omitempty"`
	Need     int    `json:"need,omitempty"` // 該類尚缺學分
	Rank     int    `json:"-"`
}

// Progress 是一類門檻的進度，含本次預選可計入的學分。
type Progress struct {
	Category string `json:"category"`
	Have     int    `json:"have"`
	Add      int    `json:"add"`
	Need     int    `json:"need"`
}

// Audit 依學生資料計算門檻。
type Audit struct {
	profile Profile
	passed  map[string]bool
}

// New 建立門檻計算。profile 為 nil 時（訪客）回傳 nil。
func New(profile *Profile) *Audit {
	if profile == nil {
		return nil
	}
	a := &Audit{profile: *profile, passed: map[string]bool{}}
	for _, n := range profile.Passed {
		a.passed[n] = true
	}
	return a
}

// Profile 學生資料。
func (a *Audit) Profile() Profile { return a.profile }

// IsPassed 是否修過同名的課。
func (a *Audit) IsPassed(c *catalog.Course) bool { return a != nil && a.passed[c.Name] }

// HomeDeptPrefix 學生系所代碼前兩碼（判斷外系課用）。
func (a *Audit) HomeDeptPrefix() string {
	if len(a.profile.Dept) >= 2 {
		return a.profile.Dept[:2]
	}
	return a.profile.Dept
}

// CategoryOf 課程計入哪一類：通識課算通識，外系的課算自由選修，其餘依課別。
func (a *Audit) CategoryOf(c *catalog.Course) string {
	if strings.HasPrefix(c.Type, "通識") {
		return "通識"
	}
	if !strings.HasPrefix(c.DeptCode, a.HomeDeptPrefix()) {
		return "自由選修"
	}
	return c.Type
}

// ContributionOf 一門課對門檻的貢獻。
func (a *Audit) ContributionOf(c *catalog.Course) Contribution {
	if a.IsPassed(c) {
		return Contribution{Status: StatusPassed, Rank: -1}
	}
	cat := a.CategoryOf(c)
	need := 0
	for _, r := range a.profile.Requirements {
		if r.Category == cat {
			need = r.Need - r.Have
		}
	}
	if need <= 0 {
		return Contribution{Status: StatusComplete, Category: cat}
	}
	return Contribution{Status: StatusCounts, Category: cat, Need: need, Rank: need}
}

// Progress 各類門檻進度，含預選課表可計入的學分（同名課只算一次）。
func (a *Audit) Progress(planned []*catalog.Course) []Progress {
	out := make([]Progress, 0, len(a.profile.Requirements))
	for _, r := range a.profile.Requirements {
		p := Progress{Category: r.Category, Have: r.Have, Need: r.Need}
		seen := map[string]bool{}
		for _, c := range planned {
			if !a.IsPassed(c) && !seen[c.Name] && a.CategoryOf(c) == r.Category {
				seen[c.Name] = true
				p.Add += c.Credits
			}
		}
		out = append(out, p)
	}
	return out
}

// IsForMe 是否是「適合我」的課：本系本年級的課或通識選修，沒修過、有上課時間。
func (a *Audit) IsForMe(c *catalog.Course) bool {
	if a == nil || a.IsPassed(c) || !c.HasMeetings() || c.Withdrawn {
		return false
	}
	if c.Type == "通識選修" {
		return true
	}
	return c.DeptCode == a.profile.Dept && c.Grade == a.profile.Grade
}
