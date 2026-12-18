//go:build !(js && wasm)

package account

import (
	"crypto/pbkdf2"
	"crypto/sha256"
)

// deriveKey 本機與測試：Go 標準函式庫的 PBKDF2。
func deriveKey(password, salt []byte, iter, size int) ([]byte, error) {
	return pbkdf2.Key(sha256.New, string(password), salt, iter, size)
}
