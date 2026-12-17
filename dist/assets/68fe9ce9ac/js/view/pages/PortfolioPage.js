import { pageHeader } from '../components/common.js';
import { esc } from '../html.js';

/**
 * e-profolio：校務系統入口。可直接跳轉的項目帶有目標頁面，其餘點了顯示提示。
 *
 * @typedef {object} PortfolioPageData
 * @property {number} count 功能總數
 * @property {ReadonlyArray<{name: string, groups: ReadonlyArray<{name: string, links: ReadonlyArray<{title: string, target: string|null}>}>}>} areas
 */

/** @param {PortfolioPageData} d */
export function renderPortfolioPage(d) {
  return pageHeader({ view: 'folio', sub: `校務系統入口，共 ${d.count} 項功能` }) + d.areas.map(area =>
    `<section class="blk"><div class="blk-h"><h2>${esc(area.name)}</h2></div>${area.groups.map(g =>
      `<div class="grp">${g.name && g.name !== area.name ? `<div class="grp-t">${esc(g.name)}</div>` : ''}<div class="links">${g.links.map(l => `<button class="lnk" data-act="portfolio.open" data-t="${esc(l.title)}" data-go="${l.target || ''}">${esc(l.title)}</button>`).join('')}</div></div>`).join('')}</section>`).join('');
}
