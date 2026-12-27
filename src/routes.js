// 所有 API。每個處理函式只做：檢查登入與權限、檢查輸入、讀寫 D1、把資料原樣交回。
import {
  fail, json, now, newId, parse, str, date, time, url, list, audience,
  scope, can, need, needLogin, sees, hashPassword, checkPassword, sha256,
  sessionCookie, SESSION_DAYS, publicAccount, PERMS, SCOPES, SOURCE_ROLES, COOKIE, readCookie,
} from './lib.js';

const all = async (db, sql, ...a) => (await db.prepare(sql).bind(...a).all()).results;
const one = (db, sql, ...a) => db.prepare(sql).bind(...a).first();
const run = (db, sql, ...a) => db.prepare(sql).bind(...a).run();
const audit = (db, actor, action, detail = '') => run(db, 'INSERT INTO audit(at,actor,action,detail) VALUES(?,?,?,?)', now(), actor, action, detail);
const inList = n => Array(n).fill('?').join(',');

// ---------- 帳號與登入 ----------
async function login({ env, req, body }) {
  const id = str(body.id, '帳號', { max: 64, min: 1 }).toLowerCase();
  const pw = str(body.password, '密碼', { max: 200, min: 1 });
  const a = await one(env.DB, 'SELECT * FROM accounts WHERE id = ? AND active = 1', id);
  if (!(await checkPassword(pw, a))) fail(401, '帳號或密碼不對');
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  const exp = new Date(Date.now() + SESSION_DAYS * 86400e3).toISOString();
  await run(env.DB, 'INSERT INTO sessions(token_hash, account_id, expires_at) VALUES(?,?,?)', await sha256(token), a.id, exp);
  // 登入後直接把這個帳號要用的資料一起交回去，畫面不用再等第二個請求
  const role = await one(env.DB, 'SELECT perms FROM roles WHERE k = ?', a.role);
  const me = { ...a, perms: parse(a.perms, {}), rolePerms: parse(role?.perms, {}), classes: parse(a.classes, []) };
  return json(await bootstrap({ env, me }), 200, { 'set-cookie': sessionCookie(token, req) });
}

async function logout({ env, req }) {
  const t = readCookie(req, COOKIE);
  if (t) await run(env.DB, 'DELETE FROM sessions WHERE token_hash = ?', await sha256(t));
  return json(await bootstrap({ env, me: null }), 200, { 'set-cookie': sessionCookie(null, req) });
}

async function bootstrap({ env, me }) {
  const db = env.DB;
  const sources = await all(db, `SELECT id,name,ini,color,role,kind,unit,meta FROM accounts WHERE role IN (${inList(SOURCE_ROLES.length)}) AND active = 1 AND role != 'root'`, ...SOURCE_ROLES);
  const roles = (await all(db, 'SELECT * FROM roles')).map(r => ({ k: r.k, name: r.name, descr: r.descr, perms: parse(r.perms, {}) }));
  const out = { me: null, sources: sources.map(s => publicAccount(s)), roles, follows: [], unread: 0, perms: {}, now: now() };
  if (me) {
    out.me = publicAccount(me, true);
    out.perms = Object.fromEntries(PERMS.map(p => [p, scope(me, p)]));
    out.follows = (await all(db, 'SELECT source FROM follows WHERE account_id = ?', me.id)).map(r => r.source);
    out.unread = (await one(db, `SELECT COUNT(*) n FROM threads t WHERE (t.a = ?1 OR t.b = ?1) AND EXISTS (
      SELECT 1 FROM messages m WHERE m.thread_id = t.id AND m.sender != ?1 AND m.at > COALESCE((SELECT last_read FROM reads WHERE thread_id = t.id AND account_id = ?1), ''))`, me.id)).n;
  } else {
    out.perms = Object.fromEntries(PERMS.map(p => [p, '']));
  }
  return out;
}

async function patchMe({ env, me, body }) {
  needLogin(me);
  const prefs = parse((await one(env.DB, 'SELECT prefs FROM accounts WHERE id = ?', me.id)).prefs, {});
  const p = body.prefs || {};
  if (p.theme != null) { if (!['light', 'dark', 'system'].includes(p.theme)) fail(400, '外觀設定不對'); prefs.theme = p.theme; }
  if (p.size != null) { if (![0, 1, 2].includes(p.size)) fail(400, '字級設定不對'); prefs.size = p.size; }
  if (p.motion != null) prefs.motion = !!p.motion;
  await run(env.DB, 'UPDATE accounts SET prefs = ? WHERE id = ?', JSON.stringify(prefs), me.id);
  return { prefs };
}

async function changePassword({ env, me, body, req }) {
  needLogin(me);
  const old = str(body.old, '目前的密碼', { max: 200, min: 1 });
  const pw = str(body.password, '新密碼', { max: 200, min: 10 });
  if (!(await checkPassword(old, me))) fail(400, '目前的密碼不對');
  const n = await hashPassword(pw);
  await run(env.DB, 'UPDATE accounts SET pw_hash = ?, pw_salt = ? WHERE id = ?', n.hash, n.salt, me.id);
  // 其他裝置的登入一起登出，留下目前這個
  const cur = await sha256(readCookie(req, COOKIE) || '');
  await run(env.DB, 'DELETE FROM sessions WHERE account_id = ? AND token_hash != ?', me.id, cur);
  await audit(env.DB, me.id, '變更密碼');
  return { ok: true };
}

