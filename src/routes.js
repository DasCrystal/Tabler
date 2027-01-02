// 所有 API。每個處理函式只做：檢查登入與權限、檢查輸入、讀寫 D1、把資料原樣交回。
import {
  fail,
  json,
  now,
  local,
  newId,
  parse,
  str,
  date,
  time,
  url,
  list,
  audience,
  scope,
  can,
  need,
  needLogin,
  sees,
  account,
  audit,
  tellAll,
  ownMedia,
  hashPassword,
  checkPassword,
  sha256,
  sessionCookie,
  SESSION_DAYS,
  publicAccount,
  PERMS,
  SCOPES,
  SOURCE_ROLES,
  COOKIE,
  readCookie,
  all,
  one,
  run,
  inList,
} from './lib.js';
import { readSchool, putSchool } from './school.js';
import { getOfficial, officialStatus } from './official.js';
import { maintenance, putMaintenance, isRoot, DOWN } from './maintenance.js';
import { listThreads, openThread, listMessages, readThread, sendMessage, forwardThread, editUnit, actAs } from './messages.js';
import {
  courseEdits,
  courseVersions,
  addVersion,
  dropVersion,
  editCourse,
  impact,
  notifyClass,
  listMaterials,
  countMaterials,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  setTas,
} from './courses.js';
import {
  adminAccounts,
  adminCreateAccount,
  adminUpdateAccount,
  adminCreateRole,
  adminUpdateRole,
  adminDeleteRole,
  adminRequests,
  adminDecide,
  adminAudit,
} from './admin.js';
import { registerCode, register, forgot, reset } from './signup.js';
import { myRequests, createRequest, cancelRequest } from './apply.js';
import { mailOn } from './mail.js';
import {
  listForms,
  getForm,
  createForm,
  updateForm,
  deleteForm,
  respond,
  editResponse,
  listResponses,
  putResponses,
  visitorUpload,
} from './forms.js';

// ---------- 帳號與登入 ----------
async function login({ env, req, body }) {
  const id = str(body.id, '帳號', { max: 64, min: 1 }).toLowerCase();
  const pw = str(body.password, '密碼', { max: 200, min: 1 });
  const a = await one(env.DB, 'SELECT * FROM accounts WHERE id = ? AND active = 1', id);
  if (a?.role !== 'root' && (await maintenance(env.DB)).on) fail(503, DOWN);
  if (a?.locked && a.locked > now()) fail(429, '密碼錯太多次，這個帳號先鎖住 15 分鐘。急著用可以請系統管理解除');
  if (!(await checkPassword(pw, a))) {
    // 連續錯 10 次就鎖 15 分鐘
    if (a)
      await run(
        env.DB,
        'UPDATE accounts SET locked = CASE WHEN fails >= 9 THEN ? END, fails = CASE WHEN fails >= 9 THEN 0 ELSE fails + 1 END WHERE id = ?',
        new Date(Date.now() + 9e5).toISOString(),
        a.id,
      );
    fail(401, '帳號或密碼不對');
  }
  if (!(await account(env.DB, a.id))) fail(403, '這個帳號已經過了有效期限，請聯絡系統管理');
  if (a.fails) await run(env.DB, 'UPDATE accounts SET fails = 0, locked = NULL WHERE id = ?', a.id);
  return signIn(env, req, a.id);
}
// 建立登入狀態，並把這個帳號要用的資料一起交回去，畫面不用再等第二個請求
export async function signIn(env, req, id) {
  const me = await account(env.DB, id);
  const token = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  const exp = new Date(Date.now() + SESSION_DAYS * 86400e3).toISOString();
  await run(env.DB, 'INSERT INTO sessions(token_hash, account_id, expires_at) VALUES(?,?,?)', await sha256(token), id, exp);
  return json(await bootstrap({ env, me }), 200, { 'set-cookie': sessionCookie(token, req) });
}

async function logout({ env, req }) {
  const t = readCookie(req, COOKIE);
  if (t) await run(env.DB, 'DELETE FROM sessions WHERE token_hash = ?', await sha256(t));
  return json(await bootstrap({ env, me: null }), 200, { 'set-cookie': sessionCookie(null, req) });
}

