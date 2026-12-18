import { MIN_VISIBLE_PERIODS, pageHeader, statsBlock } from '../components/common.js';
import { DAY_NAMES } from '../format.js';
import { esc } from '../html.js';
import { ic } from '../icons.js';

/**
 * 預選課表頁：方案與統計、週課表（桌面）／單日時間軸（手機）｜ 畢業門檻、匯出、刪除與清空。
 *
 * 課表方塊的並排（衝堂時分欄）與手機時間軸的分組屬於版面計算，在這裡依課程的上課區段算出來；
 * 哪天有衝堂、門檻進度等需要課程規則的資訊由 Controller 準備好。
 *
 * @typedef {object} PlanPageData
 * @property {string} planName 目前方案
 * @property {string[]} planNames 所有方案
 * @property {import('../../model/Course.js').Course[]} courses 目前方案的課程
 * @property {number} credits
 * @property {Parameters<typeof statsBlock>[0]} stats
 * @property {Array<{number: number, start: string}>} periods 第 1–14 節的開始時間
 * @property {number} mobileDay 手機版顯示的星期
 * @property {Array<{day: number, count: number, conflict: boolean}>} dayTabs 週一到週五
 * @property {Array<{category: string, have: number, need: number, add: number}>} progress 畢業門檻
 * @property {string} exportText 匯出到選課系統的課號清單
 * @property {boolean} canDelete 有兩個以上方案才能刪除
 * @property {string|null} flash 剛加入或換班的課
 */

