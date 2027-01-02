// 課程資料的修改與版本、通知修課學生、教材與筆記。
// 課程目錄只來自管理者匯入的檔案，每次匯入存成一個版本；檔案的讀取與比對在瀏覽器做。
import {
  fail,
  now,
  newId,
  parse,
  str,
  date,
  list,
  scope,
  need,
  needLogin,
  all,
  one,
  run,
  same,
  audit,
  tellAll,
  ownMedia,
  local,
} from './lib.js';

const cid = v => {
  if (typeof v !== 'string' || !/^[0-9A-Za-z]{6,20}$/.test(v)) fail(400, '課號格式不對');
  return v;
};
const FIELDS = [
  'cls',
  'name',
  'en',
  'dept',
  'grade',
  'type',
  'credits',
  'people',
  'weeks',
  'hours',
  'teacher',
  'mt',
  'note',
  'abs',
  'room',
];

// 版本資料可能有 1 MB，原樣接進回應，不在 Worker 裡拆開再組回去。
// 先只查版本編號與修改時間：瀏覽器手上的還是同一版，就不讀內容、只回 304
export async function courseEdits({ env, req }) {
  const h = await one(
    env.DB,
    'SELECT (SELECT MAX(n) FROM course_versions) n, (SELECT at FROM course_versions ORDER BY n DESC LIMIT 1) at, COUNT(*) c, MAX(at) e FROM course_edits',
  );
  const tag = `"${[h.n, h.at, h.c, h.e].map(v => v ?? '').join('_')}"`,
    headers = { etag: 'W/' + tag, 'cache-control': 'private, no-cache' };
  if (same(req, tag)) return new Response(null, { status: 304, headers });
  const v = await one(env.DB, 'SELECT data, at FROM course_versions ORDER BY n DESC LIMIT 1'),
    edits = {};
  let at = v?.at || '';
  for (const e of await all(env.DB, 'SELECT id, data, at FROM course_edits')) {
    edits[e.id] = parse(e.data, {});
    if (e.at > at) at = e.at;
  }
  // d 是匯入的版本（add 新增的班、del 下架的課號、set 改過的欄位），edits 是單獨修改的課
  return new Response(`{"d":${v?.data || '{}'},"edits":${JSON.stringify(edits)},"at":${JSON.stringify(at)}}`, {
    headers: { ...headers, 'content-type': 'application/json; charset=utf-8' },
  });
}
export async function courseVersions({ env, me }) {
  need(me, 'course');
  return {
    versions: await all(
      env.DB,
      'SELECT v.n, v.at, v.title, COALESCE(a.name, v.by) by FROM course_versions v LEFT JOIN accounts a ON a.id = v.by ORDER BY n DESC LIMIT 50',
    ),
    edited: (await all(env.DB, 'SELECT id FROM course_edits')).map(r => r.id),
    logs: await all(
      env.DB,
      "SELECT l.at, COALESCE(a.name, l.actor) actor, l.action, l.detail FROM audit l LEFT JOIN accounts a ON a.id = l.actor WHERE action IN ('匯入行事曆', '修改學期設定', '匯入課程', '修改課程', '回復版本', '取消版本') ORDER BY l.id DESC LIMIT 200",
    ),
  };
}
// 匯入後的結果存成一個版本：add 是全部的課（每門 16 欄）
export async function addVersion({ env, me, body: b }) {
  need(me, 'course');
  const db = env.DB;
  let data,
    title,
    act = '匯入課程';
  if (b.from !== undefined) {
    // 回復到舊版本；0 是還沒匯入任何課程
    const v = b.from === 0 ? { data: '{}' } : await one(db, 'SELECT data FROM course_versions WHERE n = ?', Number(b.from));
    if (!v) fail(404, '找不到這個版本');
    data = v.data;
    title = `回復到第 ${b.from} 版的內容`;
    act = '回復版本';
  } else {
    const add = list(b.data?.add, '新增的課', 5000),
      del = list(b.data?.del, '下架的課', 5000).map(cid),
      set = b.data?.set || {};
    for (const r of add) {
      if (!Array.isArray(r) || r.length !== 16 || !Array.isArray(r[13])) fail(400, '新增的課格式不對');
      cid(r[0]);
    }
    for (const [k, v] of Object.entries(set)) {
      cid(k);
      if (!v || typeof v !== 'object' || Object.keys(v).some(f => !FIELDS.includes(f))) fail(400, '修改的欄位不對');
    }
    data = JSON.stringify({ add, del, set });
    if (new TextEncoder().encode(data).length > 1900000) fail(413, '課程資料超過單一版本的上限（約 1.9 MB），請把課程大綱欄位縮短');
    title = str(b.title, '版本說明', { max: 120, min: 1 });
  }
  await run(db, 'INSERT INTO course_versions(at,by,title,data) VALUES(?,?,?,?)', now(), me.id, title, data);
  await audit(db, me.id, act, title);
  // 下架的課，通知已經收藏或排進課表的人
  let told = 0;
  const gone = list(b.gone, '下架的課', 500).map(cid);
  if (gone.length && b.tell)
    told = await tellAll(
      db,
      me.id,
      (
        await all(
          db,
          'SELECT DISTINCT t.owner o FROM timetables t, json_each(t.ids) j WHERE j.value IN (SELECT value FROM json_each(?1)) UNION SELECT account_id FROM favs WHERE course_id IN (SELECT value FROM json_each(?1))',
          JSON.stringify(gone),
        )
      ).map(r => r.o),
      str(b.tell, '通知內容', { max: 2000 }),
    );
  return { ok: true, told };
}
export async function dropVersion({ env, me, params }) {
  // 只能取消最新的一版
  need(me, 'course');
  const v = await one(env.DB, 'SELECT n, title FROM course_versions ORDER BY n DESC LIMIT 1');
  if (!v || v.n !== Number(params.n)) fail(400, '只能取消最新的版本');
  await run(env.DB, 'DELETE FROM course_versions WHERE n = ?', v.n);
  await audit(env.DB, me.id, '取消版本', v.title);
  return { ok: true };
}
export async function impact({ env, me, body }) {
  // 每門課有幾個人收藏、幾張課表排進去
  need(me, 'course');
  const ids = JSON.stringify(list(body.ids, '課號', 500).map(cid));
  const [f, p] = await Promise.all([
    all(env.DB, 'SELECT course_id id, COUNT(*) n FROM favs WHERE course_id IN (SELECT value FROM json_each(?)) GROUP BY course_id', ids),
    all(
      env.DB,
      'SELECT j.value id, COUNT(DISTINCT t.owner) n FROM timetables t, json_each(t.ids) j WHERE j.value IN (SELECT value FROM json_each(?)) GROUP BY j.value',
      ids,
    ),
  ]);
  return { fav: Object.fromEntries(f.map(r => [r.id, r.n])), plan: Object.fromEntries(p.map(r => [r.id, r.n])) };
}
// 單獨修改一門課的教室或備註，匯入新版本之後仍然保留；set 是 null 代表回到匯入的內容
export async function editCourse({ env, me, params, body }) {
  need(me, 'course');
  const id = cid(params.id),
    old = parse((await one(env.DB, 'SELECT data FROM course_edits WHERE id = ?', id))?.data, null);
  if (body.set === null) await run(env.DB, 'DELETE FROM course_edits WHERE id = ?', id);
  else {
    const s = {};
    if (body.set?.room !== undefined) s.room = str(body.set.room, '教室', { max: 60 });
    if (body.set?.note !== undefined) s.note = str(body.set.note, '課表備註', { max: 1000 });
    if (!Object.keys(s).length) fail(400, '沒有改動');
    await run(
      env.DB,
      'INSERT INTO course_edits(id,data,at,by) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data = excluded.data, at = excluded.at, by = excluded.by',
      id,
      JSON.stringify(body.only ? s : { ...old, ...s }),
      now(),
      me.id,
    );
  }
  await audit(env.DB, me.id, '修改課程', str(body.text, '說明', { max: 400 }) || id);
  return { old };
}

