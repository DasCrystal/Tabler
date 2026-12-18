package announce

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/catalog"
)

// Reader 是看河道的人。這些資料由前端送來，只用來排序，不保存。
type Reader struct {
	Dept     string  `json:"dept"`     // 5 碼開課單位，例如護理系四技 11140；空白＝訪客或沒有系所
	Grade    int     `json:"grade"`    // 年級；0＝不分
	Role     string  `json:"role"`     // student、staff；空白＝訪客
	Read     []int64 `json:"read"`     // 已讀的公告
	Muted    []int64 `json:"muted"`    // 不想看的發布單位（poster 帳號）
	Followed []int64 `json:"followed"` // 追蹤的發布單位
}

// System 由系所代碼推得學制。
func (r Reader) System() string {
	if r.Dept == "" {
		return ""
	}
	return catalog.SystemName(r.Dept)
}

// 河道排序的權重。全部寫在這裡，調整時只改這一處，測試會檢查相對順序。
const (
	weightPinned    = 3.0  // 置頂
	weightPriority  = 1.2  // 緊急程度（一般 0、重要 0.5、緊急 1）
	weightDeadline  = 1.0  // 七天內截止，越近越高
	weightRelevance = 1.0  // 對象越明確地指向讀者越高
	weightFresh     = 1.5  // 新鮮度，三天減半
	weightFollowed  = 0.4  // 追蹤的發布單位
	readFactor      = 0.35 // 讀過的往下沉
	expiredDeadline = 0.5  // 已過截止時間的往下沉
	freshHalfLife   = 72 * time.Hour
	deadlineWindow  = 7 * 24 * time.Hour
	sameSourceDecay = 0.7 // 同一單位連續出現時，每多一則乘一次
	diversityWindow = 3   // 往回看幾則
)

// Scored 是排序後的一則公告，Reasons 說明為什麼排在這裡（給讀者看的短句）。
type Scored struct {
	Announcement
	Score   float64  `json:"score"`
	Reasons []string `json:"reasons"`
	Read    bool     `json:"read"`
}

// Visible 公告此刻是否應出現在河道：已發布、到了發布時間、還沒過下架時間。
func Visible(a Announcement, now time.Time) bool {
	return a.Status == Published && !a.PublishAt.After(now) && (a.ExpiresAt == nil || a.ExpiresAt.After(now))
}

// Matches 公告對象是否包含這位讀者；回傳符合的明確條件數（0＝全校公告）。
func Matches(a Announcement, r Reader) (bool, int) {
	specific := 0
	au := a.Audience
	if len(au.Depts) > 0 {
		hit := false
		for _, d := range au.Depts {
			if r.Dept != "" && strings.HasPrefix(r.Dept, d) {
				hit = true
			}
		}
		if !hit {
			return false, 0
		}
		specific++
	}
	if len(au.Grades) > 0 {
		if !slices.Contains(au.Grades, r.Grade) {
			return false, 0
		}
		specific++
	}
	if len(au.Systems) > 0 {
		if !slices.Contains(au.Systems, r.System()) {
			return false, 0
		}
		specific++
	}
	if len(au.Roles) > 0 {
		if !slices.Contains(au.Roles, r.Role) {
			return false, 0
		}
		specific++
	}
	return true, specific
}

// Score 計算一則公告對這位讀者的分數與理由。
func Score(a Announcement, r Reader, now time.Time) Scored {
	s := Scored{Announcement: a, Reasons: []string{}}
	_, specific := Matches(a, r)
	if a.PinnedUntil != nil && a.PinnedUntil.After(now) {
		s.Score += weightPinned
		s.Reasons = append(s.Reasons, "置頂")
	}
	switch a.Priority {
	case Urgent:
		s.Score += weightPriority
		s.Reasons = append(s.Reasons, "緊急")
	case Important:
		s.Score += weightPriority * 0.5
		s.Reasons = append(s.Reasons, "重要")
	}
	if a.DeadlineAt != nil {
		left := a.DeadlineAt.Sub(now)
		if left >= 0 && left <= deadlineWindow {
			s.Score += weightDeadline * (1 - float64(left)/float64(deadlineWindow))
			s.Reasons = append(s.Reasons, deadlineText(left))
		}
	}
	relevance := math.Min(1, 0.4+0.2*float64(specific))
	s.Score += weightRelevance * relevance
	if specific > 0 {
		s.Reasons = append(s.Reasons, "給你的"+audienceText(a.Audience))
	}
	age := now.Sub(a.PublishAt)
	if age < 0 {
		age = 0
	}
	s.Score += weightFresh * math.Pow(0.5, float64(age)/float64(freshHalfLife))
	if slices.Contains(r.Followed, a.PosterID) {
		s.Score += weightFollowed
		s.Reasons = append(s.Reasons, "你追蹤的單位")
	}
	if a.DeadlineAt != nil && a.DeadlineAt.Before(now) {
		s.Score *= expiredDeadline
		s.Reasons = append(s.Reasons, "已過截止時間")
	}
	if slices.Contains(r.Read, a.ID) {
		s.Read = true
		s.Score *= readFactor
	}
	return s
}

