import { firstMeetingOrder } from './Course.js';
import { slotKey } from './schedule.js';

/** @typedef {import('./Course.js').Course} Course */

/**
 * 依查課條件篩選並排序課程（UC-05 查詢課程）。
 *
 * - 有關鍵字時搜尋全校，不套用系所、學制、年級。
 * - 「只看我的空堂」需要登入：排除會與目前預選方案衝堂、或沒有上課時間的課。
 *
 * @param {object} ctx
 * @param {import('./CourseCatalog.js').CourseCatalog} ctx.catalog
 * @param {import('./SearchCriteria.js').SearchCriteria} ctx.criteria
 * @param {import('./PlanBook.js').PlanBook} ctx.plans
 * @param {import('./Session.js').Session} ctx.session
 * @param {import('./GraduationAudit.js').GraduationAudit} ctx.audit
 * @returns {Course[]}
 */
export function searchCourses({ catalog, criteria, plans, session, audit }) {
  const raw = criteria.keyword.trim();
  const kw = raw.toLowerCase();
  const focus = criteria.emptySlot ? slotKey(...criteria.emptySlot) : null;
  const planned = session.isLoggedIn ? plans.courses() : [];

  const list = catalog.all().filter(c => {
    if (kw) {
      const hit = c.name.toLowerCase().includes(kw) || c.teacher.includes(raw) || c.code.toLowerCase().includes(kw)
        || c.roomSummary.toLowerCase().includes(kw) || c.className.includes(raw) || c.englishName.toLowerCase().includes(kw);
      if (!hit) return false;
    } else {
      if (criteria.dept.length && !criteria.dept.includes(c.deptName)) return false;
      if (criteria.sys.length && !criteria.sys.includes(c.system)) return false;
      if (criteria.grade.length && !criteria.grade.some(g => parseInt(g, 10) === c.grade)) return false;
    }
    if (criteria.type.length && !criteria.type.includes(c.type)) return false;
    if (criteria.mode === 'pick' && criteria.slots.length
      && !(c.slotKeys.length && c.slotKeys.every(k => criteria.slots.includes(k)))) return false;
    if (criteria.mode === 'free' && session.isLoggedIn
      && (plans.conflictsOf(c, planned).length || !c.slotKeys.length)) return false;
    if (focus && !c.slotKeys.includes(focus)) return false;
    return true;
  });

  return sortCourses(list, criteria.sort, audit);
}

/**
 * @param {Course[]} list
 * @param {string} sort name｜grad｜time｜count｜credits
 * @param {import('./GraduationAudit.js').GraduationAudit} audit
 */
export function sortCourses(list, sort, audit) {
  const first = firstMeetingOrder;
  const rank = c => audit.contributionOf(c).rank;
  const compare = {
    name: (a, b) => a.name.localeCompare(b.name, 'zh-Hant') || first(a) - first(b),
    grad: (a, b) => rank(b) - rank(a) || first(a) - first(b),
    time: (a, b) => first(a) - first(b),
    count: (a, b) => a.enrolled - b.enrolled,
    credits: (a, b) => b.credits - a.credits,
  }[sort] || ((a, b) => b.credits - a.credits);
  return [...list].sort(compare);
}

/**
 * 某天某節可修的課（預選課表點空堂）：那一節有上課、還不在方案裡、不會和方案衝堂，
 * 而且是本系或通識的課；依門檻貢獻排序，最多 8 門。
 *
 * @param {object} ctx
 * @param {import('./CourseCatalog.js').CourseCatalog} ctx.catalog
 * @param {import('./PlanBook.js').PlanBook} ctx.plans
 * @param {import('./GraduationAudit.js').GraduationAudit} ctx.audit
 * @param {string} ctx.homeDeptCode 學生系所代碼前兩碼
 * @param {number} day
 * @param {number} period
 * @returns {Course[]}
 */
export function coursesForEmptySlot({ catalog, plans, audit, homeDeptCode }, day, period) {
  const planned = plans.courses();
  const ids = new Set(plans.ids());
  const key = slotKey(day, period);
  return catalog.all()
    .filter(c => c.slotKeys.includes(key) && !ids.has(c.id) && !plans.conflictsOf(c, planned).length
      && (c.deptCode.slice(0, 2) === homeDeptCode || c.type.startsWith('通識')))
    .sort((a, b) => audit.contributionOf(b).rank - audit.contributionOf(a).rank)
    .slice(0, 8);
}
