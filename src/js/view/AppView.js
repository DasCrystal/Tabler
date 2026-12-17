import { courseCard, endRow } from './components/courseCard.js';
import { planButton } from './components/common.js';
import { NavBar } from './components/NavBar.js';
import { BoardDrag } from './effects/BoardDrag.js';
import { esc } from './html.js';
import { Background } from './effects/Background.js';
import { PageTransition } from './effects/PageTransition.js';
import { EggView } from './egg/EggView.js';
import { ic, PAGE_META } from './icons.js';
import { Popover } from './overlays/Popover.js';
import { SheetHost } from './overlays/Sheet.js';
import { Toast } from './overlays/Toast.js';
import { renderAccountPage } from './pages/AccountPage.js';
import { renderFavoritesPage } from './pages/FavoritesPage.js';
import { renderIClassPage } from './pages/IClassPage.js';
import { renderLoginPage } from './pages/LoginPage.js';
import { renderPlanPage } from './pages/PlanPage.js';
import { renderPortfolioPage } from './pages/PortfolioPage.js';
import { renderQueryPage, renderResults } from './pages/QueryPage.js';
import { openCourseDetail, showDetailTab } from './sheets/CourseDetailSheet.js';
import { openEmptySlot } from './sheets/EmptySlotSheet.js';
import { openPurgeConfirm } from './sheets/PurgeSheet.js';
import { openSlotPicker } from './sheets/SlotPickerSheet.js';

/** 頁面模板 */
const TEMPLATES = Object.freeze({
  query: renderQueryPage,
  plan: renderPlanPage,
  favs: renderFavoritesPage,
  account: renderAccountPage,
  iclass: renderIClassPage,
  folio: renderPortfolioPage,
  login: renderLoginPage,
});

/** 表單錯誤訊息的位置 */
const FORM_ERRORS = Object.freeze({ login: 'login-err', email: 'em-err', pw: 'pw-err' });

/** 頁尾說明 */
const FOOT = '<p class="foot">（原型：課程資料取自 115 學年度第 1 學期全校修課資料表，學生、收藏與修課紀錄為示範資料）</p>';

/**
 * @typedef {object} Screen 一整頁畫面需要的資料（由 Controller 準備）
 * @property {keyof typeof TEMPLATES} template 用哪個頁面模板
 * @property {object} data 模板的資料
 * @property {string} view 目前頁面（決定背景花紋）
 * @property {string} page 配色（未登入開啟需要登入的頁面時為 login）
 */

/**
 * 應用程式的畫面外殼（View）。
 *
 * - 依 Controller 給的資料畫出頁面、導覽列、下拉選單、彈窗與訊息。
 * - 把使用者的操作（點擊、輸入、送出表單、拖曳）轉成「動作名稱＋參數」交給 Controller，
 *   自己不改任何資料。
 * - 純畫面上的互動（顯示密碼、選單鍵盤移動、拖曳預覽、轉場動畫）在這裡處理完。
 *
 * View 不 import Model 或 Controller；需要的資料都由 Controller 以參數傳進來。
 */
export class AppView {
  #doc;
  #win;
  /** @type {(name: string, params: object) => void} */
  #onAction = () => {};
  /** 觸發目前動作的元素（下拉選單與彈窗的定位、關閉後焦點回到這裡） */
  /** @type {HTMLElement|null} */
  #source = null;
  #keywordTimer = 0;
  /** @type {IntersectionObserver|null} */
  #moreObserver = null;
  /** @type {Record<string, Record<string, number>>} 課表拖曳：各課程可放下的格子與佔幾節 */
  #dropTargets = {};

  #toast;
  #popover;
  #sheets;
  #transition;
  #bar;
  #background;
  #egg;

  /**
   * @param {Document} doc
   * @param {{patternAngle: number}} options 背景花紋開啟時的方向
   */
  constructor(doc, { patternAngle }) {
    this.#doc = doc;
    this.#win = /** @type {Window} */ (doc.defaultView);
    const emit = (name, params = {}) => this.#dispatch(name, params, null);
    this.#toast = new Toast(doc);
    this.#popover = new Popover(doc, emit);
    this.#sheets = new SheetHost(doc);
    this.#transition = new PageTransition(doc);
    this.#background = new Background(doc, patternAngle);
    this.#egg = new EggView(doc, emit);
    this.#bar = new NavBar(doc, { isLocked: () => this.#egg.active, onDragStart: () => this.#popover.close(false) });
    new BoardDrag(doc, {
      dispatch: (name, params, source) => this.#dispatch(name, params, source),
      popover: this.#popover,
      dropLength: (id, day, period) => this.#dropTargets[id]?.[day + '-' + period] ?? 0,
    });
    this.#listen();
  }