// ---------- 授課班級 ----------
const mine = (me, perm, cls) => {
  const s = scope(me, perm);
  return s === 'all' || (s === 'cls' && me.classes.includes(cls));
};
const students = async (db, cls, me) =>
  (
    await all(
      db,
      'SELECT DISTINCT t.owner o FROM timetables t, json_each(t.ids) j WHERE t.main = 1 AND j.value = ? AND t.owner != ?',
      cls,
      me.id,
    )
  ).map(r => r.o);
export async function notifyClass({ env, me, params, body }) {
  needLogin(me);
  const cls = cid(params.id);
  if (!mine(me, 'notify', cls)) fail(403, '只能通知自己授課的班級');
  return { sent: await tellAll(env.DB, me.id, await students(env.DB, cls, me), str(body.text, '通知內容', { max: 2000, min: 1 })) };
}
export async function setTas({ env, me, params, body }) {
  needLogin(me);
  const cls = cid(params.id),
    ids = list(body.ids, '助教', 20);
  if (me.role !== 'teacher' || !me.classes.includes(cls)) fail(403, '只有授課老師能修改助教');
  const S = [];
  for (const a of await all(env.DB, "SELECT id, classes FROM accounts WHERE role = 'ta' AND active = 1")) {
    const c = parse(a.classes, []),
      on = ids.includes(a.id);
    if (on !== c.includes(cls))
      S.push(
        env.DB.prepare('UPDATE accounts SET classes = ? WHERE id = ?').bind(
          JSON.stringify(on ? [...c, cls] : c.filter(x => x !== cls)),
          a.id,
        ),
      );
  }
  if (S.length) await env.DB.batch(S);
  await audit(env.DB, me.id, '修改助教', `${cls}：${ids.join('、') || '沒有'}`);
  return { ok: true };
}

