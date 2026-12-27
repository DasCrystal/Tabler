// 課程目錄：靜態檔 courses.json 是學期初的開課資料，教學業務組在站上修改的部分由 API 補上。
import { api } from './api.js';
import { nf, DAY } from './util.js';

export const runs = a => { const o = []; for (const p of [...new Set(a)].sort((x, y) => x - y)) { const l = o[o.length - 1]; l && p === l[1] + 1 ? l[1] = p : o.push([p, p]); } return o; };
export const rng = ([a, b]) => (a === b ? `${a}` : `${a}–${b}`);
export let CAT = [];
export let BY = new Map();
let loading = null, SC = null;

function build(r, i) {
  const [id, group, cls, name, en, dept, grade, type, credits, people, weeks, hours, teacher, mt, note, abs] = r;
  const seg = mt.flatMap(([d, ps, room]) => runs(ps).map(([a, b]) => ({ d, a, b, room: room || '' })));
  const c = { i, id, group, cls, name, en, dept, grade, type, credits, people, weeks, hours, teacher: teacher || '', note, abs, seg,
    slots: new Set(seg.flatMap(s => Array.from({ length: s.b - s.a + 1 }, (_, k) => `${s.d}-${s.a + k}`))),
    time: seg.map(s => `週${DAY[s.d]} ${rng([s.a, s.b])} 節`).join('、') || '未排時間',
    deptName: SC.depts[dept.slice(0, 2)] || '其他', sys: SC.systems[dept[3]] || '其他' };
  c.room = [...new Set(seg.map(s => s.room).filter(Boolean))].join('、') || '另行公布';
  c.text = nf([name, en, teacher, cls, c.room, id].join(' '));
  return c;
}
let ROWS = null;
// 第一次用到才下載；兩個頁面同時要也只抓一次
export function catalog(school) {
  SC = school || SC;
  return loading ||= (async () => {
    const [rows, ed] = await Promise.all([ROWS || api.staticData('courses'), api.courseEdits().catch(() => ({ add: [], del: [], set: {} }))]);
    ROWS = rows;
    apply(ed);
    return CAT;
  })().catch(e => { loading = null; throw e; });
}
// 站上的修改：add 新增的班、del 下架的課號、set 改過的欄位
export function apply(ed) {
  const del = new Set(ed.del || []), all = [...ROWS, ...(ed.add || [])];
  CAT = all.filter(r => !del.has(r[0])).map((r, i) => {
    const s = ed.set?.[r[0]]; if (!s) return build(r, i);
    r = [...r];
    if (s.room != null) r[13] = r[13].map(([d, p]) => [d, p, s.room]);
    if (s.note != null) r[14] = s.note;
    if (s.teacher != null) r[12] = s.teacher;
    if (s.mt) r[13] = s.mt;
    if (s.people != null) r[9] = s.people;
    return build(r, i);
  });
  BY = new Map(CAT.map(c => [c.id, c]));
}
export const rowsNow = () => ROWS;
export const reloadCatalog = () => { loading = null; return catalog(); };
export const courseOf = id => BY.get(id);
export const clash = (a, b) => [...a.slots].some(k => b.slots.has(k));
export const short = t => { const a = (t || '').split(/[、,，]/).filter(Boolean); return a.length > 2 ? `${a.slice(0, 2).join('、')} 等 ${a.length} 位` : a.join('、') || '教師未定'; };
