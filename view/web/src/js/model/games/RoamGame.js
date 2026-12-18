import { GameModel } from './GameModel.js';

/**
 * 帳號：吃鑰匙、閃危險。滑動帶著人移動吃鑰匙；原地長按讓危險物變慢（會消耗能量）。
 */
export class RoamGame extends GameModel {
  constructor(field, random) {
    super(field, random);
    this.level = 1;
    this.lives = 3;
    /** 受傷後的無敵秒數 */
    this.invincible = 0;
    /** 放慢能量 0–1 */
    this.energy = 1;
    this.slow = false;
    this.player = { x: this.W / 2, y: this.H * 0.65 };
    /** @type {Array<{x: number, y: number}>} */
    this.keys = [];
    /** @type {Array<{x: number, y: number, vx: number, vy: number}>} */
    this.hazards = [];
    this.#setup();
  }

  /**
   * 透視縮放：越下面（越近）越大。
   * @param {number} y
   */
  perspective(y) {
    return 0.6 + 0.75 * Math.max(0, (y - this.top) / (this.H - this.top));
  }

  #randomPoint() {
    return { x: this.rnd(30, this.W - 30), y: this.rnd(this.top + 30, this.H - 30) };
  }

  #setup() {
    this.keys = Array.from({ length: 3 + Math.min(this.level, 4) }, () => this.#randomPoint());
    this.hazards = [];
    for (let i = 0; i < 2 + this.level; i++) {
      let q = this.#randomPoint();
      while (Math.hypot(q.x - this.player.x, q.y - this.player.y) < 150) q = this.#randomPoint();
      const a = this.rnd(0, 6.28);
      const v = 70 + this.level * 10;
      this.hazards.push({ x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v });
    }
  }

  hold(on) {
    this.slow = on;
  }

  update(dt, drag) {
    const p = this.player;
    if (drag) {
      p.x += drag.x;
      p.y += drag.y;
    }
    p.x = Math.max(14, Math.min(this.W - 14, p.x));
    p.y = Math.max(this.top, Math.min(this.H - 14, p.y));
    const factor = this.slow && this.energy > 0 ? 0.3 : 1;
    this.energy = Math.max(0, Math.min(1, this.energy + (this.slow ? -0.45 : 0.2) * dt));
    this.invincible = Math.max(0, this.invincible - dt);
    this.hazards.forEach(h => {
      h.x += h.vx * dt * factor;
      h.y += h.vy * dt * factor;
      if (h.x < 12 || h.x > this.W - 12) h.vx *= -1;
      if (h.y < this.top || h.y > this.H - 12) h.vy *= -1;
      if (this.invincible <= 0 && Math.hypot(h.x - p.x, h.y - p.y) < 24 * this.perspective(p.y)) {
        this.lives--;
        this.invincible = 1.2;
      }
    });
    this.keys = this.keys.filter(k => {
      if (Math.hypot(k.x - p.x, k.y - p.y) < 30 * this.perspective(p.y)) {
        this.addPoint();
        return false;
      }
      return true;
    });
    if (!this.keys.length) {
      this.level++;
      this.#setup();
    }
    if (this.lives <= 0) this.end();
  }
}
