import { Observable } from '../core/Observable.js';
import { TERM } from './codes.js';
import { groupSlotsByDay } from './schedule.js';

/** 可多選的條件 */
export const MULTI_FILTERS = Object.freeze(['dept', 'sys', 'grade', 'type']);

/** 多選選單中代表「全部」的值 */
export const ALL = '__all';

/**
 * 時段條件：
 * - all：不限
 * - free：只看我的空堂（不與預選課表衝堂）
 * - pick：指定時段（課程的所有節次都要落在選取的格子內）
 * @typedef {'all'|'free'|'pick'} TimeMode
 */

/**
 * 查課條件（UC-05 查詢課程）。
 * 只保存條件本身；依條件篩選與排序由 courseSearch.js 負責。
 */
export class SearchCriteria extends Observable {
  term = TERM;
  /** @type {string[]} */ dept = ['護理系'];
  /** @type {string[]} */ sys = ['四技'];
  /** @type {string[]} */ grade = ['2 年級'];
  /** @type {string[]} */ type = [];
  /** @type {string[]} 指定的時段鍵 */ slots = [];
  /** @type {TimeMode} */ mode = 'all';
  keyword = '';
  sort = 'name';
  /** @type {[number, number]|null} 從迷你課表點空白格時，只看那一節的課 */ emptySlot = null;

  /** @param {string} key */
  isMulti(key) {
    return MULTI_FILTERS.includes(key);
  }

  /**
   * 某個條件目前的值：多選為陣列，學期為字串。
   * @param {string} key
   */
  valueFor(key) {
    return key === 'sort' ? this.sort : this[key];
  }

  /**
   * 選項是否被選取（給下拉選單打勾用）。
   * @param {string} key
   * @param {string} value
   */
  isSelected(key, value) {
    if (key === 'sort') return this.sort === value;
    if (this.isMulti(key)) return value === ALL ? !this[key].length : this[key].includes(value);
    return this[key] === value;
  }

  /**
   * 多選：切換一個選項，選單保持開啟。選「全部」會清空該條件。
   * @param {string} key
   * @param {string} value
   */
  toggle(key, value) {
    const current = this[key];
    this[key] = value === ALL ? [] : current.includes(value) ? current.filter(x => x !== value) : [...current, value];
    this.emptySlot = null;
    this.notify({ type: 'criteria', key });
  }

  /**
   * 單選：只選這一項（多選條件會變回單選）。
   * @param {string} key
   * @param {string} value
   */
  choose(key, value) {
    this[key] = this.isMulti(key) ? (value === ALL ? [] : [value]) : value;
    this.emptySlot = null;
    this.notify({ type: 'criteria', key });
  }

  /** @param {string} sort */
  setSort(sort) {
    this.sort = sort;
    this.notify({ type: 'criteria', key: 'sort' });
  }

  /**
   * 關鍵字（課名、教師、課號、教室、班級、英文課名）。
   * 這個變更只需要更新結果區，不重建輸入框，才不會打斷中文輸入法。
   * @param {string} keyword
   */
  setKeyword(keyword) {
    this.keyword = keyword;
    this.notify({ type: 'keyword' });
  }

  /**
   * 用某個值直接搜尋（例如在詳細資料點了教師名稱）。
   * @param {string} keyword
   */
  searchFor(keyword) {
    this.keyword = keyword;
    this.emptySlot = null;
    this.notify({ type: 'criteria', key: 'keyword' });
  }

  /**
   * 套用節次選擇器的結果。指定時段卻沒選任何格子，就當作不限。
   * @param {string[]} slots
   * @param {TimeMode} mode
   */
  applyTime(slots, mode) {
    this.slots = [...slots];
    this.mode = mode === 'pick' && !slots.length ? 'all' : mode;
    this.emptySlot = null;
    this.notify({ type: 'criteria', key: 'time' });
  }

  /**
   * 只看某天某節、而且不衝堂的課（迷你課表點空白格）。
   * @param {number} day
   * @param {number} period
   */
  focusEmptySlot(day, period) {
    this.emptySlot = [day, period];
    this.mode = 'free';
    this.notify({ type: 'criteria', key: 'time' });
  }

  /** 取消「只看某一節」 */
  clearEmptySlot() {
    this.emptySlot = null;
    this.mode = 'all';
    this.notify({ type: 'criteria', key: 'time' });
  }

  /** 訪客沒有課表，時段條件回到不限 */
  resetTimeMode() {
    this.mode = 'all';
    this.notify({ type: 'criteria', key: 'time' });
  }

  /** 指定時段依星期分組（給時段摘要用） */
  slotGroups() {
    return groupSlotsByDay(this.slots);
  }
}
