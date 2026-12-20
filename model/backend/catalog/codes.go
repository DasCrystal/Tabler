package catalog

import "sort"

// departmentNames 系所代碼前兩碼 → 系所名稱。
var departmentNames = map[string]string{
	"11": "護理系", "13": "高齡健康照護系", "1C": "助產及婦女健康照護系", "1D": "醫護教育暨數位學習系",
	"20": "健康科技學院", "21": "健康事業管理系", "22": "資訊管理系", "23": "休閒產業與健康促進系", "24": "長期照護系",
	"25": "語言治療與聽力學系", "31": "嬰幼兒保育系", "32": "運動保健系", "33": "生死與健康心理諮商系",
	"41": "高齡健康照護系（技優）", "42": "人工智慧與健康大數據研究所（學士）", "43": "人工智慧與健康大數據研究所",
}

// systemNames 系所代碼第 4 碼 → 學制。
var systemNames = map[byte]string{
	'1': "二專", '2': "二技", '3': "二技（三年制）", '4': "四技", '5': "學士後", '6': "碩士班", '7': "博士班", '8': "學位學程", '9': "學士後",
}

// Systems 是學制的選項（依常用程度排列）。
var Systems = []string{"四技", "二技", "二技（三年制）", "二專", "學士後", "碩士班", "博士班", "學位學程"}

// DepartmentName 由開課單位代碼取得系所名稱。
func DepartmentName(deptCode string) string {
	if len(deptCode) >= 2 {
		if n, ok := departmentNames[deptCode[:2]]; ok {
			return n
		}
	}
	return "系所 " + deptCode
}

// SystemName 由開課單位代碼取得學制。
func SystemName(deptCode string) string {
	if len(deptCode) >= 4 {
		if n, ok := systemNames[deptCode[3]]; ok {
			return n
		}
	}
	return "其他"
}

// Code 是代碼表的一項。
type Code struct {
	Code string `json:"code"`
	Name string `json:"name"`
}

// Departments 系所代碼表（開課單位代碼前兩碼 → 系所名稱），依代碼排序。
func Departments() []Code {
	out := make([]Code, 0, len(departmentNames))
	for code, name := range departmentNames {
		out = append(out, Code{Code: code, Name: name})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Code < out[j].Code })
	return out
}

// SystemCodes 學制代碼表（開課單位代碼第 4 碼 → 學制），依代碼排序。
func SystemCodes() []Code {
	out := make([]Code, 0, len(systemNames))
	for code, name := range systemNames {
		out = append(out, Code{Code: string(code), Name: name})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Code < out[j].Code })
	return out
}

// CreditCap 每學期學分上限（學校規定）。
const CreditCap = 25

// Period 是一節課的時間。
type Period struct {
	N     int    `json:"n"`
	Start string `json:"start"`
	End   string `json:"end"`
}

// Periods 節次時間：第 1 節 08:10–09:00 … 第 14 節 21:20–22:10。
var Periods = []Period{
	{1, "08:10", "09:00"}, {2, "09:10", "10:00"}, {3, "10:10", "11:00"}, {4, "11:10", "12:00"},
	{5, "12:40", "13:30"}, {6, "13:40", "14:30"}, {7, "14:40", "15:30"}, {8, "15:40", "16:30"},
	{9, "16:40", "17:30"}, {10, "17:40", "18:30"}, {11, "18:35", "19:25"}, {12, "19:30", "20:20"},
	{13, "20:25", "21:15"}, {14, "21:20", "22:10"},
}

// TermName 學期代碼轉成名稱：1151 → 115 學年度第 1 學期。
func TermName(term string) string {
	if len(term) != 4 {
		return term
	}
	return term[:3] + " 學年度第 " + term[3:] + " 學期"
}
