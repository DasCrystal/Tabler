import { pageHeader } from '../components/common.js';
import { contributionText, timeText } from '../format.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 我的最愛：候選課程清單。移除分兩步，先標「待移除」（可復原），再到頁首「永久刪除」確認。
 *
 * @typedef {object} FavoriteItem
 * @property {import('../../model/Course.js').Course} course
 * @property {boolean} pending 待移除
 * @property {boolean} inPlan 已在目前方案
 * @property {string|null} conflict 第一門衝堂的課名
 * @property {import('../../model/GraduationAudit.js').Contribution} contribution
 *
 * @typedef {object} FavoritesPageData
 * @property {FavoriteItem[]} items 依收藏順序
 * @property {number} liveCount 沒有待移除的門數
 * @property {number} pendingCount 待移除的門數
 */

/** @param {FavoritesPageData} d */
export function renderFavoritesPage(d) {
  const purge = d.pendingCount ? `<button class="btn sm" data-act="fav.confirmPurge">${ic('trash', 16)}永久刪除 ${d.pendingCount}</button>` : '';
  const body = d.items.length
    ? `<div class="list">${d.items.map(row).join('')}</div>
     ${d.liveCount ? `<div class="pair"><button class="btn f3" data-act="fav.addAll">${ic('calPlus', 18)}全部加入課表</button><button class="btn f4" data-act="fav.copy">${ic('copy', 18)}複製課號</button></div>` : ''}`
    : '<div class="empty">還沒有收藏。在查課結果點愛心即可收藏。</div>';
  return `${pageHeader({ view: 'favs', sub: `${d.liveCount} 門候選課程`, extra: purge })}
   <section class="blk">${body}</section>
   <p class="proto">收藏是候選清單，不代表正式加選。</p>`;
}

/** @param {FavoriteItem} item */
function row({ course: c, pending: p, inPlan, conflict, contribution }) {
  const tone = p ? 'mu' : inPlan ? 'ok' : conflict ? 'bad' : 'mu';
  const status = p ? '待移除' : inPlan ? '已在課表' : conflict ? '與 ' + esc(conflict) + ' 衝堂' : esc(contributionText(contribution));
  const add = inPlan || p ? '' : `<button class="btn f2 sm" data-act="plan.add" data-id="${c.id}">${ic('calPlus', 16)}加入</button>`;
  const toggle = p
    ? `<button class="iconbtn" data-act="fav.undo" data-id="${c.id}" aria-label="復原 ${esc(c.name)}">${ic('undo', 18)}</button>`
    : `<button class="iconbtn" data-act="fav.pend" data-id="${c.id}" aria-label="移除 ${esc(c.name)}">${ic('x', 18)}</button>`;
  return `<div class="it ${p ? 'pend' : ''}"><div class="grow"><b>${esc(c.name)}</b><div class="xs mu num">${timeText(c)}　${esc(c.roomSummary)}　${c.credits} 學分</div><div class="xs ${tone}">${status}</div></div>${add}${toggle}</div>`;
}
