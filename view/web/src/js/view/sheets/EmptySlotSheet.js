import { contributionText, contributionTone, DAY_NAMES, timeText } from '../format.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 空堂彈窗：某天某節可修、而且不會衝堂的課（本系與通識，依門檻貢獻排序）。
 *
 * @typedef {object} EmptySlotData
 * @property {number} day
 * @property {number} period
 * @property {string} range 節次時間，例如「08:10–09:00」
 * @property {Array<{course: import('../../model/Course.js').Course, contribution: import('../../model/GraduationAudit.js').Contribution}>} items
 */

/**
 * @param {import('../overlays/Sheet.js').SheetHost} host
 * @param {EmptySlotData} d
 * @param {HTMLElement|null} opener
 */
export function openEmptySlot(host, d, opener) {
  const rows = d.items.length
    ? d.items.map(({ course: c, contribution: g }) => `<div class="it"><div class="grow"><b>${esc(c.name)}</b><div class="xs mu num">${c.credits} 學分　${timeText(c)}　${esc(c.className)}</div><div class="xs ${contributionTone(g)}">${esc(contributionText(g))}</div></div><button class="btn f3 sm" data-act="plan.add" data-id="${c.id}" data-close="1">${ic('calPlus', 16)}加入</button></div>`).join('')
    : '<div class="it mu sm">本系與通識在這一節沒有不衝堂的課，試試相鄰的節次。</div>';
  host.open({ kind: 'slot', icon: 'clock', title: `週${DAY_NAMES[d.day]}第 ${d.period} 節可修的課`, sub: d.range, opener, body: `<div class="list">${rows}</div>` });
}