/** @param {PlanPageData} d */
export function renderPlanPage(d) {
  const cs = d.courses;
  const maxP = Math.max(MIN_VISIBLE_PERIODS, ...cs.flatMap(c => c.meetings.flatMap(m => m.periods)));
  const days = Math.max(5, ...cs.flatMap(c => c.meetings.map(m => m.day)));
  const start = p => d.periods[p - 1].start;

  // 桌面：週課表
  let grid = `<div class="board" style="--days:${days}" id="board"><div class="corner"></div>${Array.from({ length: days }, (_, i) => `<div class="dh">週${DAY_NAMES[i + 1]}</div>`).join('')}
   <div>${Array.from({ length: maxP }, (_, i) => `<div class="pt num"><span>第 ${i + 1} 節</span><span>${start(i + 1)}</span></div>`).join('')}</div>`;
  for (let day = 1; day <= days; day++) {
    const sg = segmentsOn(cs, day);
    grid += `<div class="daycol" data-day="${day}">${Array.from({ length: maxP }, (_, i) => {
      const p = i + 1;
      return `<button class="slot" data-act="plan.emptySlot" data-d="${day}" data-p="${p}" aria-haspopup="dialog" aria-label="週${DAY_NAMES[day]}第${p}節，找可修的課"></button>`;
    }).join('')}
     ${sg.map(s => {
      // 時間重疊的方塊並排：依課程 id 排出欄位
      const ov = sg.filter(o => o.c !== s.c && o.from <= s.to && s.from <= o.to);
      const grp = [s, ...ov].sort((x, y) => (x.c.id < y.c.id ? -1 : 1));
      const lane = grp.indexOf(s);
      const lanes = grp.length;
      return `<button class="cblk ${ov.length ? 'x' : ''} ${d.flash === s.c.id ? 'flash' : ''}" data-blk="${s.c.id}" data-a="${s.from}" style="top:calc(var(--row) * ${s.from - 1} + 2px);height:calc(var(--row) * ${s.to - s.from + 1} - 4px);left:calc(${lane / lanes * 100}% + 2px);width:calc(${100 / lanes}% - 4px)" aria-label="${esc(s.c.name)}，週${DAY_NAMES[day]}第 ${s.from} 到 ${s.to} 節，按 Enter 換班或移除"><span class="bn">${esc(s.c.name)}</span><span class="br">${esc(s.room)}</span>${ov.length ? '<span class="br">衝堂</span>' : ''}</button>`;
    }).join('')}</div>`;
  }
  grid += '</div>';

  // 手機：單日時間軸
  const md = d.mobileDay;
  const daySeg = segmentsOn(cs, md).sort((x, y) => x.from - y.from);
  const dayTabs = `<div class="days" role="group" aria-label="星期">${d.dayTabs.map(t => `<button data-act="plan.day" data-v="${t.day}" aria-pressed="${md === t.day}">${DAY_NAMES[t.day]}<small class="${t.conflict ? 'bad' : ''}">${t.conflict ? '衝堂' : t.count ? t.count + ' 門' : '空'}</small></button>`).join('')}</div>`;
  let tl = '';
  let p = 1;
  const lastP = Math.max(MIN_VISIBLE_PERIODS, ...daySeg.map(s => s.to));
  while (p <= lastP) {
    const st = daySeg.filter(s => s.from === p);
    if (st.length) {
      // 從這一節開始的課，連同時間相接重疊的課，排成同一列
      const grp = [...st];
      let end = Math.max(...grp.map(s => s.to));
      let grew = true;
      while (grew) {
        grew = false;
        daySeg.forEach(s => {
          if (!grp.includes(s) && s.from <= end && s.from >= p) {
            grp.push(s);
            end = Math.max(end, s.to);
            grew = true;
          }
        });
      }
      tl += `<div class="row"><div class="pt num">第 ${p}${end > p ? '–' + end : ''} 節<br>${start(p)}</div><div>${grp.map(s => {
        const x = grp.length > 1;
        return `<div class="crs ${x ? 'x' : ''} ${d.flash === s.c.id ? 'flash' : ''}"><b>${esc(s.c.name)}</b><div class="xs mu">第 ${s.from}${s.to > s.from ? '–' + s.to : ''} 節　${esc(s.room)}　${esc(s.c.className)}</div>${x ? `<div class="xs bad">與 ${esc(grp.filter(o => o !== s).map(o => o.c.name).join('、'))} 衝堂</div>` : ''}<div class="r"><button class="btn sm f3" data-act="plan.move" data-id="${s.c.id}">${ic('swap', 16)}換班</button><button class="btn sm" data-act="plan.remove" data-id="${s.c.id}">${ic('calMinus', 16)}移除</button></div></div>`;
      }).join('')}</div></div>`;
      p = end + 1;
      continue;
    }
    if (daySeg.some(s => s.from < p && s.to >= p)) {
      p++;
      continue;
    }
    tl += `<div class="row"><div class="pt num">第 ${p} 節<br>${start(p)}</div><button class="free" data-act="plan.emptySlot" data-d="${md}" data-p="${p}" aria-haspopup="dialog">${ic('search', 16)}空堂，找可修的課</button></div>`;
    p++;
  }

  const prog = d.progress.map(({ category: k, have, need, add }) => {
    const a = Math.min(have, need);
    const b = Math.min(add, Math.max(0, need - have));
    return `<div><div class="pr"><span>${k}</span><span class="num">${have}${add ? `<b> ＋${add}</b>` : ''} <span class="mu">／${need}</span></span></div><div class="bar" role="img" aria-label="${k} 已修 ${have}，本次預選 ${add}，應修 ${need}"><i style="width:${a / need * 100}%"></i><i class="add" style="width:${b / need * 100}%"></i></div></div>`;
  }).join('');

  const name = esc(d.planName);
  // 動線：選方案、看總覽 → 排課表 ｜ 畢業門檻 → 匯出 → 最後才是刪除／清空
  const left = `<div class="stack">
    <section class="blk"><div class="planrow" role="group" aria-label="方案">${d.planNames.map(t => `<button data-act="plan.select" data-v="${esc(t)}" aria-pressed="${d.planName === t}">${esc(t)}</button>`).join('')}<button data-act="plan.duplicate">${ic('copy', 16)}複製成新方案</button></div>${statsBlock(d.stats)}</section>
    <section class="blk"><div class="blk-h">${ic('cal')}<h2>${name}</h2><span class="grow"></span><span class="xs mu side-wide">拖曳課程可換到同科目的其他班</span></div><div class="mday">${dayTabs}<div class="tl">${tl}</div></div>${grid}</section></div>`;
  const right = `<div class="stack">
    <section class="blk"><div class="blk-h">${ic('layers')}<h2>畢業門檻</h2><span class="sm mu">含本次預選</span></div><div class="prog">${prog}<div class="legend"><span><i style="background:var(--acc)"></i>已修</span><span><i style="background:var(--ink)"></i>本次預選</span></div><p class="proto">（原型示範學生資料，正式版由 e-Portfolio 帶入）</p></div></section>
    <section class="blk"><div class="blk-h">${ic('copy')}<h2>匯出到選課系統</h2></div><textarea class="codebox num" id="codes" readonly aria-label="科目代碼清單">${esc(d.exportText)}</textarea>
     <button class="btn f4 full" data-act="plan.copy">${ic('copy', 18)}複製課號</button><p class="xs mu pp">預選不等於正式加選，請到選課系統貼上課號完成選課。</p></section>
    <section class="blk"><div class="wrap">${d.canDelete ? `<button class="btn d sm" data-act="plan.delete">${ic('trash', 16)}刪除${name}</button>` : ''}<button class="btn sm" data-act="plan.clear">${ic('calMinus', 16)}清空${name}</button></div></section></div>`;
  return `${pageHeader({ view: 'plan', sub: `${name}　${cs.length} 門課　${d.credits} 學分` })}<div class="wide pl">${left}${right}</div>`;
}

/**
 * 某天的所有上課區段，附上所屬課程。
 * @param {import('../../model/Course.js').Course[]} courses
 * @param {number} day
 */
function segmentsOn(courses, day) {
  return courses.flatMap(c => c.segments.filter(s => s.day === day).map(s => ({ ...s, c })));
}
