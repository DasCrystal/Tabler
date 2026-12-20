package account

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// 密碼雜湊：PBKDF2-HMAC-SHA256，每個密碼各自的 16 位元組鹽。
// Cloudflare Workers 的 WebCrypto 最多支援 100,000 次迭代，所以兩邊都用這個次數；
// 存的格式把演算法與次數寫進去，之後要調高可以逐步換掉。
const (
	hashScheme     = "pbkdf2-sha256"
	HashIterations = 100_000
	saltBytes      = 16
	keyBytes       = 32
)

// ErrBadHash 是資料庫裡的雜湊格式不正確。
var ErrBadHash = errors.New("密碼雜湊格式不正確")

// HashPassword 產生密碼雜湊，格式：pbkdf2-sha256$次數$鹽$金鑰（Base64URL）。
func HashPassword(password string) (string, error) {
	salt := make([]byte, saltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	key, err := deriveKey([]byte(password), salt, HashIterations, keyBytes)
	if err != nil {
		return "", err
	}
	enc := base64.RawURLEncoding
	return fmt.Sprintf("%s$%d$%s$%s", hashScheme, HashIterations, enc.EncodeToString(salt), enc.EncodeToString(key)), nil
}

// VerifyPassword 檢查密碼是否符合雜湊（固定時間比較）。
func VerifyPassword(password, encoded string) (bool, error) {
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != hashScheme {
		return false, ErrBadHash
	}
	iter, err := strconv.Atoi(parts[1])
	if err != nil || iter < 1 || iter > 10_000_000 {
		return false, ErrBadHash
	}
	enc := base64.RawURLEncoding
	salt, err1 := enc.DecodeString(parts[2])
	want, err2 := enc.DecodeString(parts[3])
	if err1 != nil || err2 != nil || len(want) == 0 {
		return false, ErrBadHash
	}
	got, err := deriveKey([]byte(password), salt, iter, len(want))
	if err != nil {
		return false, err
	}
	return subtle.ConstantTimeCompare(got, want) == 1, nil
}

// dummyHash 帳號不存在時也做一次同樣成本的計算，讓回應時間看不出帳號是否存在。
var dummyHash = "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

// BurnVerify 做一次和驗證密碼一樣久的計算，結果一律為否。
func BurnVerify(password string) {
	_, _ = VerifyPassword(password, dummyHash)
}
