import { esc } from '../ui/dom.js';
import { DAYN, LEVEL, NUMN, errorText, mdOf, rng, statusOf, timeText } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { favBtn } from './courses.js';

/** 星期的顏色（週一到週五） */
export const DC = ['', 'var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)', 'var(--d5)'];

/**
 * 首頁（排版 C）：今天的課、預選課表、iClass 待辦、找課、這週哪天能補課、公告、最愛、畢業門檻、其他系統。
 * @param {any} app
 */
export function installHome(app) {
  app.renderHome = () => {
    const h = app.home;
    const now = new Date();
    if (!h) {
      app.el.app.innerHTML = `<div class="wrap"><div class="top"><div><h1>${now.getMonth() + 1} 月 ${now.getDate()} 日 週${DAYN[now.getDay() || 7]}</h1>
<p class="s13">${app.homeError ? errorText(app.homeError) : '載入中…'}</p></div></div>${app.homeError ? `<button class="btn" data-act="retry">${ic('refresh', 16)}再試一次</button>` : ''}</div>`;
      return;
    }
    const p = h.profile;
    const student = p.role === 'student';
    const clash = h.plan.conflictSlots.length;
    const term = h.term?.name || '';
    const who = [p.name, p.className].filter(Boolean).join('　') || '設定身分';
    const sub = h.offline ? '目前離線，顯示上次的資料' : term ? `${term}　課程資料 ${mdOf(h.term.updatedAt.slice(0, 10))} 更新` : '';
    app.el.app.innerHTML = `<div class="wrap"><div class="top"><div><h1>${now.getMonth() + 1} 月 ${now.getDate()} 日 週${DAYN[now.getDay() || 7]}</h1><p class="s13">${esc(sub)}</p></div><button class="me" data-act="open" data-v="account" aria-label="帳號"><i>${ic('user', 18)}</i><span>${esc(who)}</span></button></div>
<div class="bento${student ? '' : ' nograd'}">
 ${todayTile(h)}
 ${planTile(h, clash)}
 ${todoTile(h)}
 ${findTile(h, p)}
 ${weekTile(h, student)}
 ${newsTile(h)}
 ${favTile(h)}
 <section class="t go" aria-label="其他系統"><button data-act="open" data-v="plan">${ic('cal', 24)}課表</button><button data-act="open" data-v="iclass">${ic('book', 24)}iClass</button><button data-act="open" data-v="folio">${ic('folder', 24)}e-profolio</button><button data-act="open" data-v="account">${ic('user', 24)}帳號</button></section>
 ${student ? gradTile(h) : ''}
</div>
<nav class="nav mnav" aria-label="導覽"><button aria-current="page">${ic('sun', 20)}<span>首頁</span></button><button data-act="open" data-v="plan">${ic('cal', 20)}<span>課表</span>${clash ? `<i class="badge x">${clash}</i>` : ''}</button><button data-act="open" data-v="query">${ic('search', 20)}<span>找課</span></button><button data-act="open" data-v="feed">${ic('bell', 20)}<span>公告</span>${h.feed.unread ? `<i class="badge">${h.feed.unread}</i>` : ''}</button><button data-act="open" data-v="account">${ic('user', 20)}<span>帳號</span></button></nav>
<p class="proto">課程資料取自學校的修課資料表；學生身分、修課紀錄、iClass 待辦與學習歷程是示範資料。課表、收藏與已讀只存在這台裝置。</p></div>`;
  };

  app.actions.open = b => app.pages[b.dataset.v]?.();
  app.pages = app.pages || {};
}

function todayTile(h) {
  const t = h.today;
  const rows = t.classes.map(c => `<div class="cl"><span class="tm num">${esc(c.start)}</span><div><b>${esc(c.name)}</b>${c.next ? '<span class="now">下一堂</span>' : ''}<div class="s13">${esc(c.room || '教室未定')}　第 ${rng(c.from, c.to)} 節　${esc(c.teacher)}</div>${c.clash ? '<div class="s13 bad b">和同時段的課衝堂</div>' : ''}</div><button class="btn sm" data-act="detail" data-id="${esc(c.id)}">詳細資料</button></div>`).join('');
  return `<section class="t today"><div class="th"><h2>${esc(t.label)}的課</h2><span class="s13">${t.classes.length} 堂</span></div>
${rows || '<p class="s13">這天沒有排課。</p>'}
<button class="lnk end" data-act="open" data-v="plan">看整週課表</button></section>`;
}

function planTile(h, clash) {
  const p = h.plan;
  const used = new Set(p.usedSlots);
  const cx = new Set(p.conflictSlots);
  let mini = '';
  for (let n = 1; n <= 8; n++) for (let d = 1; d <= 5; d++) mini += `<i class="${cx.has(`${d}-${n}`) ? 'x' : used.has(`${d}-${n}`) ? 'on' : ''}"></i>`;
  const note = p.unchecked.length
    ? `<p class="s13 b">有 ${p.unchecked.length} 門離線時加入的課，連上網路後才會檢查衝堂。</p>`
    : clash
      ? `<p class="s13 bad b">有 ${clash} 節衝堂，選課前要先處理。</p>`
      : '<p class="s13">沒有衝堂。</p>';
  return `<section class="t plan"><div class="th"><h2>預選課表</h2></div><div class="n"><span><b class="num">${p.count}</b><span class="s12">門課</span></span><span><b class="num">${p.credits}</b><span class="s12">學分／上限 ${p.cap}</span></span></div>
<div class="mini" aria-hidden="true">${mini}</div><div class="mdays s12" aria-hidden="true">${[1, 2, 3, 4, 5].map(d => `<span>${DAYN[d]}</span>`).join('')}</div>
${note}<button class="btn" data-act="open" data-v="plan">${clash ? '處理衝堂' : '打開課表'}</button></section>`;
}

