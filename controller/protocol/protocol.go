// Package protocol 讀取 Controller 的定義檔 openapi.yaml：列出所有操作、產生前端用的操作表，
// 並在測試裡檢查後端實際的回應符合定義。正式環境的 Worker 不會用到這個套件。
package protocol

//go:generate go run ./gen

import (
	_ "embed"
	"fmt"
	"sort"
	"strconv"
	"strings"

	"gopkg.in/yaml.v3"
)

//go:embed openapi.yaml
var source []byte

// Operation 是定義檔裡的一個操作。
type Operation struct {
	ID      string
	Model   string // backend 或 frontend
	Method  string
	Path    string
	Safe    bool // 不會改資料
	Offline bool // 離線時可以回最近一次的結果
	Summary string
	op      map[string]any
}

// Spec 是讀進來的定義檔。
type Spec struct {
	doc    map[string]any
	ops    []Operation
	common map[int]bool // x-common-errors：所有操作都可能回的共通錯誤
}

// Load 讀取內嵌的 openapi.yaml。
func Load() (*Spec, error) { return Parse(source) }

// Parse 讀取定義檔。
func Parse(b []byte) (*Spec, error) {
	var doc map[string]any
	if err := yaml.Unmarshal(b, &doc); err != nil {
		return nil, fmt.Errorf("openapi.yaml 格式錯誤：%w", err)
	}
	s := &Spec{doc: doc, common: map[int]bool{}}
	codes, _ := doc["x-common-errors"].([]any)
	for _, c := range codes {
		n, ok := c.(int)
		if !ok || n < 400 {
			return nil, fmt.Errorf("x-common-errors 只能列 4xx、5xx 的狀態碼：%v", c)
		}
		s.common[n] = true
	}
	paths, _ := doc["paths"].(map[string]any)
	seen := map[string]bool{}
	for path, item := range paths {
		methods, _ := item.(map[string]any)
		for method, raw := range methods {
			op, ok := raw.(map[string]any)
			if !ok {
				continue
			}
			id, _ := op["operationId"].(string)
			model, _ := op["x-model"].(string)
			if id == "" || (model != "backend" && model != "frontend") {
				return nil, fmt.Errorf("%s %s 缺少 operationId 或 x-model", method, path)
			}
			if seen[id] {
				return nil, fmt.Errorf("operationId %s 重複", id)
			}
			seen[id] = true
			m := strings.ToUpper(method)
			safe, _ := op["x-safe"].(bool)
			offline, _ := op["x-offline"].(bool)
			summary, _ := op["summary"].(string)
			s.ops = append(s.ops, Operation{ID: id, Model: model, Method: m, Path: path, Safe: safe || m == "GET", Offline: offline, Summary: summary, op: op})
		}
	}
	sort.Slice(s.ops, func(i, j int) bool {
		if s.ops[i].Model != s.ops[j].Model {
			return s.ops[i].Model == "backend"
		}
		return s.ops[i].Path+s.ops[i].Method < s.ops[j].Path+s.ops[j].Method
	})
	return s, nil
}

// Operations 所有操作：後端在前，各自依路徑排序。
func (s *Spec) Operations() []Operation { return s.ops }

// Operation 依 operationId 找操作。
func (s *Spec) Operation(id string) (Operation, bool) {
	for _, o := range s.ops {
		if o.ID == id {
			return o, true
		}
	}
	return Operation{}, false
}

// CommonErrors 所有操作都可能回的共通錯誤狀態碼（由小到大）。
func (s *Spec) CommonErrors() []int {
	out := make([]int, 0, len(s.common))
	for c := range s.common {
		out = append(out, c)
	}
	sort.Ints(out)
	return out
}

// ResponseSchema 某操作某狀態碼的回應格式；沒有內容（例如 204、304）時回傳 nil。
// 操作沒有列出的狀態碼，如果是共通錯誤就用 Error 的格式。
func (s *Spec) ResponseSchema(id string, status int) (map[string]any, error) {
	o, ok := s.Operation(id)
	if !ok {
		return nil, fmt.Errorf("定義檔沒有操作 %s", id)
	}
	responses, _ := o.op["responses"].(map[string]any)
	r, ok := responses[strconv.Itoa(status)].(map[string]any)
	switch {
	case ok:
	case status == 304 && o.Method == "GET":
		return nil, nil
	case s.common[status]:
		r = map[string]any{"$ref": "#/components/responses/Error"}
	default:
		return nil, fmt.Errorf("%s 沒有定義狀態碼 %d 的回應", id, status)
	}
	r, err := s.deref(r)
	if err != nil {
		return nil, err
	}
	content, _ := r["content"].(map[string]any)
	if content == nil {
		return nil, nil
	}
	media, _ := content["application/json"].(map[string]any)
	schema, _ := media["schema"].(map[string]any)
	if schema == nil {
		return nil, fmt.Errorf("%s 狀態碼 %d 的回應沒有 JSON 格式", id, status)
	}
	return schema, nil
}

func (s *Spec) deref(node map[string]any) (map[string]any, error) {
	for range 10 {
		ref, ok := node["$ref"].(string)
		if !ok {
			return node, nil
		}
		target, err := s.lookup(ref)
		if err != nil {
			return nil, err
		}
		node = target
	}
	return nil, fmt.Errorf("$ref 循環")
}

func (s *Spec) lookup(ref string) (map[string]any, error) {
	if !strings.HasPrefix(ref, "#/") {
		return nil, fmt.Errorf("不支援的 $ref：%s", ref)
	}
	var cur any = s.doc
	for _, part := range strings.Split(strings.TrimPrefix(ref, "#/"), "/") {
		m, ok := cur.(map[string]any)
		if !ok {
			return nil, fmt.Errorf("找不到 %s", ref)
		}
		cur = m[part]
	}
	m, ok := cur.(map[string]any)
	if !ok {
		return nil, fmt.Errorf("找不到 %s", ref)
	}
	return m, nil
}

// OperationsJS 產生前端用的操作表（controller/protocol/operations.js）。
func (s *Spec) OperationsJS() []byte {
	var b strings.Builder
	b.WriteString("// 這個檔案由 controller/protocol/openapi.yaml 產生，請不要手動修改。\n")
	b.WriteString("// 重新產生：go generate ./controller/protocol\n")
	b.WriteString("//\n// model：backend 走 HTTPS；frontend 在 App 裡呼叫前端 Model。\n")
	b.WriteString("// safe：不會改資料。offline：離線時可以回最近一次的結果。\n\n")
	b.WriteString("export const operations = Object.freeze({\n")
	for _, o := range s.ops {
		fmt.Fprintf(&b, "  %s: Object.freeze({ model: '%s'", o.ID, o.Model)
		if o.Model == "backend" {
			fmt.Fprintf(&b, ", method: '%s', path: '%s'", o.Method, o.Path)
		}
		fmt.Fprintf(&b, ", safe: %t, offline: %t }), // %s\n", o.Safe, o.Offline, o.Summary)
	}
	b.WriteString("});\n")
	return []byte(b.String())
}
