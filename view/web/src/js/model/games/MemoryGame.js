import { GameModel } from './GameModel.js';

/** 牌面（圖示名稱） */
export const MEMORY_FACES = Object.freeze(['search', 'cal', 'heart', 'user', 'folder', 'doc', 'clock', 'mail', 'key', 'trash',
  'swap', 'copy', 'sort', 'check', 'calPlus', 'calMinus', 'login', 'logout', 'layers', 'book']);

/**
 * iClass：翻牌配對。開局先亮牌，蓋回後點兩張牌找出相同圖示；不配對的兩張會自己蓋回，也可以直接點第三張。
 * 沒有結束條件，全部配對完進下一關。
 */
export class MemoryGame extends GameModel {
  constructor(field, random) {
    super(field, random);
    this.level = 1;
    /** @type {Array<{name: string, x: number, y: number, s: number, flip: number, want: number, matched: boolean}>} */
    this.cards = [];
    /** @type {MemoryGame['cards']} 目前翻開、還沒配對的牌 */
    this.selected = [];
    /** 開局亮牌的剩餘秒數 */
    this.preview = 0;
    /** 進下一關前的等待秒數 */
    this.next = 0;
    /** 不配對時自動蓋回的倒數秒數 */
    this.mismatch = 0;
    this.#setup();
  }

  #setup() {
    const pairs = Math.min(2 + this.level, 12);
    const names = this.shuffle(MEMORY_FACES).slice(0, pairs);
    const deck = this.shuffle([...names, ...names]);
    const n = deck.length;
    const aw = this.W - 24;
    const ah = this.H - this.top - 24;
    let best = { s: 0, cols: 2 };
    for (let cols = 2; cols <= 6; cols++) {
      const rows = Math.ceil(n / cols);
      const s = Math.min(aw / cols, ah / rows);
      if (s > best.s) best = { s, cols };
    }
    const rows = Math.ceil(n / best.cols);
    const s = Math.min(best.s, 110);
    const ox = (this.W - best.cols * s) / 2;
    const oy = this.top + (ah - rows * s) / 2 + 6;
    this.cards = deck.map((name, i) => ({
      name, s,
      x: ox + (i % best.cols + 0.5) * s,
      y: oy + (Math.floor(i / best.cols) + 0.5) * s,
      flip: 1, want: 1, matched: false,
    }));
    this.preview = Math.max(0.7, 2.4 - this.level * 0.12);
    this.selected = [];
    this.next = 0;
    this.mismatch = 0;
  }

  #closeSelected() {
    this.selected.forEach(k => { k.want = 0; });
    this.selected = [];
    this.mismatch = 0;
  }

  update(dt) {
    this.cards.forEach(k => {
      k.flip += Math.sign(k.want - k.flip) * Math.min(Math.abs(k.want - k.flip), dt * 9);
    });
    if (this.preview > 0) {
      this.preview -= dt;
      if (this.preview <= 0) this.cards.forEach(k => { k.want = 0; });
    }
    if (this.mismatch > 0) {
      this.mismatch -= dt;
      if (this.mismatch <= 0 && this.selected.length === 2) this.#closeSelected();
    }
    if (this.next > 0) {
      this.next -= dt;
      if (this.next <= 0) {
        this.level++;
        this.#setup();
      }
    }
  }

  tap(x, y) {
    if (this.preview > 0 || this.next > 0) return;
    const k = this.cards.find(c => !c.matched && c.want === 0 && Math.abs(x - c.x) < c.s / 2 && Math.abs(y - c.y) < c.s / 2);
    if (!k) return;
    if (this.selected.length === 2) this.#closeSelected();
    k.want = 1;
    this.selected.push(k);
    if (this.selected.length === 2) {
      const [a, b] = this.selected;
      if (a.name === b.name) {
        a.matched = b.matched = true;
        this.selected = [];
        this.addPoint();
        if (this.cards.every(q => q.matched)) this.next = 0.45;
      } else {
        this.mismatch = 1.1;
      }
    }
  }
}
