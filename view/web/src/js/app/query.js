import { esc } from '../ui/dom.js';
import { DAYN, NUMN, rng, statusOf } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { courseRow, favBtn } from './courses.js';
import { DC } from './home.js';

const TYPES = ['專業必修', '專業選修', '通識必修', '通識選修'];
const PAGE = 24;

/**
 * 找課：關鍵字、條件、清單或依星期。條件留在畫面上，查詢交給 Controller（findCourses）。
 * @param {any} app
 */
export function installQuery(app) {
  const fresh = () => ({ q: '', mine: false, free: false, fit: false, types: [], slot: '', dept: false, mode: 'list', day: 1 });
  app.q = fresh();
  let layer = null;
  let observer = null;

  const profile = () => app.home?.profile || {};
  const criteria = (offset = 0, limit = PAGE) => {
    const f = app.q;
    const p = profile();
    const c = { q: f.q.trim(), types: f.types, noConflict: f.free, forMe: f.fit, sort: f.mode === 'day' ? 'time' : 'name', offset, limit };
    if (f.slot) c.slot = f.slot;
    if (p.dept && (f.mine || f.dept)) c.dept = p.dept;
    if (f.mine && p.grade) c.grades = [p.grade];
    if (f.mode === 'day') c.day = f.day;
    return c;
  };
  const fetchPage = (offset = 0, limit = PAGE) => app.call('findCourses', { criteria: criteria(offset, limit) });

  const results = d => {
    const f = app.q;
    const items = d.items;
    let html = '';
    if (f.mode === 'day') {
      html += `<div class="dt" role="group" aria-label="選星期">${[1, 2, 3, 4, 5].map(n => `<button data-act="qday" data-v="${n}" style="background:${DC[n]}" aria-pressed="${n === f.day}"><span>週${DAYN[n]}</span><b class="num">${d.dayCounts[n] || 0}</b></button>`).join('')}</div>`;
      html += items.map(it => dayCard(app, it, f.day)).join('');
    } else {
      html += items.map(it => courseRow(it, app.favs)).join('');
    }
    if (!d.total) html += `<p class="end">${f.mode === 'day' ? `週${DAYN[f.day]}沒有符合的課，換一天或放寬條件。` : '沒有符合的課程，換個條件試試。'}</p>`;
    else if (items.length < d.total) html += `<p class="end sent">已顯示 ${items.length} ／ ${d.total} 門，往下捲載入更多</p>`;
    else html += `<p class="end">${f.mode === 'day' ? `週${DAYN[f.day]}共` : '已列出全部'} ${d.total} 門</p>`;
    if (d.stale) html += '<p class="s12 pad">目前離線，用的是上次下載的課程資料。</p>';
    return html;
  };

  const chips = () => {
    const f = app.q;
    const p = profile();
    const list = [];
    if (f.slot) {
      const [d, n] = f.slot.split('-');
      list.push(`<button class="chip" data-act="qf" data-v="slot" aria-pressed="true">週${DAYN[d]}第 ${n} 節${ic('x', 14)}</button>`);
    }
    if (f.dept && !f.mine) list.push(`<button class="chip" data-act="qf" data-v="dept" aria-pressed="true">本系${ic('x', 14)}</button>`);
    const opts = [];
    if (p.role === 'student' && p.dept) {
      opts.push(['fit', '適合我', f.fit]);
      if (p.grade) opts.push(['mine', `本系${NUMN[p.grade] || p.grade}年級`, f.mine]);
    }
    opts.push(['free', '不衝堂', f.free], ...TYPES.map(t => [t, t, f.types.includes(t)]));
    return list.join('') + opts.map(([k, t, on]) => `<button class="chip" data-act="qf" data-v="${k}" aria-pressed="${on}">${t}</button>`).join('');
  };

  const def = {
    tone: 'var(--cK)',
    title: '找課',
    sub: () => app.home?.term?.name || '',
    async load(l) {
      // 資料變了（例如剛加入一門課）時，重新讀取目前已經載入的數量
      const res = await fetchPage(0, Math.min(100, Math.max(PAGE, l.data?.items?.length || 0)));
      return { ...res, items: res.items || [] };
    },
    build(d) {
      const f = app.q;
      return {
        body: `<label class="field" style="flex:none;background:var(--b1)">${ic('search', 18)}<input id="kw" type="search" placeholder="課名、教師、教室或班級" value="${esc(f.q)}" autocomplete="off" enterkeyhint="search"></label>
<div class="qbar"><div class="seg" role="group" aria-label="顯示方式"><button data-act="qmode" data-v="list" aria-pressed="${f.mode === 'list'}">${ic('list', 18)}清單</button><button data-act="qmode" data-v="day" aria-pressed="${f.mode === 'day'}">${ic('board', 18)}依星期</button></div><div class="flts">${chips()}</div></div>
<div class="res" id="qres">${results(d)}</div>`,
      };
    },
    drawn(ov, l) {
      bind(ov, l);
    },
  };

  /** 輸入框與「往下捲載入更多」 */
  function bind(ov, l) {
    const k = ov.querySelector('#kw');
    if (k && !k.dataset.bound) {
      k.dataset.bound = '1';
      let timer;
      const go = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          app.q.q = k.value;
          reload(l);
        }, 200);
      };
      k.addEventListener('input', e => !e.isComposing && go());
      k.addEventListener('compositionend', go);
      if (l.focus) {
        k.focus();
        l.focus = false;
      }
    }
    observer?.disconnect();
    const sent = ov.querySelector('.sent');
    if (sent) {
      observer = new IntersectionObserver(es => es.some(x => x.isIntersecting) && more(l), { rootMargin: '300px' });
      observer.observe(sent);
    }
  }

  /** 條件變了：只重畫結果，保留輸入框的焦點 */
  async function reload(l) {
    l.seq = (l.seq || 0) + 1;
    const seq = l.seq;
    try {
      const res = await fetchPage(0);
      if (seq !== l.seq) return;
      l.data = { ...res, items: res.items || [] };
      l.error = null;
    } catch (e) {
      if (seq !== l.seq) return;
      l.data = { total: 0, items: [], dayCounts: [], stale: false };
      app.toast(e.message);
    }
    draw(l);
  }
  function draw(l) {
    const box = document.getElementById('qres');
    if (!box || app.sheets.top() !== l) return;
    box.innerHTML = results(l.data);
    bind(app.el.overlay, l);
  }
  async function more(l) {
    const d = l.data;
    if (!d || l.loadingMore || d.items.length >= d.total) return;
    l.loadingMore = true;
    try {
      const res = await fetchPage(d.items.length);
      if (l.data === d) {
        d.items = d.items.concat(res.items || []);
        draw(l);
      }
    } catch (e) {
      app.toast(e.message);
    } finally {
      l.loadingMore = false;
    }
  }

  const open = (focus = false) => {
    layer = app.open(def);
    layer.focus = focus;
  };
  app.pages.query = () => open(true);

  const redraw = () => {
    const l = app.sheets.top();
    if (!l || l.def !== def) return;
    app.sheets.redraw();
    reload(l);
  };

  app.actions.preset = b => {
    const v = b.dataset.v;
    app.q = { ...fresh(), mine: v === 'mine' || v === 'free', free: v === 'free', types: v === 'ge' ? ['通識選修'] : v === 'elec' ? ['專業選修'] : [], dept: v === 'elec' };
    open();
  };
  app.actions.week = b => {
    app.q = { ...fresh(), free: true, fit: true, mode: 'day', day: +b.dataset.v };
    open();
  };
  app.actions.gap = b => {
    const [d, n] = b.dataset.v.split('-');
    app.q = { ...fresh(), slot: b.dataset.v, free: true };
    open();
    app.toast(`只列週${DAYN[d]}第 ${n} 節能上、不衝堂的課`);
  };
  app.actions.qf = b => {
    const f = app.q;
    const v = b.dataset.v;
    if (v === 'slot') f.slot = '';
    else if (v === 'dept') f.dept = false;
    else if (v === 'fit' || v === 'free' || v === 'mine') f[v] = !f[v];
    else f.types = f.types.includes(v) ? f.types.filter(x => x !== v) : [...f.types, v];
    redraw();
  };
  app.actions.qmode = b => {
    app.q.mode = b.dataset.v;
    redraw();
  };
  app.actions.qday = b => {
    app.q.day = +b.dataset.v;
    const l = app.sheets.top();
    if (l?.def === def) reload(l);
  };

  void layer;
}

function dayCard(app, it, d) {
  const c = it.course;
  const st = statusOf(it);
  const periods = app.meta?.periods || [];
  return (c.segments || []).filter(s => s.day === d).map(s => `<div class="r2 dc"><span class="pn num" style="background:${DC[d]}">${rng(s.from, s.to)}</span><div class="grow"><button class="nm" data-act="detail" data-id="${esc(c.id)}">${esc(c.name)}</button><span class="s12">${esc(periods[s.from - 1]?.start || '')} 起　${esc(s.room || '教室未定')}　${esc(c.className)}　<span class="nw">${c.credits} 學分</span></span>${st.t ? `<span class="s12 ${st.k}">${esc(st.t)}</span>` : ''}</div>${favBtn(c, app.favs.has(c.id))}${it.inPlan ? '' : `<button class="btn acc sm" data-act="add" data-id="${esc(c.id)}">加入</button>`}</div>`).join('');
}
