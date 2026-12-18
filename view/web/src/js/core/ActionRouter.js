/**
 * 動作路由（Front Controller）。
 *
 * View 只回報「使用者想做什麼」（動作名稱與參數），由這裡找出負責的 Controller 方法。
 * 就像網頁 MVC 框架把網址對應到 Controller 的 action：
 *   View ──emit('plan.add', { id })──▶ ActionRouter ──▶ PlanController.add({ id })
 *
 * 每個動作只能有一個負責的 Controller，重複註冊會直接報錯，避免兩個地方同時改狀態。
 */
export class ActionRouter {
  /** @type {Map<string, (params: object) => void>} */
  #routes = new Map();
  /** @type {Array<(name: string) => void>} */
  #after = [];

  /**
   * 註冊一個動作。
   * @param {string} name 動作名稱，慣例為「功能.動詞」，例如 'plan.add'
   * @param {(params: object) => void} handler
   */
  register(name, handler) {
    if (this.#routes.has(name)) throw new Error(`動作「${name}」重複註冊`);
    if (typeof handler !== 'function') throw new TypeError(`動作「${name}」沒有處理函式`);
    this.#routes.set(name, handler);
  }

  /**
   * 一次註冊多個動作。
   * @param {Record<string, (params: object) => void>} table
   */
  registerAll(table) {
    for (const [name, handler] of Object.entries(table)) this.register(name, handler);
  }

  /**
   * 每次分派完成後要做的事，例如把 Model 的變更畫到畫面上。
   * @param {(name: string) => void} fn
   */
  afterDispatch(fn) {
    this.#after.push(fn);
  }

  /** @param {string} name */
  has(name) {
    return this.#routes.has(name);
  }

  /** 目前註冊的所有動作名稱（給文件與測試用）。 */
  names() {
    return [...this.#routes.keys()];
  }

  /**
   * 分派一個動作。
   * @param {string} name
   * @param {object} [params]
   * @returns {boolean} 有沒有 Controller 處理
   */
  dispatch(name, params = {}) {
    const handler = this.#routes.get(name);
    if (!handler) return false;
    try {
      handler(params);
    } finally {
      for (const fn of this.#after) fn(name);
    }
    return true;
  }
}
