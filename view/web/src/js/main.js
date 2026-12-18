/**
 * 組裝（Composition Root）：建立 Model、View、Controller，接上動作路由，畫出第一個畫面。
 *
 * 這是唯一同時認識三層的地方。瀏覽器相關的東西（localStorage、fetch、Service Worker）
 * 都從 infra 層注入，Model 本身不碰瀏覽器 API。
 */
import { ActionRouter } from './core/ActionRouter.js';
import { AccountController } from './controller/AccountController.js';
import { AppController } from './controller/AppController.js';
import { AuthController } from './controller/AuthController.js';
import { EggController } from './controller/EggController.js';
import { FavoritesController } from './controller/FavoritesController.js';
import { IClassController } from './controller/IClassController.js';
import { NavigationController } from './controller/NavigationController.js';
import { PlanController } from './controller/PlanController.js';
import { PortfolioController } from './controller/PortfolioController.js';
import { QueryController } from './controller/QueryController.js';
import { fetchCourseRows } from './infra/courseSource.js';
import { registerServiceWorker } from './infra/serviceWorker.js';
import { createWebStore } from './infra/storage.js';
import { CourseCatalog } from './model/CourseCatalog.js';
import { DEMO_ICLASS } from './model/demo/iclass.js';
import { DEMO_PORTFOLIO } from './model/demo/portfolio.js';
import { DEMO_REQUIREMENTS, DEMO_STUDENT, demoFavorites, demoPassedNames, demoPlans } from './model/demo/student.js';
import { EggScores } from './model/EggScores.js';
import { Favorites } from './model/Favorites.js';
import { GraduationAudit } from './model/GraduationAudit.js';
import { IClassFeed } from './model/IClassFeed.js';
import { PatternDirection } from './model/PatternDirection.js';
import { PlanBook } from './model/PlanBook.js';
import { PortfolioDirectory } from './model/PortfolioDirectory.js';
import { SearchCriteria } from './model/SearchCriteria.js';
import { Session } from './model/Session.js';
import { UiState } from './model/UiState.js';
import { UserDataStore } from './model/UserDataStore.js';
import { AppView } from './view/AppView.js';

/** 課程資料（與 js 資料夾同一層的 data 資料夾） */
const COURSES_URL = new URL('../data/courses.json', import.meta.url);

async function boot() {
  const store = createWebStore();
  const pattern = new PatternDirection(store);
  const view = new AppView(document, { patternAngle: pattern.angle });

  let rows;
  try {
    rows = await fetchCourseRows(COURSES_URL);
  } catch (err) {
    view.showLoadError('課程資料載入失敗，請確認網路連線後重新整理。');
    throw err;
  }

  // ---------- Model ----------
  const catalog = new CourseCatalog(rows);
  const userData = new UserDataStore(store);
  const saved = userData.load();
  const session = new Session(DEMO_STUDENT, { loggedIn: saved.loggedIn, email: saved.email ?? undefined });
  const passed = demoPassedNames(catalog);
  /** @type {import('./controller/Controller.js').Models} */
  const models = {
    catalog,
    session,
    criteria: new SearchCriteria(),
    plans: new PlanBook(catalog, { plans: saved.plans ?? demoPlans(catalog), active: saved.plan ?? '方案 A' }),
    favorites: new Favorites(catalog, saved.favs ?? demoFavorites(catalog, passed)),
    audit: new GraduationAudit({ requirements: DEMO_REQUIREMENTS, passedCourseNames: passed, homeDeptCode: DEMO_STUDENT.deptCode, session }),
    ui: new UiState(),
    iclass: new IClassFeed(DEMO_ICLASS),
    portfolio: new PortfolioDirectory(DEMO_PORTFOLIO),
    pattern,
    eggScores: new EggScores(store),
  };
  // 開啟時先存一次（第一次使用就把示範資料存起來），之後有變更就自動存
  userData.save(models);
  userData.autoSave(models);

  // ---------- Controller ----------
  const app = new AppController({ models, view });
  const ctx = { models, view, app };
  const query = new QueryController(ctx);
  const plan = new PlanController(ctx);
  const favs = new FavoritesController(ctx);
  const auth = new AuthController(ctx);
  const account = new AccountController(ctx);
  const iclass = new IClassController(ctx);
  const folio = new PortfolioController(ctx);
  const controllers = [app, new NavigationController(ctx), query, plan, favs, auth, account, iclass, folio, new EggController(ctx)];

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
  view.onAction((name, params) => {
    if (!router.dispatch(name, params)) console.warn(`沒有 Controller 處理動作「${name}」`);
  });

  app.start();
  registerServiceWorker();
}

boot();
