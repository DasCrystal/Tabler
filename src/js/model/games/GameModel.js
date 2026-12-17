import { Observable } from '../../core/Observable.js';

/**
 * 彩蛋小遊戲的規則與狀態（Model）。
 *
 * 每款遊戲只管「發生了什麼」：物件位置、分數、生命、關卡。畫面由 view/egg/renderers.js 依狀態繪製，
 * 輸入（滑動、單點、長按）與遊戲迴圈由 EggController 負責。
 *
 * 遊戲用 notify 回報兩件事：{ type: 'score', score } 得分，{ type: 'end' } 遊戲結束。
 */
export class GameModel extends Observable {
  /**
   * @param {{width: number, height: number, top: number}} field 遊戲區大小；top 以上是標題列
   * @param {() => number} [random] 亂數來源，測試時可固定
   */
  constructor({ width, height, top }, random = Math.random) {
    super();
    this.W = width;
    this.H = height;
    this.top = top;
    this.score = 0;
    this.random = random;
  }

  /** a 到 b 之間的亂數 */
  rnd(a, b) {
    return a + this.random() * (b - a);
  }

  /**
   * 洗牌，不改動原陣列。
   * @template T
   * @param {T[]} list
   * @returns {T[]}
   */
  shuffle(list) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /** 得一分 */
  addPoint() {
    this.score += 1;
    this.notify({ type: 'score', score: this.score });
  }

  /** 遊戲結束（時間到或生命歸零） */
  end() {
    this.notify({ type: 'end' });
  }

  /**
   * 推進時間。
   * @param {number} dt 秒
   * @param {{x: number, y: number}|null} drag 這一幀手指移動的距離
   */
  // eslint-disable-next-line no-unused-vars
  update(dt, drag) {}

  /**
   * 單點。
   * @param {number} x 相對遊戲區
   * @param {number} y
   */
  // eslint-disable-next-line no-unused-vars
  tap(x, y) {}

  /**
   * 原地長按開始或結束。
   * @param {boolean} on
   */
  // eslint-disable-next-line no-unused-vars
  hold(on) {}
}
