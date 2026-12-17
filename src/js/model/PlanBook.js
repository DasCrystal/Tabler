import { Observable } from '../core/Observable.js';
import { overlaps } from './Course.js';

/** @typedef {import('./Course.js').Course} Course */

/** 每學期學分上限（超過只提示，不阻擋） */
export const CREDIT_CAP = 25;

/**
 * 預選課表的所有方案（UC-08 預選課模擬）。
 * 每個方案是一串課程 id；同一科目（同課名、同系所）在一個方案裡只會有一個班別。
 */
export class PlanBook extends Observable {
  #catalog;
  /** @type {Map<string, string[]>} 方案名稱 → 課程 id */
  #plans;
  #active;

  /**
   * @param {import('./CourseCatalog.js').CourseCatalog} catalog
   * @param {{plans: Record<string, string[]>, active?: string}} data
   */
  constructor(catalog, { plans, active }) {
    super();
    this.#catalog = catalog;
    this.#plans = new Map(Object.entries(plans).map(([name, ids]) => [name, catalog.validIds(ids)]));
    if (!this.#plans.size) this.#plans.set('方案 A', []);
    this.#active = active && this.#plans.has(active) ? active : [...this.#plans.keys()][0];
  }

  /** 方案名稱（依建立順序） */
  names() {
    return [...this.#plans.keys()];
  }

  get activeName() {
    return this.#active;
  }

  /** 目前方案的課程 id */
  ids() {
    return [...(this.#plans.get(this.#active) || [])];
  }

  /** 目前方案的課程 */
  courses() {
    return this.ids().map(id => this.#catalog.get(id)).filter(Boolean);
  }

  /** @param {string} id */
  has(id) {
    return this.ids().includes(id);
  }

  /** 總學分 */
  credits() {
    return this.courses().reduce((sum, c) => sum + c.credits, 0);
  }

  get creditCap() {
    return CREDIT_CAP;
  }

  /**
   * 與哪些課衝堂（不含自己）。
   * @param {Course} course
   * @param {Course[]} [list] 預設為目前方案
   */
  conflictsOf(course, list = this.courses()) {
    return list.filter(o => o.id !== course.id && overlaps(course, o));
  }

  /** 衝堂的節數（同一節有兩門以上的課就算一節） */
  conflictCount() {
    /** @type {Record<string, number>} */
    const count = {};
    for (const c of this.courses()) for (const k of c.slotKeys) count[k] = (count[k] || 0) + 1;
    return Object.values(count).filter(n => n > 1).length;
  }

  /**
   * 某天是否有衝堂（手機單日課表的星期標籤用）。
   * @param {number} day
   */
  hasConflictOn(day) {
    const list = this.courses();
    return list.some(c => c.meetings.some(m => m.day === day)
      && this.conflictsOf(c, list).some(o => o.slotKeys.some(k => k.startsWith(day + '-') && c.slotKeys.includes(k))));
  }

  /**
   * 某天有幾門課。
   * @param {number} day
   */
  countOn(day) {
    return new Set(this.courses().filter(c => c.meetings.some(m => m.day === day)).map(c => c.id)).size;
  }

  /** @param {string} name */
  select(name) {
    if (!this.#plans.has(name)) return;
    this.#active = name;
    this.notify({ type: 'plan', change: 'select' });
  }

  /**
   * 加入目前方案；已有同一科目的其他班別會被換掉。
   * @param {string} id
   * @returns {{course: Course, conflicts: Course[]}|null}
   */
  add(id) {
    const course = this.#catalog.get(id);
    if (!course) return null;
    this.#set(this.ids().filter(x => !this.#sameSubject(this.#catalog.get(x), course)).concat(id));
    this.notify({ type: 'plan', change: 'add', id });
    return { course, conflicts: this.conflictsOf(course) };
  }

  /** @param {string} id */
  remove(id) {
    this.#set(this.ids().filter(x => x !== id));
    this.notify({ type: 'plan', change: 'remove', id });
  }

  /**
   * 換班：把方案中的 fromId 換成 toId，位置不變。
   * @param {string} fromId
   * @param {string} toId
   * @returns {{from: Course, to: Course, conflicts: Course[]}|null}
   */
  swap(fromId, toId) {
    const from = this.#catalog.get(fromId);
    const to = this.#catalog.get(toId);
    if (!from || !to) return null;
    this.#set(this.ids().map(x => (x === fromId ? toId : x)));
    this.notify({ type: 'plan', change: 'swap', id: toId });
    return { from, to, conflicts: this.conflictsOf(to) };
  }

  /** 清空目前方案 */
  clear() {
    this.#set([]);
    this.notify({ type: 'plan', change: 'clear' });
  }

  /**
   * 複製目前方案成新方案，並切換過去。新方案取第一個還沒用過的字母。
   * @returns {string} 新方案名稱
   */
  duplicateActive() {
    let i = 0;
    let name;
    do name = '方案 ' + String.fromCharCode(65 + i++); while (this.#plans.has(name));
    this.#plans.set(name, this.ids());
    this.#active = name;
    this.notify({ type: 'plan', change: 'duplicate' });
    return name;
  }

  /**
   * 刪除目前方案（至少保留一個），並切換到第一個方案。
   * @returns {string|null} 被刪除的方案名稱
   */
  deleteActive() {
    if (this.#plans.size < 2) return null;
    const name = this.#active;
    this.#plans.delete(name);
    this.#active = [...this.#plans.keys()][0];
    this.notify({ type: 'plan', change: 'delete' });
    return name;
  }

  /** 存檔用的資料 */
  toJSON() {
    return { plans: Object.fromEntries(this.#plans), plan: this.#active };
  }

  /** @param {string[]} ids */
  #set(ids) {
    this.#plans.set(this.#active, ids);
  }

  /**
   * @param {Course|undefined} a
   * @param {Course} b
   */
  #sameSubject(a, b) {
    return !!a && a.name === b.name && a.deptCode === b.deptCode;
  }
}
