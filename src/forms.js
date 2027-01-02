// 表單的 API：建立、填寫、收件。跳題、統計、篩選與畫面都在前端算；這裡只檢查權限、名額與資料格式。
import {
  fail,
  now,
  newId,
  parse,
  str,
  list,
  audience,
  scope,
  can,
  need,
  needLogin,
  sees,
  all,
  one,
  run,
  tellAll,
  unitInfo,
  local,
} from './lib.js';

export const QKINDS = [
  'short',
  'para',
  'radio',
  'check',
  'select',
  'scale',
  'date',
  'time',
  'slot',
  'course',
  'place',
  'file',
  'agree',
  'sec',
];
const CHOICE = ['radio', 'check', 'select', 'slot'],
  IDN = ['name', 'sid', 'dept', 'tel'];
const CANCEL = '已取消',
  STATUS = ['draft', 'open', 'closed', 'gone'];
const id0 = v => {
  if (typeof v !== 'string' || !/^[\w-]{1,30}$/.test(v)) fail(400, '代號格式不對');
  return v;
};
const dt = (v, name) => {
  if (!v) return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) || isNaN(Date.parse(v))) fail(400, `${name}的格式不對`);
  return v;
};
const words = (v, name, n, max) => list(v, name, n).map(x => str(x, name, { max, min: 1 }));

// 題目排成一列，k 是 sec 的那一項代表從這裡開始新的一頁
function question(q) {
  if (!q || !QKINDS.includes(q.k)) fail(400, '題型不對');
  const o = { id: id0(q.id), k: q.k, t: str(q.t, '題目', { max: 200 }), help: str(q.help, '補充說明', { max: 500 }) };
  if (q.k === 'sec') {
    if (q.nx) o.nx = id0(q.nx);
    return o;
  }
  if (q.req) o.req = 1;
  if (CHOICE.includes(q.k)) {
    o.opts = words(q.opts, '選項', 100, 130);
    if (!o.opts.length) fail(400, `「${o.t}」至少要有一個選項`);
    if (new Set(o.opts.map(x => (q.k === 'slot' ? x.split('|')[0] : x))).size !== o.opts.length) fail(400, `「${o.t}」有重複的選項`);
    if (q.go && typeof q.go === 'object')
      o.go = Object.fromEntries(
        Object.entries(q.go)
          .filter(([k]) => o.opts.includes(k))
          .map(([k, v]) => [k, id0(v)]),
      );
  }
  if (q.k === 'scale') {
    o.lo = str(q.lo, '量表說明', { max: 30 });
    o.hi = str(q.hi, '量表說明', { max: 30 });
  }
  if (q.k === 'slot' && /^\d{4}-\d{2}-\d{2}$/.test(q.date || '')) o.date = q.date;
  return o;
}
function specInput(b, old = {}) {
  const has = k => b[k] !== undefined,
    s = { ...old };
  if (has('desc')) s.desc = str(b.desc, '說明', { max: 3000 });
  if (has('ok')) s.ok = str(b.ok, '送出後的說明', { max: 1000 });
  if (has('notice')) s.notice = str(b.notice, '個資說明', { max: 1000 });
  if (has('art')) s.art = /^[a-z0-9]{1,12}$/.test(b.art) ? b.art : 'board';
  if (has('flow')) {
    s.flow = [...new Set(words(b.flow, '處理流程', 12, 20))];
    if (!s.flow.length) fail(400, '至少要有一個狀態');
  }
  if (has('idn')) s.idn = IDN.filter(k => list(b.idn, '個人資料', 4).includes(k));
  if (has('quota')) {
    const n = Number(b.quota);
    if (!Number.isInteger(n) || n < 0 || n > 99999) fail(400, '名額格式不對');
    s.quota = n;
  }
  if (has('wait')) s.wait = !!b.wait;
  if (has('anon')) s.anon = !!b.anon;
  if (has('sv')) s.sv = str(b.sv, '服務', { max: 60 });
  if (has('cols')) s.cols = list(b.cols, '欄位', 30).map(c => ({ id: id0(c.id), t: str(c.t, '欄位名稱', { max: 40, min: 1 }) }));
  if (has('q')) {
    s.q = list(b.q, '題目', 200).map(question);
    if (new Set(s.q.map(q => q.id)).size !== s.q.length) fail(400, '題目代號重複');
  }
  return s;
}
const BLANK = {
  desc: '',
  art: 'board',
  ok: '收到了，有結果會通知你。',
  notice: '',
  flow: ['待處理', '處理中', '已完成'],
  idn: ['name', 'sid', 'dept'],
  quota: 0,
  wait: false,
  anon: false,
  sv: '',
  cols: [],
  q: [],
};
const out = (f, x = {}) => ({
  id: f.id,
  by: f.owner,
  title: f.title,
  status: f.status,
  aud: parse(f.aud, null),
  open: f.open_from || '',
  close: f.open_to || '',
  once: !!f.limit_one,
  ...BLANK,
  ...parse(f.spec, {}),
  ...x,
});
const isOpen = f => f.status === 'open' && (!f.open_from || f.open_from <= local()) && (!f.open_to || f.open_to >= local());

