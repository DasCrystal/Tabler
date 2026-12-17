import { Controller } from './Controller.js';

/** 未登入開啟需要登入的頁面時，登入表單上方的說明 */
const REASONS = Object.freeze({
  plan: '登入後才能排預選課表。',
  favs: '登入後才能收藏課程。',
  account: '登入後可管理個人帳號。',
});

/** 原型的示範密碼（任何密碼都能登入，只是先填好） */
const DEMO_PASSWORD = 'demo-2026';

/**
 * 登入、訪客、登出（UC-01 登入與管理個人帳號）。
 */
export class AuthController extends Controller {
  actions() {
    return {
      'auth.showLogin': () => this.showLogin(),
      'auth.login': p => this.login(p),
      'auth.guest': () => this.guest(),
      'auth.logout': () => this.logout(),
    };
  }

  showLogin() {
    this.view.closeSheet();
    this.m.ui.setView('login');
    this.app.flush();
    this.view.scrollToTop();
    this.view.focusField('uid');
  }

  /** @param {{id: string, password: string}} p */
  login({ id, password }) {
    const { session, ui } = this.m;
    const r = session.login(id, password);
    if (!r.ok) {
      this.view.showFormError('login', r.error);
      return;
    }
    ui.setView('query');
    this.app.flush();
    this.view.scrollToTop();
    this.view.toast(`已登入 ${session.student.name}`);
  }

  /** 以訪客身分查課：沒有課表，所以時段條件回到不限 */
  guest() {
    this.m.session.continueAsGuest();
    this.m.ui.setView('query');
    this.m.criteria.resetTimeMode();
    this.notice('以訪客身分查課，登入後才能收藏與排課');
  }

  logout() {
    this.m.session.logout();
    this.m.ui.setView('login');
  }

  /**
   * @param {string} view 使用者想去的頁面
   * @returns {import('../view/pages/LoginPage.js').LoginPageData}
   */
  pageData(view) {
    return { message: REASONS[view] || '', studentId: this.m.session.student.id, demoPassword: DEMO_PASSWORD };
  }
}