// ---------- 附件（存在 D1，每塊 1 MB，不用 R2） ----------
const MEDIA_MAX = 10 * 1024 * 1024, CHUNK = 1000 * 1000;
async function upload({ env, me, req }) {
  needLogin(me);
  const type = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0];
  const name = decodeURIComponent(req.headers.get('x-file-name') || 'file').slice(0, 120);
  if (Number(req.headers.get('content-length') || 0) > MEDIA_MAX) fail(413, '檔案不能超過 10 MB');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.byteLength) fail(400, '檔案是空的');
  if (buf.byteLength > MEDIA_MAX) fail(413, '檔案不能超過 10 MB');
  if (/(html|javascript|xml|svg)/i.test(type)) fail(400, '不接受這種檔案');
  const id = newId('m'), st = [];
  for (let i = 0, n = 0; i < buf.byteLength; i += CHUNK, n++) st.push(env.DB.prepare('INSERT INTO media_chunks(media_id, n, data) VALUES(?,?,?)').bind(id, n, buf.slice(i, i + CHUNK).buffer));
  st.push(env.DB.prepare('INSERT INTO media(id,owner,name,type,size,created_at) VALUES(?,?,?,?,?,?)').bind(id, me.id, name, type, buf.byteLength, now()));
  await env.DB.batch(st);
  return { id, name, type, size: buf.byteLength, url: '/media/' + id };
}
async function getMedia({ env, params }) {
  const m = await one(env.DB, 'SELECT * FROM media WHERE id = ?', params.id);
  if (!m) fail(404, '找不到檔案');
  const parts = await all(env.DB, 'SELECT data FROM media_chunks WHERE media_id = ? ORDER BY n', m.id);
  const out = new Uint8Array(m.size); let o = 0;
  for (const p of parts) { const b = new Uint8Array(p.data); out.set(b, o); o += b.byteLength; }
  const inline = /^(image|video)\//.test(m.type);
  return new Response(out, { headers: {
    'content-type': m.type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff',
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(m.name)}`,
  } });
}
// 附件只能用自己上傳的
async function ownMedia(db, me, ids, { media = false } = {}) {
  ids = list(ids, '附件', 10);
  if (!ids.length) return [];
  const rows = await all(db, `SELECT id,name,type,size FROM media WHERE owner = ? AND id IN (${inList(ids.length)})`, me.id, ...ids);
  if (rows.length !== new Set(ids).size) fail(400, '附件不存在');
  if (media && rows.some(r => !/^(image|video)\//.test(r.type))) fail(400, '公告的附件只收圖片和影片');
  return ids.map(i => rows.find(r => r.id === i)).map(r => ({ id: r.id, name: r.name, type: r.type, size: r.size, url: '/media/' + r.id }));
}

// ---------- 公告 ----------
function postOut(p, me, extra = {}) {
  return {
    id: p.id, author: p.author, at: p.at, md: p.md, aud: parse(p.aud, null), ev: parse(p.ev, null), dl: p.dl,
    pin: p.pin, pinEnd: p.pin_end, link: p.link, formId: p.form_id, att: parse(p.att, []), fixedAt: p.fixed_at,
    likes: p.likes0 + (p.n_like || 0), comments: p.n_cm || 0,
    liked: !!p.my_like, saved: !!p.my_save, marked: !!p.my_mark, mine: !!me && me.id === p.author, ...extra,
  };
}
const POST_COLS = `p.*, (SELECT COUNT(*) FROM likes WHERE post_id = p.id) n_like, (SELECT COUNT(*) FROM comments WHERE post_id = p.id) n_cm,
  EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND account_id = ?1) my_like, EXISTS(SELECT 1 FROM saves WHERE post_id = p.id AND account_id = ?1) my_save,
  EXISTS(SELECT 1 FROM marks WHERE post_id = p.id AND account_id = ?1) my_mark`;

async function listPosts({ env, me, url: u }) {
  const db = env.DB, mid = me?.id || '';
  const limit = Math.min(Number(u.searchParams.get('limit')) || 20, 50);
  const before = u.searchParams.get('before') || '9999';
  const source = u.searchParams.get('source');
  const filter = u.searchParams.get('filter'); // saved、marked、mine、pinned
  if (['saved', 'marked', 'mine'].includes(filter)) needLogin(me);
  const where = ['p.pulled = 0', 'p.at < ?2'], args = [mid, before];
  if (source) { where.push(`p.author = ?${args.length + 1}`); args.push(source); }
  if (filter === 'saved') where.push('my_save');
  if (filter === 'marked') where.push('my_mark');
  if (filter === 'mine') where.push('p.author = ?1');
  if (filter === 'pinned') where.push(`p.pin IS NOT NULL AND COALESCE(p.pin_end, substr(json_extract(p.ev,'$.at'),1,10), '9999') >= '${new Date().toISOString().slice(0, 10)}'`);
  const out = []; let cursor = before, more = true;
  while (out.length < limit && more) {
    const rows = await all(db, `SELECT * FROM (SELECT ${POST_COLS} FROM posts p) p WHERE ${where.join(' AND ')} ORDER BY p.at DESC LIMIT 60`, ...args.map((a, i) => i === 1 ? cursor : a));
    for (const r of rows) {
      cursor = r.at;
      if (sees(me, parse(r.aud, null), r.author)) out.push(postOut(r, me));
      if (out.length >= limit) break;
    }
    if (rows.length < 60) more = false;
  }
  return { posts: out, next: more || out.length >= limit ? cursor : null };
}

async function getPost({ env, me, params }) {
  const db = env.DB, mid = me?.id || '';
  const p = await one(db, `SELECT ${POST_COLS} FROM posts p WHERE p.id = ?2`, mid, params.id);
  if (!p || (p.pulled && p.author !== mid) || !sees(me, parse(p.aud, null), p.author)) fail(404, '找不到這則公告，可能已經撤下');
  if (me) await run(db, 'INSERT OR IGNORE INTO views(post_id, account_id) VALUES(?,?)', p.id, me.id);
  const comments = await all(db, 'SELECT c.id, c.author, c.body, c.at, a.name, a.ini, a.color FROM comments c LEFT JOIN accounts a ON a.id = c.author WHERE post_id = ? ORDER BY at', p.id);
  const extra = { commentList: comments };
  if (me && (me.id === p.author || can(me, 'root'))) {
    extra.seen = (await one(db, 'SELECT COUNT(*) n FROM views WHERE post_id = ?', p.id)).n;
    extra.joins = (await one(db, 'SELECT COUNT(*) n FROM marks WHERE post_id = ?', p.id)).n;
  }
  return postOut(p, me, extra);
}

async function postInput(env, me, b, old) {
  const md = str(b.md, '內容', { max: 20000, min: 1 });
  const aud = b.aud == null ? null : audience(b.aud);
  if ((!aud || aud.g.includes('外')) && !can(me, 'ext')) fail(403, '這個帳號不能開放給校外人士，請在「誰看得到」取消校外人士');
  let ev = null;
  if (b.ev && (b.ev.date || b.ev.t)) {
    const d = date(b.ev.date, '活動日期', false), s = time(b.ev.start, '開始時間'), e = time(b.ev.end, '結束時間');
    if (s && e && e <= s) fail(400, '結束時間要晚於開始時間');
    ev = { at: d + (s ? 'T' + s : ''), end: e, t: str(b.ev.t, '行程上顯示的名稱', { max: 30 }) || '' };
  }
  const dl = date(b.dl, '截止日');
  let pin = null, pinEnd = null;
  if (b.pin) {
    if (!can(me, 'pin')) fail(403, '這個帳號不能放上公告跑馬燈');
    pin = str(b.pin, '跑馬燈文字', { max: 40, min: 1 });
    pinEnd = date(b.pinEnd, '下架日期') || ev?.at.slice(0, 10) || null;
    if (!pinEnd) fail(400, '放上跑馬燈要有下架日期或活動日期');
  }
  const link = url(b.link, '相關連結');
  let formId = null;
  if (b.formId) {
    const f = await one(env.DB, 'SELECT owner FROM forms WHERE id = ?', b.formId);
    if (!f || f.owner !== me.id) fail(400, '只能附上自己建立的表單');
    formId = b.formId;
  }
  const keep = old ? parse(old.att, []).filter(a => !a.id) : []; // 示範資料的插圖
  const att = [...keep, ...await ownMedia(env.DB, me, (b.att || []).filter(x => typeof x === 'string'), { media: true })];
  return { md, aud, ev, dl, pin, pinEnd, link, formId, att };
}

async function createPost({ env, me, body }) {
  need(me, 'post');
  const v = await postInput(env, me, body);
  const id = newId('p');
  await run(env.DB, `INSERT INTO posts(id,author,at,md,aud,ev,dl,pin,pin_end,link,form_id,att) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, me.id, now(), v.md, v.aud && JSON.stringify(v.aud), v.ev && JSON.stringify(v.ev), v.dl, v.pin, v.pinEnd, v.link, v.formId, JSON.stringify(v.att));
  return getPost({ env, me, params: { id } });
}

