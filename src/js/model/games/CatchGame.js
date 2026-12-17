import { GameModel } from './GameModel.js';

/**
 * 課表：透視車道接課表。左右滑動帶著課表移動，接住「加入」、避開「移除」；點一下開護盾。
 */
export class CatchGame extends GameModel {
  constructor(field, random) {
    super(field, random);
    this.level = 1;
    this.good = 0;
    this.lives = 3;
    /** 玩家所在車道位置（-2.4 到 2.4） */
    this.lane = 0;
    /** @type {Array<{l: number, t: number, bad: boolean}>} l 車道，t 由遠到近 0–1 */
    this.items = [];
    this.spawn = 0;
    /** 護盾剩餘秒數 */
    this.shield = 0;
    /** 護盾冷卻秒數 */
    this.cooldown = 0;
    /** 被打中的晃動動畫秒數 */
    this.hit = 0;
  }

  /** 一個車道在畫面上的寬度 */
  get laneWidth() {
    return this.W * 0.19;
  }

  update(dt, drag) {
    if (drag) this.lane = Math.max(-2.4, Math.min(2.4, this.lane + drag.x / this.laneWidth));
    this.shield = Math.max(0, this.shield - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.hit = Math.max(0, this.hit - dt);
    this.spawn -= dt;
    if (this.spawn <= 0) {
      const l = Math.floor(this.rnd(-2, 3));
      const bad = this.random() < Math.min(0.45, 0.2 + this.level * 0.02);
      this.items.push({ l, t: 0, bad });
      this.spawn = Math.max(0.35, 1.1 - this.level * 0.05);
    }
    const v = 0.28 + this.level * 0.035;
    this.items.forEach(it => { it.t += dt * v; });
    this.items = this.items.filter(it => {
      if (it.t < 1) return true;
      if (Math.abs(it.l - this.lane) < 0.62) {
        if (it.bad) {
          if (this.shield <= 0) {
            this.lives--;
            this.hit = 0.5;
          }
        } else {
          this.good++;
          this.addPoint();
          if (this.good % 12 === 0) this.level++;
        }
      }
      return false;
    });
    if (this.lives <= 0) this.end();
  }

  tap() {
    if (this.cooldown <= 0) {
      this.shield = 1.2;
      this.cooldown = 4;
    }
  }
}