// 沒有另外建立表單的服務，和訪客問單位的問題，用同一份範本收件。真的有人送出時才存進資料庫
async function template(env, id) {
  const base = (u, title, sp, aud, once = 0) => ({
    id,
    owner: u,
    title,
    status: 'open',
    aud: aud && JSON.stringify(aud),
    open_from: null,
    open_to: null,
    limit_one: once,
    spec: JSON.stringify({ ...BLANK, lazy: 1, ...sp }),
  });
  const unit = async k => {
    const a = await one(env.DB, "SELECT id, name FROM accounts WHERE id = ? AND role = 'unit' AND active = 1", k);
    return a && { ...(await unitInfo(env.DB, k)), name: a.name };
  };
  let m = id.match(/^ask-([\w.-]+)$/);
  if (m) {
    const u = await unit(m[1]);
    if (!u) return null;
    return base(
      m[1],
      `詢問${u.name}`,
      {
        art: 'mail',
        desc: `不用登入。也可以打 02-2822-7101${u.ext ? ` 轉 ${u.ext}` : ''}。`,
        idn: ['name', 'tel'],
        flow: ['待回覆', '已回覆'],
        ok: '問題收到了，會用你留的聯絡方式回覆。',
        notice: '聯絡資料只用來回覆這次的問題。',
        q: [
          { id: 'a1', k: 'para', t: '想問的事', req: 1 },
          { id: 'a2', k: 'select', t: '方便聯絡的時間', opts: ['平日上午', '平日下午', '平日晚上', '都可以'] },
        ],
      },
      null,
    );
  }
  m = id.match(/^sv-([\w.-]+?)-(.+)$/);
  if (m) {
    const u = await unit(m[1]),
      s = u?.sv?.find(x => x.t === m[2]);
    if (!s) return null;
    const need = (s.need || '')
        .split(/[、，]/)
        .map(x => x.trim())
        .filter(x => x && !/^(無|不用準備)$/.test(x)),
      g = [...'生職外'].filter(x => (s.who || '生').includes(x));
    return base(
      m[1],
      s.t + '申請',
      {
        desc: s.how,
        sv: s.t,
        art: 'folder',
        ...(g.includes('外') ? { idn: ['name', 'tel'] } : {}),
        q: [
          { id: 's1', k: 'para', t: '想辦的事', req: 1, help: '寫清楚就能一次辦好' },
          ...(need.length
            ? [
                { id: 's2', k: 'check', t: '已經準備好的文件', opts: [...new Set(need)] },
                { id: 's3', k: 'file', t: '上傳文件', help: '沒有電子檔可以之後帶到窗口' },
              ]
            : []),
          { id: 's4', k: 'select', t: '希望怎麼聯絡', opts: ['訊息', '電話', '到窗口再說'] },
        ],
      },
      { g },
    );
  }
  return null;
}
const load = async (env, id) => (await one(env.DB, "SELECT * FROM forms WHERE id = ? AND status != 'gone'", id)) || template(env, id);
// 誰能處理收到的回覆：建立的人，或有「看回覆」授權的人
async function canRes(env, me, f) {
  if (!me) return false;
  if (f.owner === me.id) return true;
  const s = scope(me, 'res');
  if (s === 'all') return true;
  return (
    s === 'unit' &&
    !!me.unit &&
    (f.owner === me.unit || (await one(env.DB, 'SELECT unit FROM accounts WHERE id = ?', f.owner))?.unit === me.unit)
  );
}
const extOk = (me, aud) => {
  if ((!aud || aud.g.includes('外')) && !can(me, 'ext')) fail(403, '這個帳號還不能開放給校外人士，請先申請授權');
};
const ready = s => {
  const q = s.q.filter(x => x.k !== 'sec');
  if (!q.length) fail(400, '先加一題');
  if (q.some(x => !x.t)) fail(400, '有題目還沒寫名稱');
};