async function editablePost(env, me, id) {
  needLogin(me);
  const p = await one(env.DB, 'SELECT * FROM posts WHERE id = ?', id);
  if (!p) fail(404, '找不到這則公告');
  if (p.author !== me.id && scope(me, 'root') !== 'all') fail(403, '只能修改自己發的公告');
  return p;
}
async function updatePost({ env, me, params, body }) {
  const p = await editablePost(env, me, params.id);
  if (typeof body.pulled === 'boolean') { // 撤下或重新上架
    await run(env.DB, 'UPDATE posts SET pulled = ? WHERE id = ?', body.pulled ? 1 : 0, p.id);
    return { ok: true };
  }
  const v = await postInput(env, me, body, p);
  await run(env.DB, `UPDATE posts SET md=?,aud=?,ev=?,dl=?,pin=?,pin_end=?,link=?,form_id=?,att=?,fixed_at=? WHERE id=?`,
    v.md, v.aud && JSON.stringify(v.aud), v.ev && JSON.stringify(v.ev), v.dl, v.pin, v.pinEnd, v.link, v.formId, JSON.stringify(v.att), now(), p.id);
  return getPost({ env, me, params });
}

// 讚、儲存、加入行程：PUT 加上、DELETE 拿掉
const TOGGLES = { like: 'likes', save: 'saves', mark: 'marks' };
async function toggle({ env, me, params, req }) {
  needLogin(me);
  const t = TOGGLES[params.what]; if (!t) fail(404, '找不到這個動作');
  const p = await one(env.DB, 'SELECT id, aud, author, pulled FROM posts WHERE id = ?', params.id);
  if (!p || p.pulled || !sees(me, parse(p.aud, null), p.author)) fail(404, '找不到這則公告');
  if (req.method === 'PUT') await run(env.DB, `INSERT OR IGNORE INTO ${t}(post_id, account_id) VALUES(?,?)`, p.id, me.id);
  else await run(env.DB, `DELETE FROM ${t} WHERE post_id = ? AND account_id = ?`, p.id, me.id);
  return { ok: true };
}

async function addComment({ env, me, params, body }) {
  needLogin(me);
  const p = await one(env.DB, 'SELECT id, aud, author, pulled FROM posts WHERE id = ?', params.id);
  if (!p || p.pulled || !sees(me, parse(p.aud, null), p.author)) fail(404, '找不到這則公告');
  const id = newId('c'), b = str(body.body, '留言', { max: 1000, min: 1 });
  await run(env.DB, 'INSERT INTO comments(id,post_id,author,body,at) VALUES(?,?,?,?,?)', id, p.id, me.id, b, now());
  return { id, author: me.id, name: me.name, ini: me.ini, color: me.color, body: b, at: now() };
}
async function deleteComment({ env, me, params }) {
  needLogin(me);
  const c = await one(env.DB, 'SELECT c.author, p.author pa FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?', params.cid);
  if (!c) fail(404, '找不到這則留言');
  if (c.author !== me.id && c.pa !== me.id && scope(me, 'root') !== 'all') fail(403, '只能刪除自己的留言');
  await run(env.DB, 'DELETE FROM comments WHERE id = ?', params.cid);
  return { ok: true };
}

async function follow({ env, me, params, req }) {
  needLogin(me);
  const s = await one(env.DB, 'SELECT id, role FROM accounts WHERE id = ?', params.source);
  if (!s || !SOURCE_ROLES.includes(s.role)) fail(404, '找不到這個消息來源');
  if (req.method === 'PUT') await run(env.DB, 'INSERT OR IGNORE INTO follows(account_id, source) VALUES(?,?)', me.id, s.id);
  else await run(env.DB, 'DELETE FROM follows WHERE account_id = ? AND source = ?', me.id, s.id);
  return { ok: true };
}

// ---------- 訊息 ----------
async function threadOf(env, me, id) {
  needLogin(me);
  const t = await one(env.DB, 'SELECT * FROM threads WHERE id = ?', id);
  if (!t || (t.a !== me.id && t.b !== me.id)) fail(404, '找不到這段對話');
  return t;
}
async function listThreads({ env, me }) {
  needLogin(me);
  const rows = await all(env.DB, `SELECT t.*, a.id oid, a.name, a.ini, a.color, a.role, a.kind,
      (SELECT body FROM messages WHERE thread_id = t.id ORDER BY at DESC LIMIT 1) last_body,
      (SELECT att FROM messages WHERE thread_id = t.id ORDER BY at DESC LIMIT 1) last_att,
      (SELECT sender FROM messages WHERE thread_id = t.id AND kind = '' ORDER BY at DESC LIMIT 1) last_sender,
      (SELECT COUNT(*) FROM messages m WHERE m.thread_id = t.id AND m.sender != ?1 AND m.at > COALESCE((SELECT last_read FROM reads WHERE thread_id = t.id AND account_id = ?1), '')) unread
    FROM threads t JOIN accounts a ON a.id = CASE WHEN t.a = ?1 THEN t.b ELSE t.a END
    WHERE t.a = ?1 OR t.b = ?1 ORDER BY t.last_at DESC`, me.id);
  return { threads: rows.map(r => ({ id: r.id, lastAt: r.last_at, postId: r.post_id, unread: r.unread, movedTo: r.moved_to, lastMine: r.last_sender ? r.last_sender === me.id : null,
    last: r.last_body || (parse(r.last_att, []).length ? '傳送了附件' : ''),
    with: { id: r.oid, name: r.name, ini: r.ini, color: r.color, role: r.role, kind: r.kind } })) };
}
async function openThread({ env, me, body }) {
  needLogin(me);
  const to = str(body.to, '對象', { max: 64, min: 1 });
  if (to === me.id) fail(400, '不能傳訊息給自己');
  const o = await one(env.DB, 'SELECT id FROM accounts WHERE id = ? AND active = 1', to);
  if (!o) fail(404, '找不到這個帳號');
  const [a, b] = [me.id, to].sort();
  let t = await one(env.DB, 'SELECT * FROM threads WHERE a = ? AND b = ?', a, b);
  if (!t) {
    t = { id: newId('t'), a, b, post_id: body.postId || null, last_at: now() };
    await run(env.DB, 'INSERT INTO threads(id,a,b,post_id,last_at) VALUES(?,?,?,?,?)', t.id, a, b, t.post_id, t.last_at);
  }
  return { id: t.id };
}
async function listMessages({ env, me, params }) {
  const t = await threadOf(env, me, params.id);
  const msgs = await all(env.DB, 'SELECT id, sender, body, att, form_id, at FROM messages WHERE thread_id = ? ORDER BY at', t.id);
  await run(env.DB, 'INSERT INTO reads(thread_id, account_id, last_read) VALUES(?,?,?) ON CONFLICT(thread_id, account_id) DO UPDATE SET last_read = excluded.last_read', t.id, me.id, now());
  return { messages: msgs.map(m => ({ id: m.id, sender: m.sender, body: m.body, att: parse(m.att, []), formId: m.form_id, at: m.at })) };
}
async function sendMessage({ env, me, params, body }) {
  const t = await threadOf(env, me, params.id);
  const text = str(body.body, '訊息', { max: 5000 });
  const att = await ownMedia(env.DB, me, body.att);
  let formId = null;
  if (body.formId) {
    const f = await one(env.DB, 'SELECT owner FROM forms WHERE id = ?', body.formId);
    if (!f || f.owner !== me.id) fail(400, '只能傳自己建立的表單');
    formId = body.formId;
  }
  if (!text && !att.length && !formId) fail(400, '訊息不能空白');
  const m = { id: newId('g'), at: now() };
  await run(env.DB, 'INSERT INTO messages(id,thread_id,sender,body,att,form_id,at) VALUES(?,?,?,?,?,?,?)', m.id, t.id, me.id, text, JSON.stringify(att), formId, m.at);
  await run(env.DB, 'UPDATE threads SET last_at = ? WHERE id = ?', m.at, t.id);
  await run(env.DB, 'INSERT INTO reads(thread_id, account_id, last_read) VALUES(?,?,?) ON CONFLICT(thread_id, account_id) DO UPDATE SET last_read = excluded.last_read', t.id, me.id, m.at);
  return { id: m.id, sender: me.id, body: text, att, formId, at: m.at };
}

