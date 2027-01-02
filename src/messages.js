// 訊息、轉給其他單位、單位介紹與常用回覆，以及個人帳號代表單位。
import {
  fail,
  now,
  newId,
  parse,
  str,
  list,
  needLogin,
  all,
  one,
  run,
  audit,
  threadWith,
  unitInfo,
  ownMedia,
  json,
  readCookie,
  sha256,
  COOKIE,
  SOURCE_ROLES,
  account,
} from './lib.js';
import { bootstrap } from './routes.js';

const READ =
  'INSERT INTO reads(thread_id, account_id, last_read) VALUES(?,?,?) ON CONFLICT(thread_id, account_id) DO UPDATE SET last_read = excluded.last_read';
async function threadOf(env, me, id) {
  needLogin(me);
  const t = await one(env.DB, 'SELECT * FROM threads WHERE id = ?', id);
  if (!t || (t.a !== me.id && t.b !== me.id)) fail(404, '找不到這段對話');
  return t;
}
// 網址帶 all：連同每段對話的訊息一次給完（最近 80 段；超過 200 則的那幾段，打開時再讀）。帶 ids 是只要這幾段
export async function listThreads({ env, me, url: u }) {
  needLogin(me);
  if (!u.searchParams.has('all')) return { threads: await threadRows(env, me) };
  const ids = u.searchParams.get('ids'),
    threads = await threadRows(env, me, ids ? ids.split(',').slice(0, 80) : null);
  return {
    threads,
    msgs: await messagesOf(
      env,
      me,
      threads.slice(0, 80).map(t => t.id),
      200,
    ),
  };
}
async function threadRows(env, me, ids = null) {
  // 最後一則：單位看列表時略過自動回覆，才看得出對方問了什麼
  const skip = SOURCE_ROLES.includes(me.role) ? "AND kind != 'auto'" : '',
    last = c => `(SELECT ${c} FROM messages WHERE thread_id = t.id ${skip} ORDER BY at DESC, rowid DESC LIMIT 1)`;
  const rows = await all(
    env.DB,
    `SELECT t.*, a.id oid, a.name, a.ini, a.color, a.role, a.kind, m.name moved_name,
      ${last('body')} last_body, ${last('att')} last_att, ${last('kind')} last_kind, ${last('form_id')} last_form, ${last('sender')} last_by,
      (SELECT sender FROM messages WHERE thread_id = t.id AND kind IN ('', 'plan') ORDER BY at DESC, rowid DESC LIMIT 1) last_sender,
      (SELECT COUNT(*) FROM messages m WHERE m.thread_id = t.id AND m.sender != ?1 AND m.at > COALESCE((SELECT last_read FROM reads WHERE thread_id = t.id AND account_id = ?1), '')) unread
    FROM threads t JOIN accounts a ON a.id = CASE WHEN t.a = ?1 THEN t.b ELSE t.a END LEFT JOIN accounts m ON m.id = t.moved_to
    WHERE (t.a = ?1 OR t.b = ?1) ${ids ? 'AND t.id IN (SELECT value FROM json_each(?2))' : ''} ORDER BY t.last_at DESC`,
    me.id,
    ...(ids ? [JSON.stringify(ids)] : []),
  );
  const forms = new Map(
    (
      await all(
        env.DB,
        'SELECT id, title FROM forms WHERE id IN (SELECT value FROM json_each(?))',
        JSON.stringify(rows.map(r => r.last_form).filter(Boolean)),
      )
    ).map(f => [f.id, f.title]),
  );
  const text = r =>
    r.last_kind === 'plan'
      ? '分享了課表'
      : r.last_form
        ? forms.get(r.last_form) || '表單'
        : r.last_body || (n => (n.length > 1 ? `傳了 ${n.length} 個附件` : n.length ? `傳了 ${n[0].name}` : ''))(parse(r.last_att, []));
  return rows.map(r => ({
    id: r.id,
    lastAt: r.last_at,
    postId: r.post_id,
    unread: r.unread,
    movedTo: r.moved_to,
    movedName: r.moved_name,
    lastMine: r.last_sender ? r.last_sender === me.id : null,
    last: text(r),
    byMe: r.last_kind === '' && r.last_by === me.id,
    with: { id: r.oid, name: r.name, ini: r.ini, color: r.color, role: r.role, kind: r.kind },
  }));
}
export async function openThread({ env, me, body }) {
  needLogin(me);
  const to = str(body.to, '對象', { max: 64, min: 1 });
  if (to === me.id) fail(400, '不能傳訊息給自己');
  if (!(await one(env.DB, 'SELECT id FROM accounts WHERE id = ? AND active = 1', to))) fail(404, '找不到這個帳號');
  const t = await threadWith(env.DB, me.id, to, body.postId || null);
  if (body.postId && t.post_id !== body.postId)
    await run(env.DB, 'UPDATE threads SET post_id = ? WHERE id = ?', String(body.postId).slice(0, 40), t.id);
  return { id: t.id };
}
export async function listMessages({ env, me, params }) {
  const t = await threadOf(env, me, params.id),
    out = await messagesOf(env, me, [t.id]);
  await run(env.DB, READ, t.id, me.id, now());
  return out[t.id];
}
export async function readThread({ env, me, params }) {
  const t = await threadOf(env, me, params.id);
  await run(env.DB, READ, t.id, me.id, now());
  return { ok: true };
}
// 幾段對話的內容，一次查完。只查自己的對話；max 是超過幾則就先不給
async function messagesOf(env, me, ids, max = 1e6) {
  const db = env.DB,
    src = SOURCE_ROLES.includes(me.role);
  const T = await all(
    db,
    `SELECT t.*, p.md post_md FROM threads t LEFT JOIN posts p ON p.id = t.post_id AND p.pulled = 0
    WHERE t.id IN (SELECT value FROM json_each(?2)) AND (t.a = ?1 OR t.b = ?1) AND (SELECT COUNT(*) FROM messages WHERE thread_id = t.id) <= ?3`,
    me.id,
    JSON.stringify(ids),
    max,
  );
  const msgs = await all(
    db,
    'SELECT m.*, a.name sname FROM messages m LEFT JOIN accounts a ON a.id = m.sender WHERE thread_id IN (SELECT value FROM json_each(?)) ORDER BY m.at, m.rowid',
    JSON.stringify(T.map(t => t.id)),
  );
  const pick = f => JSON.stringify([...new Set(msgs.map(f).filter(Boolean))]);
  const forms = new Map(
    (
      await all(
        db,
        `SELECT id, title, open_to, status, owner, (SELECT id FROM responses WHERE form_id = f.id AND account_id = ?1 AND gone = 0 AND st != '已取消' LIMIT 1) my FROM forms f WHERE id IN (SELECT value FROM json_each(?2))`,
        me.id,
        pick(m => m.form_id),
      )
    )
      .filter(f => f.status !== 'gone')
      .map(f => [f.id, { id: f.id, title: f.title, close: f.open_to || '', mine: f.owner === me.id, my: f.my }]),
  );
  const plans = new Map(
    (
      await all(
        db,
        'SELECT share_token, name, ids FROM timetables WHERE share_token IN (SELECT value FROM json_each(?))',
        pick(m => m.kind === 'plan' && m.body),
      )
    ).map(p => [p.share_token, { token: p.share_token, name: p.name, ids: parse(p.ids, []) }]),
  );
  const out = {},
    other = {};
  for (const t of T) {
    out[t.id] = { post: t.post_md != null ? { id: t.post_id, md: t.post_md.slice(0, 200) } : null, messages: [] };
    other[t.id] = t.a === me.id ? t.b : t.a;
  }
  for (const m of msgs)
    out[m.thread_id].messages.push({
      id: m.id,
      sender: m.sender,
      body: m.kind === 'plan' ? '' : m.body,
      att: parse(m.att, []),
      at: m.at,
      kind: m.kind,
      form: m.form_id ? forms.get(m.form_id) || { gone: true } : null,
      plan: m.kind === 'plan' ? plans.get(m.body) || { gone: true } : null,
      note: src ? m.note : '',
      from: m.sender !== me.id && m.sender !== other[m.thread_id] ? m.sname : '',
    });
  return out;
}
export async function sendMessage({ env, me, params, body }) {
  const db = env.DB,
    t = await threadOf(env, me, params.id),
    other = t.a === me.id ? t.b : t.a;
  if (t.moved_to && SOURCE_ROLES.includes(me.role)) fail(400, '這段對話已經轉給其他單位');
  let text = str(body.body, '訊息', { max: 5000 }),
    kind = '';
  const att = await ownMedia(db, me, body.att),
    formId = body.formId || null;
  if (formId && (await one(db, "SELECT owner FROM forms WHERE id = ? AND status = 'open'", formId))?.owner !== me.id)
    fail(400, '只能傳自己建立、開放中的表單');
  if (body.plan) {
    if ((await one(db, 'SELECT owner FROM timetables WHERE share_token = ?', String(body.plan)))?.owner !== me.id)
      fail(400, '只能分享自己的課表');
    kind = 'plan';
    text = String(body.plan);
  }
  if (!text && !att.length && !formId) fail(400, '訊息不能空白');
  const at = now(),
    id = newId('g');
  await run(
    db,
    'INSERT INTO messages(id,thread_id,sender,body,att,form_id,at,kind) VALUES(?,?,?,?,?,?,?,?)',
    id,
    t.id,
    me.id,
    text,
    JSON.stringify(att),
    formId,
    at,
    kind,
  );
  await run(db, 'UPDATE threads SET last_at = ?, moved_to = NULL WHERE id = ?', at, t.id);
  // 個人傳給單位：一週內第一則會收到自動回覆，知道什麼時候有人看
  const o = await one(db, 'SELECT role FROM accounts WHERE id = ?', other);
  if (
    !SOURCE_ROLES.includes(me.role) &&
    ['unit', 'club', 'coop'].includes(o?.role) &&
    !(await one(
      db,
      'SELECT 1 FROM messages WHERE thread_id = ? AND sender = ? AND at > ?',
      t.id,
      other,
      new Date(Date.now() - 7 * 864e5).toISOString(),
    ))
  ) {
    const u = await unitInfo(db, other);
    await run(
      db,
      "INSERT INTO messages(id,thread_id,sender,body,at,kind) VALUES(?,?,?,?,?,'auto')",
      newId('g'),
      t.id,
      other,
      u?.h
        ? `自動回覆：訊息收到了。服務時間是${u.h}，承辦人會依序回覆。${u.ext ? `急事請打 02-2822-7101 轉 ${u.ext}，或到${u.at}。` : ''}`
        : '自動回覆：訊息收到了，有人在的時候會回覆你。',
      now(),
    );
  }
  await run(db, READ, t.id, me.id, now());
  return { id };
}
// 把對話轉給其他單位：複製到新單位和對方的對話裡，兩邊都看得到是誰接手；給承辦人的說明只有單位看得到
export async function forwardThread({ env, me, params, body }) {
  const db = env.DB,
    t = await threadOf(env, me, params.id),
    who = t.a === me.id ? t.b : t.a,
    to = str(body.to, '單位', { max: 64, min: 1 }),
    note = str(body.note, '說明', { max: 500 });
  if (me.role !== 'unit') fail(403, '只有業務單位可以轉');
  const u = await one(db, "SELECT id, name FROM accounts WHERE id = ? AND role = 'unit' AND active = 1", to);
  if (!u || u.id === me.id) fail(400, '先選要轉給哪個單位');
  const n = await threadWith(db, who, to, t.post_id),
    at = now(),
    text = `${me.name}把這段對話轉給${u.name}`,
    sys = "INSERT INTO messages(id,thread_id,sender,body,at,kind,note) VALUES(?,?,?,?,?,'sys',?)";
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO messages(id,thread_id,sender,body,att,form_id,at,kind,note) SELECT substr(id, 1, 40) || '.' || ?1, ?2, sender, body, att, form_id, at, kind, note FROM messages WHERE thread_id = ?3 AND kind != 'auto'",
      )
      .bind(to, n.id, t.id),
    db.prepare(sys).bind(newId('g'), t.id, me.id, text, at, note),
    db.prepare(sys).bind(newId('g'), n.id, me.id, text, at, note),
    db.prepare('UPDATE threads SET moved_to = ?, last_at = ? WHERE id = ?').bind(to, at, t.id),
    db.prepare('UPDATE threads SET moved_to = NULL, last_at = ? WHERE id = ?').bind(at, n.id),
    db.prepare(READ).bind(t.id, me.id, at),
  ]);
  return { ok: true, name: u.name };
}

