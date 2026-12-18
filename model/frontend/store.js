/**
 * 前端 Model 的儲存空間：使用者自己的資料（課表、收藏、已讀、待辦打勾、設定、學校帳密的密文）
 * 都只存在這台裝置，不會送到伺服器保存。
 *
 * 預設用 localStorage；隱私模式、空間不足或被封鎖時改存在記憶體（關掉頁面就沒了）。
 *
 * @param {{backing?: Storage|null, prefix?: string}} [options]
 */
export function createStore({ backing = defaultBacking(), prefix = 'dbg:' } = {}) {
  const memory = new Map();
  const read = key => {
    if (memory.has(key)) return memory.get(key);
    try {
      return backing ? backing.getItem(prefix + key) : null;
    } catch {
      return null;
    }
  };
  return {
    /** 讀 JSON；沒有資料或格式錯誤時回傳 fallback 的副本 */
    get(key, fallback = null) {
      const raw = read(key);
      if (raw == null) return structuredClone(fallback);
      try {
        return JSON.parse(raw);
      } catch {
        return structuredClone(fallback);
      }
    },
    has(key) {
      return read(key) != null;
    },
    set(key, value) {
      const raw = JSON.stringify(value);
      try {
        if (!backing) throw new Error('no storage');
        backing.setItem(prefix + key, raw);
        memory.delete(key);
      } catch {
        memory.set(key, raw);
      }
    },
    remove(key) {
      memory.delete(key);
      try {
        backing?.removeItem(prefix + key);
      } catch {
        /* 被封鎖 */
      }
    },
    /** 所有鍵（不含前綴） */
    keys() {
      const out = new Set(memory.keys());
      try {
        for (let i = 0; backing && i < backing.length; i++) {
          const k = backing.key(i);
          if (k && k.startsWith(prefix)) out.add(k.slice(prefix.length));
        }
      } catch {
        /* 被封鎖 */
      }
      return [...out];
    },
  };
}

function defaultBacking() {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    ls.setItem('dbg:__probe', '1');
    ls.removeItem('dbg:__probe');
    return ls;
  } catch {
    return null;
  }
}
