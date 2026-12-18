import { contributionText, contributionTone, meetingText } from '../format.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';
import { planButton } from './common.js';

/**
 * @typedef {object} CourseCardData 一張課程卡片需要的資料（由 Controller 準備）
 * @property {import('../../model/Course.js').Course} course
 * @property {boolean} fav 已收藏
 * @property {boolean} pop 剛收藏，愛心彈一下
 * @property {boolean} inPlan 已在目前方案
 * @property {boolean} loggedIn
 * @property {string[]} conflicts 衝堂的課名
 * @property {import('../../model/GraduationAudit.js').Contribution} contribution
 */

/**
 * 課程卡片（子區塊）：課名、課別班級、教師；時間、教室、學分、人數四格；狀態；詳細資料與加入課表。
 * @param {CourseCardData} d
 */
export function courseCard(d) {
  const c = d.course;
  const status = d.conflicts.length
    ? `<div class="cb-s x">與 ${esc(d.conflicts.join('、'))} 衝堂</div>`
    : `<div class="cb-s ${contributionTone(d.contribution)}">${esc(contributionText(d.contribution))}</div>`;
  return `<article class="cb" aria-labelledby="cn-${c.id}">
    <header class="cb-h"><div class="t"><h3 class="cb-name" id="cn-${c.id}">${esc(c.name)}</h3><div class="cb-meta">${esc(c.type)}　${esc(c.className)}</div><div class="cb-meta">${esc(c.teacher)}</div></div>
      <button class="heart ${d.pop ? 'popping' : ''}" data-act="fav.toggle" data-id="${c.id}" aria-pressed="${d.fav}" aria-label="${d.fav ? '取消收藏' : '收藏'} ${esc(c.name)}">${ic('heart', 22, d.fav)}</button></header>
    <div class="cb-f num"><div><span>時間</span><b>${c.meetings.length ? c.meetings.map(meetingText).join('<br>') : '未排定'}</b></div><div><span>教室</span><b>${esc(c.roomSummary)}</b></div><div><span>學分</span><b>${c.credits}</b></div><div><span>修課</span><b>${c.enrolled} 人</b></div></div>
    ${status}
    <div class="cb-a"><button class="btn f2" data-act="course.open" data-id="${c.id}" aria-haspopup="dialog">${ic('doc', 18)}詳細資料</button>${planButton({ id: c.id, loggedIn: d.loggedIn, inPlan: d.inPlan })}</div>
  </article>`;
}

/**
 * 結果列表的結尾：還有更多就提示往下滑，否則顯示到底。
 * @param {number} shown
 * @param {number} total
 */
export const endRow = (shown, total) => (shown < total
  ? `<div class="endnote" id="more" role="status">已顯示 <span class="num">${shown} / ${total}</span> 門，往下滑載入更多</div>`
  : `<div class="endnote" role="status">已經到底了，共 <span class="num">${total}</span> 門課</div>`);
