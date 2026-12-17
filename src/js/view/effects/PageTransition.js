/**
 * 頁面轉場：舊畫面與新畫面一起左右滑動，背景色同時漸變。
 * 轉場可以隨時被新的切換打斷，從目前的位置接著換方向。
 */
export class PageTransition {
  #doc;
  #win;
  /** 進行中的轉場數 */
  #running = 0;

  /** @param {Document} doc */
  constructor(doc) {
    this.#doc = doc;
    this.#win = /** @type {Window} */ (doc.defaultView);
  }

  /** 是否可以播放（有舊畫面、瀏覽器支援、沒有要求減少動態） */
  get available() {
    const root = this.#doc.getElementById('root');
    return !!(root && root.animate && this.#doc.getElementById('main')
      && !this.#win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * @param {() => void} change 換上新畫面
   * @param {number} dir 1：新畫面從右邊進來；-1：從左邊
   */
  run(change, dir) {
    const doc = this.#doc;
    const win = this.#win;
    const root = /** @type {HTMLElement} */ (doc.getElementById('root'));
    const old = /** @type {HTMLElement} */ (doc.getElementById('main'));
    const de = doc.documentElement;
    const y = win.scrollY;
    const st = /** @type {HTMLElement} */ (doc.getElementById('stage')).getBoundingClientRect();
    let rx = 0;
    try {
      rx = new win.DOMMatrix(win.getComputedStyle(root).transform).m41 || 0; // 目前畫面被滑到哪裡
    } catch {
      rx = 0;
    }
    root.getAnimations().forEach(a => {
      a.oncancel = null;
      a.onfinish = null;
      a.cancel();
    });
    const ghost = doc.createElement('div');
    ghost.className = 'ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.left = st.left + 'px';
    ghost.style.width = st.width + 'px';
    const g = /** @type {HTMLElement} */ (old.cloneNode(true));
    g.removeAttribute('id');
    g.classList.remove('enter');
    g.style.transform = `translateY(${-y}px)`;
    ghost.appendChild(g);
    doc.body.appendChild(ghost);
    change();
    win.scrollTo(0, 0);
    de.classList.add('xit');
    this.#running++;
    const done = () => {
      ghost.remove();
      if (--this.#running <= 0) {
        this.#running = 0;
        de.classList.remove('xit');
      }
    };
    /** @type {KeyframeAnimationOptions} */
    const o = { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' };
    const ga = ghost.animate([{ transform: `translateX(${rx}px)` }, { transform: `translateX(${-dir * st.width}px)` }], o);
    ga.onfinish = done;
    ga.oncancel = done;
    const a = root.animate([{ transform: `translateX(${dir * st.width}px)` }, { transform: 'translateX(0)' }], o);
    a.onfinish = () => a.cancel();
  }
}
