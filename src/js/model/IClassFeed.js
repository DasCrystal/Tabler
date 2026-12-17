/**
 * @typedef {object} FeedItem
 * @property {{id: string, name: string}} course
 * @property {string} date YYYY-MM-DD
 * @property {string} title
 * @property {boolean} [hot] 公告是否標 HOT
 * @property {number} [replies] 討論回覆數
 * @property {'ppt'|'doc'} [kind] 教材類型
 */

/**
 * iClass 摘要（UC-09 行動版跨系統切換）：我的課程，以及最近事件、最新公告、最新討論、最新教材。
 */
export class IClassFeed {
  #courses;

  /** @param {ReadonlyArray<any>} courses 見 demo/iclass.js */
  constructor(courses) {
    this.#courses = courses;
  }

  courses() {
    return this.#courses;
  }

  /** @param {string} id */
  find(id) {
    return this.#courses.find(c => c.id === id);
  }

  /**
   * 課程入口的摘要：事件、公告、教材數。
   * @returns {Array<{id: string, name: string, events: number, notices: number, materials: number}>}
   */
  summaries() {
    return this.#courses.map(c => ({ id: c.id, name: c.name, events: c.events.length, notices: c.notices.length, materials: c.mats.length }));
  }

  /** 所有課程的事件總數 */
  totalEvents() {
    return this.#courses.reduce((n, c) => n + c.events.length, 0);
  }

  /**
   * 四個區塊的內容。全部課程時每區最多 5 筆，單一課程最多 9 筆。
   * 事件依日期由近到遠，公告、討論、教材依日期由新到舊。
   * @param {string} courseId 'all' 或課程 id
   * @returns {{events: FeedItem[], notices: FeedItem[], talks: FeedItem[], materials: FeedItem[]}}
   */
  digest(courseId) {
    const all = courseId === 'all';
    const list = all ? this.#courses : this.#courses.filter(c => c.id === courseId);
    const limit = all ? 5 : 9;
    const course = c => ({ id: c.id, name: c.name });
    const collect = (field, toItem, newestFirst) => list
      .flatMap(c => c[field].map(e => ({ c, e })))
      .sort(newestFirst ? (a, b) => (a.e[0] < b.e[0] ? 1 : -1) : (a, b) => (a.e[0] < b.e[0] ? -1 : 1))
      .slice(0, limit)
      .map(({ c, e }) => ({ course: course(c), date: e[0], title: e[1], ...toItem(e) }));
    return {
      events: collect('events', () => ({}), false),
      notices: collect('notices', e => ({ hot: !!e[2] }), true),
      talks: collect('talks', e => ({ replies: e[2] }), true),
      materials: collect('mats', e => ({ kind: e[2] }), true),
    };
  }
}
