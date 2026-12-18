/**
 * 週課表拖曳（寬螢幕）：把課程方塊拖到同科目其他班開始上課的格子就換班。
 *
 * 拖曳中依 dropLength 預覽放下後會佔幾節；放下後交給 Controller 判斷能不能換。
 * 沒有拖動的單擊，開啟換班選單（再點一次關閉）。
 */
export class BoardDrag {
  #doc;
  /** @type {null | {id: string, el: HTMLElement, dx: number, dy: number, sx: number, sy: number, moved: boolean, ghost: HTMLElement|null, target: {day: number, period: number}|null}} */
  #drag = null;

  /**
   * @param {Document} doc
   * @param {object} hooks
   * @param {(name: string, params: object, source: HTMLElement) => void} hooks.dispatch
   * @param {import('../overlays/Popover.js').Popover} hooks.popover
   * @param {(courseId: string, day: number, period: number) => number} hooks.dropLength 同科目在這一格開始上課的班別佔幾節，沒有則為 0
   */
  constructor(doc, { dispatch, popover, dropLength }) {
    this.#doc = doc;
    doc.addEventListener('pointerdown', e => {
      const b = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (e.target).closest?.('.cblk'));
      if (!b || e.button !== 0) return;
      const r = b.getBoundingClientRect();
      this.#drag = { id: b.dataset.blk, el: b, dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false, ghost: null, target: null };
    });
    doc.addEventListener('pointermove', e => {
      const d = this.#drag;
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
      if (!d.moved) {
        d.moved = true;
        const g = /** @type {HTMLElement} */ (d.el.cloneNode(true));
        g.classList.add('ghost');
        const r = d.el.getBoundingClientRect();
        Object.assign(g.style, { position: 'fixed', width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px', pointerEvents: 'none' });
        doc.body.appendChild(g);
        d.ghost = g;
        d.el.style.opacity = '.35';
      }
      d.ghost.style.left = (e.clientX - d.dx) + 'px';
      d.ghost.style.top = (e.clientY - d.dy) + 'px';
      this.#clearDrop();
      const under = doc.elementFromPoint(e.clientX, e.clientY - d.dy + 12);
      const slot = /** @type {HTMLElement|null} */ (under && under.closest('.slot'));
      d.target = null;
      if (slot) {
        const day = +slot.dataset.d;
        const period = +slot.dataset.p;
        d.target = { day, period };
        const len = dropLength(d.id, day, period) || 1;
        const col = slot.parentElement;
        for (let i = 0; i < len; i++) col.querySelector(`.slot[data-p="${period + i}"]`)?.classList.add('drop');
      }
    });
    doc.addEventListener('pointerup', () => {
      const d = this.#drag;
      if (!d) return;
      this.#drag = null;
      if (!d.moved) {
        if (popover.isTriggeredBy(d.el)) {
          popover.close();
          return;
        }
        dispatch('plan.move', { id: d.id }, d.el);
        return;
      }
      d.ghost?.remove();
      d.el.style.opacity = '';
      this.#clearDrop();
      if (!d.target) return;
      dispatch('plan.drop', { id: d.id, d: String(d.target.day), p: String(d.target.period) }, d.el);
    });
  }

  #clearDrop() {
    this.#doc.querySelectorAll('.slot.drop').forEach(s => s.classList.remove('drop'));
  }
}
