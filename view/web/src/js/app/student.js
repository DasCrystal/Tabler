import { esc } from '../ui/dom.js';
import { mdOf, timeText } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { addBtn, courseRow } from './courses.js';
import { pct } from './home.js';

/**
 * 我的最愛、畢業門檻、iClass 待辦、e-profolio。
 * @param {any} app
 */
export function installStudent(app) {
  app.pages.favs = () => app.open({
    tone: 'var(--cP)',
    cols: true,
    title: '我的最愛',
    sub: d => (d ? `${d.items.length} 門，收藏不代表加選` : ''),
    load: async () => {
      const r = await app.call('listFavorites');
      app.favs = new Set((r.items || []).map(x => x.course.id));
      return { ...r, items: r.items || [] };
    },
    build: d => {
      const ok = d.items.filter(x => !x.inPlan && !x.conflictsWith?.length && x.course.segments?.length);
      return {
        body: d.items.length
          ? `${ok.length ? `<p class="s13 pad">${ok.length} 門可以直接加入，不會衝堂。</p>` : ''}${d.items.map(it => courseRow(it, app.favs)).join('')}${d.missing?.length ? `<p class="s12 pad">有 ${d.missing.length} 門收藏的課已經不在這學期的資料裡。</p>` : ''}`
          : '<p class="s13 pad">還沒有收藏。找課時點愛心就會出現在這裡。</p>',
      };
    },
  });

  app.pages.grad = () => app.open({
    tone: 'var(--cG2)',
    cols: true,
    title: '畢業門檻',
    sub: '已修學分是示範資料',
    load: () => app.call('getGraduation'),
    build: g => ({
      body: g.categories.length
        ? g.categories.map(r => {
            const left = Math.max(0, r.need - r.have - r.add);
            const sug = r.suggestions.map(it => `<div class="r2 it"><div class="grow"><button class="nm" data-act="detail" data-id="${esc(it.course.id)}">${esc(it.course.name)}</button><span class="s12 num">${esc(timeText(it.course))}　${it.course.credits} 學分</span></div>${addBtn(it.course, false)}</div>`).join('');
            return `<section class="blk"><div class="gh"><h2>${esc(r.category)}</h2><span class="num"><b>${r.have + r.add}</b>／${r.need} 學分</span></div><div class="bar"><i style="width:${pct(r.have, r.need)}%"></i><i style="width:${pct(r.add, r.need)}%"></i></div>
<p class="s13">已修 ${r.have}，這次預選 ${r.add}，${left ? `還差 ${left} 學分。` : '已經夠了。'}</p>${r.planned.length ? `<p class="s12">預選裡算這類的：${esc(r.planned.join('、'))}</p>` : ''}
${left && !sug && r.category !== '自由選修' ? '<p class="s12">這學期這類的課都會和你的課表衝堂，或還沒排時間。</p>' : ''}${sug ? `<h3>這學期能補、不會衝堂的</h3>${sug}` : ''}</section>`;
          }).join('') + (g.stale ? '<p class="s12 pad">目前離線，用的是上次下載的課程資料。</p>' : '')
        : '<p class="s13 pad">還沒有修課紀錄，所以算不出門檻。</p>',
    }),
  });

  app.pages.iclass = () => app.open({
    tone: 'var(--cO)',
    cols: true,
    title: 'iClass 待辦',
    sub: d => (d ? `還有 ${d.open.length} 項` : ''),
    load: () => app.call('listTodos'),
    build: d => {
      const soon = new Date();
      soon.setDate(soon.getDate() + 7);
      const limit = soon.toISOString().slice(0, 10);
      const row = t => `<div class="r2 it${t.done ? ' dn' : ''}"><button class="ck" data-act="todo" data-v="${esc(t.id)}" aria-pressed="${t.done}" aria-label="${t.done ? '標成未完成' : '標成完成'} ${esc(t.title)}">${t.done ? ic('check', 18) : ''}</button><div class="grow"><b>${esc(t.title)}</b><span class="s12">${esc(t.course)}　${esc(t.kind)}　${mdOf(t.due)} 截止</span></div></div>`;
      const week = d.open.filter(t => t.due <= limit);
      const later = d.open.filter(t => t.due > limit);
      return {
        body: `<section class="blk"><h2>這 7 天內截止</h2>${week.map(row).join('') || '<p class="s13">這週沒有要交的。</p>'}</section>${later.length ? `<section class="blk"><h2>之後</h2>${later.map(row).join('')}</section>` : ''}
<section class="blk"><h2>課程公告</h2>${d.notices.map(n => `<div class="r2 it"><div class="grow"><b>${esc(n.text)}</b><span class="s12">${esc(n.course)}　${mdOf(n.date)}</span></div></div>`).join('')}</section>
${d.done.length ? `<section class="blk"><h2>做完的</h2>${d.done.map(row).join('')}</section>` : ''}<p class="s12 pad">這裡是示範資料；打勾只記在這台裝置，不會改到 iClass。</p>`,
      };
    },
  });
  app.actions.todo = async b => {
    if (await app.run('toggleTodo', { id: b.dataset.v })) app.changed();
  };

  app.pages.folio = () => app.open({
    tone: 'var(--cT)',
    cols: true,
    title: 'e-profolio',
    sub: '學習歷程（示範資料）',
    load: () => app.call('getPortfolio'),
    build: f => ({
      body: `<section class="blk"><h2>畢業前要完成的</h2>${f.goals.map(g => `<div class="r2"><div class="gh"><b>${esc(g.title)}</b><span class="num s13">${g.have}／${g.need} ${esc(g.unit)}</span></div><div class="bar"><i style="width:${pct(g.have, g.need)}%"></i></div></div>`).join('')}</section>
<section class="blk"><h2>證照與證明</h2>${f.certificates.map(c => `<div class="r2 it"><div class="grow"><b>${esc(c.title)}</b><span class="s12">${esc(c.note)}</span></div></div>`).join('')}</section>
<section class="blk"><h2>最近的紀錄</h2>${f.records.map(c => `<div class="r2 it"><div class="grow"><b>${esc(c.title)}</b><span class="s12">${esc(c.note)}</span></div></div>`).join('')}</section>
<p class="s12 pad">學習歷程要等學校系統串接後才會是你自己的資料。</p>`,
    }),
  });
}
