const KEY = 'egg-best';

/**
 * 彩蛋遊戲各頁的最高分（存在瀏覽器）。
 */
export class EggScores {
  #store;
  /** @type {Record<string, number>} */
  #best;

  /** @param {import('../infra/storage.js').KeyValueStore} store */
  constructor(store) {
    this.#store = store;
    const saved = store.read(KEY, {});
    this.#best = saved && typeof saved === 'object' ? { ...saved } : {};
  }

  /** @param {string} page */
  best(page) {
    return this.#best[page] || 0;
  }

  /**
   * 記錄分數，破紀錄就存檔。
   * @param {string} page
   * @param {number} score
   * @returns {number} 目前最高分
   */
  record(page, score) {
    if (score > this.best(page)) {
      this.#best[page] = score;
      this.#store.write(KEY, this.#best);
    }
    return this.best(page);
  }
}
