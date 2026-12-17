import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 彈窗（需要細看或另外操作的內容都用彈窗，不在頁面裡展開）。
 *
 * 同一時間只有一個彈窗。開啟時鎖住頁面捲動、焦點移進彈窗並在裡面循環；
 * Esc、點背景或關閉鈕關閉，焦點回到開啟它的按鈕。
 */
export class SheetHost {
  #doc;
  /** @type {null | {el: HTMLElement, opener: HTMLElement|null, kind: string, id?: string}} */
  #sheet = null;

  /** @param {Document} doc */
  constructor(doc) {
    this.#doc = doc;
  }

  get isOpen() {
    return !!this.#sheet;
  }

  /** 目前彈窗的種類（detail、slot、picker、purge），沒有彈窗時為 null */
  get kind() {
    return this.#sheet ? this.#sheet.kind : null;
  }

  /** 詳細資料彈窗顯示的課程 id */
  get subjectId() {
    return this.#sheet ? this.#sheet.id ?? null : null;
  }

  /** 目前彈窗的根元素 */
  get element() {
    return this.#sheet ? this.#sheet.el : null;
  }

  /**
   * @param {object} o
   * @param {string} o.kind
   * @param {string} [o.id] 彈窗對應的資料（例如課程 id）
   * @param {string} [o.icon]
   * @param {string} o.title
   * @param {string} [o.sub]
   * @param {string} o.body 內容 HTML
   * @param {string} [o.foot] 底部按鈕 HTML
   * @param {string} [o.act] 標題列右側按鈕 HTML
   * @param {HTMLElement|null} [o.opener]
   * @param {string} [o.focus] 開啟後焦點的選擇器
   * @returns {HTMLElement}
   */
  open({ kind, id, icon, title, sub, body, foot, act, opener = null, focus }) {
    this.close();
    const el = this.#doc.createElement('div');
    el.className = 'shade';
    el.dataset.page = /** @type {HTMLElement|null} */ (this.#doc.getElementById('main'))?.dataset.page || 'query';
    el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-h">
    <div class="sheet-h">${icon ? ic(icon, 22) : ''}<div class="grow"><h2 id="sh-h">${esc(title)}</h2>${sub ? `<div class="xs mu">${esc(sub)}</div>` : ''}</div><span class="sh-a" id="sh-a">${act || ''}</span><button class="iconbtn" data-sc aria-label="關閉">${ic('x')}</button></div>
    <div class="sheet-b" id="sh-b">${body}</div>${foot !== undefined ? `<div class="sheet-f" id="sh-f">${foot}</div>` : ''}</div>`;
    this.#doc.body.appendChild(el);
    this.#doc.documentElement.classList.add('lock');
    el.addEventListener('click', e => {
      if (e.target === el || /** @type {HTMLElement} */ (e.target).closest('[data-sc]')) this.close();
    });
    this.#sheet = { el, opener, kind, id };
    const target = /** @type {HTMLElement|null} */ ((focus && el.querySelector(focus)) || el.querySelector('[data-sc]'));
    target?.focus({ preventScroll: true });
    return el;
  }

  close() {
    if (!this.#sheet) return;
    const s = this.#sheet;
    this.#sheet = null;
    s.el.remove();
    this.#doc.documentElement.classList.remove('lock');
    if (s.opener && s.opener.isConnected) s.opener.focus({ preventScroll: true });
  }

  /**
   * 更新標題列右側的按鈕。
   * @param {string} html
   */
  setAction(html) {
    const a = this.#sheet?.el.querySelector('#sh-a');
    if (a) a.innerHTML = html;
  }

  /**
   * Esc 關閉；Tab 讓焦點在彈窗內循環。
   * @param {KeyboardEvent} e
   */
  handleKeydown(e) {
    if (!this.#sheet) return;
    if (e.key === 'Escape') {
      this.close();
      return;
    }
    if (e.key === 'Tab') {
      const f = [...this.#sheet.el.querySelectorAll('button:not([disabled]),input,textarea,[tabindex="0"]')];
      if (!f.length) return;
      const i = f.indexOf(/** @type {Element} */ (this.#doc.activeElement));
      if (e.shiftKey && i <= 0) {
        /** @type {HTMLElement} */ (f[f.length - 1]).focus();
        e.preventDefault();
      } else if (!e.shiftKey && i === f.length - 1) {
        /** @type {HTMLElement} */ (f[0]).focus();
        e.preventDefault();
      }
    }
  }
}
