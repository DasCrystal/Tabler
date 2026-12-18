import { ic, NAV_LABELS, PAGE_META } from '../icons.js';

/** 導覽列的頁面順序 */
const ITEMS = ['query', 'plan', 'favs', 'iclass', 'folio', 'account'];

/**
 * 底部導覽列。指示器可以左右拖曳，放手時吸附到最近的頁面並切換。
 *
 * @typedef {object} NavBarData
 * @property {string} view 目前頁面
 * @property {string} page 配色（未登入開啟需要登入的頁面時為 login）
 * @property {boolean} planConflict 課表有衝堂
 * @property {number} favCount 收藏數（未登入為 0）
 */
export class NavBar {
  #bar;
  /** @type {NavBarData|null} */
  #last = null;

  /**
   * @param {Document} doc
   * @param {object} hooks
   * @param {() => boolean} hooks.isLocked 彩蛋進行中不能拖曳
   * @param {() => void} hooks.onDragStart 開始拖曳（關閉下拉選單）
   */
  constructor(doc, { isLocked, onDragStart }) {
    const bar = /** @type {HTMLElement} */ (doc.getElementById('bar'));
    this.#bar = bar;
    const win = /** @type {Window} */ (doc.defaultView);
    /** @type {null | {x: number, id: number, cw: number, l: number, moved: boolean, cur: number|null, i: number}} */
    let d = null;
    let sw = 0;
    bar.addEventListener('pointerdown', e => {
      if (e.button > 0 || isLocked()) return;
      const r = bar.getBoundingClientRect();
      d = { x: e.clientX, id: e.pointerId, cw: (r.width - 12) / 6, l: r.left + 6, moved: false, cur: null, i: parseFloat(bar.style.getPropertyValue('--i')) || 0 };
    });
    bar.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved) {
        if (Math.abs(e.clientX - d.x) < 8) return;
        d.moved = true;
        bar.classList.add('drag');
        try {
          bar.setPointerCapture(e.pointerId);
        } catch {
          /* 有些瀏覽器不支援 */
        }
        bar.querySelector('.ind').classList.remove('hide');
        onDragStart();
      }
      d.cur = Math.max(0, Math.min(5, (e.clientX - d.l) / d.cw - 0.5));
      bar.style.setProperty('--i', d.cur.toFixed(3));
    });
    const end = e => {
      if (!d || e.pointerId !== d.id) return;
      const moved = d.moved;
      const i = Math.round(d.cur ?? d.i);
      d = null;
      if (!moved) return;
      bar.classList.remove('drag');
      sw = win.performance.now();
      bar.style.setProperty('--i', String(i));
      if (this.#last && ITEMS[i] !== this.#last.view) /** @type {HTMLElement} */ (bar.querySelectorAll('button')[i]).click();
      else if (this.#last) this.render(this.#last);
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    // 拖曳放手後瀏覽器補發的點擊不算數
    bar.addEventListener('click', e => {
      if (e.isTrusted && sw && win.performance.now() - sw < 500) {
        e.stopPropagation();
        e.preventDefault();
        sw = 0;
      }
    }, true);
  }

  /** @param {NavBarData} data */
  render(data) {
    this.#last = data;
    const bar = this.#bar;
    if (!bar.dataset.ready) {
      bar.innerHTML = '<span class="ind"></span>' + ITEMS.map(k => `<button data-act="nav.go" data-v="${k}"><span class="bi">${ic(PAGE_META[k][1], 22)}</span><span>${NAV_LABELS[k]}</span><span class="badge" hidden></span></button>`).join('');
      bar.dataset.ready = '1';
    }
    bar.dataset.page = data.page;
    const idx = ITEMS.indexOf(data.view);
    const ind = bar.querySelector('.ind');
    ind.classList.toggle('hide', idx < 0);
    if (idx >= 0) bar.style.setProperty('--i', String(idx));
    bar.querySelectorAll('button').forEach((b, i) => {
      const k = ITEMS[i];
      if (data.view === k) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
      const bd = /** @type {HTMLElement} */ (b.querySelector('.badge'));
      if (k === 'plan' && data.planConflict) {
        bd.hidden = false;
        bd.className = 'badge';
        bd.textContent = '衝';
        bd.setAttribute('aria-label', '有衝堂');
      } else if (k === 'favs' && data.favCount) {
        bd.hidden = false;
        bd.className = 'badge h';
        bd.textContent = String(data.favCount);
      } else {
        bd.hidden = true;
      }
    });
    bar.hidden = data.view === 'login';
  }
}