export async function bootstrap({ env, me }) {
  const db = env.DB,
    none = Promise.resolve([]);
  const mt = await maintenance(db);
  if (mt.on && !isRoot(me)) return { maintenance: { on: true }, me: null };
  const acts = (me?.real || me)?.acts || [];
  // 互不相依的查詢一起送，登入與開站才不用一個一個等
  const [src, rl, un, sv, ac, fl, unread, school, official] = await Promise.all([
    all(
      db,
      `SELECT id,name,ini,color,role,kind,unit,meta FROM accounts WHERE role IN (${inList(SOURCE_ROLES.length)}) AND active = 1 AND role != 'root'`,
      ...SOURCE_ROLES,
    ),
    all(db, 'SELECT * FROM roles'),
    all(db, 'SELECT id, data FROM units'),
    // 單位把哪份表單接到哪項服務
    all(
      db,
      "SELECT id, owner AS by, json_extract(spec, '$.sv') AS sv FROM forms WHERE status = 'open' AND json_extract(spec, '$.sv') != '' AND json_extract(spec, '$.lazy') IS NULL",
    ),
    acts.length
      ? all(db, 'SELECT id, name FROM accounts WHERE active = 1 AND id IN (SELECT value FROM json_each(?))', JSON.stringify(acts))
      : none,
    me ? all(db, 'SELECT source FROM follows WHERE account_id = ?', me.id) : none,
    me
      ? one(
          db,
          `SELECT COUNT(*) n FROM threads t WHERE (t.a = ?1 OR t.b = ?1) AND EXISTS (
      SELECT 1 FROM messages m WHERE m.thread_id = t.id AND m.sender != ?1 AND m.at > COALESCE((SELECT last_read FROM reads WHERE thread_id = t.id AND account_id = ?1), ''))`,
          me.id,
        )
      : null,
    readSchool(db),
    can(me, 'course') ? officialStatus(db) : null,
  ]);
  // 單位自己改過的介紹；常用回覆只給自己看
  const units = {},
    own = {};
  for (const u of un) {
    const { tpl, ...d } = parse(u.data, {});
    units[u.id] = d;
    own[u.id] = tpl;
  }
  const out = {
    units,
    me: null,
    sources: src.map(s => publicAccount(s)),
    roles: rl.map(r => ({ k: r.k, name: r.name, descr: r.descr, perms: parse(r.perms, {}) })),
    follows: fl.map(r => r.source),
    unread: unread?.n || 0,
    perms: Object.fromEntries(PERMS.map(p => [p, me ? scope(me, p) : ''])),
    now: now(),
    svForms: sv,
    school,
    signup: mailOn(env),
    live: !!env.HUB,
  };
  if (isRoot(me)) out.maintenance = mt;
  if (official) out.official = official;
  if (me) {
    out.me = { ...publicAccount(me, true), tpl: own[me.id] || null, real: me.real ? { id: me.real.id, name: me.real.name } : null };
    out.acts = ac;
  }
  return out;
}

async function patchMe({ env, me, body }) {
  needLogin(me);
  const prefs = parse((await one(env.DB, 'SELECT prefs FROM accounts WHERE id = ?', me.id)).prefs, {});
  const p = body.prefs || {};
  if (p.theme != null) {
    if (!['light', 'dark', 'system'].includes(p.theme)) fail(400, '外觀設定不對');
    prefs.theme = p.theme;
  }
  if (p.size != null) {
    if (![0, 1, 2].includes(p.size)) fail(400, '字級設定不對');
    prefs.size = p.size;
  }
  if (p.motion != null) prefs.motion = !!p.motion;
  await run(env.DB, 'UPDATE accounts SET prefs = ? WHERE id = ?', JSON.stringify(prefs), me.id);
  return { prefs };
}

