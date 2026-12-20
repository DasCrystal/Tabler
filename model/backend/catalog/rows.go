package catalog

import (
	"encoding/json"
	"fmt"
	"io"
)

// RowError 是某一列的問題（列號從 1 起算）。
type RowError struct {
	Line    int    `json:"line"`
	ID      string `json:"id,omitempty"`
	Message string `json:"message"`
}

func (e RowError) Error() string { return fmt.Sprintf("第 %d 列：%s", e.Line, e.Message) }

// ParseRows 讀取原系統修課資料表（JSON：每門課一列、16 個欄位的陣列）。
// 格式或內容有問題的列放進 errs，其餘照原順序回傳；同一開課代碼重複時，第二次出現的算錯誤。
func ParseRows(r io.Reader) (records []Record, errs []RowError, err error) {
	var rows []json.RawMessage
	if err := json.NewDecoder(r).Decode(&rows); err != nil {
		return nil, nil, fmt.Errorf("檔案不是 JSON 陣列：%w", err)
	}
	seen := map[string]int{}
	for i, raw := range rows {
		line := i + 1
		rec, err := ParseRow(raw)
		if err != nil {
			errs = append(errs, RowError{Line: line, Message: err.Error()})
			continue
		}
		if problems := rec.Validate(); len(problems) > 0 {
			for _, p := range problems {
				errs = append(errs, RowError{Line: line, ID: rec.ID, Message: p})
			}
			continue
		}
		if first, dup := seen[rec.ID]; dup {
			errs = append(errs, RowError{Line: line, ID: rec.ID, Message: fmt.Sprintf("開課代碼和第 %d 列重複", first)})
			continue
		}
		seen[rec.ID] = line
		records = append(records, rec)
	}
	return records, errs, nil
}