// ---------- 課表 ----------
const ttOut = t => ({ id: t.id, name: t.name, ids: parse(t.ids, []), blk: parse(t.blk, []), main: !!t.main, shared: !!t.share_token, token: t.share_token, updatedAt: t.updated_at });
const courseIds = v => { const a = list(v, '課程', 60); if (a.some(x => typeof x !== 'string' || !/^[0-9A-Za-z]{6,20}$/.test(x))) fail(400, '課號格式不對'); return [...new Set(a)]; };
// 自己留的時間：星期、開始節、結束節、要做什麼
const blocks = v => list(v, '自己留的時間', 40).map(b => {
  const n = [b?.d, b?.a, b?.b].map(Number);
  if (!n.every(Number.isInteger) || n[0] < 1 || n[0] > 7 || n[1] < 1 || n[2] > 14 || n[2] < n[1]) fail(400, '自己留的時間格式不對');
  return { id: str(b.id, '代號', { max: 20, min: 1 }), d: n[0], a: n[1], b: n[2], t: str(b.t, '要做什麼', { max: 20, min: 1 }) };
});
async function listTimetables({ env, me }) {
  needLogin(me);
  const db = env.DB;
  const [mine, favs, got] = await Promise.all([
    all(db, 'SELECT * FROM timetables WHERE owner = ? ORDER BY main DESC, rowid', me.id),
    all(db, 'SELECT course_id FROM favs WHERE account_id = ?', me.id),
    all(db, 'SELECT t.name, t.ids, t.share_token, a.name owner_name FROM shared_in s JOIN timetables t ON t.share_token = s.token JOIN accounts a ON a.id = t.owner WHERE s.account_id = ? ORDER BY s.at', me.id),
  ]);
  return { timetables: mine.map(ttOut), favs: favs.map(f => f.course_id), shared: got.map(t => ({ token: t.share_token, name: t.name, owner: t.owner_name, ids: parse(t.ids, []) })) };
}
async function fav({ env, me, params, req }) {
  needLogin(me);
  const [id] = courseIds([params.id]);
  if (req.method === 'DELETE') await run(env.DB, 'DELETE FROM favs WHERE account_id = ? AND course_id = ?', me.id, id);
  else {
    if ((await one(env.DB, 'SELECT COUNT(*) n FROM favs WHERE account_id = ?', me.id)).n >= 300) fail(400, '收藏最多 300 門課');
    await run(env.DB, 'INSERT OR IGNORE INTO favs(account_id, course_id) VALUES(?,?)', me.id, id);
  }
  return { ok: true };
}
// 收下或移除別人分享的課表（只留連結，內容跟著對方更新）
async function keepShared({ env, me, params, req }) {
  needLogin(me);
  if (req.method === 'DELETE') { await run(env.DB, 'DELETE FROM shared_in WHERE account_id = ? AND token = ?', me.id, params.token); return { ok: true }; }
  const t = await one(env.DB, 'SELECT owner FROM timetables WHERE share_token = ?', params.token);
  if (!t) fail(404, '這張課表沒有分享，或分享已經關閉');
  if (t.owner !== me.id) await run(env.DB, 'INSERT OR IGNORE INTO shared_in(account_id, token, at) VALUES(?,?,?)', me.id, params.token, now());
  return { ok: true, mine: t.owner === me.id };
}
async function createTimetable({ env, me, body }) {
  needLogin(me);
  const n = (await one(env.DB, 'SELECT COUNT(*) n FROM timetables WHERE owner = ?', me.id)).n;
  if (n >= 20) fail(400, '課表最多 20 張');
  const t = { id: newId('tt'), name: str(body.name, '課表名稱', { max: 30, min: 1 }), ids: courseIds(body.ids), blk: blocks(body.blk), main: n === 0 ? 1 : 0 };
  await run(env.DB, 'INSERT INTO timetables(id,owner,name,ids,blk,main,updated_at) VALUES(?,?,?,?,?,?,?)', t.id, me.id, t.name, JSON.stringify(t.ids), JSON.stringify(t.blk), t.main, now());
  return ttOut(await one(env.DB, 'SELECT * FROM timetables WHERE id = ?', t.id));
}
async function myTimetable(env, me, id) {
  needLogin(me);
  const t = await one(env.DB, 'SELECT * FROM timetables WHERE id = ? AND owner = ?', id, me.id);
  if (!t) fail(404, '找不到這張課表');
  return t;
}
async function updateTimetable({ env, me, params, body }) {
  const t = await myTimetable(env, me, params.id);
  const name = body.name != null ? str(body.name, '課表名稱', { max: 30, min: 1 }) : t.name;
  const ids = body.ids != null ? JSON.stringify(courseIds(body.ids)) : t.ids;
  const blk = body.blk != null ? JSON.stringify(blocks(body.blk)) : t.blk;
  if (body.main) await run(env.DB, 'UPDATE timetables SET main = 0 WHERE owner = ?', me.id);
  let token = t.share_token;
  if (body.shared === true && !token) token = newId('s') + newId();
  if (body.shared === false) token = null;
  await run(env.DB, 'UPDATE timetables SET name = ?, ids = ?, blk = ?, main = ?, share_token = ?, updated_at = ? WHERE id = ?', name, ids, blk, body.main ? 1 : t.main, token, now(), t.id);
  return ttOut(await one(env.DB, 'SELECT * FROM timetables WHERE id = ?', t.id));
}
async function deleteTimetable({ env, me, params }) {
  const t = await myTimetable(env, me, params.id);
  await run(env.DB, 'DELETE FROM timetables WHERE id = ?', t.id);
  if (t.main) await run(env.DB, 'UPDATE timetables SET main = 1 WHERE id = (SELECT id FROM timetables WHERE owner = ? ORDER BY updated_at LIMIT 1)', me.id);
  return { ok: true };
}
async function sharedTimetable({ env, params }) {
  const t = await one(env.DB, 'SELECT t.*, a.name owner_name FROM timetables t JOIN accounts a ON a.id = t.owner WHERE share_token = ?', params.token);
  if (!t) fail(404, '這張課表沒有分享，或分享已經關閉');
  return { name: t.name, ids: parse(t.ids, []), owner: t.owner_name };
}