// ---------- 讀取 ----------
const mineOut = r => ({
  id: r.id,
  no: r.no,
  at: r.at,
  ed: r.updated_at,
  st: r.st,
  reply: r.reply,
  a: parse(r.data, {}),
  ...parse(r.who, {}),
});
// 名額只數有上限的選項被選了幾次。別人寫的內容不會出現在這裡
async function usage(db, f, s) {
  const used = {},
    sl = s.q.filter(q => q.k === 'slot'),
    n = (await one(db, 'SELECT COUNT(*) n FROM responses WHERE form_id = ? AND gone = 0 AND st != ?', f.id, CANCEL)).n;
  for (const q of sl) {
    const known = new Set(q.opts.map(o => o.split('|')[0]));
    used[q.id] = Object.fromEntries(
      (
        await all(
          db,
          `SELECT json_extract(data, '$."${q.id}"') v, COUNT(*) n FROM responses WHERE form_id = ? AND gone = 0 AND st != ? GROUP BY v`,
          f.id,
          CANCEL,
        )
      )
        .filter(r => known.has(r.v))
        .map(r => [r.v, r.n]),
    );
  }
  return { n, used };
}
export async function listForms({ env, me }) {
  const db = env.DB,
    mid = me?.id || '';
  const rows = await all(db, "SELECT * FROM forms WHERE status != 'gone' ORDER BY updated_at DESC");
  const cnt = {};
  for (const r of await all(db, 'SELECT form_id, st, COUNT(*) n FROM responses WHERE gone = 0 GROUP BY form_id, st'))
    (cnt[r.form_id] ||= {})[r.st] = r.n;
  const alive = f => Object.entries(cnt[f.id] || {}).reduce((n, [k, v]) => n + (k === CANCEL ? 0 : v), 0);
  const by = Object.fromEntries(rows.map(f => [f.id, f]));
  return {
    mine: rows.filter(f => f.owner === mid).map(f => out(f, { n: alive(f), sts: cnt[f.id] || {} })),
    filled: mid
      ? (await all(db, 'SELECT * FROM responses WHERE account_id = ? AND gone = 0 ORDER BY at DESC', mid))
          .filter(r => by[r.form_id])
          .map(r => ({ form: out(by[r.form_id]), r: mineOut(r) }))
      : [],
    open: rows
      .filter(f => f.owner !== mid && isOpen(f) && !parse(f.spec, {}).lazy && sees(me, parse(f.aud, null), f.owner))
      .map(f => out(f, { n: alive(f) })),
    canCreate: can(me, 'form'),
  };
}
export async function getForm({ env, me, params }) {
  const f = await load(env, params.id);
  if (!f) fail(404, '找不到這份表單');
  const mine = f.owner === me?.id,
    res = await canRes(env, me, f);
  if (f.status === 'draft' && !mine) fail(404, '找不到這份表單');
  if (!mine && !res && !sees(me, parse(f.aud, null), f.owner)) return { id: f.id, blocked: true, aud: parse(f.aud, null) };
  const x = { mine, canRes: res, ...(await usage(env.DB, f, { ...BLANK, ...parse(f.spec, {}) })), my: [], done: false };
  if (me && !mine) {
    x.my = (
      await all(env.DB, 'SELECT * FROM responses WHERE form_id = ? AND account_id = ? AND gone = 0 ORDER BY at DESC', f.id, me.id)
    ).map(mineOut);
    x.done = !!(await one(env.DB, 'SELECT 1 FROM form_done WHERE form_id = ? AND account_id = ?', f.id, me.id));
  }
  return out(f, x);
}

