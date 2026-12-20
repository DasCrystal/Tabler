import { esc } from '../ui/dom.js';
import { DAYN, rng, slotsText, timeText } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { DC } from './home.js';

/**
 * 預選課表：五欄星期看板，直接在格子裡預覽與編輯（排版 C）。
 * 衝堂、學分、加入後的結果都由 Model 計算（getPlan、getMyCandidates 的 after）。
 * @param {any} app
 */
export function installPlan(app) {
  /** 編輯狀態：{mode:'add', d, p} 或 {mode:'swap', from}；cands 候選課、pv 預覽的那一門 */
  let ed = null;
  let sel = null;

  const def = {
    tone: 'var(--cY)',
    title: '預選課表',
    sub: d => (d ? `${d.count} 門 ${d.credits} 學分／上限 ${d.cap}` : ''),
    load: () => app.call('getPlan'),
    build: d => ({ act: `<button class="btn sm" data-act="open" data-v="query">${ic('search', 16)}找課</button>`, body: body(d) }),
    drawn: () => {
      if (scrollLeft) {
        const b = document.querySelector('.pboard');
        if (b) b.scrollLeft = scrollLeft;
        scrollLeft = 0;
      }
    },
  };
  let scrollLeft = 0;

  const byId = d => new Map(d.courses.map(c => [c.id, c]));
  const preview = () => ed?.cands?.find(x => x.course.id === ed.pv) || null;

  /** 看板上顯示的課：編輯時把預覽的那一門放進去 */
  function viewList(d) {
    const pv = preview();
    if (!pv) return d.courses;
    return ed.mode === 'swap' ? d.courses.map(c => (c.id === ed.from ? pv.course : c)) : [...d.courses, pv.course];
  }

  function body(d) {
    const map = byId(d);
    const pv = preview();
    const list = viewList(d);
    const conflictSlots = new Set(pv ? pv.after.conflictSlots || [] : d.conflictSlots || []);
    const N = Math.max(8, ...list.flatMap(c => (c.segments || []).map(s => s.to)));
    const periods = app.meta?.periods || [];
    const fix = d.conflicts?.length && !ed
      ? `<section class="blk"><h2>要先處理的衝堂</h2>${d.conflicts.map(x => {
          const a = map.get(x.a);
          const b = map.get(x.b);
          return a && b ? `<div class="r2"><p><b>${esc(a.name)}</b> 和 <b>${esc(b.name)}</b> 在${esc(slotsText(x.slots))}衝堂。</p><div class="acts"><button class="btn acc sm" data-act="pswap" data-id="${esc(a.id)}">換${esc(a.name)}的班</button><button class="btn acc sm" data-act="pswap" data-id="${esc(b.id)}">換${esc(b.name)}的班</button></div></div>` : '';
        }).join('')}</section>`
      : '';
    const unchecked = d.unchecked?.length ? `<p class="s13 pad b">有 ${d.unchecked.length} 門課還沒檢查衝堂：這台裝置還沒有課程資料，連上網路後會自動檢查。</p>` : '';
    const missing = d.missing?.length ? `<p class="s13 pad bad">有 ${d.missing.length} 門課已經不在這學期的資料裡，可以從課表移出。</p>` : '';
    const withdrawn = (d.withdrawn || []).map(id => map.get(id)?.name).filter(Boolean);
    const stopped = withdrawn.length ? `<p class="s13 pad bad">${esc(withdrawn.join('、'))} 已停開。</p>` : '';
    return `${fix}${unchecked}${missing}${stopped}
<div class="ptabs" role="group" aria-label="跳到星期">${[1, 2, 3, 4, 5].map(n => `<button data-act="pjump" data-v="${n}" style="background:${DC[n]}">${DAYN[n]}</button>`).join('')}</div>
<div class="pboard${ed ? ' editing' : ''}"><div class="prail" style="grid-template-rows:auto repeat(${N},var(--ph))" aria-hidden="true"><span></span>${[...Array(N)].map((_, i) => `<span><b class="num">${i + 1}</b><span class="s12 num">${esc(periods[i]?.start || '')}</span></span>`).join('')}</div>${[1, 2, 3, 4, 5].map(n => dayCol(n, N, list, conflictSlots, pv, periods)).join('')}</div>
${tray(d)}${d.stale ? '<p class="s12 pad">目前離線，衝堂與學分是用上次下載的課程資料算的。</p>' : ''}`;
  }

  function dayCol(d, N, list, cx, pv, periods) {
    const segs = list.flatMap(c => (c.segments || []).filter(s => s.day === d).map(s => ({ c, a: s.from, b: s.to, room: s.room }))).sort((x, y) => x.a - y.a || y.b - x.b);
    const groups = [];
    for (const s of segs) {
      const g = groups.at(-1);
      if (g && s.a <= g.b) {
        g.l.push(s);
        g.b = Math.max(g.b, s.b);
      } else groups.push({ a: s.a, b: s.b, l: [s] });
    }
    const used = new Set(segs.flatMap(s => Array.from({ length: s.b - s.a + 1 }, (_, i) => s.a + i)));
    const pick = ed?.mode === 'add' ? ed : null;
    let out = '';
    for (let p = 1; p <= N; p++) {
      if (used.has(p)) continue;
      const on = pick && pick.d === d && pick.p === p;
      out += `<button class="fc${on ? ' on' : ''}" style="grid-row:${p + 1}" data-act="pick" data-v="${d}-${p}" aria-pressed="${!!on}" aria-label="週${DAYN[d]}第 ${p} 節空堂，找能修的課">${ic('plus', 16)}<span class="s12">${on ? '選這節' : '第 ' + p + ' 節'}</span></button>`;
    }
    const card = s => {
      const x = Array.from({ length: s.b - s.a + 1 }, (_, i) => `${d}-${s.a + i}`).some(k => cx.has(k));
      const g = pv && s.c.id === pv.course.id;
      const on = sel === s.c.id || (ed?.mode === 'swap' && !pv && ed.from === s.c.id);
      return `<article class="pc${x ? ' x' : ''}${g ? ' ghost' : ''}${on ? ' sel' : ''}">${g ? '<span class="s12 b">預覽</span>' : ''}<span class="pn num">${rng(s.a, s.b)}</span>${g ? `<b class="nm">${esc(s.c.name)}</b>` : `<button class="nm" data-act="psel" data-id="${esc(s.c.id)}" aria-pressed="${on}">${esc(s.c.name)}</button>`}<span class="s12 num">${esc(periods[s.a - 1]?.start || '')}　${esc((s.room || '教室未定').split(',')[0])}</span>${x ? '<span class="s12 b">衝堂</span>' : ''}</article>`;
    };
    for (const g of groups) out += `<div class="pg" style="grid-row:${g.a + 1}/${g.b + 2}">${g.l.map(card).join('')}</div>`;
    return `<section class="pcol" id="pc${d}" aria-label="週${DAYN[d]}" style="--dc:${DC[d]};grid-template-rows:auto repeat(${N},var(--ph))"><div class="ph"><h2>週${DAYN[d]}</h2><span class="s13">${segs.length ? segs.length + ' 堂' : '沒課'}</span></div>${out}</section>`;
  }

  function tray(d) {
    const map = byId(d);
    if (ed) {
      const from = ed.mode === 'swap' ? map.get(ed.from) : null;
      const head = from ? `換 ${esc(from.name)} 的班` : `週${DAYN[ed.d]}第 ${ed.p} 節能修的課`;
      const pv = preview();
      const cands = ed.cands;
      const list = cands === undefined
        ? '<p class="s13">載入中…</p>'
        : cands.length
          ? `<div class="cands">${cands.map(x => {
              const c = x.course;
              const note = x.conflictNames?.length ? `<span class="s12 bad b">會和 ${esc(x.conflictNames.join('、'))} 衝堂</span>` : '<span class="s12">不會衝堂</span>';
              return `<button class="cand" data-act="pv" data-id="${esc(c.id)}" aria-pressed="${ed.pv === c.id}"><b>${esc(from ? c.className : c.name)}</b><span class="s12 num">${esc(timeText(c))}</span><span class="s12">${from ? esc((c.teachers || [])[0] || '') : `${esc(c.className)}　${c.credits} 學分`}</span>${note}</button>`;
            }).join('')}</div>`
          : `<p class="s13">${from ? '這門課沒有其他班。' : '這節沒有能修的課。'}</p>`;
      const foot = pv
        ? `<div class="trf"><p class="s13">${from ? '換班後' : '加入後'}：${pv.after.count} 門 <b class="num">${pv.after.credits}</b> 學分${pv.after.overCap ? '，<span class="bad b">超過上限</span>' : ''}　${pv.after.conflictSlots?.length ? `<span class="bad b">${pv.after.conflictSlots.length} 節衝堂</span>` : '沒有衝堂'}</p><button class="btn" data-act="pcancel">取消</button><button class="btn acc" data-act="pcommit">${from ? '換到 ' + esc(pv.course.className) : '加入 ' + esc(pv.course.name)}</button></div>`
        : '';
      return `<div class="tray" role="region" aria-label="${head}"><div class="trh"><h2>${head}</h2><span class="s12">點一門先放進課表看看</span><button class="ib sm" data-act="pcancel" aria-label="取消">${ic('x', 18)}</button></div>${list}${foot}</div>`;
    }
    const c = sel && map.get(sel);
    if (c) {
      return `<div class="tray" role="region" aria-label="${esc(c.name)}"><div class="trh"><h2>${esc(c.name)}</h2><span class="s12 num">${esc(c.className)}　${esc(timeText(c))}</span><button class="ib sm" data-act="pcancel" aria-label="取消選取">${ic('x', 18)}</button></div><div class="acts"><button class="btn sm" data-act="pswap" data-id="${esc(c.id)}">${ic('swap', 16)}換班</button><button class="btn sm" data-act="detail" data-id="${esc(c.id)}">詳細資料</button><button class="btn sm" data-act="prm" data-id="${esc(c.id)}" data-name="${esc(c.name)}">${ic('calMinus', 16)}移出課表</button></div></div>`;
    }
    return '<p class="s12 hint">點空的格子找那節能修的課，點課可以換班或移出。</p>';
  }

  const top = () => {
    const l = app.sheets.top();
    return l?.def === def ? l : null;
  };
  const redraw = () => {
    scrollLeft = document.querySelector('.pboard')?.scrollLeft || 0;
    if (top()) app.sheets.redraw();
  };
  /** 取得候選課（空堂或換班） */
  async function candidates(input) {
    const mine = ed;
    try {
      const r = await app.call('getMyCandidates', input);
      if (ed === mine) ed.cands = r.items;
    } catch (e) {
      if (ed === mine) {
        ed = null;
        app.toast(e.message);
      }
    }
    redraw();
  }

  app.pages.plan = () => {
    ed = null;
    sel = null;
    app.open(def);
  };
  app.actions.pick = b => {
    const [d, p] = b.dataset.v.split('-').map(Number);
    sel = null;
    if (ed?.mode === 'add' && ed.d === d && ed.p === p) {
      ed = null;
      return redraw();
    }
    ed = { mode: 'add', d, p, pv: null, cands: undefined };
    redraw();
    candidates({ slot: `${d}-${p}` });
  };
  app.actions.psel = b => {
    ed = null;
    sel = sel === b.dataset.id ? null : b.dataset.id;
    redraw();
  };
  app.actions.pswap = b => {
    sel = null;
    ed = { mode: 'swap', from: b.dataset.id, pv: null, cands: undefined };
    redraw();
    document.querySelector('.tray')?.scrollIntoView?.({ block: 'nearest' });
    candidates({ swap: b.dataset.id });
  };
  app.actions.pv = b => {
    if (!ed) return;
    ed.pv = ed.pv === b.dataset.id ? null : b.dataset.id;
    redraw();
  };
  app.actions.pcancel = () => {
    ed = null;
    sel = null;
    redraw();
  };
  app.actions.prm = b => {
    sel = null;
    app.actions.rm(b);
  };
  app.actions.pcommit = async () => {
    const pv = preview();
    if (!pv) return;
    const was = ed;
    ed = null;
    sel = null;
    if (was.mode === 'swap') {
      const r = await app.run('replaceInPlan', { from: was.from, to: pv.course.id });
      if (!r) return;
      app.changed();
      app.toast(`${pv.course.name} 換到 ${pv.course.className}`, () => app.restore(r.previous));
    } else {
      app.actions.add({ dataset: { id: pv.course.id } });
    }
  };
  app.actions.pjump = b => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('pc' + b.dataset.v)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
  };
}
