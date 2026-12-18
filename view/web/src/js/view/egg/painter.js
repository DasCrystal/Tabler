import { ICON_PATHS } from '../icons.js';

/** @type {Record<string, HTMLImageElement>} 圖示圖片快取（名稱＋顏色＋實心） */
const cache = {};

/**
 * 把線條圖示轉成圖片（畫布用）。
 * @param {string} name
 * @param {string} color
 * @param {boolean} [fill]
 */
function iconImage(name, color, fill) {
  const key = name + '|' + color + (fill ? 'f' : '');
  if (cache[key]) return cache[key];
  const im = new Image();
  im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 20 20" fill="${fill ? color : 'none'}" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`);
  return (cache[key] = im);
}

/**
 * @typedef {object} IconOptions
 * @property {number} [a] 不透明度
 * @property {number} [rot] 旋轉（弧度）
 * @property {number} [sx] 水平縮放（翻牌）
 * @property {number} [sy]
 * @property {boolean} [fill] 實心
 */

/**
 * @typedef {object} Painter 彩蛋畫布的繪圖工具：所有東西都用單色圖示畫
 * @property {CanvasRenderingContext2D} g
 * @property {number} W
 * @property {number} H
 * @property {number} top 遊戲區上緣（以上是標題列）
 * @property {(name: string, x: number, y: number, size: number, o?: IconOptions) => void} icon 以 (x, y) 為中心畫圖示
 * @property {(name: string, x: number, y: number, w: number, h: number, a?: number, fill?: boolean) => void} rect 把圖示拉成長方形
 * @property {(n: number) => void} lives 右上角的生命
 * @property {() => void} clear
 */

/**
 * @param {HTMLCanvasElement} canvas
 * @param {string} color 圖示顏色
 * @param {number} top
 * @returns {Painter}
 */
export function createPainter(canvas, color, top) {
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const ready = im => im.complete && im.naturalWidth;
  /** @type {Painter} */
  const p = {
    g, W, H, top,
    icon(name, x, y, s, o = {}) {
      const im = iconImage(name, color, o.fill);
      if (!ready(im)) return;
      g.save();
      g.globalAlpha = Math.max(0, Math.min(1, o.a ?? 1));
      g.translate(x, y);
      if (o.rot) g.rotate(o.rot);
      g.scale(o.sx ?? 1, o.sy ?? 1);
      g.drawImage(im, -s / 2, -s / 2, s, s);
      g.restore();
    },
    rect(name, x, y, w, h, a = 1, fill) {
      const im = iconImage(name, color, fill);
      if (!ready(im)) return;
      g.save();
      g.globalAlpha = a;
      g.drawImage(im, x - w / 2, y - h / 2, w, h);
      g.restore();
    },
    lives(n) {
      for (let i = 0; i < n; i++) p.icon('heart', W - 24 - i * 24, top - 12, 18, { fill: true, a: 0.9 });
    },
    clear() {
      g.clearRect(0, 0, W, H);
    },
  };
  return p;
}