// ---------- 建立與修改 ----------
export async function createForm({ env, me, body }) {
  need(me, 'form');
  const spec = specInput(body, BLANK),
    aud = audience(body.aud),
    id = newId('f'),
    st = body.status === 'open' ? 'open' : 'draft';
  delete spec.lazy;
  extOk(me, aud);
  if (st === 'open') ready(spec);
  await run(
    env.DB,
    'INSERT INTO forms(id,owner,title,spec,aud,open_from,open_to,status,limit_one,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    id,
    me.id,
    str(body.title, '表單名稱', { max: 80, min: 1 }),
    JSON.stringify(spec),
    aud && JSON.stringify(aud),
    dt(body.open, '開放時間'),
    dt(body.close, '截止時間'),
    st,
    body.once === false ? 0 : 1,
    now(),
    now(),
  );
  return getForm({ env, me, params: { id } });
}
export async function updateForm({ env, me, params, body: b }) {
  needLogin(me);
  const f = await one(env.DB, 'SELECT * FROM forms WHERE id = ?', params.id);
  if (!f || f.owner !== me.id) fail(404, '找不到這份表單');
  const spec = specInput(b, { ...BLANK, ...parse(f.spec, {}) }),
    aud = b.aud !== undefined ? audience(b.aud) : parse(f.aud, null),
    st = STATUS.includes(b.status) ? b.status : f.status;
  if (b.aud !== undefined) extOk(me, aud);
  if (st === 'open' && f.status !== 'open' && f.status !== 'gone') {
    extOk(me, aud);
    ready(spec);
  }
  const S = [
    env.DB.prepare('UPDATE forms SET title=?,spec=?,aud=?,open_from=?,open_to=?,status=?,limit_one=?,updated_at=? WHERE id=?').bind(
      b.title !== undefined ? str(b.title, '表單名稱', { max: 80, min: 1 }) : f.title,
      JSON.stringify(spec),
      aud && JSON.stringify(aud),
      b.open !== undefined ? dt(b.open, '開放時間') : f.open_from,
      b.close !== undefined ? dt(b.close, '截止時間') : f.open_to,
      st,
      b.once !== undefined ? (b.once ? 1 : 0) : f.limit_one,
      now(),
      f.id,
    ),
  ];
  // 選項改名：收到的回覆和已經放進行程的場次一起改，並通知受影響的人
  for (const r of list(b.renames, '改名', 100)) {
    const q = spec.q.find(x => x.id === r.q);
    if (!q || typeof r.from !== 'string' || typeof r.to !== 'string') continue;
    const day = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.at || '') ? r.at : null,
      who = [];
    for (const x of await all(env.DB, 'SELECT id, account_id, data, st FROM responses WHERE form_id = ? AND gone = 0', f.id)) {
      const d = parse(x.data, {}),
        v = d[q.id];
      if (Array.isArray(v) ? !v.includes(r.from) : v !== r.from) continue;
      d[q.id] = Array.isArray(v) ? v.map(y => (y === r.from ? r.to : y)) : r.to;
      S.push(env.DB.prepare('UPDATE responses SET data = ? WHERE id = ?').bind(JSON.stringify(d), x.id));
      if (q.k === 'slot' && x.st !== CANCEL) {
        if (day)
          S.push(env.DB.prepare('UPDATE events SET date = ?, start = ? WHERE id = ?').bind(day.slice(0, 10), day.slice(11), 'r' + x.id));
        if (x.account_id) who.push(x.account_id);
      }
    }
    await tellAll(env.DB, me.id, who, `「${f.title}」的時間從 **${r.from}** 改成 **${r.to}**。`);
  }
  await env.DB.batch(S);
  return { ok: true };
}
// 刪掉的表單與回覆先收起來，七天後由每天的排程清掉（見 worker.js），這段時間可以復原
export async function deleteForm({ env, me, params }) {
  needLogin(me);
  const f = await one(env.DB, 'SELECT * FROM forms WHERE id = ?', params.id);
  if (!f || f.owner !== me.id) fail(404, '找不到這份表單');
  await run(env.DB, "UPDATE forms SET status = 'gone', updated_at = ? WHERE id = ?", now(), f.id);
  return { ok: true };
}

