import { GameModel } from './GameModel.js';

/**
 * e-profolio：疊資料夾。資料夾左右移動，點一下放下；沒對準的部分會被切掉，完全沒疊到就結束。
 */
export class StackGame extends GameModel {
  /** 每層高度 */
  static BLOCK_HEIGHT = 34;

  constructor(field, random) {
    super(field, random);
    const base = { x: this.W / 2, w: Math.min(220, this.W * 0.6) };
    this.level = 1;
    this.drops = 0;
    /** @type {Array<{x: number, w: number}>} 已疊好的資料夾 */
    this.blocks = [{ ...base }];
    /** 鏡頭往上移的距離 */
    this.camera = 0;
    /** 正在移動的資料夾 */
    this.current = this.#nextBlock(base.w);
    this.dir = 1;
  }

  /** @param {number} w */
  #nextBlock(w) {
    return { x: w / 2 + 10, w };
  }

  /** 每層高度（畫面用） */
  get blockHeight() {
    return StackGame.BLOCK_HEIGHT;
  }

  /**
   * 第 i 層的畫面 y 座標（尚未加上鏡頭位移）。
   * @param {number} i
   */
  rowY(i) {
    return this.H - 90 - i * StackGame.BLOCK_HEIGHT * 0.92;
  }

  update(dt) {
    const cur = this.current;
    cur.x += this.dir * (170 + this.level * 28) * dt;
    if (cur.x > this.W - cur.w / 2 - 10) {
      cur.x = this.W - cur.w / 2 - 10;
      this.dir = -1;
    }
    if (cur.x < cur.w / 2 + 10) {
      cur.x = cur.w / 2 + 10;
      this.dir = 1;
    }
    const target = Math.max(0, this.blocks.length * StackGame.BLOCK_HEIGHT * 0.92 - this.H * 0.42);
    this.camera += (target - this.camera) * Math.min(1, dt * 5);
  }

  tap() {
    const cur = this.current;
    const top = this.blocks[this.blocks.length - 1];
    const l = Math.max(cur.x - cur.w / 2, top.x - top.w / 2);
    const r = Math.min(cur.x + cur.w / 2, top.x + top.w / 2);
    const overlap = r - l;
    if (overlap <= 6) {
      this.end();
      return;
    }
    const perfect = Math.abs(cur.x - top.x) < 6;
    const w = perfect ? cur.w : overlap;
    const x = perfect ? top.x : (l + r) / 2;
    this.blocks.push({ x, w });
    this.drops++;
    this.addPoint();
    if (this.drops % 8 === 0) this.level++;
    this.current = this.#nextBlock(w);
    this.current.x = this.dir > 0 ? this.current.w / 2 + 10 : this.W - this.current.w / 2 - 10;
  }
}
