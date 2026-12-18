import { Observable } from '../core/Observable.js';

/** 底部導覽列的頁面順序（也決定轉場方向） */
export const NAV_ORDER = Object.freeze(['query', 'plan', 'favs', 'iclass', 'folio', 'account']);

/** 需要登入的頁面；未登入時以登入頁的配色顯示登入表單 */
export const LOGIN_REQUIRED = Object.freeze(['plan', 'favs', 'account']);

/** 查課結果每段載入的門數 */
export const RESULTS_PAGE_SIZE = 10;

/**
 * 應用程式狀態（Application Model）：目前在哪一頁、iClass 看哪門課、手機課表看星期幾、
 * 詳細資料停在哪個分頁，以及操作後短暫的強調動畫。
 *
 * 這些不是課程或課表本身的資料，但會決定畫面要顯示什麼，所以也放在 Model 層，
 * 由 Controller 修改、改變時通知畫面更新。
 */
export class UiState extends Observable {
  /** @type {string} query｜plan｜favs｜iclass｜folio｜account｜login */
  view = 'query';
  /** iClass 目前的課程，'all' 表示全部課程 */
  iclassCourse = 'all';
  /** 手機單日課表顯示星期幾 */
  mobileDay = 4;
  /** @type {Record<string, string>} 詳細資料視窗各課程停留的分頁 */
  detailTabs = {};
  /** 查課結果已載入的門數（往下捲動時分段增加） */
  shown = RESULTS_PAGE_SIZE;

  /** 剛加入或換班的課（課表上閃一下） */
  flash = null;
  /** 剛收藏的課（愛心彈一下） */
  pop = null;
  /** 課表統計數字跳一下 */
  bump = false;

  /**
   * 實際顯示的頁面：需要登入的頁面在未登入時顯示登入頁。
   * @param {boolean} loggedIn
   */
  pageFor(loggedIn) {
    return loggedIn || !LOGIN_REQUIRED.includes(this.view) ? this.view : 'login';
  }

  /**
   * 換頁。進入 iClass 時回到全部課程，查課結果回到第一段。
   * @param {string} view
   */
  setView(view) {
    this.view = view;
    if (view === 'iclass') this.iclassCourse = 'all';
    this.shown = RESULTS_PAGE_SIZE;
    this.notify({ type: 'view' });
  }

  /** 查課條件改變時，結果回到第一段 */
  resetPaging() {
    this.shown = RESULTS_PAGE_SIZE;
    this.notify({ type: 'paging' });
  }

  /**
   * 再載入一段結果。
   * @param {number} total 符合條件的門數
   */
  showMore(total) {
    this.shown = Math.min(total, this.shown + RESULTS_PAGE_SIZE);
    this.notify({ type: 'paging' });
  }

  /** @param {string} id 課程 id 或 'all' */
  setIclassCourse(id) {
    this.iclassCourse = id;
    this.notify({ type: 'iclass' });
  }

  /** @param {number} day */
  setMobileDay(day) {
    this.mobileDay = day;
    this.notify({ type: 'mobileDay' });
  }

  /** @param {string} courseId */
  detailTab(courseId) {
    return this.detailTabs[courseId] || 'abs';
  }

  /**
   * @param {string} courseId
   * @param {string} tab abs｜note｜info
   */
  setDetailTab(courseId, tab) {
    this.detailTabs = { ...this.detailTabs, [courseId]: tab };
    this.notify({ type: 'detailTab' });
  }

  /**
   * 設定短暫的強調動畫（不另外通知，跟著這次的變更一起畫出來）。
   * @param {{flash?: string, pop?: string|null, bump?: boolean}} marks
   */
  mark({ flash, pop, bump }) {
    if (flash !== undefined) this.flash = flash;
    if (pop !== undefined) this.pop = pop;
    if (bump !== undefined) this.bump = bump;
  }

  get hasMarks() {
    return !!(this.flash || this.pop || this.bump);
  }

  /** 動畫播完後清掉（不需要重畫） */
  clearMarks() {
    this.flash = null;
    this.pop = null;
    this.bump = false;
  }
}
