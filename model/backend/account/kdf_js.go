//go:build js && wasm

package account

import (
	"errors"
	"syscall/js"
)

// deriveKey 在 Cloudflare Workers 上改用 WebCrypto 的 PBKDF2：原生實作，比 WebAssembly 裡的 Go 快很多。
// 演算法相同，兩邊算出的雜湊可以互通（測試裡有固定的對照值）。
func deriveKey(password, salt []byte, iter, size int) ([]byte, error) {
	subtle := js.Global().Get("crypto").Get("subtle")
	if subtle.IsUndefined() {
		return nil, errors.New("WebCrypto 無法使用")
	}
	pw := js.Global().Get("Uint8Array").New(len(password))
	js.CopyBytesToJS(pw, password)
	sl := js.Global().Get("Uint8Array").New(len(salt))
	js.CopyBytesToJS(sl, salt)
	usages := js.Global().Get("Array").New("deriveBits")
	key, err := await(subtle.Call("importKey", "raw", pw, "PBKDF2", false, usages))
	if err != nil {
		return nil, err
	}
	params := js.Global().Get("Object").New()
	params.Set("name", "PBKDF2")
	params.Set("hash", "SHA-256")
	params.Set("salt", sl)
	params.Set("iterations", iter)
	bits, err := await(subtle.Call("deriveBits", params, key, size*8))
	if err != nil {
		return nil, err
	}
	arr := js.Global().Get("Uint8Array").New(bits)
	out := make([]byte, arr.Length())
	js.CopyBytesToGo(out, arr)
	return out, nil
}

// await 等待 JavaScript Promise。
func await(p js.Value) (js.Value, error) {
	type result struct {
		v   js.Value
		err error
	}
	ch := make(chan result, 1)
	var then, catch js.Func
	then = js.FuncOf(func(_ js.Value, args []js.Value) any {
		ch <- result{v: args[0]}
		return nil
	})
	catch = js.FuncOf(func(_ js.Value, args []js.Value) any {
		ch <- result{err: errors.New(args[0].Call("toString").String())}
		return nil
	})
	defer then.Release()
	defer catch.Release()
	p.Call("then", then).Call("catch", catch)
	r := <-ch
	return r.v, r.err
}
