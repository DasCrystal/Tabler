package protocol_test

import (
	"bytes"
	"os"
	"testing"

	"github.com/DasCrystal/Tabler/controller/backend/httpapi"
	"github.com/DasCrystal/Tabler/controller/protocol"
)

// 前端用的操作表要和定義檔一致（改了 openapi.yaml 要重新產生）。
func TestOperationsJSUpToDate(t *testing.T) {
	spec, err := protocol.Load()
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile("operations.js")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, spec.OperationsJS()) {
		t.Fatal("operations.js 和 openapi.yaml 不一致，請執行 go generate ./controller/protocol")
	}
}

// 後端 Controller 的路由表和定義檔的後端操作要一一對應：名稱、方法、路徑都相同。
func TestBackendRoutesMatchDefinition(t *testing.T) {
	spec, err := protocol.Load()
	if err != nil {
		t.Fatal(err)
	}
	defined := map[string]protocol.Operation{}
	for _, o := range spec.Operations() {
		if o.Model == "backend" {
			defined[o.ID] = o
		}
	}
	routes := httpapi.New(nil, httpapi.Options{}).Routes()
	for _, r := range routes {
		o, ok := defined[r.Op]
		if !ok {
			t.Errorf("後端有 %s（%s %s），定義檔沒有", r.Op, r.Method, r.Path)
			continue
		}
		if o.Method != r.Method || o.Path != r.Path {
			t.Errorf("%s：定義檔是 %s %s，後端是 %s %s", r.Op, o.Method, o.Path, r.Method, r.Path)
		}
		delete(defined, r.Op)
	}
	for id, o := range defined {
		t.Errorf("定義檔有 %s（%s %s），後端沒有實作", id, o.Method, o.Path)
	}
}

func TestSchemaValidator(t *testing.T) {
	spec, err := protocol.Load()
	if err != nil {
		t.Fatal(err)
	}
	ok := `{"error":{"code":"invalid","message":"請輸入帳號和密碼"}}`
	if err := spec.ValidateResponse("login", 400, []byte(ok)); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{
		`{"error":{"code":"oops","message":"x"}}`,              // 不在列舉
		`{"error":{"message":"x"}}`,                            // 缺必填
		`{"error":{"code":"invalid","message":"x","extra":1}}`, // 沒寫的欄位
		`{"account":{"id":1,"username":"a","displayName":"b","role":"poster","status":"active","mustChangePassword":false,"passwordHash":"x"}}`,
	} {
		status := 400
		if bad[2] == 'a' {
			status = 200
		}
		if err := spec.ValidateResponse("getMe", status, []byte(bad)); err == nil {
			t.Errorf("%s 應該不符合定義", bad)
		}
	}
	if err := spec.ValidateResponse("logout", 204, nil); err != nil {
		t.Fatal(err)
	}
	// 沒列出的成功狀態碼、業務錯誤都不行；共通錯誤用 Error 的格式檢查
	if err := spec.ValidateResponse("logout", 200, []byte(`{}`)); err == nil {
		t.Fatal("沒定義的狀態碼應該回錯誤")
	}
	if err := spec.ValidateResponse("getMeta", 409, []byte(ok)); err == nil {
		t.Fatal("getMeta 沒有定義 409")
	}
	if err := spec.ValidateResponse("logout", 403, []byte(`{"error":{"code":"forbidden","message":"x"}}`)); err != nil {
		t.Fatal(err)
	}
	if err := spec.ValidateResponse("logout", 500, nil); err == nil {
		t.Fatal("共通錯誤也要有內容")
	}
	// 304 只給 GET，而且沒有內容
	if err := spec.ValidateResponse("getMeta", 304, nil); err != nil {
		t.Fatal(err)
	}
	if err := spec.ValidateResponse("login", 304, nil); err == nil {
		t.Fatal("POST 不會回 304")
	}
	if got := spec.CommonErrors(); len(got) == 0 || got[0] != 400 {
		t.Fatalf("共通錯誤：%v", got)
	}
}