// ---------- 填寫 ----------
// 依跳題設定算出會經過哪些頁，只留那幾頁的答案
export function visited(qs, a) {
  const secs = [{ q: [] }];
  for (const q of qs) q.k === 'sec' ? secs.push({ ...q, q: [] }) : secs[secs.length - 1].q.push(q);
  if (!secs[0].q.length && secs.length > 1) secs.shift();
  const seen = [];
  let i = 0;
  while (i < secs.length) {
    const s = secs[i];
    seen.push(...s.q);
    let n = null;
    for (const q of s.q) {
      const g = q.go?.[a[q.id]];
      if (g === 'end') return seen;
      if (g) {
        const j = secs.findIndex(x => x.id === g);
        if (j > i) {
          n = j;
          break;
        }
      }
    }
    if (n === null) {
      if (s.nx === 'end') return seen;
      const j = s.nx ? secs.findIndex(x => x.id === s.nx) : -1;
      n = j > i ? j : i + 1;
    }
    i = n;
  }
  return seen;
}
async function answers(env, me, f, s, a, old = {}) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) fail(400, '回覆格式不對');
  const o = {};
  for (const q of visited(s.q, a)) {
    let v = a[q.id];
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) {
      if (q.req) fail(400, `「${q.t}」必填`);
      continue;
    }
    if (q.k === 'check') {
      v = [...new Set(list(v, q.t, 100))];
      if (v.some(x => !q.opts.includes(x))) fail(400, `「${q.t}」的選項不對`);
    } else if (q.k === 'file') {
      const had = old[q.id];
      if (typeof v === 'object' && v.id && had?.id === v.id) v = had;
      else if (typeof v === 'string') {
        if (v !== had) fail(400, `「${q.t}」要重新選檔案`);
      } else {
        const m = await one(
          env.DB,
          'SELECT id, name, size, type FROM media WHERE id = ? AND owner = ?',
          String(v.id || ''),
          me ? me.id : 'form:' + f.id,
        );
        if (!m) fail(400, `「${q.t}」的檔案沒有上傳成功，請再選一次`);
        v = { ...m };
      }
    } else {
      v = str(v, q.t, { max: q.k === 'para' ? 5000 : 300 });
      if (['radio', 'select'].includes(q.k) && !q.opts.includes(v)) fail(400, `「${q.t}」的選項不對`);
      if (q.k === 'slot' && !q.opts.some(x => x.split('|')[0] === v)) fail(400, `「${q.t}」的場次不對`);
      if (q.k === 'scale' && !/^[1-5]$/.test(v)) fail(400, `「${q.t}」超出範圍`);
      if (q.k === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(400, `「${q.t}」的日期不對`);
      if (q.k === 'time' && !/^\d{2}:\d{2}$/.test(v)) fail(400, `「${q.t}」的時間不對`);
      if (q.k === 'agree') v = '同意';
    }
    o[q.id] = v;
  }
  return o;
}
// 登入的人，姓名、學號、系所一律用帳號裡的，不收填寫的內容
function identity(me, s, b) {
  if (s.anon) return {};
  const m = Object.fromEntries(parse(me?.meta, [])),
    w = me
      ? { name: me.name, sid: m['學號'] || me.id, dept: m['系所'] || m['隸屬'] || '', tel: '' }
      : { name: '', sid: '', dept: '', tel: '' };
  for (const k of s.idn)
    if (!me || k === 'tel')
      w[k] = str(b.who?.[k], { name: '姓名', sid: '學號', dept: '系所', tel: '聯絡方式' }[k], {
        max: 80,
        min: k === 'name' || k === 'tel' ? 1 : 0,
      });
  return Object.fromEntries(Object.entries(w).filter(([k]) => s.idn.includes(k) || (me && k === 'name')));
}
async function slotEvent(db, me, f, rid, b) {
  if (!me) return;
  await run(db, 'DELETE FROM events WHERE id = ? AND owner = ?', 'r' + rid, me.id);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.ev || ''))
    await run(
      db,
      'INSERT INTO events(id,owner,title,date,start,note) VALUES(?,?,?,?,?,?)',
      'r' + rid,
      me.id,
      f.title,
      b.ev.slice(0, 10),
      b.ev.slice(11),
      '從表單加入',
    );
}
const slotRule = (f, s, a, not) => {
  const w = [],
    p = [];
  for (const q of s.q)
    if (q.k === 'slot' && a[q.id]) {
      const cap = Number(q.opts.find(x => x.split('|')[0] === a[q.id]).split('|')[1]) || 0;
      if (!cap) continue;
      w.push(
        `(SELECT COUNT(*) FROM responses WHERE form_id = ? AND id != ? AND gone = 0 AND st != '${CANCEL}' AND json_extract(data, '$."${q.id}"') = ?) < ?`,
      );
      p.push(f.id, not, a[q.id], cap);
    }
  return [w, p];
};
export async function respond({ env, me, params, body }) {
  const db = env.DB,
    f = await load(env, params.id);
  if (!f || f.status === 'draft') fail(404, '找不到這份表單');
  const s = { ...BLANK, ...parse(f.spec, {}) };
  if (!sees(me, parse(f.aud, null), f.owner)) fail(me ? 403 : 401, me ? '這份表單不是給這個身分填的' : '請先登入');
  if (f.owner === me?.id) fail(400, '不能填自己建立的表單');
  if (!isOpen(f)) fail(400, '這份表單目前沒有開放填寫');
  if (
    f.limit_one &&
    me &&
    (await one(
      db,
      'SELECT 1 FROM form_done WHERE form_id = ?1 AND account_id = ?2 UNION SELECT 1 FROM responses WHERE form_id = ?1 AND account_id = ?2 AND gone = 0 AND st != ?3',
      f.id,
      me.id,
      CANCEL,
    ))
  )
    fail(409, '你已經填過了');
  const a = await answers(env, me, f, s, body.a),
    who = identity(me, s, body),
    id = newId('r'),
    t = now();
  if (s.lazy)
    await run(
      db,
      'INSERT OR IGNORE INTO forms(id,owner,title,spec,aud,status,limit_one,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
      f.id,
      f.owner,
      f.title,
      typeof f.spec === 'string' ? f.spec : JSON.stringify(s),
      f.aud,
      'open',
      f.limit_one,
      t,
      t,
    );
  // 名額在寫入的同一句話裡檢查，兩個人同時送出也不會超收
  const [w, p] = slotRule(f, s, a, id),
    full = `(SELECT COUNT(*) FROM responses WHERE form_id = ? AND gone = 0 AND st != '${CANCEL}') < ?`;
  const put = async (st, cap) =>
    (
      await run(
        db,
        `INSERT INTO responses(id,form_id,account_id,data,at,updated_at,st,who,no) SELECT ?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(no),0)+1 FROM responses WHERE form_id = ?)${w.length || cap ? ' WHERE ' : ''}${[...w, ...(cap ? [full] : [])].join(' AND ')}`,
        id,
        f.id,
        s.anon ? '' : me?.id || '',
        JSON.stringify(a),
        t,
        t,
        st,
        JSON.stringify(who),
        f.id,
        ...p,
        ...(cap ? [f.id, s.quota] : []),
      )
    ).meta.changes;
  let ok = await put(s.flow[0], !!s.quota);
  if (!ok && s.quota && s.wait) ok = await put(s.flow.find(x => ['候補', '備取'].includes(x)) || '候補', false);
  if (!ok) fail(409, w.length ? '這個場次剛剛額滿了，請換一個' : '名額已滿');
  if (s.anon && f.limit_one && me) await run(db, 'INSERT OR IGNORE INTO form_done(form_id, account_id) VALUES(?,?)', f.id, me.id);
  if (!s.anon) await slotEvent(db, me, f, id, body);
  return { r: s.anon ? null : mineOut(await one(db, 'SELECT * FROM responses WHERE id = ?', id)) };
}
// 填的人修改、取消或恢復自己的那一份
export async function editResponse({ env, me, params, body }) {
  needLogin(me);
  const db = env.DB;
  const r = await one(
      db,
      'SELECT * FROM responses WHERE id = ? AND form_id = ? AND account_id = ? AND gone = 0',
      params.rid,
      params.id,
      me.id,
    ),
    f = r && (await load(env, params.id));
  if (!f) fail(404, '找不到這份回覆');
  if (!isOpen(f)) fail(400, '已經截止，要修改請傳訊息給單位');
  const s = { ...BLANK, ...parse(f.spec, {}) };
  if (body.cancel) {
    await run(db, 'UPDATE responses SET was = st, st = ?, updated_at = ? WHERE id = ? AND st != ?', CANCEL, now(), r.id, CANCEL);
    await run(db, 'DELETE FROM events WHERE id = ? AND owner = ?', 'r' + r.id, me.id);
  } else {
    const back = body.restore && r.st === CANCEL && r.was;
    if (r.st === CANCEL && !back) fail(400, '這份已經取消了');
    const a = back ? parse(r.data, {}) : await answers(env, me, f, s, body.a, parse(r.data, {})),
      [w, p] = slotRule(f, s, a, r.id);
    if (back && s.quota) {
      w.push(`(SELECT COUNT(*) FROM responses WHERE form_id = ? AND gone = 0 AND st != '${CANCEL}') < ?`);
      p.push(f.id, s.quota);
    }
    const n = await run(
      db,
      `UPDATE responses SET data = ?, who = ?, st = ?, updated_at = ? WHERE id = ?${w.map(x => ' AND ' + x).join('')}`,
      JSON.stringify(a),
      JSON.stringify(back ? parse(r.who, {}) : identity(me, s, body)),
      back ? r.was : r.st,
      now(),
      r.id,
      ...p,
    );
    if (!n.meta.changes) fail(409, '名額已經滿了，請換一個');
    await slotEvent(db, me, f, r.id, body);
  }
  return { r: mineOut(await one(db, 'SELECT * FROM responses WHERE id = ?', r.id)) };
}

