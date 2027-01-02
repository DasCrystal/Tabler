// 北護 NOW 的 Cloudflare Worker。/api/ 與 /media/ 進到這裡，其他路徑由靜態資源（public/）回應。
// 後端只做兩件事：提供資料、驗證（登入、權限、輸入）。
import { HttpError, json, tagged, now, readCookie, sha256, COOKIE, account } from './lib.js';
import { routes } from './routes.js';
import { ensureDb } from './setup.js';
import { checkOfficial } from './official.js';
import { live, notice } from './hub.js';
import { maintenance, isRoot, DOWN } from './maintenance.js';

// 維護中也要能呼叫：登入（只放行 root）、登出、開站資料（只回維護狀態）
const OPEN = ['/api/login', '/api/logout', '/api/bootstrap'];

export { Hub } from './hub.js';

const compiled = [...routes, ['GET', '/api/live', live]].map(([method, path, fn]) => {
  const keys = [];
  const re = new RegExp(
    '^' +
      path.replace(/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '$',
  );
  return { method, re, keys, fn };
});

async function loadMe(env, req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  const s = await env.DB.prepare('SELECT account_id, as_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(await sha256(token), new Date().toISOString())
    .first();
  const real = s && (await account(env.DB, s.account_id));
  if (!real || !s.as_id || !real.acts.includes(s.as_id)) return real;
  // 個人帳號正在代表單位或社團：身分與授權用單位的，real 留著是誰在操作
  const a = await account(env.DB, s.as_id);
  return a ? { ...a, real: { id: real.id, name: real.name, acts: real.acts } } : real;
}

// 網址裡的參數；編碼壞掉的網址（例如 %E0）回 400，不讓 Worker 整個出錯
function pathParams(keys, m) {
  try {
    return Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
  } catch {
    throw new HttpError(400, '網址格式不對');
  }
}

async function route(req, env, ctx) {
  const u = new URL(req.url);
  // 目前部署的是哪一版，Service Worker 用來判斷要不要更新網站的檔案。不查資料庫
  if (u.pathname === '/api/version') return json({ v: env.VERSION?.id || '' });
  // 改資料的請求只接受同一個網站送來的，避免別的網站借用登入狀態
  if (!['GET', 'HEAD'].includes(req.method)) {
    const origin = req.headers.get('origin');
    if (origin && origin !== u.origin) return json({ error: '來源不符' }, 403);
  }
  for (const r of compiled) {
    if (r.method !== req.method) continue;
    const m = u.pathname.match(r.re);
    if (!m) continue;
    const later = p => (ctx ? ctx.waitUntil(p) : p); // 先回應，剩下的在背景做完
    try {
      const params = pathParams(r.keys, m);
      await ensureDb(env);
      const me = await loadMe(env, req);
      if (!isRoot(me) && !OPEN.includes(u.pathname) && (await maintenance(env.DB)).on) return json({ error: DOWN, maintenance: true }, 503);
      let body = null;
      const ct = req.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const text = await req.text();
        if (text.length > 1900000) return json({ error: '內容太長' }, 413);
        try {
          body = text ? JSON.parse(text) : {};
        } catch {
          return json({ error: 'JSON 格式不對' }, 400);
        }
      }
      const since = now(),
        out = await r.fn({ req, env, url: u, params, me, body: body || {}, later });
      if (env.HUB && req.method !== 'GET' && !(out instanceof Response && !out.ok))
        later(
          notice(env, me, {
            method: req.method,
            path: u.pathname,
            body: body || {},
            out: out instanceof Response ? {} : out || {},
            since,
            tab: req.headers.get('x-tab') || '',
          }).catch(e => console.error(e)),
        );
      if (out instanceof Response) return out;
      return req.method === 'GET' ? tagged(req, out) : json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: '伺服器出錯了，請稍後再試' }, 500);
    }
  }
  if (u.pathname.startsWith('/api/')) return json({ error: '找不到這個 API' }, 404);
  return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Not found', { status: 404 });
}

// 資安標頭（OWASP ASVS 14.4）：網站檔案的標頭寫在 public/_headers，這裡補 Worker 自己產生的回應（/api/、/media/）
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
};

export async function handle(req, env, ctx) {
  const p = new URL(req.url).pathname,
    dynamic = p.startsWith('/api/') || p.startsWith('/media/');
  // 網站檔案只接受 GET、HEAD，其他方法一律 405（ASVS 14.5.1）
  if (!dynamic && !['GET', 'HEAD'].includes(req.method))
    return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', ...SECURITY } });
  const r = await route(req, env, ctx);
  if (!dynamic || r.status === 101 || r.webSocket) return r;
  const out = new Response(r.body, r);
  for (const [k, v] of Object.entries(SECURITY)) if (!out.headers.has(k)) out.headers.set(k, v);
  // API 回的是資料，不該被當成網頁執行或嵌進別的網站
  if (p.startsWith('/api/') && !out.headers.has('content-security-policy'))
    out.headers.set('content-security-policy', "default-src 'none'; frame-ancestors 'none'");
  return out;
}

export default {
  fetch: (req, env, ctx) => handle(req, env, ctx),
  // 每天清掉過期的登入狀態與驗證碼，和刪除超過七天的表單、回覆與教材，再看學校的行事曆有沒有更新
  async scheduled(_e, env) {
    await env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(new Date().toISOString()).run();
    const old = new Date(Date.now() - 7 * 864e5).toISOString();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM codes WHERE expires_at < ?').bind(new Date().toISOString()),
      env.DB.prepare('DELETE FROM mails WHERE at < ?').bind(new Date(Date.now() - 864e5).toISOString()),
      env.DB.prepare(
        "DELETE FROM responses WHERE (gone = 1 AND updated_at < ?1) OR form_id IN (SELECT id FROM forms WHERE status = 'gone' AND updated_at < ?1)",
      ).bind(old),
      env.DB.prepare('DELETE FROM materials WHERE gone < ?').bind(old),
      env.DB.prepare("DELETE FROM forms WHERE status = 'gone' AND updated_at < ?").bind(old),
    ]);
    const since = now();
    await checkOfficial(env.DB);
    if (env.HUB) await notice(env, null, { since });
  },
};
