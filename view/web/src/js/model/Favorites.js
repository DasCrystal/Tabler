import { Observable } from '../core/Observable.js';

/**
 * 我的最愛（UC-07 收藏課程）。
 *
 * 移除分兩步：先標記「待移除」（可復原），再由「永久刪除」確認後才真的移除。
 * 待移除清單只存在這次瀏覽，不存檔。
 */
export class Favorites extends Observable {
  #catalog;
  /** @type {string[]} */ #ids;
  /** @type {string[]} */ #pending = [];

  /**
   * @param {import('./CourseCatalog.js').CourseCatalog} catalog
   * @param {string[]} ids
   */
  constructor(catalog, ids) {
    super();
    this.#catalog = catalog;
    this.#ids = catalog.validIds(ids);
  }

  /** 收藏的課程 id（依收藏順序） */
  ids() {
    return [...this.#ids];
  }

  get count() {
    return this.#ids.length;
  }

  /** @param {string} id */
  has(id) {
    return this.#ids.includes(id);
  }

  /** 收藏的課程 */
  courses() {
    return this.#ids.map(id => this.#catalog.get(id)).filter(Boolean);
  }

  /** @param {string} id */
  isPending(id) {
    return this.#pending.includes(id);
  }

  /** 待移除、而且仍在收藏中的 id */
  pendingIds() {
    return this.#pending.filter(id => this.#ids.includes(id));
  }

  /** 沒有待移除的收藏 */
  liveIds() {
    return this.#ids.filter(id => !this.#pending.includes(id));
  }

  /**
   * 收藏或取消收藏。
   * @param {string} id
   * @returns {boolean} 是否變成已收藏
   */
  toggle(id) {
    const on = !this.has(id);
    this.#ids = on ? [...this.#ids, id] : this.#ids.filter(x => x !== id);
    this.#pending = this.#pending.filter(x => x !== id);
    this.notify({ type: 'favorites', change: on ? 'add' : 'remove', id });
    return on;
  }

  /** @param {string} id */
  markPending(id) {
    if (this.#pending.includes(id)) return;
    this.#pending = [...this.#pending, id];
    this.notify({ type: 'favorites', change: 'pending', id });
  }

  /** @param {string} id */
  undoPending(id) {
    this.#pending = this.#pending.filter(x => x !== id);
    this.notify({ type: 'favorites', change: 'undo', id });
  }

  /**
   * 永久移除所有待移除的收藏。
   * @returns {number} 移除的門數
   */
  purgePending() {
    const n = this.#pending.length;
    this.#ids = this.#ids.filter(x => !this.#pending.includes(x));
    this.#pending = [];
    this.notify({ type: 'favorites', change: 'purge' });
    return n;
  }
}