  /**
   * 指定動作的接收者（通常是 ActionRouter.dispatch）。
   * @param {(name: string, params: object) => void} handler
   */
  onAction(handler) {
    this.#onAction = handler;
  }

  /** 彩蛋畫面 */
  get egg() {
    return this.#egg;
  }

  // ---------- 頁面 ----------

  /**
   * 畫出整頁。
   * @param {Screen} screen
   * @param {{viewChanged: boolean, slide: number}} how viewChanged：換了頁面（播放進場動畫）；slide：從導覽列切換時的轉場方向
   */
  render(screen, { viewChanged, slide }) {
    if (screen.template === 'plan') this.#dropTargets = /** @type {any} */ (screen.data).dropTargets || {};
    if (slide && this.#transition.available) {
      this.#transition.run(() => this.#paint(screen, false), slide);
    } else {
      this.#paint(screen, viewChanged);
    }
  }

  /**
   * 課程資料載不到時的畫面。
   * @param {string} message
   */
  showLoadError(message) {
    const root = /** @type {HTMLElement} */ (this.#doc.getElementById('root'));
    root.innerHTML = `<main class="page gut" id="main" data-page="query"><section class="blk"><div class="empty" role="alert">${esc(message)}</div></section></main>`;
    this.#background.paint('query', PAGE_META.query[1]);
  }

  /**
   * 只更新查課結果（輸入關鍵字時用，不重建輸入框，才不會打斷中文輸入法的組字）。
   * @param {import('./pages/QueryPage.js').ResultsData} data
   * @returns {boolean} 畫面上沒有結果區時回傳 false
   */
  renderResults(data) {
    const st = this.#doc.querySelector('#main .stack');
    if (!st) return false;
    st.innerHTML = renderResults(data);
    this.#watchMore();
    return true;
  }

  /**
   * 結果往下載入更多。
   * @param {import('./components/courseCard.js').CourseCardData[]} cards 新增的卡片
   * @param {number} shown 載入後共顯示幾門
   * @param {number} total
   */
  appendResults(cards, shown, total) {
    const list = this.#doc.getElementById('rlist');
    const more = this.#doc.getElementById('more');
    if (!list || !more) return;
    list.insertAdjacentHTML('beforeend', cards.map(courseCard).join(''));
    more.outerHTML = endRow(shown, total);
    this.#watchMore();
  }

  /** @param {import('./components/NavBar.js').NavBarData} data */
  renderBar(data) {
    this.#bar.render(data);
  }

  /**
   * 背景花紋的漂移方向。
   * @param {number} angle 弧度
   */
  setPatternAngle(angle) {
    this.#background.turnTo(angle);
  }

  /** @param {string} message */
  toast(message) {
    this.#toast.show(message, this.#currentPage());
  }

  /** 頁面是否往下捲過 */
  isScrolled() {
    return this.#win.scrollY > 4;
  }

  /** @param {{smooth?: boolean}} [o] */
  scrollToTop({ smooth = false } = {}) {
    if (smooth) this.#win.scrollTo({ top: 0, behavior: 'smooth' });
    else this.#win.scrollTo(0, 0);
  }

  /** @param {string} id */
  focusField(id) {
    this.#doc.getElementById(id)?.focus();
  }

  /**
   * 表單下方的錯誤訊息。
   * @param {'login'|'email'|'pw'} form
   * @param {string} message
   */
  showFormError(form, message) {
    const el = this.#doc.getElementById(FORM_ERRORS[form]);
    if (el) el.textContent = message;
  }

  /** 密碼更新成功後清空表單 */
  resetPasswordForm() {
    /** @type {HTMLFormElement|null} */ (this.#doc.querySelector('form[data-form="pw"]'))?.reset();
    this.showFormError('pw', '');
  }

  /**
   * 複製文字到剪貼簿。瀏覽器不允許時，改為選取頁面上的課號清單讓使用者自己複製。
   * @param {string} text
   * @returns {Promise<'copied'|'selected'|'failed'>}
   */
  copyText(text) {
    const fallback = () => {
      const ta = /** @type {HTMLTextAreaElement|null} */ (this.#doc.getElementById('codes'));
      if (!ta) return 'failed';
      ta.focus();
      ta.select();
      return 'selected';
    };
    try {
      return this.#win.navigator.clipboard.writeText(text).then(() => 'copied', fallback);
    } catch {
      return Promise.resolve(fallback());
    }
  }

  // ---------- 下拉選單 ----------

  /** @param {import('./overlays/Popover.js').ListboxData} data */
  openListbox(data) {
    if (this.#source) this.#popover.openListbox(this.#source, data);
  }

  /** @param {import('./overlays/Popover.js').ListboxData} data */
  updateListbox(data) {
    this.#popover.updateListbox(data);
  }

  /** @param {import('./overlays/Popover.js').MoveMenuData} data */
  openMoveMenu(data) {
    if (this.#source) this.#popover.openMoveMenu(this.#source, data);
  }

  /** 關閉下拉選單與彈窗（例如進入彩蛋時） */
  closeOverlays() {
    this.#popover.close(false);
    this.#sheets.close();
  }

  // ---------- 彈窗 ----------

  /** @param {import('./sheets/CourseDetailSheet.js').CourseDetailData} data */
  openCourseDetail(data) {
    this.#popover.close(false);
    openCourseDetail(this.#sheets, (name, params) => this.#dispatch(name, params, null), data, this.#source);
  }

  /**
   * @param {import('../model/Course.js').Course} course
   * @param {string} tab
   */
  showDetailTab(course, tab) {
    showDetailTab(this.#sheets, course, tab);
  }

  /** 詳細資料彈窗目前顯示的課程 id，沒有開啟時為 null */
  get openDetailId() {
    return this.#sheets.kind === 'detail' ? this.#sheets.subjectId : null;
  }

  /**
   * 更新詳細資料彈窗的加入課表按鈕。
   * @param {{id: string, loggedIn: boolean, inPlan: boolean}} state
   */
  updateDetailAction(state) {
    if (this.openDetailId === state.id) this.#sheets.setAction(planButton(state));
  }

  /** @param {import('./sheets/EmptySlotSheet.js').EmptySlotData} data */
  openEmptySlot(data) {
    this.#popover.close(false);
    openEmptySlot(this.#sheets, data, this.#source);
  }

  /** @param {import('./sheets/SlotPickerSheet.js').SlotPickerData} data */
  openSlotPicker(data) {
    this.#popover.close(false);
    openSlotPicker(this.#sheets, (name, params) => this.#dispatch(name, params, null), data, this.#source);
  }

  /** @param {import('./sheets/PurgeSheet.js').PurgeData} data */
  openPurgeConfirm(data) {
    this.#popover.close(false);
    openPurgeConfirm(this.#sheets, data, this.#source);
  }

  closeSheet() {
    this.#sheets.close();
  }

  // ---------- 內部 ----------

  /**
   * @param {Screen} screen
   * @param {boolean} enter 播放進場動畫
   */
  #paint(screen, enter) {
    const doc = this.#doc;
    const root = /** @type {HTMLElement} */ (doc.getElementById('root'));
    // 重畫前記住焦點與游標，重畫後放回去
    const ae = /** @type {HTMLInputElement|null} */ (doc.activeElement);
    const focusId = ae && ae.id;
    let caret = null;
    try {
      caret = ae && ae.selectionStart;
    } catch {
      caret = null;
    }
    const html = TEMPLATES[screen.template](/** @type {any} */ (screen.data));
    root.innerHTML = `<main class="page gut ${enter ? 'enter' : ''}" id="main" data-page="${screen.page}">${html}${FOOT}</main>`;
    this.#background.paint(screen.page, PAGE_META[screen.view][1]);
    if (focusId) {
      const el = /** @type {HTMLInputElement|null} */ (doc.getElementById(focusId));
      if (el) {
        el.focus({ preventScroll: true });
        if (caret != null && el.setSelectionRange) {
          try {
            el.setSelectionRange(caret, caret);
          } catch {
            /* 有些欄位不支援游標位置 */
          }
        }
      }
    }
    this.#popover.reattach();
    this.#watchMore();
  }

  /** 結果列表捲到底附近時載入更多 */
  #watchMore() {
    if (this.#moreObserver) {
      this.#moreObserver.disconnect();
      this.#moreObserver = null;
    }
    const m = this.#doc.getElementById('more');
    if (!m || !('IntersectionObserver' in this.#win)) return;
    this.#moreObserver = new this.#win.IntersectionObserver(entries => {
      if (entries.some(x => x.isIntersecting)) this.#dispatch('query.more', {}, null);
    }, { rootMargin: '0px 0px 600px 0px' });
    this.#moreObserver.observe(m);
  }

  #currentPage() {
    return /** @type {HTMLElement|null} */ (this.#doc.getElementById('main'))?.dataset.page || 'query';
  }

  /**
   * @param {string} name
   * @param {object} params
   * @param {HTMLElement|null} source
   */
  #dispatch(name, params, source) {
    const prev = this.#source;
    this.#source = source;
    try {
      this.#onAction(name, params);
    } finally {
      this.#source = prev;
    }
  }

  #listen() {
    const doc = this.#doc;
    const win = this.#win;
    const pop = this.#popover;
    const sheets = this.#sheets;

    doc.addEventListener('click', e => {
      const t = /** @type {HTMLElement} */ (e.target);
      if (!t.closest) return;
      const b = /** @type {HTMLElement|null} */ (t.closest('[data-act]'));
      if (b) {
        // 再點一次同一個選單入口＝關閉
        if (pop.isTriggeredBy(b)) {
          pop.close();
          return;
        }
        if (pop.isOpen && !pop.contains(b)) pop.close(false);
        const { act, close, ...params } = b.dataset;
        if (b.closest('#bar')) params.source = 'bar';
        this.#dispatch(act, params, b);
        if (close) sheets.close();
        return;
      }
      // 只有 data-close 的按鈕（例如確認彈窗的「取消」）：關閉彈窗
      if (t.closest('[data-close]')) {
        sheets.close();
        return;
      }
      const eye = /** @type {HTMLElement|null} */ (t.closest('[data-eye]'));
      if (eye) {
        this.#togglePassword(eye);
        return;
      }
      if (t.closest('.phead .ico')) this.#dispatch('egg.toggle', {}, null);
    });

    // 點選單以外的地方、或開始滾動頁面，下拉選單就關閉
    doc.addEventListener('mousedown', e => {
      const t = /** @type {HTMLElement} */ (e.target);
      if (pop.isOpen && !pop.contains(t) && !t.closest?.('[data-act="query.select"],[data-act="plan.move"],.cblk')) pop.close(false);
    });
    win.addEventListener('scroll', e => {
      if (pop.isOpen && !pop.contains(/** @type {Node} */ (e.target)) && pop.age > 150) pop.close(false);
    }, true);
    win.addEventListener('resize', () => {
      if (pop.isOpen) pop.close(false);
    });

    // 搜尋框：停止輸入 150 毫秒後再查；中文輸入法組字中不查，選完字立刻查
    doc.addEventListener('input', e => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.id !== 'kw' || /** @type {InputEvent} */ (e).isComposing) return;
      const value = t.value;
      clearTimeout(this.#keywordTimer);
      this.#keywordTimer = setTimeout(() => this.#dispatch('query.keyword', { value }, null), 150);
    });
    doc.addEventListener('compositionend', e => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.id !== 'kw') return;
      clearTimeout(this.#keywordTimer);
      this.#dispatch('query.keyword', { value: t.value }, null);
    });

    doc.addEventListener('keydown', e => {
      const t = /** @type {HTMLElement} */ (e.target);
      const blk = /** @type {HTMLElement|null} */ (t.closest?.('.cblk'));
      if (blk && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        this.#dispatch('plan.move', { id: blk.dataset.blk }, blk);
        return;
      }
      sheets.handleKeydown(e);
    });

    doc.addEventListener('submit', e => {
      e.preventDefault();
      const form = /** @type {HTMLFormElement} */ (e.target);
      const val = id => /** @type {HTMLInputElement} */ (doc.getElementById(id)).value;
      switch (form.dataset.form) {
        case 'login': this.#dispatch('auth.login', { id: val('uid'), password: val('upw') }, null); break;
        case 'email': this.#dispatch('account.email', { value: val('em') }, null); break;
        case 'pw': this.#dispatch('account.password', { current: val('pw0'), next: val('pw1'), confirm: val('pw2') }, null); break;
        default: break;
      }
    });

    // 系統切換淺色／深色時重畫（背景色由 CSS 變數決定）
    win.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => this.#dispatch('app.refresh', {}, null));
  }

  /**
   * 顯示／隱藏密碼。
   * @param {HTMLElement} button
   */
  #togglePassword(button) {
    const field = /** @type {HTMLInputElement} */ (this.#doc.getElementById(button.dataset.eye));
    const on = field.type === 'password';
    field.type = on ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? '隱藏密碼' : '顯示密碼');
    button.innerHTML = ic(on ? 'eyeOff' : 'eye', 20);
  }
}
