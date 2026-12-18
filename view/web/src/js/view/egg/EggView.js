import { ic } from '../icons.js';
import { createPainter } from './painter.js';
import { RENDERERS } from './renderers.js';

/**
 * 彩蛋：點頁首的大圖示，區塊滑出畫面，留下的空白變成小遊戲。
 *
 * 這裡負責畫面與輸入：
 * - 建立畫布、改頁首（分數、玩法、暫停鈕）、顯示暫停／結束訊息。
 * - 每一幀送出 egg.frame（附上這一幀手指拖了多少），再依遊戲狀態重畫。
 * - 把觸控轉成 egg.tap（單點）、egg.hold（原地長按）、egg.resume／egg.restart（暫停或結束時點畫面）。
 * 規則與分數由 EggController 與遊戲 Model 負責。
 */
export class EggView {
  #doc;
  #win;
  #emit;
  #active = false;
  #paused = false;
  #over = false;
  /** @type {null | {main: HTMLElement, h1: HTMLElement, p: HTMLElement, saved: [string, string], canvas: HTMLCanvasElement, painter: import('./painter.js').Painter, page: string}} */
  #s = null;
  /** @type {any} 正在畫的遊戲（唯讀） */
  #game = null;
  /** @type {null | {x: number, y: number, sx: number, sy: number, dx: number, dy: number, moved: boolean, held: boolean, t0: number}} */
  #pt = null;
  #holdTimer = 0;
  #raf = 0;
  #last = 0;