// ---------- 收件：單位看回覆、改格子、通知 ----------
async function resForm(env, me, id) {
  needLogin(me);
  const f = await one(env.DB, "SELECT * FROM forms WHERE id = ? AND status != 'gone'", id);
  if (!f) fail(404, '找不到這份表單');
  if (!(await canRes(env, me, f))) fail(403, '只有建立表單的人能看回覆');
  return f;
}
export async function listResponses({ env, me, params }) {
  const f = await resForm(env, me, params.id),
    W = { name: '', sid: '', dept: '', tel: '' };
  return {
    res: (await all(env.DB, 'SELECT * FROM responses WHERE form_id = ? AND gone = 0 ORDER BY no, at', f.id)).map(r => ({
      ...W,
      ...parse(r.who, {}),
      id: r.id,
      no: r.no,
      at: r.at,
      who: r.account_id,
      a: parse(r.data, {}),
      st: r.st,
      own: r.own,
      note: r.note,
      reply: r.reply,
      x: parse(r.x, {}),
    })),
  };
}
// 試算表的修改一次送一批：put 是新增或改過的列，del 是刪掉的列，tell 是要傳給填表人的訊息
export async function putResponses({ env, me, params, body }) {
  const f = await resForm(env, me, params.id),
    db = env.DB,
    S = [],
    t = now(),
    s = { ...BLANK, ...parse(f.spec, {}) },
    qs = new Set(s.q.map(q => q.id));
  const val = v =>
    Array.isArray(v)
      ? v.slice(0, 100).map(x => str(String(x), '內容', { max: 200 }))
      : v && typeof v === 'object'
        ? v
        : str(String(v ?? ''), '內容', { max: 5000 });
  const put = list(body.put, '回覆', 200),
    was = new Map(
      (
        await all(
          db,
          'SELECT id, form_id, data FROM responses WHERE id IN (SELECT value FROM json_each(?))',
          JSON.stringify(put.map(r => id0(r.id))),
        )
      ).map(r => [r.id, r]),
    );
  for (const r of put) {
    const id = r.id,
      old = was.get(id);
    if (old && old.form_id !== f.id) fail(400, '回覆和表單對不起來');
    const had = parse(old?.data, {}),
      a = {};
    for (const [k, v] of Object.entries(r.a || {}))
      if (qs.has(k) || k in had) {
        const x = val(v);
        if (typeof x === 'object' && !Array.isArray(x)) {
          if (had[k]?.id === x.id) a[k] = had[k];
        } else if (x !== '' && !(Array.isArray(x) && !x.length)) a[k] = x;
      }
    const who = JSON.stringify(s.anon ? {} : Object.fromEntries(IDN.map(k => [k, str(r[k], '個人資料', { max: 80 })]))),
      x = JSON.stringify(
        Object.fromEntries(
          Object.entries(r.x || {})
            .slice(0, 30)
            .map(([k, v]) => [id0(k), str(String(v ?? ''), '內容', { max: 500 })]),
        ),
      );
    const v = [
      JSON.stringify(a),
      who,
      str(r.st, '狀態', { max: 20 }),
      str(r.own, '承辦人', { max: 60 }),
      str(r.note, '內部備註', { max: 1000 }),
      str(r.reply, '回覆', { max: 2000 }),
      x,
      t,
    ];
    S.push(
      old
        ? db.prepare('UPDATE responses SET data=?,who=?,st=?,own=?,note=?,reply=?,x=?,updated_at=?,gone=0 WHERE id=?').bind(...v, id)
        : db
            .prepare(
              "INSERT INTO responses(data,who,st,own,note,reply,x,updated_at,id,form_id,account_id,at,no) VALUES(?,?,?,?,?,?,?,?,?,?,'',?,(SELECT COALESCE(MAX(no),0)+1 FROM responses WHERE form_id = ?))",
            )
            .bind(...v, id, f.id, t, f.id),
    );
  }
  const del = list(body.del, '回覆', 2000).map(id0);
  if (del.length)
    S.push(
      db
        .prepare('UPDATE responses SET gone = 1, updated_at = ? WHERE form_id = ? AND id IN (SELECT value FROM json_each(?))')
        .bind(t, f.id, JSON.stringify(del)),
    );
  if (S.length) await db.batch(S);
  let sent = 0;
  if (body.tell) {
    const text = str(body.tell.text, '通知內容', { max: 2000, min: 1 }),
      ids = list(body.tell.ids, '對象', 2000).map(id0);
    if (!ids.length) fail(400, '沒有選到人');
    const who = await all(
      db,
      `SELECT DISTINCT account_id FROM responses WHERE form_id = ? AND account_id != '' AND id IN (SELECT value FROM json_each(?))`,
      f.id,
      JSON.stringify(ids),
    );
    sent = await tellAll(
      db,
      f.owner,
      who.map(w => w.account_id),
      text,
    );
    await run(
      db,
      `UPDATE responses SET reply = ? WHERE form_id = ? AND id IN (SELECT value FROM json_each(?))`,
      text,
      f.id,
      JSON.stringify(ids),
    );
  }
  return { ok: true, sent };
}
// 訪客填有檔案題的表單時，可以替那份表單上傳檔案
export async function visitorUpload(env, id) {
  const f = await load(env, String(id || '')),
    s = f && parse(f.spec, {});
  if (!f || !isOpen(f) || !sees(null, parse(f.aud, null), f.owner) || !s.q?.some(q => q.k === 'file')) fail(401, '請先登入');
  return 'form:' + f.id;
}

