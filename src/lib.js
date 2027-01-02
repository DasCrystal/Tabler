// 共用的小工具：回應格式、登入狀態、授權判斷、輸入檢查。

import org from '../public/data/org.json' with { type: 'json' };

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new HttpError(status, message);
};

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

// 讀取的回應帶著內容的指紋。瀏覽器帶來的指紋一樣，就只回 304，不重傳內容
export const same = (req, tag) => (req.headers.get('if-none-match') || '').replace(/^W\//, '') === tag;
export async function tagged(req, data) {
  const res = json(data),
    tag = `"${(await sha256(await res.clone().text())).slice(0, 32)}"`;
  if (same(req, tag)) return new Response(null, { status: 304, headers: { etag: 'W/' + tag, 'cache-control': 'no-store' } });
  res.headers.set('etag', 'W/' + tag);
  return res;
}

export const now = () => new Date().toISOString();
export const newId = (prefix = '') => prefix + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
export const parse = (s, d) => {
  try {
    return s == null ? d : typeof s === 'string' ? JSON.parse(s) : s;
  } catch {
    return d;
  }
};

// 學校所在時區的現在時間，格式和表單的開放、截止時間一樣：2026-12-27T13:30
export const local = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 16);

// ---------- 資料庫 ----------
export const all = async (db, sql, ...a) =>
  (
    await db
      .prepare(sql)
      .bind(...a)
      .all()
  ).results;
export const one = (db, sql, ...a) =>
  db
    .prepare(sql)
    .bind(...a)
    .first();
export const run = (db, sql, ...a) =>
  db
    .prepare(sql)
    .bind(...a)
    .run();
export const inList = n => Array(n).fill('?').join(',');
// 異動紀錄：誰在什麼時候改了什麼
export const audit = (db, actor, action, detail = '') =>
  run(db, 'INSERT INTO audit(at,actor,action,detail) VALUES(?,?,?,?)', now(), actor, action, detail);
// 找出兩個帳號之間的對話，沒有就建立
export async function threadWith(db, x, y, postId = null) {
  const [a, b] = [x, y].sort();
  await run(db, 'INSERT OR IGNORE INTO threads(id,a,b,post_id,last_at) VALUES(?,?,?,?,?)', newId('t'), a, b, postId, now());
  return one(db, 'SELECT * FROM threads WHERE a = ? AND b = ?', a, b);
}
// 同一則訊息傳給很多人，不管幾個人都只用三句 SQL
export async function tellAll(db, from, ids, body, kind = '') {
  const to = JSON.stringify([...new Set(ids)].filter(x => x && x !== from)),
    at = now();
  if (to === '[]') return 0;
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO threads(id,a,b,last_at) SELECT 't' || lower(hex(randomblob(8))), min(?1, value), max(?1, value), ?2 FROM json_each(?3)",
      )
      .bind(from, at, to),
    db
      .prepare(
        "INSERT INTO messages(id,thread_id,sender,body,at,kind) SELECT 'g' || lower(hex(randomblob(8))), t.id, ?1, ?4, ?2, ?5 FROM json_each(?3) j JOIN threads t ON t.a = min(?1, j.value) AND t.b = max(?1, j.value)",
      )
      .bind(from, at, to, body, kind),
    db
      .prepare(
        'UPDATE threads SET last_at = ?2, moved_to = NULL WHERE id IN (SELECT t.id FROM json_each(?3) j JOIN threads t ON t.a = min(?1, j.value) AND t.b = max(?1, j.value))',
      )
      .bind(from, at, to),
  ]);
  return JSON.parse(to).length;
}
// 系統說明：放進 root 和對方的對話，預設兩邊都會看到未讀；from 填 root 時只有對方看到
export async function tellSys(db, id, text, from = '') {
  const t = await threadWith(db, 'root', id),
    at = now();
  await db.batch([
    db.prepare("INSERT INTO messages(id,thread_id,sender,body,at,kind) VALUES(?,?,?,?,?,'sys')").bind(newId('g'), t.id, from, text, at),
    db.prepare('UPDATE threads SET last_at = ? WHERE id = ?').bind(at, t.id),
  ]);
}
// 附件只能用自己上傳的
export async function ownMedia(db, me, ids, { media = false } = {}) {
  ids = list(ids, '附件', 10);
  if (!ids.length) return [];
  const rows = await all(db, `SELECT id,name,type,size FROM media WHERE owner = ? AND id IN (${inList(ids.length)})`, me.id, ...ids);
  if (rows.length !== new Set(ids).size) fail(400, '附件不存在');
  if (media && rows.some(r => !/^(image|video)\//.test(r.type))) fail(400, '公告的附件只收圖片和影片');
  return ids.map(i => rows.find(r => r.id === i)).map(r => ({ id: r.id, name: r.name, type: r.type, size: r.size, url: '/media/' + r.id }));
}

// ---------- 輸入檢查 ----------
export function str(v, name, { max = 2000, min = 0, optional = false } = {}) {
  if (v == null || v === '') {
    if (optional) return null;
    if (min === 0) return '';
    fail(400, `${name}不能空白`);
  }
  if (typeof v !== 'string') fail(400, `${name}格式不對`);
  const t = v.trim();
  if (t.length < min) fail(400, min > 1 ? `${name}至少要 ${min} 個字` : `${name}不能空白`);
  if (t.length > max) fail(400, `${name}不能超過 ${max} 個字`);
  return t;
}
export const date = (v, name, optional = true) => {
  if (v == null || v === '') {
    if (optional) return null;
    fail(400, `${name}不能空白`);
  }
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) fail(400, `${name}的日期格式不對`);
  return v;
};
export const time = (v, name, optional = true) => {
  if (v == null || v === '') {
    if (optional) return null;
    fail(400, `${name}不能空白`);
  }
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail(400, `${name}的時間格式不對`);
  return v;
};
export const url = (v, name) => {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || v.length > 500 || !/^https?:\/\/[^\s]+$/.test(v)) fail(400, `${name}要是 http 或 https 開頭的網址`);
  return v;
};
export const list = (v, name, max = 50) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > max) fail(400, `${name}格式不對`);
  return v;
};