// ---------- 課程資料：站上改過的部分 ----------
async function courseEdits({ env }) {
  const v = await one(env.DB, 'SELECT data FROM course_versions ORDER BY n DESC LIMIT 1'), d = parse(v?.data, {});
  const set = { ...(d.set || {}) };
  for (const e of await all(env.DB, 'SELECT id, data FROM course_edits')) set[e.id] = { ...set[e.id], ...parse(e.data, {}) };
  return { add: d.add || [], del: d.del || [], set };
}

// ---------- 行程 ----------
async function eventInput(b) {
  const d = date(b.date, '日期', false), s = time(b.start, '開始時間'), e = time(b.end, '結束時間');
  if (e && !s) fail(400, '有結束時間就要有開始時間');
  if (s && e && e <= s) fail(400, '結束時間要晚於開始時間');
  return { title: str(b.title, '名稱', { max: 40, min: 1 }), date: d, start: s, end: e, note: str(b.note, '備註', { max: 500 }) || '' };
}
async function listEvents({ env, me }) {
  needLogin(me);
  return { events: await all(env.DB, 'SELECT id,title,date,start,"end",note FROM events WHERE owner = ? ORDER BY date, start', me.id) };
}
async function createEvent({ env, me, body }) {
  needLogin(me);
  const v = await eventInput(body), id = newId('e');
  await run(env.DB, 'INSERT INTO events(id,owner,title,date,start,"end",note) VALUES(?,?,?,?,?,?,?)', id, me.id, v.title, v.date, v.start, v.end, v.note);
  return { id, ...v };
}
async function updateEvent({ env, me, params, body }) {
  needLogin(me);
  const v = await eventInput(body);
  const r = await run(env.DB, 'UPDATE events SET title=?,date=?,start=?,"end"=?,note=? WHERE id = ? AND owner = ?', v.title, v.date, v.start, v.end, v.note, params.id, me.id);
  if (!r.meta.changes) fail(404, '找不到這個行程');
  return { id: params.id, ...v };
}
async function deleteEvent({ env, me, params }) {
  needLogin(me);
  await run(env.DB, 'DELETE FROM events WHERE id = ? AND owner = ?', params.id, me.id);
  return { ok: true };
}

// ---------- 教材與我的筆記 ----------
const clsOk = (me, cls) => { const s = scope(me, 'mat'); return s === 'all' || (s === 'cls' && me.classes.includes(cls)); };
const matOut = m => ({ id: m.id, cls: m.cls, owner: m.owner, ownerName: m.name, private: !!m.private, title: m.title, md: m.md, att: parse(m.att, []), at: m.at });
async function listMaterials({ env, me, url: u }) {
  needLogin(me);
  const cls = str(u.searchParams.get('cls'), '課號', { max: 20, min: 1 });
  const rows = await all(env.DB, 'SELECT m.*, a.name FROM materials m LEFT JOIN accounts a ON a.id = m.owner WHERE cls = ? AND (private = 0 OR owner = ?) ORDER BY at DESC', cls, me.id);
  return { materials: rows.map(matOut), canPost: clsOk(me, cls) };
}
async function createMaterial({ env, me, body }) {
  needLogin(me);
  const cls = str(body.cls, '課號', { max: 20, min: 1 });
  const priv = !!body.private;
  if (!priv && !clsOk(me, cls)) fail(403, '只有這班的老師或助教能放教材');
  const m = { id: newId('mt'), title: str(body.title, '標題', { max: 80, min: 1 }), md: str(body.md, '內容', { max: 20000 }) || '', att: await ownMedia(env.DB, me, body.att) };
  await run(env.DB, 'INSERT INTO materials(id,cls,owner,private,title,md,att,at) VALUES(?,?,?,?,?,?,?,?)', m.id, cls, me.id, priv ? 1 : 0, m.title, m.md, JSON.stringify(m.att), now());
  return matOut({ ...m, cls, owner: me.id, name: me.name, private: priv, att: JSON.stringify(m.att), at: now() });
}
async function updateMaterial({ env, me, params, body }) {
  needLogin(me);
  const m = await one(env.DB, 'SELECT * FROM materials WHERE id = ?', params.id);
  if (!m || (m.owner !== me.id && !(m.private === 0 && clsOk(me, m.cls)))) fail(404, '找不到這份教材');
  const keep = parse(m.att, []).filter(a => (body.keep || []).includes(a.id) || !a.id);
  const att = [...keep, ...await ownMedia(env.DB, me, body.att)];
  await run(env.DB, 'UPDATE materials SET title = ?, md = ?, att = ?, at = ? WHERE id = ?', str(body.title, '標題', { max: 80, min: 1 }), str(body.md, '內容', { max: 20000 }) || '', JSON.stringify(att), now(), m.id);
  return { ok: true };
}
async function deleteMaterial({ env, me, params }) {
  needLogin(me);
  const m = await one(env.DB, 'SELECT * FROM materials WHERE id = ?', params.id);
  if (!m || (m.owner !== me.id && !(m.private === 0 && clsOk(me, m.cls)))) fail(404, '找不到這份教材');
  await run(env.DB, 'DELETE FROM materials WHERE id = ?', m.id);
  return { ok: true };
}