  /**
   * @param {Document} doc
   * @param {(name: string, params?: object) => void} emit
   */
  constructor(doc, emit) {
    this.#doc = doc;
    this.#win = /** @type {Window} */ (doc.defaultView);
    this.#emit = emit;
    doc.addEventListener('contextmenu', e => {
      if (/** @type {HTMLElement} */ (e.target).closest?.('.phead .ico')) e.preventDefault();
    });
    this.#win.addEventListener('hashchange', () => {
      if (this.#active && this.#win.location.hash !== '#egg') emit('egg.exit');
    });
    doc.addEventListener('keydown', e => {
      if (this.#active && e.key === 'Escape') emit('egg.exit');
    });
    doc.addEventListener('pointerdown', e => this.#down(e));
    doc.addEventListener('pointermove', e => this.#move(e));
    doc.addEventListener('pointerup', e => this.#up(e));
    doc.addEventListener('pointercancel', e => this.#up(e));
  }

  get active() {
    return this.#active;
  }

  /** 目前頁面（#main 的 data-page） */
  currentPage() {
    return /** @type {HTMLElement|null} */ (this.#doc.getElementById('main'))?.dataset.page ?? null;
  }

  /**
   * 進入彩蛋，回傳遊戲區大小；畫面上沒有頁面時回傳 null。
   * @param {{hint: string}} o
   * @returns {{width: number, height: number, top: number} | null}
   */
  start({ hint }) {
    const doc = this.#doc;
    const win = this.#win;
    const main = /** @type {HTMLElement|null} */ (doc.getElementById('main'));
    if (this.#active || !main) return null;
    win.scrollTo(0, 0);
    const ph = /** @type {HTMLElement} */ (main.querySelector('.phead'));
    const h1 = /** @type {HTMLElement} */ (ph.querySelector('h1'));
    const p = /** @type {HTMLElement} */ (ph.querySelector('p'));
    const saved = /** @type {[string, string]} */ ([h1.textContent, p.textContent]);
    h1.textContent = '0';
    p.textContent = hint;
    ph.insertAdjacentHTML('beforeend', `<button class="iconbtn" id="egg-pause" aria-label="暫停">${ic('pause', 20)}</button>`);
    doc.getElementById('egg-pause').addEventListener('click', () => this.#emit('egg.pause'));
    doc.documentElement.classList.add('egg', 'lock');
    main.classList.add('egg-on');
    // 圖示顏色跟著頁面文字色
    const probe = doc.createElement('span');
    probe.style.color = 'var(--acc-t)';
    main.appendChild(probe);
    const color = win.getComputedStyle(probe).color;
    probe.remove();
    const canvas = doc.createElement('canvas');
    canvas.id = 'egg';
    const dpr = Math.min(2, win.devicePixelRatio || 1);
    doc.getElementById('bg').after(canvas);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = Math.ceil(ph.getBoundingClientRect().bottom) + 22;
    const painter = createPainter(canvas, color, top);
    this.#s = { main, h1, p, saved, canvas, painter, page: main.dataset.page };
    this.#active = true;
    this.#paused = false;
    this.#over = false;
    this.#last = win.performance.now();
    this.#raf = win.requestAnimationFrame(this.#tick);
    try {
      win.location.hash = 'egg';
    } catch {
      /* 沙盒中可能不能改網址 */
    }
    return { width: painter.W, height: painter.H, top };
  }

  /**
   * 換上要畫的遊戲（開始或重新開始）。
   * @param {object} game
   */
  show(game) {
    this.#game = game;
  }

  /**
   * 頁首顯示分數；達到 3 分起改顯示最高分。
   * @param {number} score
   * @param {number|null} best
   */
  setScore(score, best) {
    if (!this.#s) return;
    this.#s.h1.textContent = String(score);
    if (best !== null) this.#s.p.innerHTML = `<span class="best">${ic('crown', 14, true)}${best}</span>`;
  }

  /** @param {string} hint */
  setHint(hint) {
    if (this.#s) this.#s.p.textContent = hint;
  }

  /** @param {boolean} on */
  setPaused(on) {
    this.#paused = on;
    const b = this.#doc.getElementById('egg-pause');
    if (b) {
      b.innerHTML = ic(on ? 'play' : 'pause', 20);
      b.setAttribute('aria-label', on ? '繼續' : '暫停');
    }
    if (on && this.#pt) this.#pt.held = false;
    if (on) this.#message('已暫停', '點擊畫面以繼續');
    else this.#message();
  }

  /** @param {boolean} on */
  setOver(on) {
    this.#over = on;
    if (on) this.#message('遊戲結束', '點擊畫面以重新開始');
    else this.#message();
  }

  /** 離開彩蛋，頁首恢復原狀 */
  stop() {
    if (!this.#active) return;
    const s = this.#s;
    this.#active = false;
    this.#win.cancelAnimationFrame(this.#raf);
    clearTimeout(this.#holdTimer);
    s.canvas.remove();
    this.#pt = null;
    this.#message();
    this.#doc.getElementById('egg-pause')?.remove();
    this.#over = false;
    this.#paused = false;
    this.#doc.documentElement.classList.remove('egg', 'lock');
    s.main.classList.remove('egg-on');
    if (s.h1.isConnected) {
      s.h1.textContent = s.saved[0];
      s.p.textContent = s.saved[1];
    }
    this.#s = null;
    this.#game = null;
    if (this.#win.location.hash === '#egg') {
      try {
        this.#win.history.back();
      } catch {
        /* 略過 */
      }
    }
  }

  /** @param {number} t */
  #tick = t => {
    if (!this.#active) return;
    const dt = Math.min(0.05, (t - this.#last) / 1000);
    this.#last = t;
    const pt = this.#pt;
    const drag = pt && (pt.dx || pt.dy) ? { x: pt.dx, y: pt.dy } : null;
    if (pt) {
      pt.dx = 0;
      pt.dy = 0;
    }
    this.#emit('egg.frame', { dt, drag });
    if (!this.#active) return;
    const { painter, page } = this.#s;
    painter.clear();
    if (this.#game) RENDERERS[page](painter, this.#game);
    this.#raf = this.#win.requestAnimationFrame(this.#tick);
  };

  /**
   * 暫停或結束時的訊息；不帶參數就收起來。
   * @param {string} [title]
   * @param {string} [detail]
   */
  #message(title, detail) {
    let m = this.#doc.getElementById('egg-msg');
    if (!title) {
      m?.remove();
      if (this.#s) this.#s.canvas.style.opacity = '';
      return;
    }
    if (!m) {
      m = this.#doc.createElement('div');
      m.id = 'egg-msg';
      m.setAttribute('role', 'status');
      this.#doc.body.appendChild(m);
    }
    m.innerHTML = `<b>${title}</b><span>${detail}</span>`;
    if (this.#s) this.#s.canvas.style.opacity = '.25';
  }

  // 遊戲輸入：拖曳＝隱形搖桿，單點＝tap，原地按住＝hold

  /** @param {PointerEvent} e */
  #down(e) {
    if (!this.#active || /** @type {HTMLElement} */ (e.target).closest?.('.phead .ico,#egg-pause')) return;
    const now = this.#win.performance.now();
    const pt = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false, held: false, t0: now };
    this.#pt = pt;
    clearTimeout(this.#holdTimer);
    this.#holdTimer = setTimeout(() => {
      if (this.#pt === pt && !pt.moved && !this.#over && !this.#paused) {
        pt.held = true;
        this.#emit('egg.hold', { on: true });
      }
    }, 450);
  }

  /** @param {PointerEvent} e */
  #move(e) {
    const pt = this.#pt;
    if (!this.#active || !pt) return;
    pt.dx += e.clientX - pt.x;
    pt.dy += e.clientY - pt.y;
    pt.x = e.clientX;
    pt.y = e.clientY;
    if (!pt.moved && Math.hypot(e.clientX - pt.sx, e.clientY - pt.sy) > 12) {
      pt.moved = true;
      clearTimeout(this.#holdTimer);
      if (pt.held) {
        pt.held = false;
        this.#emit('egg.hold', { on: false });
      }
    }
  }

  /** @param {PointerEvent} e */
  #up(e) {
    const pt = this.#pt;
    if (!this.#active || !pt) return;
    clearTimeout(this.#holdTimer);
    this.#pt = null;
    if (this.#over || this.#paused) {
      if (e.type === 'pointerup' && !pt.moved && !/** @type {HTMLElement} */ (e.target).closest?.('#egg-pause')) {
        this.#emit(this.#paused ? 'egg.resume' : 'egg.restart');
      }
      return;
    }
    if (pt.held) {
      this.#emit('egg.hold', { on: false });
    } else if (!pt.moved && e.type === 'pointerup' && this.#win.performance.now() - pt.t0 < 450) {
      this.#emit('egg.tap', { x: e.clientX - this.#s.canvas.getBoundingClientRect().left, y: e.clientY });
    }
  }
}
