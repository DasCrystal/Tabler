/**
 * 觀察者模式（Observer）。
 *
 * Model 繼承它：狀態改變時呼叫 notify()，訂閱者（Controller）就會收到通知。
 * Model 只知道「有人在聽」，不知道是誰在聽，也不知道畫面長什麼樣子。
 */
export class Observable {
  #listeners = new Set();

  /**
   * 訂閱變更。
   * @param {(change: {type: string}, source: Observable) => void} listener
   * @returns {() => void} 取消訂閱
   */
  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /**
   * 通知所有訂閱者。
   * @param {{type: string}} change 這次改了什麼，例如 { type: 'plan' }
   */
  notify(change) {
    for (const listener of [...this.#listeners]) listener(change, this);
  }
}
