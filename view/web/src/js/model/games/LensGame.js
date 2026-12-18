import { GameModel } from './GameModel.js';

/**
 * 查課：放大鏡找書。滑動帶著放大鏡移動，找到書後點一下它；點錯扣 3 秒，時間到結束。
 */
export class LensGame extends GameModel {
  /** 放大鏡半徑 */
  static RADIUS = 84;

  constructor(field, random) {
    super(field, random);
    this.level = 1;
    /** @type {Array<{x: number, y: number, z: number}>} z 為遠近（0–1） */
    this.items = [];
    /** 書在 items 中的位置 */
    this.target = 0;
    /** 剩餘秒數 */
    this.timeLeft = 0;
    this.lens = { x: this.W / 2, y: this.H / 2 };
    /** 點錯時的 × 動畫（秒） */
    this.flash = 0;
    this.#setup();
  }

  #setup() {
    const n = Math.min(120, 16 + this.level * 5);
    this.items = [];
    for (let i = 0; i < n; i++) {
      this.items.push({ x: this.rnd(30, this.W - 30), y: this.rnd(this.top + 24, this.H - 30), z: this.random() });
    }
    this.target = Math.floor(this.random() * n);
    this.timeLeft = Math.max(9, 26 - this.level);
  }

  /** 放大鏡半徑（畫面用） */
  get radius() {
    return LensGame.RADIUS;
  }

  update(dt, drag) {
    if (drag) {
      this.lens.x = Math.max(10, Math.min(this.W - 10, this.lens.x + drag.x));
      this.lens.y = Math.max(this.top, Math.min(this.H - 10, this.lens.y + drag.y));
    }
    this.timeLeft -= dt;
    this.flash = Math.max(0, this.flash - dt);
    if (this.timeLeft <= 0) this.end();
  }

  tap() {
    const it = this.items[this.target];
    if (Math.hypot(it.x - this.lens.x, it.y - this.lens.y) < LensGame.RADIUS * 0.6) {
      this.addPoint();
      this.level++;
      this.#setup();
    } else {
      this.timeLeft -= 3;
      this.flash = 0.6;
    }
  }
}