// ---------- 教材與我的筆記 ----------
const matOut = m => ({
  id: m.id,
  cls: m.cls,
  owner: m.owner,
  ownerName: m.name,
  private: !!m.private,
  title: m.title,
  md: m.md,
  att: parse(m.att, []),
  at: m.at,
  week: m.week || 0,
  openOn: m.open_on || '',
});
const SEE = "gone IS NULL AND (owner = ?1 OR (private = 0 AND (?2 OR COALESCE(open_on, '') <= ?3)))"; // 還沒到公開日期的教材，只有老師和助教看得到
export async function listMaterials({ env, me, url: u }) {
  needLogin(me);
  const cls = cid(u.searchParams.get('cls')),
    ok = mine(me, 'mat', cls);
  const rows = await all(
    env.DB,
    `SELECT m.*, a.name FROM materials m LEFT JOIN accounts a ON a.id = m.owner WHERE ${SEE} AND cls = ?4 ORDER BY m.at DESC`,
    me.id,
    ok ? 1 : 0,
    local().slice(0, 10),
    cls,
  );
  const ta = ok ? await all(env.DB, "SELECT id, name, classes FROM accounts WHERE role = 'ta' AND active = 1") : [];
  return {
    materials: rows.map(matOut),
    canPost: ok,
    canTa: ok && me.role === 'teacher',
    tas: ta.map(a => ({ id: a.id, name: a.name, on: parse(a.classes, []).includes(cls) })),
  };
}
export async function countMaterials({ env, me, url: u }) {
  needLogin(me);
  const ids = (u.searchParams.get('ids') || '').split(',').filter(Boolean).slice(0, 60).map(cid);
  const own = await all(env.DB, 'SELECT DISTINCT cls FROM materials WHERE owner = ? AND private = 1 AND gone IS NULL', me.id); // 寫過筆記的課，退選後還是找得到
  return {
    notes: own.map(r => r.cls),
    n: Object.fromEntries(
      (
        await all(
          env.DB,
          `SELECT cls, COUNT(*) n FROM materials WHERE ${SEE} AND private = 0 AND cls IN (SELECT value FROM json_each(?4)) GROUP BY cls`,
          me.id,
          ['teacher', 'ta'].includes(me.role) ? 1 : 0,
          local().slice(0, 10),
          JSON.stringify(ids),
        )
      ).map(r => [r.cls, r.n]),
    ),
  };
}
const matInput = b => [
  str(b.title, '標題', { max: 80, min: 1 }),
  str(b.md, '內容', { max: 20000 }),
  Math.max(0, Math.min(30, Number(b.week) | 0)),
  date(b.openOn, '公開日期'),
];
export async function createMaterial({ env, me, body }) {
  needLogin(me);
  const cls = cid(body.cls),
    priv = !!body.private;
  if (!priv && !mine(me, 'mat', cls)) fail(403, '只有這班的老師或助教能放教材');
  const [title, md, week, on] = matInput(body),
    id = newId('mt'),
    att = await ownMedia(env.DB, me, body.att);
  await run(
    env.DB,
    'INSERT INTO materials(id,cls,owner,private,title,md,att,at,week,open_on) VALUES(?,?,?,?,?,?,?,?,?,?)',
    id,
    cls,
    me.id,
    priv ? 1 : 0,
    title,
    md,
    JSON.stringify(att),
    now(),
    week,
    on,
  );
  const sent =
    !priv && body.tell && mine(me, 'notify', cls) && !(on > local().slice(0, 10))
      ? await tellAll(env.DB, me.id, await students(env.DB, cls, me), str(body.tell, '通知內容', { max: 500 }))
      : 0;
  return { id, sent };
}
async function ownMat(env, me, id) {
  needLogin(me);
  const m = await one(env.DB, 'SELECT * FROM materials WHERE id = ?', id);
  if (!m || (m.owner !== me.id && !(m.private === 0 && mine(me, 'mat', m.cls)))) fail(404, '找不到這份教材');
  return m;
}
export async function updateMaterial({ env, me, params, body }) {
  const m = await ownMat(env, me, params.id);
  if (body.back) {
    await run(env.DB, 'UPDATE materials SET gone = NULL WHERE id = ?', m.id);
    return { ok: true, cls: m.cls, private: !!m.private };
  }
  const old = parse(m.att, []),
    keep = list(body.keep, '附件', 20),
    att = [...old.filter(a => keep.includes(a.id || a.name)), ...(await ownMedia(env.DB, me, body.att))],
    [title, md, week, on] = matInput(body);
  await run(
    env.DB,
    'UPDATE materials SET title = ?, md = ?, att = ?, at = ?, week = ?, open_on = ? WHERE id = ?',
    title,
    md,
    JSON.stringify(att),
    now(),
    week,
    on,
    m.id,
  );
  return { ok: true, cls: m.cls, private: !!m.private };
}
export async function deleteMaterial({ env, me, params }) {
  const m = await ownMat(env, me, params.id);
  await run(env.DB, 'UPDATE materials SET gone = ? WHERE id = ?', now(), m.id);
  return { ok: true, cls: m.cls, private: !!m.private };
}
