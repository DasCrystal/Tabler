/**
 * 原型示範資料：學生林小安（護理系四技二年級）。
 * 正式版由學籍系統與 e-Portfolio 帶入。
 */

/** @type {import('../Session.js').Student} */
export const DEMO_STUDENT = Object.freeze({
  id: '111123045', name: '林小安', dept: '護理系', deptCode: '11', sys: '四技', grade: 2, cls: '護四二Ａ',
  email: 'xiaoan.lin@student.example',
});

/** 示範學生所屬的開課單位（護理系四技） */
export const DEMO_DEPT_CODE = '11140';

/** 畢業條件：類別、已修學分、應修學分 */
export const DEMO_REQUIREMENTS = Object.freeze([
  { category: '專業必修', have: 30, need: 84 },
  { category: '專業選修', have: 2, need: 16 },
  { category: '通識', have: 14, need: 30 },
  { category: '自由選修', have: 4, need: 10 },
]);

/**
 * 已修過的課：護理系四技一年級的課都算修過。
 * @param {import('../CourseCatalog.js').CourseCatalog} catalog
 * @returns {Set<string>} 課名
 */
export function demoPassedNames(catalog) {
  return new Set(catalog.all().filter(c => c.deptCode === DEMO_DEPT_CODE && c.grade === 1).map(c => c.name));
}

/**
 * 第一次開啟時的預選課表：方案 A 五門課，方案 B 取前三門。
 * @param {import('../CourseCatalog.js').CourseCatalog} catalog
 * @returns {Record<string, string[]>}
 */
export function demoPlans(catalog) {
  const pick = [['病理學', '二Ａ'], ['藥理學', '二Ａ'], ['基本護理學與實作', '二Ａ'], ['身體評估與實作', '二Ｂ'], ['環境教育', '二Ａ']];
  const ids = pick.map(([name, cls]) => catalog.findByName(name, cls, DEMO_DEPT_CODE)).filter(Boolean).map(c => c.id);
  return { '方案 A': ids, '方案 B': ids.slice(0, 3) };
}

/**
 * 第一次開啟時的收藏：本系二年級以上、還沒修過、有上課時間的專業選修，取前三門。
 * @param {import('../CourseCatalog.js').CourseCatalog} catalog
 * @param {Set<string>} passed
 * @returns {string[]}
 */
export function demoFavorites(catalog, passed) {
  return catalog.all()
    .filter(c => c.deptCode === DEMO_DEPT_CODE && c.type === '專業選修' && c.grade >= 2 && !passed.has(c.name) && c.meetings.length)
    .slice(0, 3)
    .map(c => c.id);
}
