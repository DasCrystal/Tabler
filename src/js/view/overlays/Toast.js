/**
 * 畫面下方的短暫訊息（2.8 秒後消失）。同一時間只有一則，新的會取代舊的。
 */
export class Toast {
  #doc;
  #timer = 0;

  /** @param {Document} doc */
  constructor(doc) {
    this.#doc = doc;
  }

  /**
   * @param {string} message
   * @param {string} page 配色用的頁面
   */
  show(message, page) {
    let t = this.#doc.querySelector('.toast');
    if (t) t.remove();
    t = this.#doc.createElement('div');
    t.className = 'toast';
    t.dataset.page = page;
    t.setAttribute('role', 'status');
    t.textContent = message;
    this.#doc.body.appendChild(t);
    clearTimeout(this.#timer);
    const el = t;
    this.#timer = setTimeout(() => el.remove(), 2800);
  }
}
