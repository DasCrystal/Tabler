/**
 * @typedef {{title: string, target: string|null}} PortfolioLink target 為原型可直接跳轉的頁面
 * @typedef {{name: string, links: PortfolioLink[]}} PortfolioGroup
 * @typedef {{name: string, groups: PortfolioGroup[]}} PortfolioArea
 */

/**
 * e-profolio 校務系統入口目錄。
 */
export class PortfolioDirectory {
  /** @type {readonly PortfolioArea[]} */
  #areas;

  /** @param {ReadonlyArray<any>} data 見 demo/portfolio.js */
  constructor(data) {
    this.#areas = Object.freeze(data.map(([name, groups]) => Object.freeze({
      name,
      groups: Object.freeze(groups.map(([groupName, links]) => Object.freeze({
        name: groupName,
        links: Object.freeze(links.map(entry => {
          const [title, target] = entry.split('@');
          return Object.freeze({ title, target: target || null });
        })),
      }))),
    })));
  }

  areas() {
    return this.#areas;
  }

  /** 功能總數 */
  count() {
    return this.#areas.reduce((n, a) => n + a.groups.reduce((m, g) => m + g.links.length, 0), 0);
  }
}