func deadlineText(left time.Duration) string {
	days := int(left.Hours() / 24)
	if days == 0 {
		return "今天截止"
	}
	return fmt.Sprintf("%d 天後截止", days)
}

func audienceText(a Audience) string {
	var parts []string
	for _, d := range a.Depts {
		parts = append(parts, catalog.DepartmentName(d))
	}
	for _, g := range a.Grades {
		parts = append(parts, fmt.Sprintf("%d 年級", g))
	}
	parts = append(parts, a.Systems...)
	for _, r := range a.Roles {
		if r == "student" {
			parts = append(parts, "學生")
		} else {
			parts = append(parts, "教職員")
		}
	}
	return strings.Join(parts, "、")
}

// Rank 排出河道：先篩掉看不到、不是給這位讀者、被靜音的公告，再依分數排序，
// 最後把同一單位連續出現的往後挪（每多一則乘 0.7），避免一個單位洗版。置頂的不受影響。
func Rank(all []Announcement, r Reader, now time.Time) []Scored {
	var pool []Scored
	for _, a := range all {
		if !Visible(a, now) || slices.Contains(r.Muted, a.PosterID) {
			continue
		}
		if ok, _ := Matches(a, r); !ok {
			continue
		}
		pool = append(pool, Score(a, r, now))
	}
	sort.SliceStable(pool, func(i, j int) bool { return better(pool[i], pool[j], pool[i].Score, pool[j].Score) })

	out := make([]Scored, 0, len(pool))
	for len(pool) > 0 {
		best, bestScore := -1, 0.0
		for i, s := range pool {
			adj := s.Score
			if s.PinnedUntil == nil || !s.PinnedUntil.After(now) {
				adj *= math.Pow(sameSourceDecay, float64(recentFrom(out, s.PosterID)))
			}
			if best < 0 || better(s, pool[best], adj, bestScore) {
				best, bestScore = i, adj
			}
		}
		out = append(out, pool[best])
		pool = slices.Delete(pool, best, best+1)
	}
	return out
}

// better 分數高的在前；同分時新的在前，再依編號（固定順序，分頁才不會跳動）。
func better(a, b Scored, sa, sb float64) bool {
	if math.Abs(sa-sb) > 1e-9 {
		return sa > sb
	}
	if !a.PublishAt.Equal(b.PublishAt) {
		return a.PublishAt.After(b.PublishAt)
	}
	return a.ID > b.ID
}

func recentFrom(out []Scored, poster int64) int {
	n := 0
	for i := len(out) - 1; i >= 0 && i >= len(out)-diversityWindow; i-- {
		if out[i].PosterID == poster {
			n++
		}
	}
	return n
}

// Cursor 是河道分頁的位置。記下第一頁的時間，之後每頁都用同一個時間排序，順序才不會跳動。
type Cursor struct {
	At     time.Time `json:"t"`
	Offset int       `json:"o"`
}

// Encode 轉成網址安全的字串。
func (c Cursor) Encode() string {
	b, _ := json.Marshal(struct {
		T int64 `json:"t"`
		O int   `json:"o"`
	}{c.At.Unix(), c.Offset})
	return base64.RawURLEncoding.EncodeToString(b)
}

// ParseCursor 解析分頁位置；空字串代表第一頁。
func ParseCursor(s string, now time.Time) (Cursor, error) {
	if s == "" {
		return Cursor{At: now}, nil
	}
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return Cursor{}, fmt.Errorf("分頁位置不正確")
	}
	var v struct {
		T int64 `json:"t"`
		O int   `json:"o"`
	}
	if err := json.Unmarshal(b, &v); err != nil || v.O < 0 || v.T <= 0 {
		return Cursor{}, fmt.Errorf("分頁位置不正確")
	}
	at := time.Unix(v.T, 0).UTC()
	if at.After(now.Add(time.Minute)) || now.Sub(at) > 24*time.Hour {
		return Cursor{}, fmt.Errorf("分頁位置過期，請重新整理")
	}
	return Cursor{At: at, Offset: v.O}, nil
}

// Page 取出一頁；next 為空字串代表沒有下一頁。
func Page(ranked []Scored, c Cursor, limit int) (items []Scored, next string) {
	if c.Offset >= len(ranked) {
		return []Scored{}, ""
	}
	end := min(c.Offset+limit, len(ranked))
	if end < len(ranked) {
		next = Cursor{At: c.At, Offset: end}.Encode()
	}
	return ranked[c.Offset:end], next
}
