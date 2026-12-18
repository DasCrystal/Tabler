import { esc } from '../html.js';
import { ic, PAGE_META } from '../icons.js';

/** 課表與迷你課表最少顯示到第幾節（沒有晚上的課也畫滿白天） */
export const MIN_VISIBLE_PERIODS = 9;

/**
 * 頁首：頁面圖示（點了進入彩蛋）、名稱與附註，直接放在背景上，沒有頂欄。
 * @param {object} p
 * @param {string} p.view 頁面（決定圖示與預設標題）
 * @param {string} p.sub 附註（已經是 HTML，呼叫端要自行跳脫資料）
 * @param {string} [p.extra] 右側的按鈕 HTML
 * @param {string} [p.title] 取代預設標題
 */
export function pageHeader({ view, sub, extra = '', title }) {
  const [name, icon] = PAGE_META[view];
  return `<header class="phead"><div class="ico">${ic(icon, 24)}</div><div class="txt"><h1>${esc(title ?? name)}</h1><p>${sub}</p></div>${extra}</header>`;
}

/**
 * 預選課表統計：門數、學分（超過上限標紅）、衝堂節數。
 * @param {{count: number, credits: number, cap: number, conflicts: number, bump: boolean}} s
 */
export function statsBlock(s) {
  return `<div class="stats num ${s.bump ? 'bump' : ''}"><div><b>${s.count}</b><span>門課</span></div><div class="${s.credits > s.cap ? 'x' : ''}"><b>${s.credits}</b><span>學分／上限 ${s.cap}</span></div><div class="${s.conflicts ? 'x' : ''}"><b>${s.conflicts}</b><span>節衝堂</span></div></div>`;
}

/**
 * 密碼欄：右側有顯示／隱藏密碼的按鈕。
 * @param {string} id
 * @param {string} autocomplete
 * @param {string} [value]
 */
export const passwordField = (id, autocomplete, value) => `<span class="pwf"><input class="field" id="${id}" type="password" ${value ? `value="${esc(value)}" ` : ''}autocomplete="${autocomplete}"><button type="button" class="iconbtn" data-eye="${id}" aria-pressed="false" aria-label="顯示密碼">${ic('eye', 20)}</button></span>`;

/**
 * 「加入課表」按鈕的三種狀態：未登入、已在課表、可加入。
 * @param {{id: string, loggedIn: boolean, inPlan: boolean}} s
 */
export function planButton({ id, loggedIn, inPlan }) {
  if (!loggedIn) return `<button class="btn f4" data-act="auth.showLogin">${ic('login', 18)}登入後加入</button>`;
  if (inPlan) return `<button class="btn" data-act="plan.remove" data-id="${id}">${ic('calMinus', 18)}移出課表</button>`;
  return `<button class="btn f4" data-act="plan.add" data-id="${id}">${ic('calPlus', 18)}加入課表</button>`;
}
