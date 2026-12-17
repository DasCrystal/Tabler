/**
 * 畫面更新的總管。
 *
 * Model 改變時會通知這裡，這裡只記下「有東西變了」；每次動作處理完（ActionRouter 的 afterDispatch），
 * 再一次把畫面畫出來。同一個動作改了好幾個 Model，畫面也只重畫一次。
 *
 * - 只改了關鍵字：只重畫查課結果，不重建輸入框（不會打斷中文輸入法）。
 * - 只改了詳細資料的分頁或結果載入的段數：由負責的 Controller 直接更新 View，不重畫整頁。
 * - 其他變更：重畫整頁與導覽列。
 */

/** 不需要重畫整頁的變更 */
const NO_RENDER = new Set(['detailTab', 'paging']);
/** 只需要重畫查課結果的變更 */
const RESULTS_ONLY = new Set(['keyword']);
/** 操作後的強調動畫（閃一下、愛心彈一下、數字跳一下）播放多久後清掉 */
const MARK_DURATION = 1300;

export class AppController {
  #m;
  #view;
  #setTimer;
  /** @type {Record<string, () => object>} 頁面模板 → 畫面資料 */
  #pages = {};
  /** @type {() => object} */
  #results = () => ({});
  /** @type {Set<string>} 這次動作中發生的變更 */
  #dirty = new Set();
  /** @type {string|null} 上次畫的頁面 */
  #lastView = null;
  /** @type {string|null} 上次用的頁面模板 */
  #lastTemplate = null;
  /** 下一次重畫要播放的轉場方向 */
  #slide = 0;
  /** 彩蛋進行中不重畫 */
  #suspended = false;

  /**
   * @param {object} o
   * @param {import('./Controller.js').Models} o.models
   * @param {import('../view/AppView.js').AppView} o.view
   * @param {(fn: () => void, ms: number) => unknown} [o.setTimer]
   */
  constructor({ models, view, setTimer = (fn, ms) => setTimeout(fn, ms) }) {
    this.#m = models;
    this.#view = view;
    this.#setTimer = setTimer;
    const mark = change => this.#dirty.add(change.type);
    for (const model of [models.criteria, models.plans, models.favorites, models.session, models.ui]) model.subscribe(mark);
    models.pattern.subscribe(() => view.setPatternAngle(models.pattern.angle));
  }

  /**
   * 登記各頁面模板的畫面資料來源。
   * @param {Record<string, () => object>} pages
   * @param {() => object} results 查課結果（只重畫結果時用）
   */
  registerPages(pages, results) {
    this.#pages = { ...this.#pages, ...pages };
    this.#results = results;
  }

  actions() {
    return {
      // 系統切換淺色／深色：背景色由 CSS 變數決定，整頁重畫
      'app.refresh': () => this.#dirty.add('refresh'),
    };
  }

  /** 第一次畫面 */
  start() {
    this.#dirty.add('start');
    this.flush();
  }

  /**
   * 下一次重畫時播放左右滑動的轉場。
   * @param {number} dir 1：新頁面從右邊進來；-1：從左邊
   */
  slideNext(dir) {
    if (!this.#suspended) this.#slide = dir;
  }

  /**
   * 暫停／恢復畫面更新（彩蛋進行中頁面不能重畫）。
   * @param {boolean} on
   */
  suspend(on) {
    this.#suspended = on;
  }

  /** 把累積的變更畫到畫面上 */
  flush() {
    if (this.#suspended || !this.#dirty.size) return;
    const changes = [...this.#dirty].filter(t => !NO_RENDER.has(t));
    this.#dirty.clear();
    if (!changes.length) return;
    const { ui } = this.#m;
    if (changes.every(t => RESULTS_ONLY.has(t)) && !this.#slide && this.#lastTemplate === 'query' && ui.view === 'query'
      && this.#view.renderResults(/** @type {any} */ (this.#results()))) return;
    this.#renderAll();
  }

  #renderAll() {
    const m = this.#m;
    const { ui, session } = m;
    const view = ui.view;
    const page = ui.pageFor(session.isLoggedIn);
    const viewChanged = this.#lastView !== view;
    this.#lastView = view;
    // 每次進入或切換頁面，背景花紋的漂移方向轉 45 度
    if (viewChanged) m.pattern.turn();
    const template = page === 'login' ? 'login' : view;
    const slide = this.#slide;
    this.#slide = 0;
    this.#lastTemplate = template;
    this.#view.render({ template: /** @type {any} */ (template), data: this.#pages[template](), view, page }, { viewChanged, slide });
    this.#view.renderBar({
      view,
      page,
      planConflict: session.isLoggedIn && m.plans.conflictCount() > 0,
      favCount: session.isLoggedIn ? m.favorites.count : 0,
    });
    // 詳細資料彈窗開著時，更新它的加入課表按鈕
    const detail = this.#view.openDetailId;
    if (detail) this.#view.updateDetailAction({ id: detail, loggedIn: session.isLoggedIn, inPlan: m.plans.has(detail) });
    if (ui.hasMarks) this.#setTimer(() => ui.clearMarks(), MARK_DURATION);
  }
}
