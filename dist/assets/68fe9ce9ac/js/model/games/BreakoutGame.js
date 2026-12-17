import { GameModel } from './GameModel.js';

/**
 * 登入：打磚塊。左右滑動帶著擋板移動，點一下發球；球掉下去扣生命。
 */
export class BreakoutGame extends GameModel {
  constructor(field, random) {
    super(field, random);
    this.level = 1;
    this.lives = 3;
    this.paddle = { x: this.W / 2, w: 112 };
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, stuck: true };
    /** @type {Array<{x: number, y: number, w: number, h: number, r: number}>} r 為第幾排 */
    this.bricks = [];
    this.#setup();
  }

  /** 擋板的 y 座標 */
  get paddleY() {
    return this.H - 70;
  }

  /** 球速 */
  get speed() {
    return 300 + this.level * 22;
  }

  #setup() {
    const rows = Math.min(3 + Math.floor(this.level / 2), 7);
    const cols = Math.min(9, Math.floor((this.W - 24) / 40));
    const bw = (this.W - 24) / cols;
    this.bricks = [];
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        if ((r * 7 + k * 3 + this.level) % 5 !== 0) {
          this.bricks.push({ x: 12 + bw * (k + 0.5), y: this.top + 34 + r * 34, w: bw, h: 30, r });
        }
      }
    }
    this.ball.stuck = true;
  }

  update(dt, drag) {
    const { paddle, ball } = this;
    const py = this.paddleY;
    if (drag) paddle.x += drag.x;
    paddle.x = Math.max(paddle.w / 2, Math.min(this.W - paddle.w / 2, paddle.x));
    if (ball.stuck) {
      ball.x = paddle.x;
      ball.y = py - 20;
      return;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < 10) {
      ball.x = 10;
      ball.vx = Math.abs(ball.vx);
    }
    if (ball.x > this.W - 10) {
      ball.x = this.W - 10;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y < this.top - 6) {
      ball.y = this.top - 6;
      ball.vy = Math.abs(ball.vy);
    }
    if (ball.vy > 0 && ball.y > py - 24 && ball.y < py - 4 && Math.abs(ball.x - paddle.x) < paddle.w / 2 + 8) {
      const a = (ball.x - paddle.x) / (paddle.w / 2);
      const v = Math.min(this.speed * 1.4, Math.hypot(ball.vx, ball.vy));
      ball.vx = Math.sin(a) * v;
      ball.vy = -Math.cos(a) * v;
    }
    for (const b of this.bricks) {
      if (Math.abs(ball.x - b.x) < b.w / 2 + 8 && Math.abs(ball.y - b.y) < b.h / 2 + 8) {
        const ox = b.w / 2 + 8 - Math.abs(ball.x - b.x);
        const oy = b.h / 2 + 8 - Math.abs(ball.y - b.y);
        if (ox < oy) ball.vx *= -1;
        else ball.vy *= -1;
        this.bricks = this.bricks.filter(q => q !== b);
        this.addPoint();
        break;
      }
    }
    if (!this.bricks.length) {
      this.level++;
      this.#setup();
    }
    if (ball.y > this.H + 20) {
      this.lives--;
      ball.stuck = true;
      if (this.lives <= 0) this.end();
    }
  }

  tap() {
    const { ball } = this;
    if (!ball.stuck) return;
    ball.stuck = false;
    const a = this.rnd(-0.35, 0.35);
    ball.vx = Math.sin(a) * this.speed;
    ball.vy = -Math.cos(a) * this.speed;
  }
}
