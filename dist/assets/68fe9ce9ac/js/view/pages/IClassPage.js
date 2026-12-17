import { pageHeader } from '../components/common.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * iClass：我的課程入口，以及最近事件、最新公告、最新討論、最新教材四個區塊。
 * 全部課程時，每一筆都可以點進該課程；單一課程時列出更多筆，頁首可回到全部課程。
 *
 * @typedef {{course: {id: string, name: string}, date: string, title: string, hot?: boolean, replies?: number, kind?: string}} FeedItem
 * @typedef {{id: string, name: string, events: number, notices: number, materials: number}} CourseSummary
 *
 * @typedef {object} IClassPageData
 * @property {CourseSummary|null} course 單一課程；全部課程時為 null
 * @property {CourseSummary[]} courses 我的課程
 * @property {number} totalEvents
 * @property {{events: FeedItem[], notices: FeedItem[], talks: FeedItem[], materials: FeedItem[]}} digest
 */

/** @param {IClassPageData} d */
export function renderIClassPage(d) {
  const all = !d.course;
  const item = (it, lead, tail = '') => {
    const body = `<span class="d num">${lead}</span><span class="tt">${esc(it.title)}${all ? `<span class="cn">${esc(it.course.name)}</span>` : ''}</span>${tail}`;
    return all ? `<button class="it" data-act="iclass.open" data-id="${it.course.id}">${body}</button>` : `<div class="it">${body}</div>`;
  };
  const md = date => date.slice(5);
  const block = (title, rows, empty) => `<section class="blk"><div class="blk-h"><h2>${title}</h2></div><div class="list">${rows.length ? rows.join('') : `<div class="it">${empty}</div>`}</div></section>`;
  const g = d.digest;
  const ev = g.events.map(it => item(it, md(it.date), ic('doc', 16)));
  const nt = g.notices.map(it => item(it, md(it.date), it.hot ? '<span class="hot">HOT</span>' : ''));
  const tk = g.talks.map(it => item(it, md(it.date), `<span class="xs">${it.replies} 則回覆</span>`));
  const mt = g.materials.map((it, i) => item(it, (i + 1) + '.', ic(it.kind === 'ppt' ? 'layers' : 'doc', 16)));
  const blocks = `<div class="ic4">${block('最近事件', ev, '目前沒有事件')}${block('最新公告', nt, '目前沒有公告')}${block('最新討論', tk, '目前沒有討論')}${block('最新教材', mt, '目前沒有教材')}</div>`;
  const counts = c => `事件 ${c.events}　公告 ${c.notices}　教材 ${c.materials}`;
  if (d.course) {
    return `${pageHeader({ view: 'iclass', sub: counts(d.course), extra: `<button class="btn sm" data-act="iclass.all">${ic('swap', 16)}全部課程</button>`, title: d.course.name })}${blocks}<p class="proto">（原型示範資料；正式版讀取 iClass 該課程的事件、公告、討論與教材）</p>`;
  }
  const entry = `<section class="blk"><div class="blk-h"><h2>我的課程</h2></div><div class="cgrid">${d.courses.map(c => `<button class="it cent" data-act="iclass.open" data-id="${c.id}"><b>${esc(c.name)}</b><span class="xs">${counts(c)}</span></button>`).join('')}</div></section>`;
  return `${pageHeader({ view: 'iclass', sub: `${d.courses.length} 門課，近期 ${d.totalEvents} 項事件` })}${entry}${blocks}<p class="proto">（原型示範資料；正式版沿用大表哥的登入狀態，讀取 iClass 的事件、公告、討論與教材）</p>`;
}
