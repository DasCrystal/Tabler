import { GAME_HINTS, GAMES } from '../model/games/index.js';
import { Controller } from './Controller.js';

/** 遊戲結束後要等多久才能點畫面重新開始（避免連點誤觸） */
const RESTART_DELAY = 600;
/** 分數達到多少開始在頁首顯示最高分 */
const SHOW_BEST_FROM = 3;

/**
 * 彩蛋小遊戲：點頁首的大圖示進入，每頁一款遊戲，再點一次、返回手勢或 Esc 離開。
 *
 * 這裡把 View 回報的輸入（每一幀、單點、長按、暫停）交給遊戲 Model，
 * 遊戲回報得分與結束時更新頁首與最高分。進行中暫停頁面重畫。
 */
export class EggController extends Controller {
  #on = false;
  /** @type {string|null} */
  #page = null;
  /** @type {{width: number, height: number, top: number}|null} */
  #field = null;
  /** @type {import('../model/games/GameModel.js').GameModel|null} */
  #game = null;
  /** @type {(() => void)|null} */
  #unsubscribe = null;
  /** @type {{t: number}|null} 結束的時間 */
  #over = null;
  #paused = false;
  #now;

  /**
   * @param {import('./Controller.js').Context} ctx
   * @param {{now?: () => number}} [o] 時鐘（測試時可替換）
   */
  constructor(ctx, { now = () => performance.now() } = {}) {
    super(ctx);
    this.#now = now;
  }

  actions() {
    return {
      'egg.toggle': () => (this.#on ? this.exit() : this.enter()),
      'egg.exit': () => this.exit(),
      'egg.frame': p => this.frame(p),
      'egg.tap': p => this.tap(p),
      'egg.hold': p => this.hold(p),
      'egg.pause': () => this.togglePause(),
      'egg.resume': () => this.#setPaused(false),
      'egg.restart': () => this.restart(),
    };
  }

  get active() {
    return this.#on;
  }

  enter() {
    if (this.#on) return;
    const { ui, session } = this.m;
    const page = ui.pageFor(session.isLoggedIn);
    if (!GAMES[page]) return;
    this.view.closeOverlays();
    const field = this.view.egg.start({ hint: GAME_HINTS[page] });
    if (!field) return;
    this.#on = true;
    this.#page = page;
    this.#field = field;
    this.#over = null;
    this.#paused = false;
    this.app.suspend(true);
    this.#newGame();
  }

  exit() {
    if (!this.#on) return;
    this.#on = false;
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#game = null;
    this.view.egg.stop();
    this.app.suspend(false);
  }

  /** @param {{dt: number, drag: {x: number, y: number}|null}} p */
  frame({ dt, drag }) {
    if (!this.#on || this.#paused || this.#over) return;
    this.#game.update(dt, drag ?? null);
  }

  /** @param {{x: number, y: number}} p */
  tap({ x, y }) {
    if (!this.#on || this.#paused || this.#over) return;
    this.#game.tap(x, y);
  }

  /** @param {{on: boolean}} p */
  hold({ on }) {
    if (!this.#on || (on && (this.#paused || this.#over))) return;
    this.#game.hold(on);
  }

  togglePause() {
    if (!this.#on || this.#over) return;
    this.#setPaused(!this.#paused);
  }

  restart() {
    if (!this.#on || !this.#over || this.#now() - this.#over.t <= RESTART_DELAY) return;
    this.#over = null;
    this.#paused = false;
    this.view.egg.setOver(false);
    this.view.egg.setScore(0, null);
    this.view.egg.setHint(GAME_HINTS[this.#page]);
    this.#newGame();
  }

  /** @param {boolean} on */
  #setPaused(on) {
    if (!this.#on || this.#over || this.#paused === on) return;
    this.#paused = on;
    if (on) this.#game.hold(false);
    this.view.egg.setPaused(on);
  }

  #newGame() {
    this.#unsubscribe?.();
    const Game = GAMES[this.#page];
    const game = new Game(this.#field);
    this.#game = game;
    this.#unsubscribe = game.subscribe(change => {
      if (change.type === 'score') this.#scored(game.score);
      else if (change.type === 'end') this.#ended();
    });
    this.view.egg.show(game);
  }

  /** @param {number} score */
  #scored(score) {
    const best = this.m.eggScores.record(this.#page, score);
    this.view.egg.setScore(score, score >= SHOW_BEST_FROM ? best : null);
  }

  #ended() {
    if (this.#over || this.#paused) return;
    this.#over = { t: this.#now() };
    this.view.egg.setOver(true);
  }
}
