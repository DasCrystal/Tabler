import { courseCard, endRow } from '../components/courseCard.js';
import { MIN_VISIBLE_PERIODS, pageHeader, statsBlock } from '../components/common.js';
import { DAY_NAMES, filterText, timeFilterText } from '../format.js';
import { esc } from '../html.js';
import { ic, TRI } from '../icons.js';

/**
 * 查課頁：搜尋與條件 ｜ 課程結果 ｜ 迷你週課表（桌面版三欄）。
 *
 * @typedef {object} QueryPageData
 * @property {string} termName
 * @property {number} total 全校課程數
 * @property {string} keyword
 * @property {Record<string, {label: string, value: string|string[]}>} filters
 * @property {{mode: string, count: number, groups: any[]}} time
 * @property {string} dataUpdated
 * @property {ResultsData} results
 * @property {MiniTimetableData|null} mini 未登入為 null
 *
 * @typedef {object} ResultsData
 * @property {number} total 符合的門數
 * @property {import('../components/courseCard.js').CourseCardData[]} cards 已載入的卡片
 * @property {[number, number]|null} emptySlot 只看某天某節
 * @property {string} sortLabel
 * @property {'time'|'grade'|''} emptyHint 沒有結果時建議放寬的條件
 *
 * @typedef {object} MiniTimetableData
 * @property {string} planName
 * @property {Parameters<typeof statsBlock>[0]} stats
 * @property {import('../../model/Course.js').Course[]} courses
 * @property {string|null} flash
 */

/** @param {QueryPageData} d */
export function renderQueryPage(d) {
  return `${pageHeader({ view: 'query', sub: `${d.termName}，全校 ${d.total.toLocaleString()} 門課` })}<div class="wide q3"><div class="qcol">${searchBlock(d)}</div><div class="stack">${renderResults(d.results)}</div>${miniTimetable(d.mini)}</div>`;
}

/**
 * 搜尋區塊。動線：先找什麼課（搜尋），再依常改動的程度排條件：系所、年級 → 時段、課別 → 學制、學期。
 * @param {QueryPageData} d
 */
function searchBlock(d) {
  const tile = (label, value, act, extra = '') => `<button class="tile" data-act="${act}" ${extra}><span class="kvv"><span class="k">${label}</span><span class="v">${esc(value)}</span></span>${TRI}</button>`;
  const sel = key => tile(d.filters[key].label, filterText(d.filters[key].value), 'query.select', `data-k="${key}" aria-haspopup="listbox" aria-expanded="false"`);
  return `<section class="blk" aria-label="查詢條件">
    <label class="sfield">${ic('search')}<input id="kw" type="search" placeholder="搜尋課名、教師、教室或班級" value="${esc(d.keyword)}" autocomplete="off" aria-label="搜尋課名、教師、教室或班級"></label>
    <div class="tiles">
      ${sel('dept')}${sel('grade')}
      ${tile('上課時段', timeFilterText(d.time), 'query.picker', 'aria-haspopup="dialog"')}
      ${sel('type')}${sel('sys')}${sel('term')}
    </div>
    <div class="status">課程列表更新日期：<span class="num">${d.dataUpdated}</span></div></section>`;
}

/**
 * 結果區塊（根區塊）→ 每門課（子區塊）→ 欄位。分段載入，到底給提示。
 * 輸入關鍵字時只重畫這一塊，輸入框不會被重建。
 * @param {ResultsData} r
 */
export function renderResults(r) {
  const chip = r.emptySlot ? `<button class="chip" data-act="query.clearSlot">週${DAY_NAMES[r.emptySlot[0]]}第 ${r.emptySlot[1]} 節 ${ic('x', 14)}</button>` : '';
  const hint = r.emptyHint === 'time' ? '可把上課時段改為「不限」。' : r.emptyHint === 'grade' ? '可清除年級條件。' : '';
  const body = r.total
    ? `<div class="rlist" id="rlist">${r.cards.map(courseCard).join('')}</div>${endRow(r.cards.length, r.total)}`
    : `<div class="empty">沒有符合的課程。${hint}</div>`;
  return `<section class="blk" id="res"><div class="res-h"><h2>課程</h2><span class="sm mu num">${r.total} 門</span><span class="grow"></span>${chip}
     <button class="chip" data-act="query.select" data-k="sort" aria-haspopup="listbox" aria-expanded="false">${ic('sort', 16)}${r.sortLabel}${TRI}</button></div>${body}</section>`;
}

/**
 * 迷你週課表（桌面版右欄）：點空白格，列出那一節能修的課。
 * @param {MiniTimetableData|null} m
 */
function miniTimetable(m) {
  if (!m) return `<aside class="side side-wide blk" data-page="plan"><div class="blk-h">${ic('cal')}<h2>我的課表</h2></div><p class="sm mu pp">登入後，加入的課會排進週課表並標出衝堂。</p><button class="btn f4 full" data-act="auth.showLogin">${ic('login', 18)}登入</button></aside>`;
  /** @type {Record<string, any[]>} */
  const occ = {};
  m.courses.forEach(c => c.slotKeys.forEach(k => (occ[k] = occ[k] || []).push(c)));
  const maxP = Math.max(MIN_VISIBLE_PERIODS, ...m.courses.flatMap(c => c.meetings.flatMap(x => x.periods)));
  let rows = '';
  for (let p = 1; p <= maxP; p++) {
    rows += `<tr><td class="pn num">${p}</td>`;
    for (let d = 1; d <= 5; d++) {
      const o = occ[d + '-' + p] || [];
      if (!o.length) {
        rows += `<td><button data-act="query.focusSlot" data-d="${d}" data-p="${p}" aria-label="找週${DAY_NAMES[d]}第${p}節可修的課"></button></td>`;
      } else if (o.length > 1) {
        rows += `<td class="x" title="${esc(o.map(x => x.name).join('、'))}">衝堂</td>`;
      } else {
        const c = o[0];
        const first = !(occ[d + '-' + (p - 1)] || []).includes(c);
        rows += `<td class="on ${m.flash === c.id ? 'flash' : ''}" title="${esc(c.name)}">${first ? esc(c.name) : ''}</td>`;
      }
    }
    rows += '</tr>';
  }
  return `<aside class="side side-wide blk" data-page="plan" aria-label="我的課表">
    <div class="blk-h">${ic('cal')}<h2>我的課表</h2><span class="sm mu">${esc(m.planName)}</span><span class="grow"></span><button class="btn link" data-act="nav.go" data-v="plan">開啟</button></div>
    ${statsBlock(m.stats)}
    <div class="minit"><table class="mini"><thead><tr><th class="pn"></th>${[1, 2, 3, 4, 5].map(d => `<th>${DAY_NAMES[d]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="xs mu" style="padding:6px 6px 0">點空白格，列出那一節能修的課。</p></div></aside>`;
}
