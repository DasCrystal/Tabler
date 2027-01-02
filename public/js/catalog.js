// 課程目錄：只來自教學業務組在站上匯入與修改的資料，沒匯入前是空的。
import { api } from './api.js';
import { nf, DAY } from './util.js';

export const runs = a => {
  const o = [];
  for (const p of [...new Set(a)].sort((x, y) => x - y)) {
    const l = o[o.length - 1];
    l && p === l[1] + 1 ? (l[1] = p) : o.push([p, p]);
  }
  return o;
};
export const rng = ([a, b]) => (a === b ? `${a}` : `${a}–${b}`);
export let CAT = [];
export let BY = new Map();
let loading = null,
  SC = null;

// 匯入時組出來的班級「系所 11140 1 年級 10 班」換成「護理系四技 1 年級 10 班」
const clsName = t =>
  String(t || '').replace(/^系所 (\w{5}) /, (m, d) =>
    SC.depts[d.slice(0, 2)] ? `${SC.depts[d.slice(0, 2)]}${SC.systems[d[3]] || ''} ` : m,
  );
function build(r, i) {
  const [id, group, raw, name, en, dept, grade, type, credits, people, weeks, hours, teacher, mt, note, abs] = r;
  const seg = mt.flatMap(([d, ps, room]) => runs(ps).map(([a, b]) => ({ d, a, b, room: room || '' })));
  const cls = clsName(raw),
    c = {
      i,
      id,
      group,
      cls,
      name,
      en,
      dept,
      grade,
      type,
      credits,
      people,
      weeks,
      hours,
      teacher: teacher || '',
      note,
      abs,
      seg,
      slots: new Set(seg.flatMap(s => Array.from({ length: s.b - s.a + 1 }, (_, k) => `${s.d}-${s.a + k}`))),
      time: seg.map(s => `週${DAY[s.d]} ${rng([s.a, s.b])} 節`).join('、') || '未排時間',
      deptName: SC.depts[dept.slice(0, 2)] || `系所 ${dept.slice(0, 2)}`,
      sys: SC.systems[dept[3]] || '',
    };
  c.room = [...new Set(seg.map(s => s.room).filter(Boolean))].join('、') || '另行公布';
  c.text = nf([name, en, teacher, cls, c.room, id].join(' '));
  return c;
}
const ROWS = [];
// 第一次用到才下載；兩個頁面同時要也只抓一次
export function catalog(school) {
  SC = school || SC;
  return (loading ||= (async () => {
    const r = await api.courseEdits();
    apply({ ...r.d, edits: r.edits, at: r.at });
    return CAT;
  })().catch(e => {
    loading = null;
    throw e;
  }));
}
const AT = {
  cls: 2,
  name: 3,
  en: 4,
  dept: 5,
  grade: 6,
  type: 7,
  credits: 8,
  people: 9,
  weeks: 10,
  hours: 11,
  teacher: 12,
  mt: 13,
  note: 14,
  abs: 15,
};
const patch = (r, s) => {
  if (!s) return r;
  r = [...r];
  for (const k in s) if (AT[k]) r[AT[k]] = s[k];
  if (s.room != null) r[13] = r[13].map(([d, p]) => [d, p, s.room]);
  return r;
};
let VER = [];
export let updated = ''; // 最近一次修改的時間
// 站上的修改：add 新增的班、del 下架的課號、set 匯入時改過的欄位、edits 單獨修改的課
export function apply(ed) {
  const del = new Set(ed.del || []);
  VER = [...ROWS, ...(ed.add || [])].filter(r => !del.has(r[0])).map(r => patch(r, ed.set?.[r[0]]));
  CAT = VER.map((r, i) => build(patch(r, ed.edits?.[r[0]]), i));
  updated = ed.at || '';
  BY = new Map(CAT.map(c => [c.id, c]));
}
export const baseRows = () => ROWS,
  verRows = () => VER; // 學期初的檔案、目前版本（還沒套用單獨修改）
export const reloadCatalog = school => {
  loading = null;
  return catalog(school);
};
export const courseOf = id => BY.get(id);
export const clash = (a, b) => [...a.slots].some(k => b.slots.has(k));
export const short = t => {
  const a = (t || '').split(/[、,，]/).filter(Boolean);
  return a.length > 2 ? `${a.slice(0, 2).join('、')} 等 ${a.length} 位` : a.join('、') || '教師未定';
};
