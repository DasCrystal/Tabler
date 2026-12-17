/**
 * 測試用的假 View：和 AppView 有同樣的方法，只把呼叫記下來。
 *
 * Controller 只透過這些方法和 View 溝通，所以用它就能在 Node 裡測試 Controller，不需要瀏覽器。
 */
import { ActionRouter } from '../../src/js/core/ActionRouter.js';
import { AccountController } from '../../src/js/controller/AccountController.js';
import { AppController } from '../../src/js/controller/AppController.js';
import { AuthController } from '../../src/js/controller/AuthController.js';
import { EggController } from '../../src/js/controller/EggController.js';
import { FavoritesController } from '../../src/js/controller/FavoritesController.js';
import { IClassController } from '../../src/js/controller/IClassController.js';
import { NavigationController } from '../../src/js/controller/NavigationController.js';
import { PlanController } from '../../src/js/controller/PlanController.js';
import { PortfolioController } from '../../src/js/controller/PortfolioController.js';
import { QueryController } from '../../src/js/controller/QueryController.js';
import { makeModels } from './fixtures.js';

export class FakeEggView {
  constructor(log) {
    this.log = log;
    this.field = { width: 390, height: 600, top: 120 };
    this.game = null;
  }
  start(o) { this.log.push(['egg.start', o]); return this.field; }
  show(game) { this.game = game; this.log.push(['egg.show', game.constructor.name]); }
  setScore(score, best) { this.log.push(['egg.setScore', score, best]); }
  setHint(hint) { this.log.push(['egg.setHint', hint]); }
  setPaused(on) { this.log.push(['egg.setPaused', on]); }
  setOver(on) { this.log.push(['egg.setOver', on]); }
  stop() { this.log.push(['egg.stop']); }
}

export class FakeView {
  /** @type {any[][]} 依序記下每個呼叫：[方法, ...參數] */
  log = [];
  /** @type {string[]} */
  toasts = [];
  /** @type {{template: string, data: any, view: string, page: string}|null} */
  screen = null;
  scrolled = false;
  copyResult = 'copied';
  detailId = null;

  constructor() {
    this.egg = new FakeEggView(this.log);
  }

  /** 某個方法被呼叫了幾次 */
  count(method) {
    return this.log.filter(c => c[0] === method).length;
  }

  /** 最後一次呼叫某個方法的參數 */
  last(method) {
    const c = this.log.filter(x => x[0] === method).at(-1);
    return c ? c.slice(1) : null;
  }

  render(screen, opts) { this.screen = screen; this.log.push(['render', screen, opts]); }
  renderResults(data) { this.log.push(['renderResults', data]); return true; }
  appendResults(cards, shown, total) { this.log.push(['appendResults', cards, shown, total]); }
  renderBar(data) { this.log.push(['renderBar', data]); }
  setPatternAngle(angle) { this.log.push(['setPatternAngle', angle]); }
  toast(message) { this.toasts.push(message); this.log.push(['toast', message]); }
  isScrolled() { return this.scrolled; }
  scrollToTop(o) { this.log.push(['scrollToTop', o]); }
  focusField(id) { this.log.push(['focusField', id]); }
  showFormError(form, message) { this.log.push(['showFormError', form, message]); }
  resetPasswordForm() { this.log.push(['resetPasswordForm']); }
  copyText(text) { this.log.push(['copyText', text]); return Promise.resolve(this.copyResult); }
  openListbox(data) { this.log.push(['openListbox', data]); }
  updateListbox(data) { this.log.push(['updateListbox', data]); }
  openMoveMenu(data) { this.log.push(['openMoveMenu', data]); }
  closeOverlays() { this.log.push(['closeOverlays']); }
  openCourseDetail(data) { this.detailId = data.course.id; this.log.push(['openCourseDetail', data]); }
  showDetailTab(course, tab) { this.log.push(['showDetailTab', course, tab]); }
  get openDetailId() { return this.detailId; }
  updateDetailAction(state) { this.log.push(['updateDetailAction', state]); }
  openEmptySlot(data) { this.log.push(['openEmptySlot', data]); }
  openSlotPicker(data) { this.log.push(['openSlotPicker', data]); }
  openPurgeConfirm(data) { this.log.push(['openPurgeConfirm', data]); }
  closeSheet() { this.detailId = null; this.log.push(['closeSheet']); }
}

/**
 * 組出和 main.js 相同的應用程式（Model＋Controller＋路由），View 換成假的。
 * @param {Parameters<typeof makeModels>[0] & {now?: () => number}} [o]
 */
export function makeApp(o = {}) {
  const models = makeModels(o);
  const view = new FakeView();
  /** @type {(() => void)[]} 排定的計時器（測試自己決定什麼時候執行） */
  const timers = [];
  const app = new AppController({ models, view: /** @type {any} */ (view), setTimer: fn => timers.push(fn) });
  const ctx = { models, view: /** @type {any} */ (view), app };
  const query = new QueryController(ctx);
  const plan = new PlanController(ctx);
  const favs = new FavoritesController(ctx);
  const auth = new AuthController(ctx);
  const account = new AccountController(ctx);
  const iclass = new IClassController(ctx);
  const folio = new PortfolioController(ctx);
  const egg = new EggController(ctx, { now: o.now });
  const controllers = [app, new NavigationController(ctx), query, plan, favs, auth, account, iclass, folio, egg];
  app.registerPages({
    query: () => query.pageData(),
    plan: () => plan.pageData(),
    favs: () => favs.pageData(),
    account: () => account.pageData(),
    iclass: () => iclass.pageData(),
    folio: () => folio.pageData(),
    login: () => auth.pageData(models.ui.view),
  }, () => query.resultsData());
  const router = new ActionRouter();
  for (const c of controllers) router.registerAll(c.actions());
  router.afterDispatch(() => app.flush());
  app.start();
  view.log.length = 0;
  return {
    models, view, app, router, timers, egg,
    /** 模擬 View 送出動作 */
    dispatch: (name, params = {}) => router.dispatch(name, params),
  };
}
