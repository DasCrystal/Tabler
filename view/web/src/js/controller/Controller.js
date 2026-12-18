/**
 * @typedef {object} Models 應用程式的所有 Model（在 main.js 建立）
 * @property {import('../model/CourseCatalog.js').CourseCatalog} catalog
 * @property {import('../model/SearchCriteria.js').SearchCriteria} criteria
 * @property {import('../model/PlanBook.js').PlanBook} plans
 * @property {import('../model/Favorites.js').Favorites} favorites
 * @property {import('../model/Session.js').Session} session
 * @property {import('../model/GraduationAudit.js').GraduationAudit} audit
 * @property {import('../model/UiState.js').UiState} ui
 * @property {import('../model/IClassFeed.js').IClassFeed} iclass
 * @property {import('../model/PortfolioDirectory.js').PortfolioDirectory} portfolio
 * @property {import('../model/PatternDirection.js').PatternDirection} pattern
 * @property {import('../model/EggScores.js').EggScores} eggScores
 */

/**
 * @typedef {object} Context
 * @property {Models} models
 * @property {import('../view/AppView.js').AppView} view
 * @property {import('./AppController.js').AppController} app
 */

/**
 * Controller 的共同基底。
 *
 * 每個 Controller 負責一組使用案例：接收 View 送來的動作、呼叫 Model 改變狀態，
 * 並在需要時請 View 開啟選單、彈窗或顯示訊息。頁面的重畫由 AppController 統一處理。
 */
export class Controller {
  /** @param {Context} ctx */
  constructor(ctx) {
    this.m = ctx.models;
    this.view = ctx.view;
    this.app = ctx.app;
  }

  /**
   * 這個 Controller 負責的動作：名稱 → 處理函式。
   * @returns {Record<string, (params: any) => void>}
   */
  actions() {
    return {};
  }

  /**
   * 先把剛才的變更畫出來，再顯示訊息（訊息的配色跟著畫好的頁面）。
   * @param {string} message
   */
  notice(message) {
    this.app.flush();
    this.view.toast(message);
  }
}
