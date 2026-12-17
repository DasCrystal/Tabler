import { createCourse } from './Course.js';

/** @typedef {import('./Course.js').Course} Course */

/**
 * 課程目錄：全校開課資料（唯讀）。
 * 負責依 id 找課、列出系所、找同一科目的其他班別。
 */
export class CourseCatalog {
  /** @type {readonly Course[]} */
  #courses;
  /** @type {Map<string, Course>} */
  #byId;

  /** @param {any[][]} rows 課程資料表 */
  constructor(rows) {
    this.#courses = Object.freeze(rows.map(createCourse));
    this.#byId = new Map(this.#courses.map(c => [c.id, c]));
  }

  /** 全部課程（依資料表順序） */
  all() {
    return this.#courses;
  }

  get size() {
    return this.#courses.length;
  }

  /** @param {string} id */
  get(id) {
    return this.#byId.get(id);
  }

  /** @param {string} id */
  has(id) {
    return this.#byId.has(id);
  }

  /**
   * 只留下存在的課程 id（讀取舊的儲存資料時用）。
   * @param {unknown} ids
   * @returns {string[]}
   */
  validIds(ids) {
    return Array.isArray(ids) ? ids.filter(id => this.#byId.has(id)) : [];
  }

  /** 系所名稱，依第一次出現的順序 */
  departmentNames() {
    return [...new Set(this.#courses.map(c => c.deptName))];
  }

  /**
   * 依課名與班級找課（建立示範資料用）。
   * @param {string} name
   * @param {string} classPart 班級名稱的一部分，例如「二Ａ」
   * @param {string} deptCode
   */
  findByName(name, classPart, deptCode) {
    return this.#courses.find(c => c.name === name && c.className.includes(classPart) && c.deptCode === deptCode);
  }

  /**
   * 同一科目（同課名、同系所、同年級）的所有開課班別，含自己，依資料表順序。
   * @param {Course} course
   */
  sections(course) {
    return this.#courses.filter(o => o.name === course.name && o.deptCode === course.deptCode && o.grade === course.grade);
  }

  /**
   * 同一科目的其他開課班別，只列有上課時間的（換班選單用）。
   * @param {Course} course
   */
  otherSections(course) {
    return this.sections(course).filter(o => o.id !== course.id && o.meetings.length);
  }

  /**
   * 同一科目在某天某節「開始上課」的班別（課表拖曳換班用），可能就是自己。
   * @param {Course} course
   * @param {number} day
   * @param {number} period
   */
  sectionStartingAt(course, day, period) {
    return this.sections(course).find(o => o.segments.some(s => s.day === day && s.from === period));
  }

  /**
   * 課表拖曳的放置點：同一科目各班別開始上課的格子，以及那一段佔幾節。
   * 同一格有多個班別時取資料表中的第一個（與 sectionStartingAt 一致）。
   * @param {Course} course
   * @returns {Record<string, number>} 「星期-節次」→ 節數
   */
  dropTargets(course) {
    /** @type {Record<string, number>} */
    const map = {};
    for (const o of this.sections(course)) {
      for (const s of o.segments) {
        const key = s.day + '-' + s.from;
        if (!(key in map)) map[key] = s.to - s.from + 1;
      }
    }
    return map;
  }
}