// ---------- 單位自己維護的資料 ----------
export async function editUnit({ env, me, body: b }) {
  needLogin(me);
  if (!['unit', 'club', 'coop'].includes(me.role)) fail(403, '這不是單位的帳號');
  const o = parse((await one(env.DB, 'SELECT data FROM units WHERE id = ?', me.id))?.data, {});
  if (b.ext !== undefined) o.ext = str(b.ext, '分機', { max: 20 });
  if (b.at !== undefined) o.at = str(b.at, '地點', { max: 60 });
  if (b.h !== undefined) o.h = str(b.h, '服務時間', { max: 80 });
  if (b.tpl !== undefined) o.tpl = list(b.tpl, '常用回覆', 12).map(x => str(x, '常用回覆', { max: 500, min: 1 }));
  if (b.sv !== undefined) {
    o.sv = list(b.sv, '服務', 40).map(s => ({
      t: str(s.t, '事情', { max: 60, min: 1 }),
      who: [...'生職外'].filter(x => String(s.who || '').includes(x)).join('') || '生',
      how: str(s.how, '怎麼辦', { max: 1000, min: 1 }),
      need: str(s.need, '要準備什麼', { max: 300 }),
      kw: str(s.kw, '搜尋用詞', { max: 200 }),
      u: me.id,
    }));
    if (new Set(o.sv.map(s => s.t)).size !== o.sv.length) fail(400, '有兩項服務的名稱一樣');
  }
  await run(
    env.DB,
    'INSERT INTO units(id,data,updated_at,by) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, by = excluded.by',
    me.id,
    JSON.stringify(o),
    now(),
    me.real?.id || me.id,
  );
  return { ok: true };
}
// 換成可以代表的單位，或換回自己；id 空白就是換回來
export async function actAs({ env, me, body, req }) {
  needLogin(me);
  const real = me.real || me,
    id = body.id || null;
  if (id && id !== real.id && !real.acts.includes(id)) fail(403, '這個帳號不能代表那個單位');
  const as = id && id !== real.id ? id : null;
  if (as && !(await account(env.DB, as))) fail(400, '那個帳號已經停用或過期');
  await run(env.DB, 'UPDATE sessions SET as_id = ? WHERE token_hash = ?', as, await sha256(readCookie(req, COOKIE) || ''));
  if (as) await audit(env.DB, real.id, '代表單位', as);
  const r = await account(env.DB, real.id),
    a = as && (await account(env.DB, as));
  return json(await bootstrap({ env, me: a ? { ...a, real: { id: r.id, name: r.name, acts: r.acts } } : r }));
}
