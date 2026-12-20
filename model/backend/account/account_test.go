package account_test

import (
	"crypto/pbkdf2"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"
	"time"

	"github.com/DasCrystal/Tabler/model/backend/account"
)

func TestPBKDF2Vector(t *testing.T) {
	// RFC 7914 附錄與常見對照值：PBKDF2-HMAC-SHA256("password", "salt", 1, 32)
	got, err := pbkdf2.Key(sha256.New, "password", []byte("salt"), 1, 32)
	if err != nil || hex.EncodeToString(got) != "120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b" {
		t.Fatalf("PBKDF2 對照值不符：%x %v", got, err)
	}
}

func TestHashAndVerify(t *testing.T) {
	h, err := account.HashPassword("correct horse 42")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(h, "pbkdf2-sha256$100000$") {
		t.Fatalf("雜湊格式：%s", h)
	}
	if ok, err := account.VerifyPassword("correct horse 42", h); !ok || err != nil {
		t.Fatal("正確密碼應通過")
	}
	if ok, _ := account.VerifyPassword("correct horse 43", h); ok {
		t.Fatal("錯誤密碼不應通過")
	}
	h2, _ := account.HashPassword("correct horse 42")
	if h == h2 {
		t.Fatal("每次的鹽應不同")
	}
	for _, bad := range []string{"", "md5$1$a$b", "pbkdf2-sha256$x$a$b", "pbkdf2-sha256$1$***$b"} {
		if _, err := account.VerifyPassword("x", bad); err == nil {
			t.Errorf("%q 應是格式錯誤", bad)
		}
	}
	// 固定的對照雜湊（Python hashlib 算的）：Workers 上用 WebCrypto 算的結果也要符合，
	// 用 GOOS=js GOARCH=wasm go test 在 Node 上跑同一個測試就會走 WebCrypto。
	fixed := "pbkdf2-sha256$100000$c2FsdHNhbHRzYWx0c2FsdA$8my55iQa2KDrBge19grT-RjeKIpQsCcGuiJkn4_cEq0"
	if ok, err := account.VerifyPassword("correct horse 42", fixed); !ok || err != nil {
		t.Fatalf("對照雜湊不符：%v", err)
	}
}

func TestPasswordPolicy(t *testing.T) {
	cases := map[string]bool{
		"short1":                 false,
		"onlyletterslong":        false,
		"1234567890123":          false,
		"goodpass123":            true,
		"admin-office2026":       false, // 含帳號
		strings.Repeat("a1", 65): false,
	}
	for pw, ok := range cases {
		if err := account.ValidatePassword(pw, "admin-office"); (err == nil) != ok {
			t.Errorf("%q：%v", pw, err)
		}
	}
}

func TestUsername(t *testing.T) {
	for in, ok := range map[string]bool{"nursing.office": true, "ab": false, "Admin": false, "-x1": false, "a_b-c.1": true} {
		if err := account.ValidateUsername(in); (err == nil) != ok {
			t.Errorf("%q：%v", in, err)
		}
	}
	if account.NormalizeUsername("  Nursing.Office ") != "nursing.office" {
		t.Error("帳號應轉小寫")
	}
}

func TestTokensAndTempPasswords(t *testing.T) {
	tok, hash, err := account.NewToken()
	if err != nil || len(tok) != 43 || account.HashToken(tok) != hash || len(hash) != 64 {
		t.Fatalf("權杖：%s %s %v", tok, hash, err)
	}
	for i := 0; i < 50; i++ {
		pw, err := account.TempPassword()
		if err != nil || account.ValidatePassword(pw, "") != nil || strings.ContainsAny(pw, "0O1lI") {
			t.Fatalf("臨時密碼 %q：%v", pw, err)
		}
	}
}

func TestLocked(t *testing.T) {
	now := time.Now()
	until := now.Add(time.Minute)
	a := account.Account{LockedUntil: &until}
	if !a.Locked(now) || a.Locked(now.Add(2*time.Minute)) {
		t.Fatal("鎖定時間判斷錯誤")
	}
}
