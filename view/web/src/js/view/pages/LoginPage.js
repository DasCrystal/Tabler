import { pageHeader, passwordField } from '../components/common.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 登入頁。也用在未登入時開啟需要登入的頁面（附一句說明）。
 *
 * @typedef {object} LoginPageData
 * @property {string} message 為什麼需要登入；直接開啟登入頁時為空字串
 * @property {string} studentId 預先填好的示範學號
 * @property {string} demoPassword 預先填好的示範密碼
 */

/** @param {LoginPageData} d */
export function renderLoginPage(d) {
  return `${pageHeader({ view: 'login', sub: '國立臺北護理健康大學 課程查詢與預選' })}
    <section class="blk"><form class="form" data-form="login" novalidate>
     ${d.message ? `<p class="sm pp">${esc(d.message)}</p>` : ''}
     <label class="lab" for="uid">學號或教職員編號</label><input class="field num" id="uid" value="${esc(d.studentId)}" autocomplete="username">
     <label class="lab" for="upw">密碼</label>${passwordField('upw', 'current-password', d.demoPassword)}
     <div class="err" id="login-err" role="alert"></div>
     <button class="btn f4 full">${ic('login', 18)}登入</button>
     <button type="button" class="btn f1 full" data-act="auth.guest">以訪客身分查課</button></form></section>
    <p class="proto">（原型不連線學校帳號，任何密碼都會登入示範學生林小安）</p>`;
}
