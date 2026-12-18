/** @typedef {import('./Course.js').Course} Course */

/**
 * @typedef {object} Requirement 一類畢業條件
 * @property {string} category 專業必修、專業選修、通識、自由選修
 * @property {number} have 已修學分
 * @property {number} need 應修學分
 */

/**
 * 一門課對畢業門檻的貢獻：
 * - guest：未登入，看不到
 * - passed：已修過，不重複計入
 * - complete：該類已修滿
 * - counts：可計入該類，尚缺 need 學分
 * rank 用來排序（尚缺越多越前面）。
 * @typedef {{status: 'guest'|'passed'|'complete'|'counts', category?: string, need?: number, rank: number}} Contribution
 */

/**
 * 畢業門檻（UC-06 看畢業門檻貢獻、FR-GRD）。
 * 原型用示範學生的已修課程與條件；正式版由 e-Portfolio 帶入。
 */
export class GraduationAudit {
  /** @type {readonly Requirement[]} */ #requirements;
  /** @type {Set<string>} */ #passed;
  #homeDept;
  #session;

  /**
   * @param {object} options
   * @param {Requirement[]} options.requirements
   * @param {Iterable<string>} options.passedCourseNames 已修過的課名
   * @param {string} options.homeDeptCode 學生系所代碼前兩碼（外系的課算自由選修）
   * @param {import('./Session.js').Session} options.session
   */
  constructor({ requirements, passedCourseNames, homeDeptCode, session }) {
    this.#requirements = Object.freeze(requirements.map(r => Object.freeze({ ...r })));
    this.#passed = new Set(passedCourseNames);
    this.#homeDept = homeDeptCode;
    this.#session = session;
  }

  get requirements() {
    return this.#requirements;
  }

  /** @param {Course} course */
  isPassed(course) {
    return this.#passed.has(course.name);
  }

  /**
   * 課程計入哪一類：通識課算通識，外系的課算自由選修，其餘依課別。
   * @param {Course} course
   */
  categoryOf(course) {
    if (course.type.startsWith('通識')) return '通識';
    if (course.deptCode.slice(0, 2) !== this.#homeDept) return '自由選修';
    return course.type;
  }

  /**
   * @param {Course} course
   * @returns {Contribution}
   */
  contributionOf(course) {
    if (!this.#session.isLoggedIn) return { status: 'guest', rank: 0 };
    if (this.isPassed(course)) return { status: 'passed', rank: -1 };
    const category = this.categoryOf(course);
    const req = this.#requirements.find(r => r.category === category);
    const need = req ? req.need - req.have : 0;
    if (need <= 0) return { status: 'complete', category, rank: 0 };
    return { status: 'counts', category, need, rank: need };
  }

  /**
   * 各類門檻進度，含本次預選可計入的學分。
   * @param {Course[]} planned
   * @returns {Array<Requirement & {add: number}>}
   */
  progress(planned) {
    return this.#requirements.map(({ category, have, need }) => ({
      category, have, need,
      add: planned.filter(c => !this.isPassed(c) && this.categoryOf(c) === category).reduce((s, c) => s + c.credits, 0),
    }));
  }
}
