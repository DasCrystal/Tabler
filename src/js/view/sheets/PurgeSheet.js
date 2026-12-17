import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 永久移除收藏的確認彈窗（破壞性操作兩步確認）。
 *
 * @typedef {object} PurgeData
 * @property {Array<{name: string, className: string}>} items 待移除的課
 */

/**
 * @param {import('../overlays/Sheet.js').SheetHost} host
 * @param {PurgeData} d
 * @param {HTMLElement|null} opener
 */
export function openPurgeConfirm(host, d, opener) {
  host.open({
    kind: 'purge', icon: 'trash', title: '永久移除收藏', sub: `${d.items.length} 門課程`, opener,
    body: `<div class="list">${d.items.map(x => `<div class="it"><b>${esc(x.name)}</b><span class="xs grow">${esc(x.className)}</span></div>`).join('')}</div><p class="sm">移除後需重新到查課頁收藏。</p>`,
    foot: `<div class="pfoot"><button class="btn f1" data-close="1">取消</button><button class="btn f4" data-act="fav.purge" data-close="1">${ic('trash', 18)}確定移除</button></div>`,
  });
}