// ---------- 表單 ----------
export const QKINDS = ['short', 'para', 'radio', 'check', 'select', 'scale', 'date', 'time', 'slot'];
function formSpec(s) {
  if (!s || typeof s !== 'object') fail(400, '表單格式不對');
  const secs = list(s.secs, '分頁', 20);
  if (!secs.length) fail(400, '表單至少要有一頁');
  const ids = new Set();
  return {
    desc: str(s.desc, '說明', { max: 3000 }) || '',
    secs: secs.map((sec, si) => ({
      t: str(sec.t, `第 ${si + 1} 頁的標題`, { max: 80 }) || '',
      next: sec.next ?? null,
      qs: list(sec.qs, '題目', 60).map((q, qi) => {
        const id = str(q.id, '題目代號', { max: 20, min: 1 });
        if (ids.has(id)) fail(400, '題目代號重複'); ids.add(id);
        if (!QKINDS.includes(q.k)) fail(400, '題型不對');
        const out = { id, k: q.k, t: str(q.t, `第 ${si + 1} 頁第 ${qi + 1} 題`, { max: 200, min: 1 }), req: !!q.req, help: str(q.help, '題目說明', { max: 500 }) || '' };
        if (['radio', 'check', 'select', 'slot'].includes(q.k)) {
          out.opts = list(q.opts, '選項', 100).map(o => typeof o === 'string' ? { t: str(o, '選項', { max: 120, min: 1 }) } : { t: str(o.t, '選項', { max: 120, min: 1 }), cap: o.cap ? Math.max(1, Math.min(9999, Number(o.cap) | 0)) : undefined, go: o.go ?? undefined });
          if (!out.opts.length) fail(400, `「${out.t}」至少要有一個選項`);
          if (new Set(out.opts.map(o => o.t)).size !== out.opts.length) fail(400, `「${out.t}」有重複的選項`);
        }
        if (q.k === 'scale') { out.min = q.min === 0 ? 0 : 1; out.max = Math.max(2, Math.min(10, Number(q.max) || 5)); }
        return out;
      }),
    })),
  };
}
const formOut = (f, extra = {}) => ({ id: f.id, owner: f.owner, ownerName: f.oname, title: f.title, spec: parse(f.spec, {}), aud: parse(f.aud, null), openFrom: f.open_from, openTo: f.open_to, status: f.status, limitOne: !!f.limit_one, createdAt: f.created_at, updatedAt: f.updated_at, ...extra });
const isOpen = f => f.status === 'open' && (!f.open_from || f.open_from <= now().slice(0, 10)) && (!f.open_to || f.open_to >= now().slice(0, 10));

async function listForms({ env, me }) {
  const db = env.DB, mid = me?.id || '';
  const rows = await all(db, `SELECT f.*, a.name oname, (SELECT COUNT(*) FROM responses WHERE form_id = f.id) n,
      (SELECT id FROM responses WHERE form_id = f.id AND account_id = ?1 LIMIT 1) my FROM forms f LEFT JOIN accounts a ON a.id = f.owner ORDER BY f.updated_at DESC`, mid);
  const mine = [], filled = [], open = [];
  for (const f of rows) {
    if (f.owner === mid) mine.push(formOut(f, { responses: f.n }));
    else if (f.my) filled.push(formOut(f, { myResponse: f.my }));
    if (f.owner !== mid && isOpen(f) && sees(me, parse(f.aud, null), f.owner)) open.push(formOut(f));
  }
  return { mine, filled, open, canCreate: can(me, 'form') };
}
async function getForm({ env, me, params }) {
  const f = await one(env.DB, 'SELECT f.*, a.name oname FROM forms f LEFT JOIN accounts a ON a.id = f.owner WHERE f.id = ?', params.id);
  if (!f || (f.owner !== me?.id && (!sees(me, parse(f.aud, null), f.owner) || f.status === 'draft'))) fail(404, '找不到這份表單');
  const extra = { open: isOpen(f), mine: f.owner === me?.id };
  if (me) {
    const r = await one(env.DB, 'SELECT * FROM responses WHERE form_id = ? AND account_id = ?', f.id, me.id);
    if (r) extra.myResponse = { id: r.id, data: parse(r.data, {}), at: r.at, updatedAt: r.updated_at };
  }
  // 名額：只數「有名額的選項」被選了幾次。簡答和段落是別人寫的內容，不能出現在這裡。
  const counts = {};
  const capped = (parse(f.spec, {}).secs || []).flatMap(s => s.qs).filter(q => q.opts?.some(o => o.cap));
  for (const q of capped) counts[q.id] = Object.fromEntries(q.opts.filter(o => o.cap).map(o => [o.t, 0]));
  if (capped.length) for (const r of await all(env.DB, 'SELECT data FROM responses WHERE form_id = ?', f.id)) {
    const d = parse(r.data, {});
    for (const q of capped) for (const x of [].concat(d[q.id] ?? [])) if (Object.hasOwn(counts[q.id], x)) counts[q.id][x]++;
  }
  extra.counts = counts;
  return formOut(f, extra);
}
async function formInput(env, me, b) {
  return {
    title: str(b.title, '表單名稱', { max: 80, min: 1 }), spec: formSpec(b.spec), aud: b.aud == null ? null : audience(b.aud),
    openFrom: date(b.openFrom, '開始日期'), openTo: date(b.openTo, '截止日期'),
    status: ['draft', 'open', 'closed'].includes(b.status) ? b.status : 'open', limitOne: b.limitOne !== false,
  };
}
async function createForm({ env, me, body }) {
  need(me, 'form');
  const v = await formInput(env, me, body);
  if ((!v.aud || v.aud.g.includes('外')) && !can(me, 'ext')) fail(403, '這個帳號不能開放給校外人士');
  const id = newId('f');
  await run(env.DB, 'INSERT INTO forms(id,owner,title,spec,aud,open_from,open_to,status,limit_one,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    id, me.id, v.title, JSON.stringify(v.spec), v.aud && JSON.stringify(v.aud), v.openFrom, v.openTo, v.status, v.limitOne ? 1 : 0, now(), now());
  return getForm({ env, me, params: { id } });
}
async function updateForm({ env, me, params, body }) {
  needLogin(me);
  const f = await one(env.DB, 'SELECT * FROM forms WHERE id = ?', params.id);
  if (!f || f.owner !== me.id) fail(404, '找不到這份表單');
  const v = await formInput(env, me, body);
  if ((!v.aud || v.aud.g.includes('外')) && !can(me, 'ext')) fail(403, '這個帳號不能開放給校外人士');
  // 選項改名時，已經收到的回覆一起改：renames = {題目代號: {舊選項: 新選項}}
  const ren = body.renames && typeof body.renames === 'object' ? body.renames : null;
  if (ren) {
    for (const r of await all(env.DB, 'SELECT id, data FROM responses WHERE form_id = ?', f.id)) {
      const d = parse(r.data, {}); let ch = false;
      for (const [qid, map] of Object.entries(ren)) {
        if (d[qid] == null || typeof map !== 'object') continue;
        const fix = x => (typeof map[x] === 'string' ? (ch = true, map[x]) : x);
        d[qid] = Array.isArray(d[qid]) ? d[qid].map(fix) : fix(d[qid]);
      }
      if (ch) await run(env.DB, 'UPDATE responses SET data = ? WHERE id = ?', JSON.stringify(d), r.id);
    }
  }
  await run(env.DB, 'UPDATE forms SET title=?,spec=?,aud=?,open_from=?,open_to=?,status=?,limit_one=?,updated_at=? WHERE id=?',
    v.title, JSON.stringify(v.spec), v.aud && JSON.stringify(v.aud), v.openFrom, v.openTo, v.status, v.limitOne ? 1 : 0, now(), f.id);
  return getForm({ env, me, params });
}
async function deleteForm({ env, me, params }) {
  needLogin(me);
  const f = await one(env.DB, 'SELECT * FROM forms WHERE id = ?', params.id);
  if (!f || f.owner !== me.id) fail(404, '找不到這份表單');
  await run(env.DB, 'DELETE FROM responses WHERE form_id = ?', f.id);
  await run(env.DB, 'DELETE FROM forms WHERE id = ?', f.id);
  await run(env.DB, 'UPDATE posts SET form_id = NULL WHERE form_id = ?', f.id);
  return { ok: true };
}
// 依跳題設定算出填寫的人會經過哪些頁：選到有 go 的選項就跳到那頁（'end' 是直接結束）
export function visitedSections(spec, data) {
  const seen = new Set(); let i = 0;
  while (i != null && i !== 'end' && i < spec.secs.length && !seen.has(i)) {
    seen.add(i);
    const sec = spec.secs[i];
    let next = sec.next ?? i + 1;
    for (const q of sec.qs) {
      if (!['radio', 'select'].includes(q.k)) continue;
      const o = q.opts.find(o => o.t === data[q.id]);
      if (o && o.go != null) next = o.go;
    }
    i = next;
  }
  return seen;
}
function checkAnswers(spec, data, counts, mine) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, '回覆格式不對');
  const out = {};
  const vis = visitedSections(spec, data);
  spec.secs.forEach((sec, si) => {
    if (!vis.has(si)) return;
    for (const q of sec.qs) {
      let v = data[q.id];
      const empty = v == null || v === '' || (Array.isArray(v) && !v.length);
      if (empty) { if (q.req) fail(400, `「${q.t}」必填`); continue; }
      if (['short', 'para'].includes(q.k)) v = str(v, q.t, { max: q.k === 'short' ? 300 : 5000 });
      else if (q.k === 'date') v = date(v, q.t);
      else if (q.k === 'time') v = time(v, q.t);
      else if (q.k === 'scale') { v = Number(v); if (!(v >= q.min && v <= q.max)) fail(400, `「${q.t}」超出範圍`); }
      else if (q.k === 'check') { v = list(v, q.t, 100); if (v.some(x => !q.opts.some(o => o.t === x))) fail(400, `「${q.t}」的選項不對`); }
      else if (!q.opts.some(o => o.t === v)) fail(400, `「${q.t}」的選項不對`);
      for (const x of [].concat(v)) {
        const o = q.opts?.find(o => o.t === x);
        const had = mine && [].concat(mine[q.id] ?? []).includes(x) ? 1 : 0;
        if (o?.cap && (counts[q.id]?.[x] || 0) - had >= o.cap) fail(409, `「${x}」名額已滿`);
      }
      out[q.id] = v;
    }
  });
  return out;
}
async function respond({ env, me, params, body }) {
  needLogin(me);
  const f = await getForm({ env, me, params });
  if (!f.open) fail(400, '這份表單目前沒有開放填寫');
  const old = f.myResponse;
  const data = checkAnswers(f.spec, body.data, f.counts, old && f.limitOne ? old.data : null);
  if (old && f.limitOne) {
    await run(env.DB, 'UPDATE responses SET data = ?, updated_at = ? WHERE id = ?', JSON.stringify(data), now(), old.id);
    return { id: old.id, updated: true };
  }
  const id = newId('r');
  await run(env.DB, 'INSERT INTO responses(id,form_id,account_id,data,at,updated_at) VALUES(?,?,?,?,?,?)', id, f.id, me.id, JSON.stringify(data), now(), now());
  return { id, updated: false };
}
async function listResponses({ env, me, params }) {
  needLogin(me);
  const f = await one(env.DB, 'SELECT f.*, a.unit ounit FROM forms f JOIN accounts a ON a.id = f.owner WHERE f.id = ?', params.id);
  if (!f) fail(404, '找不到這份表單');
  const s = scope(me, 'res');
  const ok = f.owner === me.id || s === 'all' || (s === 'unit' && me.unit && (f.ounit === me.unit || f.owner === me.unit));
  if (!ok) fail(403, '只有建立表單的人能看回覆');
  const rows = await all(env.DB, 'SELECT r.id, r.account_id, r.data, r.at, r.updated_at, a.name, a.meta FROM responses r LEFT JOIN accounts a ON a.id = r.account_id WHERE form_id = ? ORDER BY r.at', f.id);
  return { responses: rows.map(r => ({ id: r.id, account: r.account_id, name: r.name, meta: parse(r.meta, []), data: parse(r.data, {}), at: r.at, updatedAt: r.updated_at })) };
}

