import { pageHeader, passwordField } from '../components/common.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 我的帳號：個人資料（唯讀）、聯絡信箱、修改密碼、登出。
 *
 * @typedef {object} AccountPageData
 * @property {{id: string, name: string, dept: string, cls: string}} student
 * @property {string} email 目前的聯絡信箱
 */

/** @param {AccountPageData} d */
export function renderAccountPage(d) {
  const s = d.student;
  return `${pageHeader({ view: 'account', sub: `${esc(s.name)}　${esc(s.cls)}` })}
   <section class="blk"><div class="blk-h">${ic('user')}<h2>個人資料</h2></div><div class="list"><div class="kv"><span>學號</span><span class="num">${esc(s.id)}</span></div><div class="kv"><span>姓名</span><span>${esc(s.name)}</span></div><div class="kv"><span>系所</span><span>${esc(s.dept)}</span></div><div class="kv"><span>班級</span><span>${esc(s.cls)}</span></div></div><p class="proto pp">（原型示範學生資料）學籍資料由教務處維護，如有錯誤請洽課務組。</p></section>
   <section class="blk"><div class="blk-h">${ic('mail')}<h2>聯絡信箱</h2></div><form class="form" data-form="email"><label class="lab" for="em">課程異動通知會寄到這裡</label><div class="formrow"><input class="field" id="em" type="email" value="${esc(d.email)}" required><button class="btn f3">儲存</button></div><div class="err" id="em-err" role="alert"></div></form></section>
   <section class="blk"><div class="blk-h">${ic('key')}<h2>修改密碼</h2></div><form class="form" data-form="pw" novalidate>
     <label class="lab" for="pw0">目前密碼</label>${passwordField('pw0', 'current-password')}
     <label class="lab" for="pw1">新密碼（至少 8 碼，含英文與數字）</label>${passwordField('pw1', 'new-password')}
     <label class="lab" for="pw2">再輸入一次新密碼</label>${passwordField('pw2', 'new-password')}
     <div class="err" id="pw-err" role="alert"></div><button class="btn f4 full">${ic('check', 18)}更新密碼</button></form></section>
   <section class="blk"><button class="btn d full" data-act="auth.logout">${ic('logout', 18)}登出</button></section>`;
}
