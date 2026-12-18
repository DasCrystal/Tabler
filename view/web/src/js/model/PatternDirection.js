import { Observable } from '../core/Observable.js';

const KEY = 'bgstep';

/**
 * 背景花紋的漂移方向。每次開啟或切換頁面，方向順時針轉 45 度（8 個方向）。
 * 開啟時的方向會存起來，下次開啟從下一個方向開始。
 */
export class PatternDirection extends Observable {
  #step;

  /** @param {import('../infra/storage.js').KeyValueStore} store */
  constructor(store) {
    super();
    const last = parseInt(store.readText(KEY) || '-1', 10);
    this.#step = Number.isFinite(last) ? (last + 1) % 8 : 0;
    store.write(KEY, this.#step);
  }

  /** 已轉過幾次 45 度（切換頁面後會一直累加） */
  get step() {
    return this.#step;
  }

  /** 目前方向（弧度） */
  get angle() {
    return this.#step * Math.PI / 4;
  }

  /** 順時針轉 45 度 */
  turn() {
    this.#step += 1;
    this.notify({ type: 'pattern' });
  }
}