async function changePassword({ env, me, body, req }) {
  needLogin(me);
  if (me.real) fail(400, '請先換回自己的帳號，再變更密碼');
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
const MEDIA_MAX = 10 * 1024 * 1024,
  CHUNK = 1000 * 1000;
async function upload({ env, me, req, url: u }) {
  const owner = me ? me.id : await visitorUpload(env, u.searchParams.get('form'));
  const type = (req.headers.get('content-type') || 'application/octet-stream').split(';')[0];
  const name = decodeURIComponent(req.headers.get('x-file-name') || 'file').slice(0, 120);
  if (Number(req.headers.get('content-length') || 0) > MEDIA_MAX) fail(413, '檔案不能超過 10 MB');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (!buf.byteLength) fail(400, '檔案是空的');
  if (buf.byteLength > MEDIA_MAX) fail(413, '檔案不能超過 10 MB');
  if (/(html|javascript|xml|svg)/i.test(type)) fail(400, '不接受這種檔案');
  const id = newId('m'),
    st = [];
  for (let i = 0, n = 0; i < buf.byteLength; i += CHUNK, n++)
    st.push(env.DB.prepare('INSERT INTO media_chunks(media_id, n, data) VALUES(?,?,?)').bind(id, n, buf.slice(i, i + CHUNK).buffer));
  st.push(
    env.DB.prepare('INSERT INTO media(id,owner,name,type,size,created_at) VALUES(?,?,?,?,?,?)').bind(
      id,
      owner,
      name,
      type,
      buf.byteLength,
      now(),
    ),
  );
  await env.DB.batch(st);
  return { id, name, type, size: buf.byteLength, url: '/media/' + id };
}
async function getMedia({ env, params }) {
  const m = await one(env.DB, 'SELECT * FROM media WHERE id = ?', params.id);
  if (!m) fail(404, '找不到檔案');
  const parts = await all(env.DB, 'SELECT data FROM media_chunks WHERE media_id = ? ORDER BY n', m.id);
  const out = new Uint8Array(m.size);
  let o = 0;
  for (const p of parts) {
    const b = new Uint8Array(p.data);
    out.set(b, o);
    o += b.byteLength;
  }
  const inline = /^(image|video)\//.test(m.type);
  return new Response(out, {
    headers: {
      'content-type': m.type,
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(m.name)}`,
    },
  });
}
// ---------- 公告 ----------
function postOut(p, me, extra = {}) {
  return {
    id: p.id,
    author: p.author,
    at: p.at,
    md: p.md,
    aud: parse(p.aud, null),
    ev: parse(p.ev, null),
    dl: p.dl,
    pin: p.pin,
    pinEnd: p.pin_end,
    link: p.link,
    formId: p.form_id,
    formTitle: p.form_title || '',
    att: parse(p.att, []),
    fixedAt: p.fixed_at,
    likes: p.likes0 + (p.n_like || 0),
    comments: p.n_cm || 0,
    liked: !!p.my_like,
    saved: !!p.my_save,
    marked: !!p.my_mark,
    mine: !!me && me.id === p.author,
    ...(me && me.id === p.author ? { joins: p.n_mark || 0 } : {}),
    ...extra,
  };
}
const POST_COLS = `p.*, (SELECT title FROM forms WHERE id = p.form_id AND status NOT IN ('draft', 'gone')) form_title, (SELECT COUNT(*) FROM likes WHERE post_id = p.id) n_like, (SELECT COUNT(*) FROM comments WHERE post_id = p.id) n_cm,
  EXISTS(SELECT 1 FROM likes WHERE post_id = p.id AND account_id = ?1) my_like, EXISTS(SELECT 1 FROM saves WHERE post_id = p.id AND account_id = ?1) my_save,
  EXISTS(SELECT 1 FROM marks WHERE post_id = p.id AND account_id = ?1) my_mark, (SELECT COUNT(*) FROM marks WHERE post_id = p.id) n_mark`;

async function listPosts({ env, me, url: u }) {
  const db = env.DB,
    mid = me?.id || '';
  if (u.searchParams.has('all')) return allPosts(db, me);
  const limit = Math.min(Number(u.searchParams.get('limit')) || 20, 50);
  const before = u.searchParams.get('before') || '9999';
  const source = u.searchParams.get('source');
  const filter = u.searchParams.get('filter'); // saved、marked、mine、pinned
  if (['saved', 'marked', 'mine'].includes(filter)) needLogin(me);
  const where = ['p.pulled = 0', 'p.at < ?2'],
    args = [mid, before];
  if (source) {
    where.push(`p.author IN (SELECT value FROM json_each(?${args.length + 1}))`);
    args.push(JSON.stringify(source.split(',').slice(0, 200)));
  }
  if (filter === 'saved') where.push('my_save');
  if (filter === 'marked') where.push('my_mark');
  if (filter === 'mine') where.push('p.author = ?1');
  if (filter === 'pinned')
    where.push(`p.pin IS NOT NULL AND COALESCE(p.pin_end, substr(json_extract(p.ev,'$.at'),1,10), '9999') >= '${local().slice(0, 10)}'`);
  const out = [];
  let cursor = before,
    more = true;
  while (out.length < limit && more) {
    const rows = await all(
      db,
      `SELECT * FROM (SELECT ${POST_COLS} FROM posts p) p WHERE ${where.join(' AND ')} ORDER BY p.at DESC LIMIT 60`,
      ...args.map((a, i) => (i === 1 ? cursor : a)),
    );
    for (const r of rows) {
      cursor = r.at;
      if (sees(me, parse(r.aud, null), r.author)) out.push(postOut(r, me));
      if (out.length >= limit) break;
    }
    if (rows.length < 60) more = false;
  }
  return { posts: out, next: more || out.length >= limit ? cursor : null };
}

const COMMENTS =
  'SELECT c.id, c.post_id, c.author, c.body, c.at, a.name, a.ini, a.color FROM comments c LEFT JOIN accounts a ON a.id = c.author';
// 進站時一次給完：看得到的最新 300 則，連同留言。更早的用 next 往下讀
async function allPosts(db, me) {
  const mid = me?.id || '',
    rows = await all(
      db,
      `SELECT ${POST_COLS}, EXISTS(SELECT 1 FROM views WHERE post_id = p.id AND account_id = ?1) my_view FROM posts p WHERE p.pulled = 0 ORDER BY p.at DESC LIMIT 300`,
      mid,
    );
  const see = rows.filter(r => sees(me, parse(r.aud, null), r.author)),
    stat = r => me && (me.id === r.author || can(me, 'root')),
    by = {},
    ids = l => JSON.stringify(l.map(r => r.id));
  for (const { post_id: id, ...c } of await all(db, `${COMMENTS} WHERE post_id IN (SELECT value FROM json_each(?)) ORDER BY at`, ids(see)))
    (by[id] ||= []).push(c);
  const seen = Object.fromEntries(
    (me
      ? await all(
          db,
          'SELECT post_id, COUNT(*) n FROM views WHERE post_id IN (SELECT value FROM json_each(?)) GROUP BY post_id',
          ids(see.filter(stat)),
        )
      : []
    ).map(r => [r.post_id, r.n]),
  );
  return {
    posts: see.map(r =>
      postOut(r, me, {
        commentList: by[r.id] || [],
        viewed: !me || !!r.my_view,
        ...(stat(r) ? { seen: seen[r.id] || 0, joins: r.n_mark } : {}),
      }),
    ),
    next: rows.length < 300 ? null : rows.at(-1).at,
  };
}

// 網址帶 peek 是更新手上的資料，不算看過
async function getPost({ env, me, params, url: u }) {
  const db = env.DB,
    mid = me?.id || '';
  const p = await one(db, `SELECT ${POST_COLS} FROM posts p WHERE p.id = ?2`, mid, params.id);
  if (!p || (p.pulled && p.author !== mid) || !sees(me, parse(p.aud, null), p.author)) fail(404, '找不到這則公告，可能已經撤下');
  const peek = !!u?.searchParams.has('peek');
  if (me && !peek) await run(db, 'INSERT OR IGNORE INTO views(post_id, account_id) VALUES(?,?)', p.id, me.id);
  const comments = (await all(db, `${COMMENTS} WHERE post_id = ? ORDER BY at`, p.id)).map(({ post_id: _, ...c }) => c);
  const extra = {
    commentList: comments,
    viewed: !me || !peek || !!(await one(db, 'SELECT 1 FROM views WHERE post_id = ? AND account_id = ?', p.id, me.id)),
  };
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
    const d = date(b.ev.date, '活動日期', false),
      s = time(b.ev.start, '開始時間'),
      e = time(b.ev.end, '結束時間');
    if (s && e && e <= s) fail(400, '結束時間要晚於開始時間');
    ev = { at: d + (s ? 'T' + s : ''), end: e, t: str(b.ev.t, '行程上顯示的名稱', { max: 30 }) || '' };
  }
  const dl = date(b.dl, '截止日');
  let pin = null,
    pinEnd = null;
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
  const att = [
    ...keep,
    ...(await ownMedia(
      env.DB,
      me,
      (b.att || []).filter(x => typeof x === 'string'),
      { media: true },
    )),
  ];
  return { md, aud, ev, dl, pin, pinEnd, link, formId, att };
}

async function createPost({ env, me, body }) {
  need(me, 'post');
  const v = await postInput(env, me, body);
  const id = newId('p');
  await run(
    env.DB,
    `INSERT INTO posts(id,author,at,md,aud,ev,dl,pin,pin_end,link,form_id,att) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    me.id,
    now(),
    v.md,
    v.aud && JSON.stringify(v.aud),
    v.ev && JSON.stringify(v.ev),
    v.dl,
    v.pin,
    v.pinEnd,
    v.link,
    v.formId,
    JSON.stringify(v.att),
  );
  return getPost({ env, me, params: { id } });
}

async function editablePost(env, me, id) {
  needLogin(me);
  const p = await one(env.DB, 'SELECT * FROM posts WHERE id = ?', id);
  if (!p) fail(404, '找不到這則公告');
  if (p.author !== me.id && scope(me, 'root') !== 'all') fail(403, '只能修改自己發的公告');
  return p;
}
// 把這則公告加進行程的人：更正或撤下時要通知
const joined = async (db, id) => (await all(db, 'SELECT account_id FROM marks WHERE post_id = ?', id)).map(r => r.account_id);
async function updatePost({ env, me, params, body }) {
  const p = await editablePost(env, me, params.id);
  if (typeof body.pulled === 'boolean') {
    // 撤下或重新上架
    await run(env.DB, 'UPDATE posts SET pulled = ? WHERE id = ?', body.pulled ? 1 : 0, p.id);
    return {
      ok: true,
      told: body.tell ? await tellAll(env.DB, p.author, await joined(env.DB, p.id), str(body.tell, '通知', { max: 300 })) : 0,
    };
  }
  const v = await postInput(env, me, body, p);
  await run(
    env.DB,
    `UPDATE posts SET md=?,aud=?,ev=?,dl=?,pin=?,pin_end=?,link=?,form_id=?,att=?,fixed_at=? WHERE id=?`,
    v.md,
    v.aud && JSON.stringify(v.aud),
    v.ev && JSON.stringify(v.ev),
    v.dl,
    v.pin,
    v.pinEnd,
    v.link,
    v.formId,
    JSON.stringify(v.att),
    now(),
    p.id,
  );
  const told = body.tell ? await tellAll(env.DB, p.author, await joined(env.DB, p.id), str(body.tell, '通知', { max: 300 })) : 0;
  return { ...(await getPost({ env, me, params })), told };
}

// 讚、儲存、加入行程：PUT 加上、DELETE 拿掉
const TOGGLES = { like: 'likes', save: 'saves', mark: 'marks', view: 'views' }; // view：開過這一篇，只加不減
async function toggle({ env, me, params, req }) {
  needLogin(me);
  const t = TOGGLES[params.what];
  if (!t || (params.what === 'view' && req.method !== 'PUT')) fail(404, '找不到這個動作');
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
  const id = newId('c'),
    b = str(body.body, '留言', { max: 1000, min: 1 });
  await run(env.DB, 'INSERT INTO comments(id,post_id,author,body,at) VALUES(?,?,?,?,?)', id, p.id, me.id, b, now());
  return { id, author: me.id, name: me.name, ini: me.ini, color: me.color, body: b, at: now() };
}
async function deleteComment({ env, me, params }) {
  needLogin(me);
  const c = await one(
    env.DB,
    'SELECT c.author, c.post_id, p.author pa FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.id = ?',
    params.cid,
  );
  if (!c) fail(404, '找不到這則留言');
  if (c.author !== me.id && c.pa !== me.id && scope(me, 'root') !== 'all') fail(403, '只能刪除自己的留言');
  await run(env.DB, 'DELETE FROM comments WHERE id = ?', params.cid);
  return { ok: true, post: c.post_id };
}

async function follow({ env, me, params, req }) {
  needLogin(me);
  const s = await one(env.DB, 'SELECT id, role FROM accounts WHERE id = ?', params.source);
  if (!s || !SOURCE_ROLES.includes(s.role)) fail(404, '找不到這個消息來源');
  if (req.method === 'PUT') await run(env.DB, 'INSERT OR IGNORE INTO follows(account_id, source) VALUES(?,?)', me.id, s.id);
  else await run(env.DB, 'DELETE FROM follows WHERE account_id = ? AND source = ?', me.id, s.id);
  return { ok: true };
}

// ---------- 課表 ----------
const ttOut = t => ({
  id: t.id,
  name: t.name,
  ids: parse(t.ids, []),
  blk: parse(t.blk, []),
  main: !!t.main,
  shared: !!t.share_token,
  token: t.share_token,
  updatedAt: t.updated_at,
});
const courseIds = v => {
  const a = list(v, '課程', 60);
  if (a.some(x => typeof x !== 'string' || !/^[0-9A-Za-z]{6,20}$/.test(x))) fail(400, '課號格式不對');
  return [...new Set(a)];
};
// 自己留的時間：星期、開始節、結束節、要做什麼
const blocks = v =>
  list(v, '自己留的時間', 40).map(b => {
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
    all(
      db,
      'SELECT t.name, t.ids, t.share_token, a.name owner_name FROM shared_in s JOIN timetables t ON t.share_token = s.token JOIN accounts a ON a.id = t.owner WHERE s.account_id = ? ORDER BY s.at',
      me.id,
    ),
  ]);
  return {
    timetables: mine.map(ttOut),
    favs: favs.map(f => f.course_id),
    shared: got.map(t => ({ token: t.share_token, name: t.name, owner: t.owner_name, ids: parse(t.ids, []) })),
  };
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
  if (req.method === 'DELETE') {
    await run(env.DB, 'DELETE FROM shared_in WHERE account_id = ? AND token = ?', me.id, params.token);
    return { ok: true };
  }
  const t = await one(env.DB, 'SELECT owner FROM timetables WHERE share_token = ?', params.token);
  if (!t) fail(404, '這張課表沒有分享，或分享已經關閉');
  if (t.owner !== me.id)
    await run(env.DB, 'INSERT OR IGNORE INTO shared_in(account_id, token, at) VALUES(?,?,?)', me.id, params.token, now());
  return { ok: true, mine: t.owner === me.id };
}
async function createTimetable({ env, me, body }) {
  needLogin(me);
  const n = (await one(env.DB, 'SELECT COUNT(*) n FROM timetables WHERE owner = ?', me.id)).n;
  if (n >= 20) fail(400, '課表最多 20 張');
  const t = {
    id: newId('tt'),
    name: str(body.name, '課表名稱', { max: 30, min: 1 }),
    ids: courseIds(body.ids),
    blk: blocks(body.blk),
    main: n === 0 ? 1 : 0,
  };
  await run(
    env.DB,
    'INSERT INTO timetables(id,owner,name,ids,blk,main,updated_at) VALUES(?,?,?,?,?,?,?)',
    t.id,
    me.id,
    t.name,
    JSON.stringify(t.ids),
    JSON.stringify(t.blk),
    t.main,
    now(),
  );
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
  await run(
    env.DB,
    'UPDATE timetables SET name = ?, ids = ?, blk = ?, main = ?, share_token = ?, updated_at = ? WHERE id = ?',
    name,
    ids,
    blk,
    body.main ? 1 : t.main,
    token,
    now(),
    t.id,
  );
  return ttOut(await one(env.DB, 'SELECT * FROM timetables WHERE id = ?', t.id));
}
async function deleteTimetable({ env, me, params }) {
  const t = await myTimetable(env, me, params.id);
  await run(env.DB, 'DELETE FROM timetables WHERE id = ?', t.id);
  if (t.main)
    await run(
      env.DB,
      'UPDATE timetables SET main = 1 WHERE id = (SELECT id FROM timetables WHERE owner = ? ORDER BY updated_at LIMIT 1)',
      me.id,
    );
  return { ok: true };
}
async function sharedTimetable({ env, params }) {
  const t = await one(
    env.DB,
    'SELECT t.*, a.name owner_name FROM timetables t JOIN accounts a ON a.id = t.owner WHERE share_token = ?',
    params.token,
  );
  if (!t) fail(404, '這張課表沒有分享，或分享已經關閉');
  return { name: t.name, ids: parse(t.ids, []), owner: t.owner_name };
}

// ---------- 行程 ----------
async function eventInput(b) {
  const d = date(b.date, '日期', false),
    s = time(b.start, '開始時間'),
    e = time(b.end, '結束時間');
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
  const v = await eventInput(body),
    id = newId('e');
  await run(
    env.DB,
    'INSERT INTO events(id,owner,title,date,start,"end",note) VALUES(?,?,?,?,?,?,?)',
    id,
    me.id,
    v.title,
    v.date,
    v.start,
    v.end,
    v.note,
  );
  return { id, ...v };
}
async function updateEvent({ env, me, params, body }) {
  needLogin(me);
  const v = await eventInput(body);
  const r = await run(
    env.DB,
    'UPDATE events SET title=?,date=?,start=?,"end"=?,note=? WHERE id = ? AND owner = ?',
    v.title,
    v.date,
    v.start,
    v.end,
    v.note,
    params.id,
    me.id,
  );
  if (!r.meta.changes) fail(404, '找不到這個行程');
  return { id: params.id, ...v };
}
async function deleteEvent({ env, me, params }) {
  needLogin(me);
  await run(env.DB, 'DELETE FROM events WHERE id = ? AND owner = ?', params.id, me.id);
  return { ok: true };
}

export const routes = [
  ['POST', '/api/login', login],
  ['POST', '/api/logout', logout],
  ['POST', '/api/register/code', registerCode],
  ['POST', '/api/register', register],
  ['POST', '/api/forgot', forgot],
  ['POST', '/api/reset', reset],
  ['GET', '/api/requests', myRequests],
  ['POST', '/api/requests', createRequest],
  ['DELETE', '/api/requests/:id', cancelRequest],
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
  ['PUT', '/api/threads/:id/read', readThread],
  ['POST', '/api/threads/:id/forward', forwardThread],
  ['PATCH', '/api/unit', editUnit],
  ['PUT', '/api/school', putSchool],
  ['GET', '/api/official', getOfficial],
  ['PUT', '/api/maintenance', putMaintenance],
  ['POST', '/api/as', actAs],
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
  ['GET', '/api/courses/versions', courseVersions],
  ['POST', '/api/courses/versions', addVersion],
  ['DELETE', '/api/courses/versions/:n', dropVersion],
  ['POST', '/api/courses/impact', impact],
  ['PUT', '/api/courses/:id', editCourse],
  ['POST', '/api/classes/:id/notify', notifyClass],
  ['PUT', '/api/classes/:id/tas', setTas],
  ['GET', '/api/events', listEvents],
  ['POST', '/api/events', createEvent],
  ['PATCH', '/api/events/:id', updateEvent],
  ['DELETE', '/api/events/:id', deleteEvent],
  ['GET', '/api/materials', listMaterials],
  ['GET', '/api/materials/counts', countMaterials],
  ['POST', '/api/materials', createMaterial],
  ['PATCH', '/api/materials/:id', updateMaterial],
  ['DELETE', '/api/materials/:id', deleteMaterial],
  ['GET', '/api/forms', listForms],
  ['POST', '/api/forms', createForm],
  ['GET', '/api/forms/:id', getForm],
  ['PATCH', '/api/forms/:id', updateForm],
  ['DELETE', '/api/forms/:id', deleteForm],
  ['POST', '/api/forms/:id/responses', respond],
  ['PATCH', '/api/forms/:id/responses/:rid', editResponse],
  ['GET', '/api/forms/:id/responses', listResponses],
  ['PUT', '/api/forms/:id/responses', putResponses],
  ['GET', '/api/admin/accounts', adminAccounts],
  ['POST', '/api/admin/accounts', adminCreateAccount],
  ['PATCH', '/api/admin/accounts/:id', adminUpdateAccount],
  ['POST', '/api/admin/roles', adminCreateRole],
  ['PATCH', '/api/admin/roles/:k', adminUpdateRole],
  ['DELETE', '/api/admin/roles/:k', adminDeleteRole],
  ['GET', '/api/admin/requests', adminRequests],
  ['POST', '/api/admin/requests/:id', adminDecide],
  ['GET', '/api/admin/audit', adminAudit],
];
