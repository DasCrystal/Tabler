import { Controller } from './Controller.js';

/**
 * e-profolio 校務系統入口：原型能直接跳轉的項目換到對應頁面，其餘提示正式版會開啟哪個系統。
 */
export class PortfolioController extends Controller {
  actions() {
    return { 'portfolio.open': p => this.open(p) };
  }

  /** @param {{t: string, go?: string}} p t：項目名稱；go：可直接跳轉的頁面 */
  open({ t, go }) {
    if (go) {
      this.m.ui.setView(go);
      this.app.flush();
      this.view.scrollToTop();
    } else {
      this.view.toast(`原型：正式版會開啟「${t}」`);
    }
  }

  /** @returns {import('../view/pages/PortfolioPage.js').PortfolioPageData} */
  pageData() {
    const { portfolio } = this.m;
    return { count: portfolio.count(), areas: portfolio.areas() };
  }
}
