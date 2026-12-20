/**
 * 查課（UC-05）：依條件篩選、排序、分頁，並標出每門課和預選課表、畢業門檻的關係。
 */
import { MAX_PERIOD, compareText, firstMeetingOrder, isGeneral, meetsOn, parseSlotKey, searchText } from './catalog.js';
import { clashes, resolve } from './planner.js';

/** 分頁大小 */
export const DEFAULT_LIMIT = 12;
export const MAX_LIMIT = 100;

/** 排序方式 */
export const SORTS = Object.freeze(['name', 'time', 'grad', 'count', 'credits']);

const MAX_KEYWORD = 100;

const list = v => (Array.isArray(v) ? v : []);
const int = v => (Number.isFinite(v) ? Math.trunc(v) : 0);

/**
 * 檢查查詢條件，回傳各欄位的問題（沒有問題時是空物件）。
 * @param {object} c
 * @param {{types?: string[], systems?: string[]} | null} meta 課別與學制的選項（後端 getMeta 給的；沒有時不檢查這兩項）
 * @returns {Record<string, string>}
 */
export function checkCriteria(c, meta) {
  const fields = {};
  if (typeof c.q === 'string' && [...c.q].length > MAX_KEYWORD) fields.q = `關鍵字最多 ${MAX_KEYWORD} 個字`;
  if (meta?.types) for (const t of list(c.types)) if (!meta.types.includes(t)) fields.types = '課別不正確：' + t;
  for (const g of list(c.grades)) if (!Number.isInteger(g) || g < 0 || g > 7) fields.grades = '年級要在 0–7';
  if (meta?.systems) for (const s of list(c.systems)) if (!meta.systems.includes(s)) fields.systems = '學制不正確：' + s;
  if (typeof c.dept === 'string' && c.dept.length > 5) fields.dept = '系所代碼最多 5 碼';
  if (c.day != null && (!Number.isInteger(c.day) || c.day < 0 || c.day > 7)) fields.day = '星期要在 1–7';
  if (c.slot && !parseSlotKey(c.slot)) fields.slot = '時段要寫成「星期-節次」，例如 3-6';
  if (list(c.within).length > 7 * MAX_PERIOD) fields.within = '時段太多';
  if (list(c.within).some(k => !parseSlotKey(k))) fields.within = '時段要寫成「星期-節次」，例如 3-6';
  if (c.offset != null && (!Number.isInteger(c.offset) || c.offset < 0 || c.offset > 100000)) fields.offset = '分頁位置不正確';
  return fields;
}

/** 補上預設值、修正超出範圍的分頁 */
export function normalize(c = {}) {
  const limit = int(c.limit);
  return {
    q: typeof c.q === 'string' ? c.q.trim() : '',
    types: list(c.types),
    dept: typeof c.dept === 'string' ? c.dept : '',
    grades: list(c.grades),
    systems: list(c.systems),
    day: int(c.day),
    slot: typeof c.slot === 'string' ? c.slot : '',
    within: list(c.within),
    noConflict: c.noConflict === true,
    forMe: c.forMe === true,
    includeWithdrawn: c.includeWithdrawn === true,
    sort: SORTS.includes(c.sort) ? c.sort : 'name',
    offset: Math.max(0, int(c.offset)),
    limit: limit <= 0 ? DEFAULT_LIMIT : Math.min(limit, MAX_LIMIT),
  };
}

/**
 * 一門課和「我」的關係：是否在課表、會和哪些課衝堂、對門檻的貢獻。
 * @param {object} c
 * @param {object[]} plan 課表裡的課
 * @param {Set<string>} inPlan
 * @param {ReturnType<import('./audit.js').createAudit>} audit
 */
export function itemOf(c, plan, inPlan, audit) {
  const { ids, names } = clashes(c, plan);
  const item = { course: c, inPlan: inPlan.has(c.id), conflictsWith: ids, conflictNames: names };
  if (audit) item.contribution = audit.contribution(c);
  return item;
}

/**
 * 執行查詢。
 * @param {ReturnType<import('./catalog.js').createCatalog>} cat
 * @param {object} criteria
 * @param {{plan?: string[], audit?: ReturnType<import('./audit.js').createAudit>}} mine 裝置上的課表與門檻
 */
export function search(cat, criteria, { plan: planIds = [], audit = null } = {}) {
  const cr = normalize(criteria);
  const { courses: plan } = resolve(cat, planIds);
  const inPlan = new Set(plan.map(c => c.id));
  const words = cr.q.toLowerCase().split(/\s+/).filter(Boolean);
  const within = new Set(cr.within);
  const dayCounts = [0, 0, 0, 0, 0, 0, 0, 0];
  const matched = [];
  for (const c of cat.all()) {
    if (!match(c, cr, words, within, plan, inPlan, audit)) continue;
    for (const m of c.meetings) if (m.day >= 1 && m.day <= 7) dayCounts[m.day]++;
    if (cr.day !== 0 && !meetsOn(c, cr.day)) continue;
    matched.push(c);
  }
  sortCourses(matched, cr.sort, cr.day, audit);
  const page = matched.slice(Math.min(cr.offset, matched.length), Math.min(cr.offset + cr.limit, matched.length));
  return {
    total: matched.length,
    offset: cr.offset,
    limit: cr.limit,
    items: page.map(c => itemOf(c, plan, inPlan, audit)),
    dayCounts,
  };
}

/** 「那天有上課」以外的所有條件 */
function match(c, cr, words, within, plan, inPlan, audit) {
  if (c.withdrawn && !cr.includeWithdrawn) return false;
  if (words.length) {
    const text = searchText(c);
    if (!words.every(w => text.includes(w))) return false;
  } else {
    // 選了某種通識課別時，那種通識課不受系所、年級、學制限制（通識課開給全校）
    const open = isGeneral(c) && cr.types.includes(c.type);
    if (!open) {
      if (cr.dept && !c.deptCode.startsWith(cr.dept)) return false;
      if (cr.grades.length && !cr.grades.includes(c.grade)) return false;
      if (cr.systems.length && !cr.systems.includes(c.system)) return false;
    }
    if (cr.forMe && (!audit || !audit.isForMe(c) || inPlan.has(c.id))) return false;
  }
  if (cr.types.length && !cr.types.includes(c.type)) return false;
  if (cr.slot && !c.slots.includes(cr.slot)) return false;
  if (within.size && (!c.slots.length || !c.slots.every(k => within.has(k)))) return false;
  if (cr.noConflict && !inPlan.has(c.id) && (!c.slots.length || clashes(c, plan).ids.length > 0)) return false;
  return true;
}

function sortCourses(courses, by, day, audit) {
  const first = c => {
    if (day === 0) return firstMeetingOrder(c);
    let best = 999;
    for (const m of c.meetings) if (m.day === day && m.periods.length) best = Math.min(best, ...m.periods);
    return best;
  };
  const key = new Map(courses.map(c => [c, { first: first(c), rank: audit ? audit.rank(c) : 0 }]));
  const k = c => key.get(c);
  const byName = (x, y) => compareText(x.name, y.name) || compareText(x.className, y.className);
  const cmp = {
    name: (x, y) => byName(x, y) || k(x).first - k(y).first,
    time: (x, y) => k(x).first - k(y).first || byName(x, y),
    grad: (x, y) => k(y).rank - k(x).rank || k(x).first - k(y).first,
    count: (x, y) => x.enrolled - y.enrolled || byName(x, y),
    credits: (x, y) => y.credits - x.credits || byName(x, y),
  }[by];
  courses.sort(cmp);
}