// ---------- 改版：把舊格式的表單改成新的 ----------
export function fromOld(o) {
  const q = [],
    secs = o.secs || [],
    sid = i => (i === 'end' ? 'end' : 's' + i);
  secs.forEach((s, i) => {
    if (i || s.t || s.next != null)
      q.push({ id: 's' + i, k: 'sec', t: s.t || '', help: '', ...(s.next != null ? { nx: sid(s.next) } : {}) });
    for (const x of s.qs) {
      const n = { id: x.id, k: x.k, t: x.t, help: x.help || '', ...(x.req ? { req: 1 } : {}) };
      if (x.opts) {
        n.opts = x.opts.map(y => (x.k === 'slot' && y.cap ? `${y.t}|${y.cap}` : y.t));
        const go = x.opts.filter(y => y.go != null);
        if (go.length) n.go = Object.fromEntries(go.map(y => [y.t, sid(y.go)]));
      }
      if (x.k === 'scale' && !(x.min === 1 && x.max === 5)) {
        n.k = 'select';
        n.opts = Array.from({ length: x.max - x.min + 1 }, (_, j) => String(x.min + j));
      }
      q.push(n);
    }
  });
  return { ...BLANK, desc: o.desc || '', q };
}
export async function upgradeForms(db) {
  const S = [],
    q = (sql, ...a) => S.push(db.prepare(sql).bind(...a)),
    J = JSON.stringify;
  for (const f of await all(db, 'SELECT id, spec, open_from, open_to FROM forms')) {
    const sp = parse(f.spec, {});
    if (!sp.secs) continue;
    q(
      'UPDATE forms SET spec = ?, open_from = ?, open_to = ? WHERE id = ?',
      J(fromOld(sp)),
      f.open_from && f.open_from.length === 10 ? f.open_from + 'T00:00' : f.open_from,
      f.open_to && f.open_to.length === 10 ? f.open_to + 'T23:59' : f.open_to,
      f.id,
    );
    let no = 0;
    for (const r of await all(
      db,
      'SELECT r.id, r.data, a.name, a.meta, a.id aid FROM responses r LEFT JOIN accounts a ON a.id = r.account_id WHERE form_id = ? ORDER BY at',
      f.id,
    )) {
      const m = Object.fromEntries(parse(r.meta, [])),
        d = Object.fromEntries(Object.entries(parse(r.data, {})).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v]));
      q(
        "UPDATE responses SET data = ?, st = '待處理', no = ?, who = ? WHERE id = ?",
        J(d),
        ++no,
        J({ name: r.name || '', sid: r.aid || '', dept: m['系所'] || '', tel: '' }),
        r.id,
      );
    }
  }
  for (let i = 0; i < S.length; i += 60) await db.batch(S.slice(i, i + 60));
}
