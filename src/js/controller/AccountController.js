import { Controller } from './Controller.js';

/**
 * 我的帳號（UC-01）：聯絡信箱、修改密碼。
 */
export class AccountController extends Controller {
  actions() {
    return {
      'account.email': p => this.saveEmail(p),
      'account.password': p => this.changePassword(p),
    };
  }

  /** @param {{value: string}} p */
  saveEmail({ value }) {
    const r = this.m.session.updateEmail(value);
    if (!r.ok) {
      this.view.showFormError('email', r.error);
      return;
    }
    this.notice('聯絡信箱已儲存');
  }

  /** @param {{current: string, next: string, confirm: string}} p */
  changePassword({ current, next, confirm }) {
    const r = this.m.session.changePassword(current, next, confirm);
    if (!r.ok) {
      this.view.showFormError('pw', r.error);
      return;
    }
    this.view.resetPasswordForm();
    this.view.toast('密碼已更新（原型：不會真的變更密碼）');
  }

  /** @returns {import('../view/pages/AccountPage.js').AccountPageData} */
  pageData() {
    const { student, email } = this.m.session;
    return { student, email };
  }
}