function todoTile(h) {
  const top = h.todos.top.map(t => `<div class="d"><span class="s12 num">${mdOf(t.due)} 截止</span><b>${esc(t.title)}</b><span class="s13">${esc(t.course)}</span></div>`).join('');
  return `<section class="t todo"><div class="th"><h2>iClass 待辦</h2><span class="s13">${h.todos.open} 項</span></div>${top || '<p class="s13">都做完了。</p>'}<button class="lnk end" data-act="open" data-v="iclass">看全部待辦</button></section>`;
}

function findTile(h, p) {
  const mine = p.role === 'student' && p.dept && p.grade ? `<button data-act="preset" data-v="mine">本系${NUMN[p.grade] || p.grade}年級</button><button data-act="preset" data-v="free">不會衝堂的課</button>` : '';
  return `<section class="t find"><div class="th"><h2>找課</h2><span class="s13">${esc(h.term?.name || '這學期')}全校的課</span></div><button class="big" data-act="open" data-v="query">${ic('search', 20)}課名、教師、教室或班級</button>
<div class="q">${mine}<button data-act="preset" data-v="ge">通識選修</button><button data-act="preset" data-v="elec">專業選修</button></div></section>`;
}

function weekTile(h, student) {
  if (!student || !h.week.length) {
    return `<section class="t week"><div class="th"><h2>這週哪天還能補課</h2></div><p class="s13">${student ? '連上網路後會算出每天還能補的課。' : '在帳號頁設定成學生並選好系級，就會算出每天還能補的課。'}</p></section>`;
  }
  return `<section class="t week"><div class="th"><h2>這週哪天還能補課</h2><span class="s13">數字是那天不會衝堂、你還沒修過的課</span></div>
<div class="wd">${h.week.map(w => `<button class="dd" data-act="week" data-v="${w.day}" style="background:${DC[w.day]}"><span class="dn">週${DAYN[w.day]}</span><b class="num">${w.fit}</b><span class="s12">門可補　空 ${w.free} 節</span></button>`).join('')}</div></section>`;
}

function newsTile(h) {
  const f = h.feed;
  const rows = f.top.map(a => `<button class="nw2" data-act="ann" data-id="${a.id}"><span class="s12">${esc(a.posterName)}　${esc(a.category)}${a.priority ? `　<span class="b${a.priority === 2 ? ' bad' : ''}">${LEVEL[a.priority]}</span>` : ''}</span><span class="tt${a.read ? '' : ' unread'}">${esc(a.title)}</span>${a.reasons?.length ? `<span class="s12">${esc(a.reasons.slice(0, 2).join('、'))}</span>` : ''}</button>`).join('');
  return `<section class="t news"><div class="th"><h2>公告</h2><span class="s13">${f.unread ? `${f.unread} 則未讀` : '都讀過了'}</span></div>${rows ? `<div class="nl">${rows}</div>` : '<p class="s13">目前沒有給你的公告。</p>'}<button class="lnk end" data-act="open" data-v="feed">看全部公告</button></section>`;
}

function favTile(h) {
  const f = h.favorites;
  const rows = f.top.map(it => {
    const c = it.course;
    const st = statusOf(it);
    return `<div class="r2 it"><div class="grow"><button class="nm" data-act="detail" data-id="${esc(c.id)}">${esc(c.name)}</button><span class="s12 num">${esc(timeText(c))}　${esc(c.className)}</span>${st.t ? `<span class="s12 ${st.k}">${esc(st.t)}</span>` : ''}</div>${favBtn(c, true)}${it.inPlan ? '<span class="s12 nw">已在課表</span>' : `<button class="btn acc sm" data-act="add" data-id="${esc(c.id)}">${ic('calPlus', 16)}加入課表</button>`}</div>`;
  }).join('');
  return `<section class="t favs"><div class="th"><h2>我的最愛</h2><span class="s13">${f.count} 門　收藏不代表加選</span></div>${rows || '<p class="s13">還沒有收藏。找課時點愛心就會出現在這裡。</p>'}
<button class="lnk end" data-act="open" data-v="favs">${f.count > 4 ? `看全部 ${f.count} 門` : '打開我的最愛'}</button></section>`;
}

function gradTile(h) {
  const g = h.grad;
  if (!g.rows.length) return `<section class="t gradt"><div class="th"><h2>畢業門檻</h2></div><p class="s13">還沒有修課紀錄。</p></section>`;
  const bars = g.rows.map(r => `<div class="gr"><span>${esc(r.category)}</span><div class="bar"><i style="width:${pct(r.have, r.need)}%"></i><i style="width:${pct(r.add, r.need)}%"></i></div><span class="num">${r.have + r.add}／${r.need}</span></div>`).join('');
  return `<section class="t gradt"><div class="th"><h2>畢業門檻</h2><button class="lnk" data-act="open" data-v="grad">看還差哪些</button></div>
<div class="n"><span><b class="num">${g.have}</b><span class="s12">已修加預選</span></span><span><b class="num">${Math.max(0, g.need - g.have)}</b><span class="s12">還差學分</span></span></div>${bars}<p class="s12">綠色是已修，黃色是這次預選。</p></section>`;
}

export const pct = (a, b) => (b ? Math.min(100, (a / b) * 100) : 0);
