import { DAY_NAMES } from '../format.js';
import { ic } from '../icons.js';

/**
 * 上課時段選擇器：不限／我的空堂／指定時段。
 *
 * 指定時段時：點格子選取、再點一次取消；拖曳可框選（從已選的格子開始拖就是取消）；
 * 點星期全選整天，再點一次取消。按「套用」才把結果交給 Controller。
 *
 * @typedef {object} SlotPickerData
 * @property {string[]} slots 目前指定的時段鍵（「星期-節次」）
 * @property {'all'|'free'|'pick'} mode
 * @property {boolean} loggedIn 未登入不能選「我的空堂」
 * @property {Array<{number: number, range: string}>} periods 第 1–14 節
 */

const MODES = [['all', '不限'], ['free', '我的空堂'], ['pick', '指定時段']];
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/**
 * @param {import('../overlays/Sheet.js').SheetHost} host
 * @param {(name: string, params?: object) => void} emit
 * @param {SlotPickerData} d
 * @param {HTMLElement|null} opener
 */
export function openSlotPicker(host, emit, d, opener) {
  const doc = /** @type {Document} */ (opener?.ownerDocument ?? globalThis.document);
  const sel = new Set(d.slots);
  let mode = d.mode;
  /** @type {null | {a: number[], b: number[], remove: boolean}} */
  let drag = null;
  const count = d.periods.length;

  const sh = host.open({
    kind: 'picker', icon: 'clock', title: '上課時段', opener,
    body: '<div class="seg" role="group" aria-label="時段條件" id="pk-mode"></div><p class="sm mu hint" id="pk-hint"></p><div class="pick" id="pick"></div>',
    foot: `<div class="pfoot"><button class="btn f1" data-pk="clear">清除</button><button class="btn f4" data-pk="apply">${ic('check', 18)}套用</button></div>`,
  });
  const grid = /** @type {HTMLElement} */ (sh.querySelector('#pick'));
  const modeEl = /** @type {HTMLElement} */ (sh.querySelector('#pk-mode'));
  const hint = /** @type {HTMLElement} */ (sh.querySelector('#pk-hint'));

  const drawMode = () => {
    modeEl.innerHTML = MODES.map(([k, t]) => `<button data-mode="${k}" aria-pressed="${mode === k}" ${k === 'free' && !d.loggedIn ? 'disabled' : ''}>${t}</button>`).join('');
    hint.textContent = mode === 'pick' ? '點格子選取，再點一次取消；拖曳可連選；點星期全選整天。'
      : mode === 'free' ? '只列出不會和目前預選課表衝堂的課。' : '不限制上課時段。';
    grid.classList.toggle('off', mode !== 'pick');
  };
  const inRect = (day, p) => {
    const [d0, p0] = drag.a;
    const [d1, p1] = drag.b;
    return day >= Math.min(d0, d1) && day <= Math.max(d0, d1) && p >= Math.min(p0, p1) && p <= Math.max(p0, p1);
  };
  const draw = () => {
    let h = '<div></div>' + DAYS.map(day => `<button class="dh" data-day="${day}" aria-label="全選週${DAY_NAMES[day]}">${DAY_NAMES[day]}</button>`).join('');
    d.periods.forEach(({ number: p, range }) => {
      h += `<div class="pl num">${String(p).padStart(2, '0')}<span class="t">&nbsp;${range}</span></div>`;
      for (const day of DAYS) {
        const k = day + '-' + p;
        let cls = sel.has(k) ? 'on' : '';
        if (drag && inRect(day, p)) cls = 'pv' + (drag.remove ? ' un' : '');
        h += `<button class="pc ${cls}" data-k="${k}" aria-pressed="${sel.has(k)}" aria-label="週${DAY_NAMES[day]}第${p}節"></button>`;
      }
    });
    grid.innerHTML = h;
  };
  const cellAt = (x, y) => {
    const el = doc.elementFromPoint(x, y);
    return el && el.classList.contains('pc') ? /** @type {HTMLElement} */ (el).dataset.k.split('-').map(Number) : null;
  };

  grid.addEventListener('pointerdown', e => {
    const c = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('.pc'));
    if (!c) return;
    e.preventDefault();
    const k = c.dataset.k.split('-').map(Number);
    drag = { a: k, b: k, remove: sel.has(c.dataset.k) };
    draw();
  });
  sh.addEventListener('pointermove', e => {
    if (!drag) return;
    const k = cellAt(e.clientX, e.clientY);
    if (k && (k[0] !== drag.b[0] || k[1] !== drag.b[1])) {
      drag.b = k;
      draw();
    }
  });
  sh.addEventListener('pointerup', () => {
    if (!drag) return;
    for (const day of DAYS) {
      for (let p = 1; p <= count; p++) {
        if (inRect(day, p)) {
          const k = day + '-' + p;
          if (drag.remove) sel.delete(k);
          else sel.add(k);
        }
      }
    }
    drag = null;
    draw();
  });
  grid.addEventListener('click', e => {
    const h = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('.dh'));
    if (!h) return;
    const day = +h.dataset.day;
    const all = d.periods.every(({ number: p }) => sel.has(day + '-' + p));
    d.periods.forEach(({ number: p }) => (all ? sel.delete(day + '-' + p) : sel.add(day + '-' + p)));
    draw();
  });
  grid.addEventListener('keydown', e => {
    const c = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('.pc'));
    if (c && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const k = c.dataset.k;
      if (sel.has(k)) sel.delete(k);
      else sel.add(k);
      draw();
      /** @type {HTMLElement} */ (grid.querySelector(`[data-k="${k}"]`)).focus();
    }
  });
  modeEl.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-mode]'));
    if (!b) return;
    mode = /** @type {'all'|'free'|'pick'} */ (b.dataset.mode);
    drawMode();
  });
  sh.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-pk]'));
    if (!b) return;
    if (b.dataset.pk === 'apply') {
      host.close();
      emit('query.applyTime', { slots: [...sel], mode });
    }
    if (b.dataset.pk === 'clear') {
      sel.clear();
      mode = 'all';
      drawMode();
      draw();
    }
  });
  drawMode();
  draw();
  // 重構前焦點設定在按鈕畫出來之前，結果總是落在關閉鈕；這裡改為畫好後再移到目前的條件
  /** @type {HTMLElement|null} */ (modeEl.querySelector('[aria-pressed="true"]:not([disabled])'))?.focus({ preventScroll: true });
}
