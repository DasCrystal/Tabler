import { GameModel } from './GameModel.js';

/**
 * 最愛：愛心節拍。外圈縮到愛心大小時點一下；太早、太晚或漏掉都扣生命。
 */
export class BeatGame extends GameModel {
  constructor(field, random) {
    super(field, random);
    this.level = 1;
    this.hits = 0;
    this.lives = 3;
    /** @type {Array<{x: number, y: number, age: number}>} */
    this.rings = [];
    this.next = 0;
    /** 點中後的擴散動畫 @type {Array<{x: number, y: number, t: number}>} */
    this.bursts = [];
  }

  /** 外圈縮到愛心大小所需秒數 */
  get duration() {
    return Math.max(0.7, 1.5 - this.level * 0.06);
  }

  /** 同時出現的愛心數 */
  get maxRings() {
    return Math.min(4, 1 + Math.floor(this.level / 3));
  }

  update(dt) {
    this.rings.forEach(r => { r.age += dt; });
    this.bursts.forEach(f => { f.t -= dt; });
    this.bursts = this.bursts.filter(f => f.t > 0);
    this.next -= dt;
    if (this.rings.length < this.maxRings && this.next <= 0) {
      this.rings.push({ x: this.rnd(60, this.W - 60), y: this.rnd(this.top + 60, this.H - 90), age: 0 });
      this.next = this.duration * 0.55;
    }
    this.rings = this.rings.filter(r => {
      if (r.age > this.duration * 1.14) {
        this.lives--;
        return false;
      }
      return true;
    });
    if (this.lives <= 0) this.end();
  }

  tap() {
    let best = null;
    let gap = 1e9;
    this.rings.forEach(r => {
      const d = Math.abs(r.age - this.duration);
      if (d < gap) {
        gap = d;
        best = r;
      }
    });
    if (!best) return;
    if (gap < this.duration * 0.15) {
      this.rings = this.rings.filter(r => r !== best);
      this.bursts.push({ x: best.x, y: best.y, t: 0.5 });
      this.hits++;
      this.addPoint();
      if (this.hits % 10 === 0) this.level++;
    } else {
      // 點錯扣一條命，這個圈直接消失（重構前把圈標成逾時，下一幀又因逾時再扣一條）
      this.lives--;
      this.rings = this.rings.filter(r => r !== best);
    }
  }
}