// 公告與表單的對象：g 是 生、職、外 的組合
export function audience(a) {
  if (a == null) return null;
  if (typeof a !== 'object') fail(400, '對象格式不對');
  const g = list(a.g, '對象', 3).filter(x => ['生', '職', '外'].includes(x));
  if (!g.length) fail(400, '至少要選一種對象');
  const out = { g };
  if (a.dept) out.dept = str(a.dept, '系所', { max: 10 });
  if (a.grade) {
    const n = Number(a.grade);
    if (!(n >= 1 && n <= 7)) fail(400, '年級格式不對');
    out.grade = n;
  }
  if (a.tr) out.tr = str(a.tr, '學生類別', { max: 10 });
  return out;
}

// ---------- 授權 ----------
// 範圍：'' 不允許、own 自己的、cls 授課班級、unit 所屬單位、all 全校
export const PERMS = ['post', 'pin', 'ext', 'form', 'res', 'notify', 'mat', 'course', 'root'];
export const SCOPES = ['', 'own', 'cls', 'unit', 'all'];
export const SOURCE_ROLES = ['root', 'unit', 'club', 'coop'];

export function scope(me, perm) {
  if (!me) return '';
  const own = me.perms?.[perm];
  if (own != null) return own;
  return me.rolePerms?.[perm] ?? '';
}
export const can = (me, perm) => !!scope(me, perm);
export function need(me, perm) {
  if (!me) fail(401, '請先登入');
  if (!can(me, perm)) fail(403, '這個帳號沒有這項權限');
  return scope(me, perm);
}
export const needLogin = me => {
  if (!me) fail(401, '請先登入');
  return me;
};

// 誰看得到一則公告或一份表單
export function sees(me, aud, author) {
  if (author && me && me.id === author) return true;
  if (!aud) return true;
  if (!me) return aud.g.includes('外');
  if (SOURCE_ROLES.includes(me.role) || me.role === 'teacher' || me.role === 'ta') return true;
  if (me.role === 'staff') return aud.g.includes('職');
  if (!aud.g.includes('生')) return false;
  if (aud.dept && aud.dept !== me.dept) return false;
  if (aud.grade && Number(aud.grade) !== Number(me.grade)) return false;
  if (aud.tr && !(me.track || '').includes(aud.tr)) return false;
  return true;
}

// 讀出一個可以登入的帳號，連同身分組的授權；停用或過期的帳號讀不到
export async function account(db, id) {
  const a = await one(
    db,
    "SELECT a.*, r.perms AS role_perms FROM accounts a JOIN roles r ON r.k = a.role WHERE a.id = ? AND a.active = 1 AND COALESCE(NULLIF(a.until, ''), '9999') >= ?",
    id,
    local().slice(0, 10),
  );
  return (
    a && { ...a, perms: parse(a.perms, {}), rolePerms: parse(a.role_perms, {}), classes: parse(a.classes, []), acts: parse(a.acts, []) }
  );
}
// 單位的介紹與服務：校方資料加上單位自己改過的部分
export async function unitInfo(db, id) {
  const o = parse((await one(db, 'SELECT data FROM units WHERE id = ?', id))?.data, {}),
    u = org.find(x => x.id === id);
  return u || o.at || o.h ? { ...u, ...o } : null;
}

// ---------- 密碼與登入 ----------
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
// 免費方案每個請求只有約 10 ms 的 CPU 時間，所以疊代次數用 20000；次數存在雜湊值前面，之後可以調高
export const ITER = 20000;
export async function hashPassword(pw, saltHex, iter = ITER) {
  const salt = saltHex || hex(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, key, 256);
  return { hash: `${iter}:${hex(bits)}`, salt };
}
// 比對密碼；帳號不存在時也算一次，回應時間才不會洩漏帳號是否存在
export async function checkPassword(pw, a) {
  if (!a?.pw_hash) {
    await hashPassword(pw, '0'.repeat(32));
    return false;
  }
  const [it, h] = a.pw_hash.includes(':') ? a.pw_hash.split(':') : ['100000', a.pw_hash];
  const r = await hashPassword(pw, a.pw_salt, Number(it));
  return timingSafeEqual(r.hash, `${it}:${h}`);
}
export async function sha256(s) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}
export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export const COOKIE = 'now_session';
export const SESSION_DAYS = 14;
export function readCookie(req, name) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
export function sessionCookie(token, req) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return token
    ? `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`
    : `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

// 帳號資料給前端看的樣子（不含密碼）
export function publicAccount(a, full = false) {
  if (!a) return null;
  const o = {
    id: a.id,
    name: a.name,
    ini: a.ini,
    color: a.color,
    role: a.role,
    kind: a.kind || null,
    unit: a.unit || null,
    meta: parse(a.meta, []),
  };
  if (full)
    Object.assign(o, {
      dept: a.dept,
      grade: a.grade,
      track: a.track,
      perms: parse(a.perms, {}),
      classes: parse(a.classes, []),
      prefs: parse(a.prefs, {}),
      active: !!a.active,
      until: a.until || '',
      email: a.email || '',
      acts: parse(a.acts, []),
      login: !!a.pw_hash,
      locked: !!a.locked && a.locked > now(),
    });
  return o;
}
