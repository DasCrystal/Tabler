import { ICON_PATHS } from '../icons.js';

/** 花紋一格的大小（px） */
const TILE = 72;

/**
 * 整頁背景：頁面主色＋頁面圖示花紋。
 *
 * 花紋是遮罩，顏色由 CSS 的 --b1 決定，所以會跟背景色一起漸變。
 * 花紋自己在背景緩慢漂移，不跟著頁面捲動；每次進入或切換頁面，漂移方向順時針轉 45 度。
 */
export class Background {
  #doc;
  #win;
  #bg;
  /** 目前方向與目標方向（弧度），方向改變時慢慢轉過去 */
  #drift;

  /**
   * @param {Document} doc
   * @param {number} angle 開啟時的漂移方向（弧度）
   */
  constructor(doc, angle) {
    this.#doc = doc;
    this.#win = /** @type {Window} */ (doc.defaultView);
    this.#bg = /** @type {HTMLElement} */ (doc.getElementById('bg'));
    this.#drift = { x: 0, y: 0, a: angle, ta: angle, t: this.#win.performance.now() };
    if (!this.#win.matchMedia('(prefers-reduced-motion: reduce)').matches) this.#win.requestAnimationFrame(this.#tick);
  }

  /**
   * 換成某頁的配色與花紋。
   * @param {string} page 配色
   * @param {string} icon 花紋圖示
   */
  paint(page, icon) {
    const bg = this.#bg;
    bg.dataset.page = page;
    const main = this.#doc.getElementById('main');
    const bg0 = main ? this.#win.getComputedStyle(main).getPropertyValue('--bg0').trim() : '';
    this.#doc.documentElement.style.backgroundColor = bg0;
    this.#doc.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', bg0));
    if (bg.dataset.icon !== icon) {
      bg.dataset.icon = icon;
      bg.style.setProperty('--pat', pattern(icon));
    }
  }

  /**
   * 改變漂移方向。
   * @param {number} angle 弧度
   */
  turnTo(angle) {
    this.#drift.ta = angle;
  }

  /** @param {number} t */
  #tick = t => {
    const d = this.#drift;
    const dt = Math.min(0.1, (t - d.t) / 1000);
    d.t = t;
    d.a += (d.ta - d.a) * Math.min(1, dt * 5);
    d.x = (d.x + Math.cos(d.a) * 7 * dt) % TILE;
    d.y = (d.y + Math.sin(d.a) * 7 * dt) % TILE;
    const st = this.#bg.style;
    st.setProperty('--dx', d.x.toFixed(2) + 'px');
    st.setProperty('--dy', d.y.toFixed(2) + 'px');
    this.#win.requestAnimationFrame(this.#tick);
  };
}

/**
 * 花紋圖片：一格兩個圖示，一正一斜。
 * @param {string} icon
 */
function pattern(icon) {
  const g = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r} 10 10)" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[icon]}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}">${g(8, 8, -12)}${g(44, 44, 12)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
