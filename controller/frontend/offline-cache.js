/**
 * 離線時用的回應快取（Cache Storage）。
 * 只存標了 offline 的後端操作的回應，用「操作＋輸入」當鍵；輸入一樣才會拿到上次的結果。
 * 裡面可能有使用者自己的課表（請求內容），所以只存在這台裝置，登出或還原時可以整個清掉。
 *
 * @param {{name?: string, max?: number}} [options]
 */
export function createOfflineCache({ name = 'dbg-api-v1', max = 300 } = {}) {
  let cs;
  try {
    cs = globalThis.caches;
  } catch {
    cs = undefined;
  }
  if (!cs) return null;
  const keyOf = async (op, input) => new Request(new URL(`/__offline__/${op}/${await digest(canonical(input))}`, location.origin));
  return {
    async get(op, input) {
      const c = await cs.open(name);
      const hit = await c.match(await keyOf(op, input));
      return hit ? hit.json() : null;
    },
    async put(op, input, body) {
      const c = await cs.open(name);
      await c.put(await keyOf(op, input), new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }));
      const keys = await c.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
    },
    async clear() {
      await cs.delete(name);
    },
  };
}

/** 鍵依字母排序的 JSON，讓欄位順序不同的同一份輸入得到同一個鍵。 */
export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value ?? null);
}

async function digest(text) {
  const data = new TextEncoder().encode(text);
  if (globalThis.crypto?.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // 不是安全連線（http）時沒有 crypto.subtle：改用 FNV-1a
  let h = 0x811c9dc5n;
  for (const b of data) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16);
}
