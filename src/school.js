// 學校設定：學期起訖、節次、系所代碼、行事曆、畢業門檻。全部由管理者在網站上填或匯入，程式裡沒有預設值。
import { calendarUrl } from './official.js';
import { fail, now, parse, str, need, one, run, audit } from './lib.js';

const ymd = (v, name) => {
  if (v === '' || v == null) return '';
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v))) fail(400, `${name}的日期格式不對`);
  return v;
};
const hm = (v, name) => {
  if (v === '' || v == null) return '';
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail(400, `${name}的時間要寫成 08:10`);
  return v;
};
const obj = (v, name, max) => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length > max) fail(400, `${name}的格式不對`);
  return Object.entries(v);
};
const arr = (v, name, max) => {
  if (!Array.isArray(v) || v.length > max) fail(400, `${name}的格式不對`);
  return v;
};
const codes = (v, name) =>
  Object.fromEntries(
    obj(v, name, 200).map(([k, t]) => {
      if (!/^[0-9A-Za-z]{1,6}$/.test(k)) fail(400, `${name}的代碼「${k}」格式不對`);
      return [k, str(t, name, { max: 40, min: 1 })];
    }),
  );

const FIELDS = {
  term: v => str(v, '學期名稱', { max: 20 }),
  termStart: v => ymd(v, '開學日'),
  termEnd: v => ymd(v, '學期結束'),
  creditCap: v => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 60) fail(400, '學分上限要是 0 到 60 的整數');
    return n;
  },
  periods: v => arr(v, '節次', 14).map((p, i) => [hm(p?.[0], `第 ${i + 1} 節`), hm(p?.[1], `第 ${i + 1} 節`)]),
  depts: v => codes(v, '系所'),
  systems: v => codes(v, '學制'),
  holidays: v => Object.fromEntries(obj(v, '放假日', 400).map(([d, t]) => [ymd(d, '放假日'), str(t, '放假原因', { max: 40, min: 1 })])),
  calendar: v =>
    arr(v, '行事曆', 1000).map(r => [
      ymd(r?.[0], '行事曆') || fail(400, '行事曆每一筆都要有日期'),
      str(r[1], '行事曆名稱', { max: 80, min: 1 }),
      hm(r[2], '行事曆'),
    ]),
  grad: v =>
    arr(v, '畢業門檻', 12).map(g => {
      const n = Number(g?.[2]);
      if (!(n > 0 && n <= 300)) fail(400, '畢業門檻要是大於 0 的數字');
      return [str(g[0], '畢業門檻名稱', { max: 20, min: 1 }), 0, n, ...(g[3] ? [str(g[3], '單位', { max: 4 })] : [])];
    }),
};

export const readSchool = async db => parse((await one(db, "SELECT data FROM settings WHERE k = 'school'"))?.data, {});

export async function putSchool({ env, me, body }) {
  need(me, 'course');
  const db = env.DB,
    old = await readSchool(db),
    next = { ...old },
    keys = Object.keys(FIELDS).filter(k => body[k] !== undefined);
  if (!keys.length) fail(400, '沒有改動');
  for (const k of keys) next[k] = FIELDS[k](body[k]);
  if (next.termStart && next.termEnd && next.termEnd <= next.termStart) fail(400, '學期結束要比開學日晚');
  // 行事曆是從哪個檔案、什麼時候、誰匯入的；hash 用來比對學校網站上的檔案有沒有更新
  if (body.calendar !== undefined)
    next.calSource = body.source
      ? {
          file: str(body.source, '檔名', { max: 120 }),
          at: now(),
          by: me.name,
          ...(/^[0-9a-f]{64}$/.test(body.sourceHash) ? { hash: body.sourceHash } : {}),
          ...(body.sourceUrl ? { url: calendarUrl(body.sourceUrl) } : {}),
        }
      : null;
  await run(
    db,
    "INSERT INTO settings(k,data,at,by) VALUES('school',?,?,?) ON CONFLICT(k) DO UPDATE SET data = excluded.data, at = excluded.at, by = excluded.by",
    JSON.stringify(next),
    now(),
    me.id,
  );
  await audit(
    db,
    me.id,
    body.calendar !== undefined && body.source ? '匯入行事曆' : '修改學期設定',
    str(body.text || keys.join('、'), '說明', { max: 200 }),
  );
  return { school: next, old };
}
