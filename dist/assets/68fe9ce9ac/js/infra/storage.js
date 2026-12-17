/**
 * 儲存空間轉接器。
 *
 * Model 需要保存資料時只呼叫 read／write，不直接碰 localStorage；
 * 這樣 Model 可以在 Node 測試裡換成記憶體版本，日後也能換成後端 API。
 */

/**
 * @typedef {object} KeyValueStore
 * @property {(key: string, fallback?: any) => any} read 讀 JSON；沒有資料或格式錯誤時回傳 fallback
 * @property {(key: string) => (string|null)} readText 讀原始字串
 * @property {(key: string, value: any) => void} write 寫 JSON
 */

/**
 * 包裝一個 Web Storage（預設為 localStorage）。隱私模式、空間不足或被沙箱封鎖時都安靜略過。
 * @param {Storage|null} [storage]
 * @returns {KeyValueStore}
 */
export function createWebStore(storage) {
  let ls = storage;
  if (ls === undefined) {
    try {
      ls = globalThis.localStorage;
    } catch {
      ls = null;
    }
  }
  const readText = key => {
    try {
      return ls ? ls.getItem(key) : null;
    } catch {
      return null;
    }
  };
  return {
    readText,
    read(key, fallback = null) {
      const raw = readText(key);
      if (raw == null) return fallback;
      try {
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      try {
        if (ls) ls.setItem(key, JSON.stringify(value));
      } catch {
        /* 寫不進去就算了，原型不阻擋操作 */
      }
    },
  };
}

/**
 * 記憶體版本，給測試或無法使用 localStorage 的環境。
 * @param {Record<string, string>} [initial] 鍵值皆為字串，與 localStorage 相同
 * @returns {KeyValueStore & {dump: () => Record<string, string>}}
 */
export function createMemoryStore(initial = {}) {
  const data = new Map(Object.entries(initial));
  const store = createWebStore({
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  });
  return { ...store, dump: () => Object.fromEntries(data) };
}
