// Package announce 是公告與公告河道（FR-ANN）：poster 發布、yggdrasil 審核，
// 讀者看到的河道依「和我有關、急不急、新不新、有沒有讀過」排序。
package announce

import (
	"errors"
	"maps"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Status 是公告狀態。
type Status string

const (
	Draft     Status = "draft"     // 草稿：只有發布者看得到
	Published Status = "published" // 已發布（到了發布時間才出現在河道）
	Hidden    Status = "hidden"    // 被 yggdrasil 下架，附原因
	Archived  Status = "archived"  // 發布者自己收回
)

// Priority 是緊急程度。
type Priority int

const (
	Normal    Priority = 0
	Important Priority = 1
	Urgent    Priority = 2
)

// Categories 是公告分類。
var Categories = []string{"課務", "考試", "活動", "獎助學金", "實習與就業", "生活", "系統"}

// Roles 是讀者身分。
var Roles = []string{"student", "staff"}

// Audience 是公告對象。每一項空白代表不限。
type Audience struct {
	Depts   []string `json:"depts"`   // 系所代碼前兩碼或 5 碼開課單位
	Grades  []int    `json:"grades"`  // 年級
	Systems []string `json:"systems"` // 學制
	Roles   []string `json:"roles"`   // student、staff
}

// Announcement 是一則公告。
type Announcement struct {
	ID               int64      `json:"id"`
	PosterID         int64      `json:"posterId"`
	PosterName       string     `json:"posterName"`
	PosterDept       string     `json:"posterDept"`
	Title            string     `json:"title"`
	Body             string     `json:"body"`
	Link             string     `json:"link"`
	Category         string     `json:"category"`
	Priority         Priority   `json:"priority"`
	Audience         Audience   `json:"audience"`
	PublishAt        time.Time  `json:"publishAt"`
	ExpiresAt        *time.Time `json:"expiresAt"`
	DeadlineAt       *time.Time `json:"deadlineAt"`
	PinnedUntil      *time.Time `json:"pinnedUntil"`
	Status           Status     `json:"status"`
	ModerationReason string     `json:"moderationReason"`
	Rev              int        `json:"rev"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
}

// Input 是建立或修改公告時可以填的欄位。
type Input struct {
	Title      string     `json:"title"`
	Body       string     `json:"body"`
	Link       string     `json:"link"`
	Category   string     `json:"category"`
	Priority   Priority   `json:"priority"`
	Audience   Audience   `json:"audience"`
	PublishAt  *time.Time `json:"publishAt"` // 空白＝立即
	ExpiresAt  *time.Time `json:"expiresAt"`
	DeadlineAt *time.Time `json:"deadlineAt"`
}

// FieldErrors 是各欄位的問題。
type FieldErrors map[string]string

func (f FieldErrors) Error() string {
	var parts []string
	for _, k := range slices.Sorted(maps.Keys(f)) {
		parts = append(parts, f[k])
	}
	return strings.Join(parts, "；")
}

// 長度限制
const (
	MaxTitle = 80
	MaxBody  = 4000
	MaxLink  = 500
)

// Normalize 去掉前後空白、整理對象（排序、去重複）。
func (in *Input) Normalize() {
	in.Title = strings.TrimSpace(in.Title)
	in.Body = strings.TrimSpace(strings.ReplaceAll(in.Body, "\r\n", "\n"))
	in.Link = strings.TrimSpace(in.Link)
	in.Category = strings.TrimSpace(in.Category)
	a := &in.Audience
	a.Depts = uniqSorted(a.Depts)
	a.Systems = uniqSorted(a.Systems)
	a.Roles = uniqSorted(a.Roles)
	slices.Sort(a.Grades)
	a.Grades = slices.Compact(a.Grades)
	if a.Depts == nil {
		a.Depts = []string{}
	}
	if a.Grades == nil {
		a.Grades = []int{}
	}
}

func uniqSorted(in []string) []string {
	out := make([]string, 0, len(in))
	for _, s := range in {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	slices.Sort(out)
	return slices.Compact(out)
}

// Validate 檢查欄位，回傳每個欄位的問題；沒有問題時回傳 nil。
func (in Input) Validate(now time.Time) error {
	errs := FieldErrors{}
	if n := utf8.RuneCountInString(in.Title); n == 0 || n > MaxTitle {
		errs["title"] = "標題要 1–80 個字"
	}
	if n := utf8.RuneCountInString(in.Body); n == 0 || n > MaxBody {
		errs["body"] = "內容要 1–4000 個字"
	}
	if in.Link != "" {
		u, err := url.Parse(in.Link)
		if err != nil || u.Scheme != "https" || u.Host == "" || len(in.Link) > MaxLink {
			errs["link"] = "連結要是 https:// 開頭的網址"
		}
	}
	if !slices.Contains(Categories, in.Category) {
		errs["category"] = "分類要是 " + strings.Join(Categories, "、") + " 其中之一"
	}
	if in.Priority < Normal || in.Priority > Urgent {
		errs["priority"] = "緊急程度要是一般、重要或緊急"
	}
	for _, d := range in.Audience.Depts {
		if (len(d) != 2 && len(d) != 5) || strings.Trim(d, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") != "" {
			errs["audience"] = "系所代碼要是 2 碼或 5 碼"
		}
	}
	for _, g := range in.Audience.Grades {
		if g < 1 || g > 7 {
			errs["audience"] = "年級要在 1–7"
		}
	}
	for _, s := range in.Audience.Systems {
		if !slices.Contains(catalog.Systems, s) {
			errs["audience"] = "學制不正確：" + s
		}
	}
	for _, r := range in.Audience.Roles {
		if !slices.Contains(Roles, r) {
			errs["audience"] = "對象身分要是 student 或 staff"
		}
	}
	publish := now
	if in.PublishAt != nil {
		publish = *in.PublishAt
	}
	if in.ExpiresAt != nil && !in.ExpiresAt.After(publish) {
		errs["expiresAt"] = "下架時間要晚於發布時間"
	}
	if in.ExpiresAt != nil && in.ExpiresAt.Sub(publish) > 400*24*time.Hour {
		errs["expiresAt"] = "公告最長放 400 天"
	}
	if len(errs) > 0 {
		return errs
	}
	return nil
}

// ErrTransition 是不允許的狀態變更。
var ErrTransition = errors.New("這則公告現在不能這樣變更")

// CanTransition 狀態變更規則：
// poster 可以把自己的草稿發布、把已發布的收回（archived）、把收回的重新發布或改回草稿；
// yggdrasil 另外可以下架（hidden）任何公告、或把下架的恢復成已發布。
func CanTransition(from, to Status, moderator bool) bool {
	switch {
	case from == to:
		return false
	case to == Hidden || from == Hidden:
		return moderator
	case from == Draft:
		return to == Published || to == Archived
	case from == Published:
		return to == Archived || to == Draft
	case from == Archived:
		return to == Published || to == Draft
	}
	return false
}
