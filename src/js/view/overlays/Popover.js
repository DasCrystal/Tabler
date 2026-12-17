import { esc } from '../html.js';
import { ic } from '../icons.js';
import { timeText } from '../format.js';

/**
 * 下拉選單與換班選單（浮在觸發按鈕旁）。
 *
 * - 點選單以外的地方、開始滾動頁面或改變視窗大小就關閉；再點一次同一個入口也會關閉。
 * - 鍵盤：上下鍵移動，Enter 選取，空白鍵在多選時切換，Esc／Tab 關閉。
 *
 * 選單只負責顯示與操作，選了什麼透過 emit 交給 Controller；多選時選單保持開啟，
 * 由 Controller 呼叫 updateListbox 更新勾選狀態。
 */
export class Popover {
  #doc;
  #win;
  #emit;
  /** @type {null | {el: HTMLElement, trigger: HTMLElement, t: number, kind: 'listbox'|'menu', key?: string, paint?: (d: ListboxData) => void}} */
  #pop = null;

  /**
   * @param {Document} doc
   * @param {(name: string, params?: object) => void} emit
   */
  constructor(doc, emit) {
    this.#doc = doc;
    this.#win = doc.defaultView;
    this.#emit = emit;
  }

  get isOpen() {
    return !!this.#pop;
  }

  /** @param {Element} el */
  isTriggeredBy(el) {
    return !!this.#pop && this.#pop.trigger === el;
  }

  /** @param {Node} node */
  contains(node) {
    return !!this.#pop && this.#pop.el.contains(node);
  }

  /** 開啟後經過的毫秒數（剛開啟時的捲動不算） */
  get age() {
    return this.#pop ? this.#win.performance.now() - this.#pop.t : 0;
  }

