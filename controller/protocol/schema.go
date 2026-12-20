package protocol

import (
	"bytes"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"time"
)

// ValidateResponse 檢查一個回應符合定義檔：型別、必填欄位、列舉值，以及沒有定義檔沒寫的欄位。
// 只支援定義檔用到的 JSON Schema 子集（type、properties、required、additionalProperties、items、enum、allOf、not、$ref、format: date-time）。
func (s *Spec) ValidateResponse(id string, status int, body []byte) error {
	schema, err := s.ResponseSchema(id, status)
	if err != nil {
		return err
	}
	if schema == nil {
		if len(bytes.TrimSpace(body)) != 0 {
			return fmt.Errorf("%s %d 不應有內容", id, status)
		}
		return nil
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return fmt.Errorf("%s %d 的回應不是 JSON：%w", id, status, err)
	}
	if err := s.validate(v, schema, "$"); err != nil {
		return fmt.Errorf("%s %d：%w", id, status, err)
	}
	return nil
}

// ValidateError 檢查不屬於任何操作的錯誤回應（例如不存在的網址）符合 Error 的格式。
func (s *Spec) ValidateError(body []byte) error {
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return fmt.Errorf("錯誤回應不是 JSON：%w", err)
	}
	return s.validate(v, map[string]any{"$ref": "#/components/schemas/Error"}, "$")
}

// flatten 把 $ref 與 allOf 展開成一個 schema（properties 與 required 取聯集）。
func (s *Spec) flatten(schema map[string]any) (map[string]any, error) {
	schema, err := s.deref(schema)
	if err != nil {
		return nil, err
	}
	all, ok := schema["allOf"].([]any)
	if !ok {
		return schema, nil
	}
	out := map[string]any{}
	props := map[string]any{}
	var required []any
	merge := func(part map[string]any) {
		for k, v := range part {
			switch k {
			case "properties":
				for pk, pv := range v.(map[string]any) {
					props[pk] = pv
				}
			case "required":
				required = append(required, v.([]any)...)
			case "allOf":
			default:
				out[k] = v
			}
		}
	}
	for _, p := range all {
		part, err := s.flatten(p.(map[string]any))
		if err != nil {
			return nil, err
		}
		merge(part)
	}
	merge(schema)
	out["properties"] = props
	if len(required) > 0 {
		out["required"] = required
	}
	if _, ok := out["type"]; !ok {
		out["type"] = "object"
	}
	return out, nil
}

func typeOf(v any) string {
	switch x := v.(type) {
	case nil:
		return "null"
	case bool:
		return "boolean"
	case string:
		return "string"
	case json.Number:
		if _, err := x.Int64(); err == nil {
			return "integer"
		}
		return "number"
	case []any:
		return "array"
	case map[string]any:
		return "object"
	}
	return fmt.Sprintf("%T", v)
}

func (s *Spec) validate(v any, schema map[string]any, at string) error {
	schema, err := s.flatten(schema)
	if err != nil {
		return err
	}
	if not, ok := schema["not"].(map[string]any); ok {
		if s.validate(v, not, at) == nil {
			return fmt.Errorf("%s 不應符合 %v", at, not)
		}
	}
	got := typeOf(v)
	if t, ok := schema["type"]; ok {
		var allowed []string
		switch x := t.(type) {
		case string:
			allowed = []string{x}
		case []any:
			for _, a := range x {
				allowed = append(allowed, a.(string))
			}
		}
		match := false
		for _, a := range allowed {
			if a == got || (a == "number" && got == "integer") {
				match = true
			}
		}
		if !match {
			return fmt.Errorf("%s 應為 %s，實際是 %s", at, strings.Join(allowed, " 或 "), got)
		}
	}
	if enum, ok := schema["enum"].([]any); ok {
		found := false
		for _, e := range enum {
			if fmt.Sprint(e) == fmt.Sprint(v) {
				found = true
			}
		}
		if !found {
			return fmt.Errorf("%s 的值 %v 不在 %v 之中", at, v, enum)
		}
	}
	if f, _ := schema["format"].(string); f == "date-time" && got == "string" {
		if _, err := time.Parse(time.RFC3339, v.(string)); err != nil {
			return fmt.Errorf("%s 不是 RFC 3339 時間：%v", at, v)
		}
	}
	switch got {
	case "object":
		obj := v.(map[string]any)
		props, _ := schema["properties"].(map[string]any)
		for _, r := range asList(schema["required"]) {
			if _, ok := obj[r]; !ok {
				return fmt.Errorf("%s 缺少必填欄位 %s", at, r)
			}
		}
		keys := make([]string, 0, len(obj))
		for k := range obj {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			if p, ok := props[k].(map[string]any); ok {
				if err := s.validate(obj[k], p, at+"."+k); err != nil {
					return err
				}
				continue
			}
			switch ap := schema["additionalProperties"].(type) {
			case map[string]any:
				if err := s.validate(obj[k], ap, at+"."+k); err != nil {
					return err
				}
			case bool:
				if !ap {
					return fmt.Errorf("%s 有定義檔沒寫的欄位 %s", at, k)
				}
			default:
				// 回應的物件預設不能有定義檔沒寫的欄位（properties 是空的物件除外，例如 fields）。
				if props != nil {
					return fmt.Errorf("%s 有定義檔沒寫的欄位 %s", at, k)
				}
			}
		}
	case "array":
		items, _ := schema["items"].(map[string]any)
		arr := v.([]any)
		if mx, ok := schema["maxItems"].(int); ok && len(arr) > mx {
			return fmt.Errorf("%s 最多 %d 項，實際 %d 項", at, mx, len(arr))
		}
		if items != nil {
			for i, e := range arr {
				if err := s.validate(e, items, fmt.Sprintf("%s[%d]", at, i)); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

func asList(v any) []string {
	var out []string
	if l, ok := v.([]any); ok {
		for _, x := range l {
			out = append(out, fmt.Sprint(x))
		}
	}
	return out
}
