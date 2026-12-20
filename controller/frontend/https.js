import { ControllerError } from './errors.js';

/**
 * Controller 的前端部分：把後端操作變成 HTTPS 請求（呼叫慣例見 openapi.yaml 開頭的說明）。
 *
 * - 路徑裡的 {參數} 取自輸入的同名欄位。
 * - GET 與 DELETE 其餘欄位放在網址參數；其他方法放在 JSON 內容。
 * - 會改資料的方法帶 X-Dbg-Csrf: 1；登入狀態由瀏覽器的 HttpOnly Cookie 處理，程式碰不到。
 * - 連不上或太久沒回應時，標了 offline 的操作改回最近一次同樣輸入的結果，並加上 stale: true。
 *
 * @param {object} deps
 * @param {Record<string, {model: string, method?: string, path?: string, offline: boolean}>} deps.operations
 * @param {typeof fetch} [deps.fetch]
 * @param {string} [deps.base] 網址前綴（測試用）
 * @param {number} [deps.timeout] 毫秒
 * @param {{get(op: string, input: object): Promise<any>, put(op: string, input: object, body: any): Promise<void>} | null} [deps.cache]
 * @param {(state: {online: boolean}) => void} [deps.onStatus] 連線狀態改變時通知（顯示「離線中」用）
 */
export function createHttpsGateway({ operations, fetch: doFetch = (...a) => globalThis.fetch(...a), base = '', timeout = 15000, cache = null, onStatus = () => {} }) {
  let online = true;
  const report = value => {
    if (value !== online) {
      online = value;
      onStatus({ online });
    }
  };
  const fromCache = async (id, input) => {
    if (!cache || !operations[id].offline) return null;
    try {
      const hit = await cache.get(id, input);
      return hit && typeof hit === 'object' ? { ...hit, stale: true } : null;
    } catch {
      return null;
    }
  };

  return async function call(id, input = {}) {
    const op = operations[id];
    if (!op || op.model !== 'backend') throw new ControllerError({ code: 'not_found', message: `沒有這個後端操作：${id}`, status: 404 });
    const { url, init } = buildRequest(op, input, base);

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout);
    let res, text;
    try {
      res = await doFetch(url, { ...init, signal: abort.signal });
      text = await res.text();
    } catch {
      const stale = await fromCache(id, input);
      report(false);
      if (stale) return stale;
      throw abort.signal.aborted
        ? new ControllerError({ code: 'timeout', message: '伺服器太久沒有回應，請稍後再試' })
        : new ControllerError({ code: 'offline', message: '連不上網路，請確認連線後再試' });
    } finally {
      clearTimeout(timer);
    }
    report(true);

    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = undefined;
    }
    if (res.ok) {
      if (res.status === 204) return null;
      if (body === undefined) throw new ControllerError({ code: 'internal', message: '伺服器回應的格式不對，請稍後再試', status: res.status });
      if (cache && op.offline) cache.put(id, input, body).catch(() => {});
      return body;
    }
    // 伺服器暫時出問題時，能離線使用的操作也先用上次的結果
    if (res.status >= 502) {
      const stale = await fromCache(id, input);
      if (stale) return stale;
    }
    const e = body && body.error;
    if (e && typeof e.code === 'string' && typeof e.message === 'string') {
      throw new ControllerError({ code: e.code, message: e.message, fields: e.fields || {}, status: res.status });
    }
    throw new ControllerError({
      code: res.status >= 500 ? 'unavailable' : 'internal',
      message: '伺服器暫時沒有回應，請稍後再試',
      status: res.status,
    });
  };
}

/**
 * 依呼叫慣例組出請求。
 * @param {{method: string, path: string}} op
 * @param {Record<string, any>} input
 * @param {string} [base]
 */
export function buildRequest(op, input, base = '') {
  const rest = { ...input };
  const path = op.path.replace(/\{(\w+)\}/g, (_, name) => {
    const v = rest[name];
    delete rest[name];
    if (v === undefined || v === null || v === '') {
      throw new ControllerError({ code: 'invalid', message: `缺少 ${name}`, fields: { [name]: '必填' }, status: 400 });
    }
    return encodeURIComponent(String(v));
  });
  const headers = { Accept: 'application/json' };
  const init = { method: op.method, headers, credentials: 'same-origin', cache: 'no-cache' };
  let url = base + path;
  if (op.method === 'GET' || op.method === 'DELETE') {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'object' && !Array.isArray(v)) throw new ControllerError({ code: 'invalid', message: `${k} 不能放在網址參數`, status: 400 });
      for (const x of [].concat(v)) q.append(k, String(x));
    }
    const qs = q.toString();
    if (qs) url += '?' + qs;
  } else {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(rest);
  }
  if (op.method !== 'GET') headers['X-Dbg-Csrf'] = '1';
  return { url, init };
}