  /** @param {boolean} [refocus] 關閉後把焦點還給觸發按鈕 */
  close(refocus = true) {
    if (!this.#pop) return;
    const { el, trigger } = this.#pop;
    this.#pop = null;
    el.remove();
    trigger.setAttribute('aria-expanded', 'false');
    if (refocus && trigger.isConnected) trigger.focus({ preventScroll: true });
  }

  /**
   * 畫面重畫後，多選選單的觸發按鈕換成新的元素，重新指向它。
   */
  reattach() {
    const p = this.#pop;
    if (!p || p.kind !== 'listbox' || p.trigger.isConnected) return;
    const next = this.#doc.querySelector(`[data-act="query.select"][data-k="${p.key}"]`);
    if (next) {
      p.trigger = /** @type {HTMLElement} */ (next);
      next.setAttribute('aria-expanded', 'true');
    }
  }

  /**
   * @typedef {object} ListboxData
   * @property {string} key 條件（dept、sys、grade、type、term、sort）
   * @property {string} label 給螢幕閱讀器的名稱
   * @property {boolean} multi 可多選
   * @property {Array<{value: string, text: string, selected: boolean}>} options
   * @property {string} note 選單底部的說明（可為空字串）
   */

  /**
   * @param {HTMLElement} trigger
   * @param {ListboxData} data
   */
  openListbox(trigger, data) {
    this.close(false);
    const { key, multi } = data;
    let options = data.options;
    const ck = on => (on ? ic('check', 16) : '');
    const el = this.#create('listbox');
    el.tabIndex = -1;
    el.setAttribute('aria-label', data.label);
    if (multi) el.setAttribute('aria-multiselectable', 'true');
    el.innerHTML = options.map((o, i) => `<div role="option" id="opt-${i}" data-v="${esc(o.value)}" aria-selected="${o.selected}"><span class="ck">${ck(o.selected)}</span><span class="tx">${esc(o.text)}</span></div>`).join('')
      + (data.note ? `<div class="proto cap">${esc(data.note)}</div>` : '');
    this.#doc.body.appendChild(el);
    this.#placeBelow(el, trigger);
    trigger.setAttribute('aria-expanded', 'true');

    const rows = () => [...el.querySelectorAll('[role=option]')];
    let act = Math.max(0, options.findIndex(o => o.selected));
    const mark = () => {
      rows().forEach((c, i) => c.classList.toggle('act', i === act));
      el.setAttribute('aria-activedescendant', 'opt-' + act);
      el.querySelector('#opt-' + act)?.scrollIntoView({ block: 'nearest' });
    };
    /** @param {ListboxData} next */
    const paint = next => {
      options = next.options;
      rows().forEach((row, i) => {
        const on = options[i].selected;
        row.setAttribute('aria-selected', String(on));
        row.querySelector('.ck').innerHTML = ck(on);
      });
    };
    const choose = (value, toggle) => {
      if (multi && toggle) {
        // 多選：選單保持開啟，可連續勾選
        this.#emit('query.choose', { key, value, toggle: true });
        return;
      }
      this.#pop = null;
      el.remove();
      this.#emit('query.choose', { key, value, toggle: false });
      this.#doc.querySelector(`[data-act="query.select"][data-k="${key}"]`)?.focus({ preventScroll: true });
    };
    el.addEventListener('click', e => {
      const o = /** @type {HTMLElement} */ (e.target).closest('[role=option]');
      if (o) choose(o.dataset.v, !!(/** @type {HTMLElement} */ (e.target).closest('.ck')));
    });
    el.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { act = Math.min(options.length - 1, act + 1); mark(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { act = Math.max(0, act - 1); mark(); e.preventDefault(); }
      else if (e.key === 'Enter' || e.key === ' ') { choose(options[act].value, e.key === ' '); e.preventDefault(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { this.close(); e.preventDefault(); }
    });
    this.#pop = { el, trigger, t: this.#win.performance.now(), kind: 'listbox', key, paint };
    mark();
    el.focus({ preventScroll: true });
  }

  /**
   * 多選後更新勾選狀態。
   * @param {ListboxData} data
   */
  updateListbox(data) {
    const p = this.#pop;
    if (p && p.kind === 'listbox' && p.key === data.key) p.paint(data);
  }

  /**
   * @typedef {object} MoveMenuData
   * @property {import('../../model/Course.js').Course} course 目前的班別
   * @property {Array<{course: import('../../model/Course.js').Course, conflict: boolean}>} alternatives 同科目的其他班別
   */

  /**
   * 換班選單：換到同科目的其他班，或從課表移除。
   * @param {HTMLElement} trigger
   * @param {MoveMenuData} data
   */
  openMoveMenu(trigger, data) {
    this.close(false);
    const c = data.course;
    const el = this.#create('menu');
    el.dataset.page = 'plan';
    el.innerHTML = `<div class="xs mu cap">${esc(c.name)}　目前 ${esc(c.className)}</div>`
      + (data.alternatives.length
        ? data.alternatives.map(({ course: a, conflict }) => `<button class="mi" role="menuitem" data-to="${a.id}">${ic('swap', 16)}換到 ${esc(a.className)}　${timeText(a)}${conflict ? '<span class="xs bad">　會衝堂</span>' : ''}</button>`).join('')
        : '<div class="mi mu">沒有其他開課班別</div>')
      + `<button class="mi bad" role="menuitem" data-rm="1">${ic('calMinus', 16)}從課表移除</button>`;
    this.#doc.body.appendChild(el);
    const r = trigger.getBoundingClientRect();
    el.style.top = Math.max(8, Math.min(r.bottom + 6, this.#win.innerHeight - el.offsetHeight - 8)) + 'px';
    const sg = this.#doc.getElementById('stage').getBoundingClientRect();
    el.style.left = Math.max(sg.left + 8, Math.min(r.left, sg.right - el.offsetWidth - 8)) + 'px';
    trigger.setAttribute('aria-expanded', 'true');
    el.addEventListener('click', e => {
      const b = /** @type {HTMLElement} */ (e.target).closest('button');
      if (!b) return;
      this.#pop = null;
      el.remove();
      if (b.dataset.to) this.#emit('plan.swap', { from: c.id, to: b.dataset.to });
      else if (b.dataset.rm) this.#emit('plan.remove', { id: c.id });
    });
    el.addEventListener('keydown', e => {
      const items = [...el.querySelectorAll('button')];
      const i = items.indexOf(/** @type {HTMLButtonElement} */ (this.#doc.activeElement));
      if (e.key === 'ArrowDown') { items[(i + 1) % items.length].focus(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { items[(i - 1 + items.length) % items.length].focus(); e.preventDefault(); }
      else if (e.key === 'Escape') this.close();
    });
    this.#pop = { el, trigger, t: this.#win.performance.now(), kind: 'menu' };
    (el.querySelector('button') || el).focus({ preventScroll: true });
  }

  /** @param {'listbox'|'menu'} role */
  #create(role) {
    const el = this.#doc.createElement('div');
    el.className = 'pop';
    el.setAttribute('role', role);
    el.dataset.page = /** @type {HTMLElement|null} */ (this.#doc.getElementById('main'))?.dataset.page || 'query';
    return el;
  }

  /**
   * 放在觸發按鈕下方；下方空間不夠就往上開。左右不超出內容區。
   * @param {HTMLElement} el
   * @param {HTMLElement} trigger
   */
  #placeBelow(el, trigger) {
    const r = trigger.getBoundingClientRect();
    const w = Math.max(r.width, 220);
    const sg = this.#doc.getElementById('stage').getBoundingClientRect();
    el.style.minWidth = Math.min(w, sg.width - 16) + 'px';
    el.style.left = Math.max(sg.left + 8, Math.min(r.left, sg.right - el.offsetWidth - 8)) + 'px';
    const below = this.#win.innerHeight - r.bottom;
    if (below < 260 && r.top > below) {
      el.style.bottom = (this.#win.innerHeight - r.top + 6) + 'px';
      el.style.transformOrigin = 'bottom';
    } else {
      el.style.top = (r.bottom + 6) + 'px';
    }
  }
}
