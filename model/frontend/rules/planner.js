/**
 * 預選課表的規則：衝堂、學分上限、這週哪天還能補課、換班與空堂找課（UC-08、FR-SIM）。
 * 課表只存在使用者自己的裝置，這些都在裝置上算。
 */
import { clash, compareSlots, compareText, meetsOn, overlaps, slotKey } from './catalog.js';

/** 每學期學分上限（後端 getMeta 有給時用後端的） */
export const CREDIT_CAP = 25;

/** 一個預選課表最多幾門課 */
export const MAX_PLAN_SIZE = 60;

/** 課表顯示的星期 */
export const WEEKDAYS = Object.freeze([1, 2, 3, 4, 5]);

/** 計算空堂時看的節次（白天 1–8 節） */
export const DAY_PERIODS = 8;

/** 一次最多列出幾門候選課 */
export const MAX_CANDIDATES = 12;

/**
 * 把課程代碼轉成課程。找不到的放進 missing；重複的只留第一個。
 * @param {{get: (id: string) => object | null}} cat
 * @param {string[]} ids
 */
export function resolve(cat, ids) {
  const seen = new Set();
  const courses = [];
  const missing = [];
  for (const id of ids || []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const c = cat.get(id);
    if (c) courses.push(c);
    else missing.push(id);
  }
  return { courses, missing };
}

/** 統計門數、學分、衝堂 */
export function summarize(courses, cap = CREDIT_CAP) {
  const count = new Map();
  let credits = 0;
  for (const c of courses) {
    credits += c.credits;
    for (const k of c.slots) count.set(k, (count.get(k) || 0) + 1);
  }
  const conflictSlots = [...count].filter(([, n]) => n > 1).map(([k]) => k).sort(compareSlots);
  const conflictIds = courses.filter(c => c.slots.some(k => count.get(k) > 1)).map(c => c.id);
  return { count: courses.length, credits, cap, overCap: credits > cap, conflictSlots, conflictIds };
}

/** 兩兩衝堂的課 */
export function conflicts(courses) {
  const out = [];
  courses.forEach((a, i) => {
    for (const b of courses.slice(i + 1)) {
      const slots = overlaps(a, b);
      if (slots.length) out.push({ a: a.id, b: b.id, slots });
    }
  });
  return out;
}

/** 課程 c 會和課表中哪些課衝堂（不含自己），附上那些課的課名（順序相同） */
export function clashes(c, plan) {
  const ids = [];
  const names = [];
  for (const o of plan) {
    if (o.id !== c.id && clash(c, o)) {
      ids.push(o.id);
      names.push(o.name);
    }
  }
  return { ids, names };
}

const fitsIn = (c, plan) => !plan.some(o => o.id !== c.id && clash(c, o));

/**
 * 檢查一份預選課表。audit 為 null（沒有學生資料）時不算門檻與每週狀況。
 * @param {ReturnType<import('./catalog.js').createCatalog>} cat
 * @param {string[]} ids
 * @param {ReturnType<import('./audit.js').createAudit>} audit
 * @param {number} [cap]
 */
export function evaluate(cat, ids, audit, cap = CREDIT_CAP) {
  const { courses, missing } = resolve(cat, ids);
  const ev = {
    ...summarize(courses, cap),
    ids: courses.map(c => c.id),
    missing,
    withdrawn: courses.filter(c => c.withdrawn).map(c => c.id),
    conflicts: conflicts(courses),
  };
  if (audit) {
    const progress = audit.progress(courses);
    if (progress.length) ev.progress = progress;
    ev.week = week(cat, courses, audit);
  }
  ev.courses = courses;
  return ev;
}

/** 週一到週五每天的課表方塊數、1–8 節的空堂數、還能補的課數（那天有上課、適合我、不會衝堂） */
export function week(cat, plan, audit) {
  const used = new Set(plan.flatMap(c => c.slots));
  const inPlan = new Set(plan.map(c => c.id));
  return WEEKDAYS.map(day => {
    let free = 0;
    for (let p = 1; p <= DAY_PERIODS; p++) if (!used.has(slotKey(day, p))) free++;
    let classes = 0;
    for (const c of plan) for (const s of c.segments) if (s.day === day) classes++;
    let fit = 0;
    for (const c of cat.all()) if (!inPlan.has(c.id) && meetsOn(c, day) && audit.isForMe(c) && fitsIn(c, plan)) fit++;
    return { day, classes, free, fit };
  });
}

/**
 * 點空堂時那一節能修的課：那節有上課、不在課表、沒停開；有學生資料時只列適合我的課。
 * 不會衝堂的排前面，再依門檻貢獻、課名排序。
 */
export function slotCandidates(cat, plan, audit, slot, cap = CREDIT_CAP) {
  const inPlan = new Set(plan.map(c => c.id));
  const pool = cat.all().filter(c => !c.withdrawn && !inPlan.has(c.id) && c.slots.includes(slot) && (!audit || audit.isForMe(c)));
  return rank(pool, plan, audit, c => [...plan, c], cap);
}

/** 換班時同名課程的其他班；衝堂以「課表扣掉原本那班」計算 */
export function swapCandidates(cat, plan, audit, from, cap = CREDIT_CAP) {
  const others = plan.filter(c => c.id !== from.id);
  return rank(cat.alternatives(from), others, audit, c => plan.map(p => (p.id === from.id ? c : p)), cap);
}

function rank(pool, base, audit, after, cap) {
  const out = pool.map(c => {
    const { ids, names } = clashes(c, base);
    return { course: c, conflictsWith: ids, conflictNames: names, after: summarize(after(c), cap) };
  });
  const score = new Map(out.map(x => [x.course, audit ? audit.rank(x.course) : 0]));
  out.sort((x, y) =>
    x.conflictsWith.length - y.conflictsWith.length ||
    score.get(y.course) - score.get(x.course) ||
    compareText(x.course.name, y.course.name) ||
    compareText(x.course.className, y.course.className));
  return out.slice(0, MAX_CANDIDATES);
}