// ---------- root：帳號、身分組、申請、紀錄 ----------
const needRoot = me => { if (need(me, 'root') !== 'all') fail(403, '需要 root 權限'); };
async function adminAccounts({ env, me }) {
  needRoot(me);
  return { accounts: (await all(env.DB, 'SELECT * FROM accounts ORDER BY role, id')).map(a => publicAccount(a, true)) };
}
function permsInput(p) {
  if (p == null) return {};
  if (typeof p !== 'object') fail(400, '授權格式不對');
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (!PERMS.includes(k)) fail(400, '沒有這種授權');
    if (v === null) continue;
    if (!SCOPES.includes(v)) fail(400, '授權範圍不對');
    out[k] = v;
  }
  return out;
}
async function accountInput(env, b, old) {
  const role = b.role ?? old?.role;
  if (!(await one(env.DB, 'SELECT k FROM roles WHERE k = ?', role))) fail(400, '沒有這個身分組');
  const name = b.name != null ? str(b.name, '名稱', { max: 40, min: 1 }) : old.name;
  const unit = b.unit !== undefined ? (b.unit ? str(b.unit, '所屬單位', { max: 64 }) : null) : old?.unit ?? null;
  if (unit && !(await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', unit))) fail(400, '所屬單位不存在');
  const kind = SOURCE_ROLES.includes(role) ? ({ unit: '校內', club: '社團', coop: '合作單位', root: null })[role] : null;
  return {
    name, role, unit, kind,
    ini: b.ini != null ? str(b.ini, '頭像字', { max: 2, min: 1 }) : old?.ini || name[0],
    perms: b.perms !== undefined ? permsInput(b.perms) : parse(old?.perms, {}),
    classes: b.classes !== undefined ? courseIds(b.classes) : parse(old?.classes, []),
    active: b.active !== undefined ? (b.active ? 1 : 0) : old?.active ?? 1,
    meta: b.meta !== undefined ? list(b.meta, '名片欄位', 8).map(x => [str(x[0], '欄位名稱', { max: 10 }), str(x[1], '欄位內容', { max: 40 })]) : parse(old?.meta, []),
    dept: b.dept !== undefined ? b.dept || null : old?.dept ?? null,
    grade: b.grade !== undefined ? (b.grade ? Number(b.grade) : null) : old?.grade ?? null,
  };
}
async function adminCreateAccount({ env, me, body }) {
  needRoot(me);
  const id = str(body.id, '帳號', { max: 40, min: 2 }).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(id)) fail(400, '帳號只能用英文小寫、數字和 . _ -');
  if (await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', id)) fail(409, '這個帳號已經有人用了');
  const v = await accountInput(env, body);
  const pw = await hashPassword(str(body.password, '初始密碼', { max: 200, min: 10 }));
  await run(env.DB, 'INSERT INTO accounts(id,name,ini,color,role,unit,kind,dept,grade,meta,perms,classes,active,pw_hash,pw_salt,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id, v.name, v.ini, body.color || '--cT', v.role, v.unit, v.kind, v.dept, v.grade, JSON.stringify(v.meta), JSON.stringify(v.perms), JSON.stringify(v.classes), v.active, pw.hash, pw.salt, now());
  await audit(env.DB, me.id, '新增帳號', `${id}（${v.role}）`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', id), true);
}
async function adminUpdateAccount({ env, me, params, body }) {
  needRoot(me);
  const old = await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', params.id);
  if (!old) fail(404, '找不到這個帳號');
  const v = await accountInput(env, body, old);
  if (old.id === me.id && (v.role !== 'root' || !v.active)) fail(400, '不能拿掉自己的 root 身分或停用自己');
  await run(env.DB, 'UPDATE accounts SET name=?,ini=?,role=?,unit=?,kind=?,dept=?,grade=?,meta=?,perms=?,classes=?,active=? WHERE id=?',
    v.name, v.ini, v.role, v.unit, v.kind, v.dept, v.grade, JSON.stringify(v.meta), JSON.stringify(v.perms), JSON.stringify(v.classes), v.active, old.id);
  if (body.password) {
    const pw = await hashPassword(str(body.password, '新密碼', { max: 200, min: 10 }));
    await run(env.DB, 'UPDATE accounts SET pw_hash = ?, pw_salt = ? WHERE id = ?', pw.hash, pw.salt, old.id);
    await run(env.DB, 'DELETE FROM sessions WHERE account_id = ?', old.id);
  }
  if (!v.active) await run(env.DB, 'DELETE FROM sessions WHERE account_id = ?', old.id);
  const ch = [];
  if (old.role !== v.role) ch.push(`身分組 ${old.role} → ${v.role}`);
  if ((old.unit || '') !== (v.unit || '')) ch.push(`單位 ${old.unit || '無'} → ${v.unit || '無'}`);
  if (old.perms !== JSON.stringify(v.perms)) ch.push('授權範圍');
  if (old.active !== v.active) ch.push(v.active ? '啟用' : '停用');
  if (body.password) ch.push('重設密碼');
  await audit(env.DB, me.id, '修改帳號', `${old.id}：${ch.join('、') || '資料'}`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', old.id), true);
}
async function adminUpdateRole({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM roles WHERE k = ?', params.k);
  if (!r) fail(404, '找不到這個身分組');
  if (r.k === 'root') fail(400, 'root 的授權不能修改');
  const perms = { ...parse(r.perms, {}), ...permsInput(body.perms) };
  await run(env.DB, 'UPDATE roles SET perms = ?, descr = ? WHERE k = ?', JSON.stringify(perms), body.descr != null ? str(body.descr, '說明', { max: 200 }) : r.descr, r.k);
  await audit(env.DB, me.id, '修改身分組', `${r.name}`);
  return { k: r.k, perms };
}
async function adminRequests({ env, me }) {
  needRoot(me);
  return { requests: (await all(env.DB, 'SELECT * FROM requests ORDER BY status = \'pending\' DESC, at DESC')).map(r => ({ ...r, data: parse(r.data, {}) })) };
}
async function adminDecide({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM requests WHERE id = ?', params.id);
  if (!r || r.status !== 'pending') fail(404, '找不到待處理的申請');
  const ok = !!body.approve;
  if (ok && r.kind === 'account') {
    const d = parse(r.data, {});
    await adminCreateAccount({ env, me, body: { ...d, password: body.password || d.password } });
  }
  await run(env.DB, 'UPDATE requests SET status = ? WHERE id = ?', ok ? 'approved' : 'rejected', r.id);
  await audit(env.DB, me.id, ok ? '核准申請' : '退回申請', r.title);
  return { ok: true };
}
async function adminAudit({ env, me }) {
  needRoot(me);
  return { audit: await all(env.DB, 'SELECT * FROM audit ORDER BY id DESC LIMIT 200') };
}

export const routes = [
  ['POST', '/api/login', login],
  ['POST', '/api/logout', logout],
  ['GET', '/api/bootstrap', bootstrap],
  ['PATCH', '/api/me', patchMe],
  ['POST', '/api/me/password', changePassword],
  ['POST', '/api/media', upload],
  ['GET', '/media/:id', getMedia],
  ['GET', '/api/posts', listPosts],
  ['POST', '/api/posts', createPost],
  ['GET', '/api/posts/:id', getPost],
  ['PATCH', '/api/posts/:id', updatePost],
  ['PUT', '/api/posts/:id/:what', toggle],
  ['DELETE', '/api/posts/:id/:what', toggle],
  ['POST', '/api/posts/:id/comments', addComment],
  ['DELETE', '/api/comments/:cid', deleteComment],
  ['PUT', '/api/follows/:source', follow],
  ['DELETE', '/api/follows/:source', follow],
  ['GET', '/api/threads', listThreads],
  ['POST', '/api/threads', openThread],
  ['GET', '/api/threads/:id/messages', listMessages],
  ['POST', '/api/threads/:id/messages', sendMessage],
  ['GET', '/api/timetables', listTimetables],
  ['POST', '/api/timetables', createTimetable],
  ['PATCH', '/api/timetables/:id', updateTimetable],
  ['DELETE', '/api/timetables/:id', deleteTimetable],
  ['GET', '/api/shared/:token', sharedTimetable],
  ['PUT', '/api/shared/:token', keepShared],
  ['DELETE', '/api/shared/:token', keepShared],
  ['PUT', '/api/favs/:id', fav],
  ['DELETE', '/api/favs/:id', fav],
  ['GET', '/api/course-edits', courseEdits],
  ['GET', '/api/events', listEvents],
  ['POST', '/api/events', createEvent],
  ['PATCH', '/api/events/:id', updateEvent],
  ['DELETE', '/api/events/:id', deleteEvent],
  ['GET', '/api/materials', listMaterials],
  ['POST', '/api/materials', createMaterial],
  ['PATCH', '/api/materials/:id', updateMaterial],
  ['DELETE', '/api/materials/:id', deleteMaterial],
  ['GET', '/api/forms', listForms],
  ['POST', '/api/forms', createForm],
  ['GET', '/api/forms/:id', getForm],
  ['PATCH', '/api/forms/:id', updateForm],
  ['DELETE', '/api/forms/:id', deleteForm],
  ['POST', '/api/forms/:id/responses', respond],
  ['GET', '/api/forms/:id/responses', listResponses],
  ['GET', '/api/admin/accounts', adminAccounts],
  ['POST', '/api/admin/accounts', adminCreateAccount],
  ['PATCH', '/api/admin/accounts/:id', adminUpdateAccount],
  ['PATCH', '/api/admin/roles/:k', adminUpdateRole],
  ['GET', '/api/admin/requests', adminRequests],
  ['POST', '/api/admin/requests/:id', adminDecide],
  ['GET', '/api/admin/audit', adminAudit],
];
