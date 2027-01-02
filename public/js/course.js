// 找課與課表：查詢、上課時段、教學計劃、換班、拖曳排課、分享。所有計算都在瀏覽器做，改動再存到後端。
import { api } from './api.js';
import { esc, ic, nf, ymd, DAY } from './util.js';
import { CAT, BY, catalog, reloadCatalog, updated, runs, rng, clash, short } from './catalog.js';
import { $, $$, copyOf, toast, copy, showDlg, formDlg, wireDialogs } from './dlg.js';

const store = () => window.Alpine.store('s');
const now = () => new Date(),
  pad = n => String(n).padStart(2, '0'),
  PG = 10;
const is = k => {
  const r = store().role;
  return r === k || (k === 'teacher' && r === 'ta');
};
const can = p => store().can(p);
const login = () => store().needLogin();
const room = cr => (CREDIT_CAP === Infinity ? '' : `還可以加 ${CREDIT_CAP - cr} 學分，`);
let PERIODS = [],
  DEPTS = {},
  SYSTEMS = {},
  GRAD = [],
  CREDIT_CAP = 25;
// 自己的系所、年級與學制，用來預先帶入條件和排候選順序
const ME = () => {
  const m = store().me || {};
  return {
    dept: m.dept || '',
    grade: m.grade ? String(m.grade) : '',
    sys: is('student') && !/研究生|進修/.test(m.track || '') ? '四技' : '',
  };
};

/* 課表資料：畫面直接改 S，save() 再把差異送到後端 */
let S = { plans: [], main: '', cur: '', target: '', fav: [], shared: [] };
let srv = { plans: new Map(), main: '', fav: new Set(), shared: new Set() },
  chain = Promise.resolve();
const keyP = p => JSON.stringify([p.n, p.ids, p.blk || []]);
async function sync() {
  const w = copyOf(S);
  for (const p of w.plans) {
    const o = srv.plans.get(p.k),
      body = { name: p.n, ids: p.ids, blk: p.blk || [] };
    if (!o) {
      const t = await api.createTimetable(body);
      srv.plans.set(p.k, { id: t.id, key: keyP(p), token: null });
      if (t.main) srv.main = p.k;
    } else if (o.key !== keyP(p)) {
      await api.updateTimetable(o.id, body);
      o.key = keyP(p);
    }
  }
  for (const [k, o] of [...srv.plans])
    if (!w.plans.some(p => p.k === k)) {
      await api.deleteTimetable(o.id);
      srv.plans.delete(k);
      if (srv.main === k) srv.main = '';
    }
  if (w.main && srv.main !== w.main && srv.plans.has(w.main)) {
    await api.updateTimetable(srv.plans.get(w.main).id, { main: true });
    srv.main = w.main;
  }
  const diff = async (list, had, fn) => {
    for (const x of list)
      if (!had.has(x)) {
        await fn(x, true);
        had.add(x);
      }
    for (const x of [...had])
      if (!list.includes(x)) {
        await fn(x, false);
        had.delete(x);
      }
  };
  await diff(w.fav, srv.fav, api.fav);
  await diff(
    w.shared.map(x => x.k),
    srv.shared,
    api.keepShared,
  );
}
const save = () => {
  if (store().me)
    chain = chain.then(sync).catch(async e => {
      toast(`沒有存成功：${e.message}`);
      await load(true);
    });
};
export const settled = () => chain;

let loadedFor = null;
async function load(force) {
  const s = store(),
    id = s.me?.id || '';
  PERIODS = s.school.periods;
  DEPTS = s.school.depts;
  SYSTEMS = s.school.systems;
  GRAD = s.school.grad;
  CREDIT_CAP = s.school.creditCap || Infinity;
  await catalog(s.school);
  if (loadedFor === id && !force) return;
  await chain;
  const d = s.me ? await api.timetables() : { timetables: [], favs: [], shared: [] };
  if ((store().me?.id || '') !== id) return;
  const keep = S.cur;
  S = {
    plans: d.timetables.map(t => ({ k: t.id, n: t.name, ids: t.ids, blk: t.blk })),
    fav: d.favs,
    shared: d.shared.map(x => ({ k: x.token, n: x.name, by: x.owner, ids: x.ids })),
  };
  S.main = d.timetables.find(t => t.main)?.id || '';
  S.cur = S.target = S.plans.some(p => p.k === keep) ? keep : S.main || S.plans[0]?.k || '';
  srv = {
    plans: new Map(S.plans.map((p, i) => [p.k, { id: p.k, key: keyP(p), token: d.timetables[i].token }])),
    main: S.main,
    fav: new Set(S.fav),
    shared: new Set(S.shared.map(x => x.k)),
  };
  ver++;
  hits.clear();
  pages.clear();
  if (loadedFor !== id) {
    const m = ME();
    buildOpts();
    Q = {
      ...Q,
      kw: '',
      dept: arr(m.dept),
      grade: arr(m.grade),
      type: [],
      sys: arr(Object.values(SYSTEMS).includes(m.sys) ? m.sys : ''),
      mode: 'any',
      slots: new Set(),
      fav: false,
    };
    page = 1;
  }
  loadedFor = id;
}
/* 老師與助教的課表就是授課班級 */
const tPlan = () => ({ k: 'teach', n: '授課課表', ids: store().me?.classes || [] });
/* 其他頁面要用的課：學生是首頁那張課表，老師是授課班級 */
export async function myCourses() {
  await load();
  return is('teacher') ? coursesOf(tPlan()) : coursesOf(stuMain());
}
export const gradNow = () => {
  const g = gradOf(stuMain());
  return { g, left: creditLeft(g), bar };
};
export const openCatalog = () => load();
// 課程資料改過之後重新讀取，畫面上的課表和查詢結果一起更新
const redo = () => {
  hits.clear();
  pages.clear();
  ver++;
  showDate();
  results();
  if ($('#board')) timetable();
};
export async function reloadCourses() {
  await reloadCatalog(store().school);
  await load(true);
  redo();
}
export async function plansChanged() {
  if (!loadedFor) return;
  await load(true);
  redo();
} // 在別的裝置改了課表
const showDate = () => {
  $('#cdate').textContent = updated ? ymd(new Date(updated)).replace(/-/g, '/') : '還沒匯入';
};
export { coursesOf, altsOf, clashNames };
// 對話裡的課表卡片：先預覽，不會加進自己的課表
export const planCard = ids => miniBoard(ids.map(i => BY.get(i)).filter(Boolean));
const hooks = {};
export const onCourse = o => Object.assign(hooks, o);
const notifyClass = id => hooks.notify?.(id),
  editCourse = id => hooks.edit?.(id);
// 問單位：訪客改填詢問表單，單位之間不走這裡
export async function askUnit(k, tx) {
  const s = store(),
    u = s.org.find(x => x.id === k || x.k === k);
  if (!s.me) {
    location.hash = '#form/ask-' + (u?.id || k);
    return;
  }
  if (s.isSource && u) return toast(`單位之間請${u.ext ? `打分機 ${u.ext}` : '打電話'}，或走公文`);
  try {
    const t = await api.openThread(u?.id || k),
      h = `#messages/${t.id}`;
    s.draft = tx;
    if (location.hash === h) window.dispatchEvent(new Event('hashchange'));
    else location.hash = h;
  } catch (e) {
    toast(e.message);
  }
}

/* 找課的條件選單：點左邊方格可以選好幾個，點文字就只選這一個 */
const MQ = document.createElement('div');
MQ.id = 'mq';
MQ.className = 'mq';
MQ.setAttribute('popover', '');
document.body.append(MQ);
let mqK = '',
  mqWas = '';
const OPTS = {
  dept: [
    '系所',
    () => {
      const has = new Set(CAT.map(c => c.dept.slice(0, 2)));
      return Object.entries(DEPTS)
        .filter(([k]) => has.has(k))
        .sort((a, b) => (a[0] < b[0] ? -1 : 1));
    },
  ],
  grade: ['年級', () => [1, 2, 3, 4].map(g => [String(g), `${g} 年級`])],
  type: ['課別', () => ['專業必修', '專業選修', '通識必修', '通識選修'].map(t => [t, t])],
  sys: ['學制', () => [...new Set(Object.values(SYSTEMS))].filter(s => CAT.some(c => c.sys === s)).map(s => [s, s])],
};
const optName = k => {
  const l = OPTS[k][1]()
    .filter(([v]) => Q[k].includes(v))
    .map(x => x[1]);
  return !l.length ? '全部' : l.length > 2 ? `${l[0]} 等 ${l.length} 項` : l.join('、');
};
function drawMq() {
  const [t, f] = OPTS[mqK],
    s = Q[mqK],
    row = (v, l) => {
      const on = v ? s.includes(v) : !s.length;
      return `<div class="mi ${on ? 'on' : ''}">${v ? `<button type="button" class="mb" role="checkbox" aria-checked="${on}" data-mt="${esc(v)}" aria-label="複選${esc(l)}" tabindex="-1"><i>${on ? ic('check', 16) : ''}</i></button>` : '<span class="mb"></span>'}<button type="button" class="ml" data-ms="${esc(v)}" aria-pressed="${on}" tabindex="-1">${esc(l)}</button></div>`;
    };
  MQ.setAttribute('aria-label', t);
  MQ.innerHTML =
    row('', '全部') +
    f()
      .map(x => row(...x))
      .join('');
}
function openMq(b) {
  if (mqWas === b.dataset.mq) {
    mqWas = '';
    return;
  }
  mqK = b.dataset.mq;
  drawMq();
  MQ.style.left = MQ.style.top = '0px';
  MQ.style.minWidth = b.offsetWidth + 'px';
  MQ.showPopover();
  b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect(),
    w = MQ.offsetWidth,
    dn = innerHeight - r.bottom - 12,
    up = r.top - 12,
    below = dn >= Math.min(320, MQ.scrollHeight) || dn >= up;
  MQ.style.maxHeight = Math.min(480, below ? dn : up) + 'px';
  const h = MQ.offsetHeight;
  MQ.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
  MQ.style.top = (below ? r.bottom + 4 : r.top - h - 4) + 'px';
  const f = MQ.querySelector('.on .ml') || MQ.querySelector('.ml');
  f.tabIndex = 0;
  f.focus({ preventScroll: true });
  f.scrollIntoView({ block: 'nearest' });
}
document.addEventListener(
  'pointerdown',
  e => {
    mqWas = MQ.matches(':popover-open') && e.target.closest?.('[data-mq]')?.dataset.mq === mqK ? mqK : '';
  },
  true,
);
MQ.addEventListener('toggle', e => {
  if (e.newState === 'closed') $$('[data-mq]').forEach(b => b.setAttribute('aria-expanded', 'false'));
});
// 選通識時系所和年級沒有意義，一起放寬
const setK = l => {
  const o = { [mqK]: l };
  let m = '';
  if (mqK === 'type' && l.length && l.every(v => v.startsWith('通識')) && (Q.dept.length || Q.grade.length)) {
    o.dept = [];
    o.grade = [];
    m = '通識不分系所，已改看全校';
  }
  setQ(o);
  if (m) toast(m);
};
MQ.addEventListener('click', e => {
  const m = e.target.closest('[data-mt]'),
    s = e.target.closest('[data-ms]');
  if (m) {
    const v = m.dataset.mt,
      y = MQ.scrollTop,
      l = Q[mqK];
    setK(l.includes(v) ? l.filter(x => x !== v) : [...l, v]);
    drawMq();
    MQ.scrollTop = y;
    const b = [...MQ.querySelectorAll('[data-mt]')].find(x => x.dataset.mt === v);
    b.tabIndex = 0;
    b.focus({ preventScroll: true });
  }
  if (s) {
    setK(s.dataset.ms ? [s.dataset.ms] : []);
    MQ.hidePopover();
    $(`[data-mq=${mqK}]`).focus();
  }
});
MQ.addEventListener('keydown', e => {
  const b = e.target.closest('button'),
    R = [...MQ.querySelectorAll('.mi')],
    i = R.indexOf(b?.closest('.mi')),
    c = b?.matches('.mb') ? '.mb' : '.ml';
  if (i < 0) return;
  let n;
  if (e.key === 'ArrowDown') n = (R[i + 1] || R[0]).querySelector('button' + c) || (R[i + 1] || R[0]).querySelector('button');
  if (e.key === 'ArrowUp') n = (R[i - 1] || R[R.length - 1]).querySelector('button' + c) || (R[i - 1] || R[0]).querySelector('button');
  if (e.key === 'Home') n = R[0].querySelector('.ml');
  if (e.key === 'End') n = R[R.length - 1].querySelector('.ml');
  if (e.key === 'ArrowLeft') n = R[i].querySelector('button.mb');
  if (e.key === 'ArrowRight') n = R[i].querySelector('.ml');
  if (e.key === ' ' && c === '.ml') {
    e.preventDefault();
    R[i].querySelector('button.mb')?.click();
    return;
  }
  if (e.key === 'Tab') {
    MQ.hidePopover();
    return;
  }
  if (n) {
    e.preventDefault();
    MQ.querySelectorAll('[tabindex="0"]').forEach(x => (x.tabIndex = -1));
    n.tabIndex = 0;
    n.focus();
    n.scrollIntoView({ block: 'nearest' });
  }
});

const plan = k => S.plans.find(p => p.k === k);
const own = () => S.plans,
  NOP = { k: '', n: '新的課表', ids: [], none: 1 };
const stuMain = () => plan(S.main) || S.plans[0] || NOP;
const blkOf = p => (p.blk || []).flatMap(b => Array.from({ length: b.b - b.a + 1 }, (_, i) => `${b.d}-${b.a + i}`));
const coursesOf = p => p.ids.map(i => BY.get(i)).filter(Boolean);
const target = () => plan(S.target) || S.plans[0] || NOP;
// 一張課表都沒有時，加課會先建一張
const ensure = p => {
  if (!p.none && S.plans.includes(p)) return p;
  const n = { k: 'u' + Date.now().toString(36), n: '我的課表', ids: [] };
  S.plans.push(n);
  S.main = S.cur = S.target = n.k;
  return n;
};
const clashNames = (c, p) => [
  ...new Set([
    ...coursesOf(p)
      .filter(o => o.id !== c.id && clash(c, o))
      .map(o => o.name),
    ...(p.blk || []).filter(b => blkOf({ blk: [b] }).some(k => c.slots.has(k))).map(b => b.t),
  ]),
];

/* 查詢：條件一變就先算好，並預先排好前後頁 */
const arr = x => (Array.isArray(x) ? x : x ? [String(x)] : []);
let Q = { kw: '', dept: [], grade: [], type: [], sys: [], mode: 'any', slots: new Set(), fav: false },
  page = 1,
  ver = 0;
const hits = new Map(),
  pages = new Map();
const within = q => {
  if (q.mode === 'pick') return q.slots.size ? q.slots : null;
  if (q.mode === 'free') {
    const used = new Set([...coursesOf(target()).flatMap(c => [...c.slots]), ...blkOf(target())]),
      s = new Set();
    for (let d = 1; d <= 7; d++) for (let p = 1; p <= 14; p++) if (!used.has(`${d}-${p}`)) s.add(`${d}-${p}`);
    return s;
  }
  return null;
};
const keyOf = q =>
  JSON.stringify([q.kw, q.dept, q.grade, q.type, q.sys, q.mode, [...q.slots].sort(), q.fav, q.mode === 'free' || q.fav ? ver : 0]);
function find(q) {
  const k = keyOf(q);
  if (hits.has(k)) return hits.get(k);
  const w = nf(q.kw).split(/\s+/).filter(Boolean),
    inn = within(q);
  const [D, Y, T, X] = [q.dept, q.grade, q.type, q.sys].map(arr);
  const r = CAT.filter(
    c =>
      (!D.length || D.some(d => c.dept.startsWith(d))) &&
      (!Y.length || Y.includes(String(c.grade))) &&
      (!T.length || T.includes(c.type)) &&
      (!X.length || X.includes(c.sys)) &&
      w.every(x => c.text.includes(x)) &&
      (!inn || (c.slots.size && [...c.slots].every(s => inn.has(s)))) &&
      (!q.fav || S.fav.includes(c.id)),
  );
  if (hits.size > 200) hits.clear();
  hits.set(k, r);
  return r;
}
let resHTML = (list, from, t) => {
  return `<table class="ctab"><thead><tr><th>課程</th><th>教師</th><th>時間</th><th>教室</th><th>學分</th><th>修課</th><th><span class="vh">操作</span></th></tr></thead><tbody>${list
    .map((c, i) => {
      const stu = is('student'),
        on = stu && t.ids.includes(c.id),
        x = on || !stu ? [] : clashNames(c, t),
        f = S.fav.includes(c.id);
      return `<tr data-id="${esc(c.id)}"><td class="cn"><button type="button" class="nm" data-do="open">${esc(c.name)}</button><br><span class="s12 mu">${esc(c.type)}　${esc(c.cls)}</span></td><td class="te">${esc(short(c.teacher))}</td><td class="tm" data-l="時間"><span class="t">${
        c.seg
          .slice(0, 3)
          .map(s => `<b>週${DAY[s.d]} ${rng([s.a, s.b])} 節</b><span class="mu num">${PERIODS[s.a][0]}–${PERIODS[s.b][1]}</span>`)
          .join('') || '<b>未排時間</b>'
      }</span></td><td class="rm" data-l="教室">${esc(c.room).replace(/,/g, ', ')}</td><td class="num" data-l="學分">${c.credits}</td><td class="num" data-l="修課">${c.people} 人</td><td class="do2">${x.length ? `<span class="cl2 s12">和${esc(x.join('、'))}衝堂</span>` : ''}<div class="do">${stu ? `<button type="button" class="ib fav" data-do="fav" aria-pressed="${f}" aria-label="收藏${esc(c.name)}">${ic('heart')}</button>` : ''}<button type="button" class="btn sm" data-do="open">教學計劃</button>${stu || is('visitor') ? `<button type="button" class="btn sm ad" data-do="add" aria-pressed="${on}" aria-label="${on ? '從課表移除' : '加入課表'}：${esc(c.name)}">${on ? '已加入' : '加入課表'}</button>` : ''}${can('course') ? '<button type="button" class="btn sm ad" data-do="edc">修改</button>' : ''}</div></td></tr>`;
    })
    .join('')}</tbody></table>`;
};
function pageHTML(q, n) {
  const k = `${keyOf(q)}|${n}|${ver}`;
  if (pages.has(k)) return pages.get(k);
  const t = target(),
    from = (n - 1) * PG;
  const h = resHTML(find(q).slice(from, from + PG), from, t);
  if (pages.size > 60) pages.clear();
  pages.set(k, h);
  return h;
}
const idle = window.requestIdleCallback || (f => setTimeout(f, 60));
function pageNums(n, t) {
  if (t <= 7) return Array.from({ length: t }, (_, i) => i + 1);
  const s = [...new Set([1, t, n - 1, n, n + 1, ...(n < 4 ? [2, 3, 4] : []), ...(n > t - 3 ? [t - 1, t - 2, t - 3] : [])])]
    .filter(x => x > 0 && x <= t)
    .sort((a, b) => a - b);
  return s.flatMap((x, i) => (i && x - s[i - 1] > 1 ? [0, x] : [x]));
}
function results() {
  const r = find(Q),
    tot = Math.max(1, Math.ceil(r.length / PG));
  page = Math.min(page, tot);
  $('#rcount').textContent = `找到 ${r.length.toLocaleString()} 門課`;
  const wide = r.length
    ? 0
    : find({ kw: Q.kw, dept: '', grade: '', type: Q.type, sys: '', mode: 'any', slots: new Set(), fav: false }).length;
  $('#res').innerHTML = r.length
    ? pageHTML(Q, page)
    : `<div class="empty"><p>${Q.fav && !S.fav.length ? '還沒有收藏的課，按課程旁的愛心就會出現在這裡。' : wide ? '目前的系所、年級或時段裡沒有。' : Q.kw ? `找不到「${esc(Q.kw)}」，換個課名、老師或教室試試。` : '沒有符合全部條件的課。'}</p>${Q.fav && !S.fav.length ? '<button class="btn" type="button" data-relax>看全部課程</button>' : wide ? `<button class="btn dk" type="button" data-relax>看全校符合的 ${wide} 門</button>` : `<button class="btn" type="button" data-allq>清除全部條件</button>`}</div>`;
  $('#pager').innerHTML = r.length
    ? `<p class="s13 num">第 ${page} 頁／共 ${r.length.toLocaleString()} 筆</p><div class="pgs" role="group" aria-label="頁碼"><button type="button" data-p="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="上一頁">${ic('back')}</button>${pageNums(
        page,
        tot,
      )
        .map(x =>
          x
            ? `<button type="button" class="num" data-p="${x}" ${x === page ? 'aria-current="page"' : ''} aria-label="第 ${x} 頁">${x}</button>`
            : '<span>…</span>',
        )
        .join(
          '',
        )}<button type="button" data-p="${page + 1}" ${page === tot ? 'disabled' : ''} aria-label="下一頁">${ic('chev')}</button></div>`
    : '';
  $('#tgL').hidden = !is('student');
  $('#target').innerHTML = (own().length ? own() : [NOP])
    .map(p => `<option value="${p.k}" ${p.k === target().k ? 'selected' : ''}>${esc(p.n)}</option>`)
    .join('');
  const q = Q,
    n = page;
  idle(() => {
    if (n < tot) pageHTML(q, n + 1);
    if (n > 1) pageHTML(q, n - 1);
  });
}
function setQ(o) {
  Q = { ...Q, ...o };
  for (const k of ['dept', 'grade', 'type', 'sys']) Q[k] = arr(Q[k]);
  page = 1;
  syncOpts();
  results();
}
const slotText = q => (q.mode === 'any' ? '不限' : q.mode === 'free' ? '我的空堂' : `指定 ${q.slots.size} 節`);
function buildOpts() {
  const m = k =>
    `<div class="opt"><span class="s12">${OPTS[k][0]}</span><button type="button" data-mq="${k}" aria-haspopup="true" aria-expanded="false"></button>${ic('down')}</div>`;
  $('#opts').innerHTML =
    m('dept') +
    m('grade') +
    `<div class="opt"><span class="s12">上課時段</span><button type="button" id="slotBtn" aria-haspopup="dialog"></button>${ic('down')}</div>` +
    m('type') +
    m('sys') +
    `<label class="opt"><span class="s12">學期</span><select id="term"><option>${esc(store().school.term || '未設定')}</option></select>${ic('down')}</label>`;
}
function syncOpts() {
  $$('[data-mq]').forEach(b => {
    const k = b.dataset.mq,
      t = optName(k);
    b.textContent = t;
    b.setAttribute('aria-label', `${OPTS[k][0]}：${t}`);
  });
  const b = $('#slotBtn');
  b.textContent = slotText(Q);
  b.setAttribute('aria-label', `上課時段：${slotText(Q)}`);
  if ($('#kw').value.trim() !== Q.kw) $('#kw').value = Q.kw;
  $('#favOnly').setAttribute('aria-pressed', Q.fav);
}
$('#kw').addEventListener('input', e => {
  const v = e.target.value.trim();
  if (v !== Q.kw) setQ({ kw: v });
});
$('#find').addEventListener('submit', e => e.preventDefault());
$('#opts').addEventListener('click', e => {
  if (e.target.closest('#slotBtn')) openSlots();
  const b = e.target.closest('[data-mq]');
  if (b) openMq(b);
});
$('#favOnly').addEventListener('click', () => setQ({ fav: !Q.fav }));
$('#clearQ').addEventListener('click', () => {
  setQ({ kw: '', dept: '', grade: '', type: '', sys: '', mode: 'any', slots: new Set(), fav: false });
  $('#kw').focus();
});
$('#target').addEventListener('change', e => {
  S.target = e.target.value;
  changed();
});
$('#pager').addEventListener('click', e => {
  const b = e.target.closest('[data-p]');
  if (!b) return;
  page = +b.dataset.p;
  results();
  const top = $('#results').getBoundingClientRect().top;
  if (top < 0) scrollBy(0, top - 12);
  $('#pager [aria-current]').focus({ preventScroll: true });
});
$('#res').addEventListener('click', e => {
  if (e.target.closest('[data-allq]')) return $('#clearQ').click();
  if (e.target.closest('[data-relax]')) {
    setQ({ dept: '', grade: '', sys: '', mode: 'any', slots: new Set(), fav: false });
    return;
  }
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const id = b.closest('[data-id]').dataset.id,
    act = b.dataset.do;
  if (act === 'open') return openCourse(id);
  if (act === 'edc') return editCourse(id);
  if (!store().me) return login();
  if (act === 'fav') toggleFav(id);
  else toggleCourse(id, target());
  $(`#res [data-id="${id}"] [data-do=${act}]`)?.focus({ preventScroll: true });
});
function toggleFav(id) {
  const on = S.fav.includes(id);
  S.fav = on ? S.fav.filter(x => x !== id) : [...S.fav, id];
  toast(on ? '已取消收藏' : '已收藏');
  changed();
}

/* 課表的增減，都可以復原 */
function changed() {
  ver++;
  save();
  results();
  timetable();
}
function edit(fn, text, go) {
  const old = copyOf(S.plans),
    sh = copyOf(S.shared),
    { cur, target: tg, main } = S;
  fn();
  changed();
  toast(
    text,
    () => {
      Object.assign(S, { plans: old, shared: sh, cur, target: tg, main });
      changed();
    },
    go,
  );
}
function toggleCourse(id, p) {
  const c = BY.get(id);
  if (p.ids.includes(id))
    return edit(() => {
      p.ids = p.ids.filter(x => x !== id);
    }, `已從「${p.n}」移除${c.name}`);
  const x = clashNames(c, p);
  edit(
    () => {
      const q = ensure(p);
      q.ids.push(id);
      S.cur = q.k;
    },
    `已加入「${p.none ? '我的課表' : p.n}」${x.length ? `，和${x.join('、')}衝堂` : ''}`,
    location.hash === '#timetable' ? null : ['看課表', '#timetable'],
  );
}

/* 上課時段：拖曳選取 */
let pk,
  drag = null;
const cellsHTML = () => {
  const inn = pk.mode === 'pick' ? pk.slots : pk.mode === 'free' ? within({ mode: 'free' }) : null;
  let h = '<span></span>';
  for (let d = 1; d <= 7; d++)
    h += `<button type="button" class="hd" data-d="${d}" tabindex="${d === 1 ? 0 : -1}" aria-label="週${DAY[d]}整天">${DAY[d]}</button>`;
  for (let p = 1; p <= 14; p++) {
    h += `<button type="button" class="pl num" data-r="${p}" tabindex="-1" aria-label="每天第 ${p} 節">${pad(p)}<i class="s12">${PERIODS[p][0]}</i></button>`;
    for (let d = 1; d <= 7; d++)
      h += `<button type="button" class="cell" data-c="${d}-${p}" tabindex="-1" aria-pressed="${!inn || inn.has(`${d}-${p}`)}" aria-label="週${DAY[d]}第 ${p} 節"></button>`;
  }
  return h;
};
function slotUI(full) {
  if (full) $('#pick').innerHTML = cellsHTML();
  else $$('#pick .cell').forEach(b => b.setAttribute('aria-pressed', pk.slots.has(b.dataset.c)));
  $('#pick').classList.toggle('ro', pk.mode !== 'pick');
  $$('#slMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === pk.mode));
  $('#slHint').textContent =
    pk.mode === 'pick'
      ? '點格子選取，再點一次取消。按住拖曳可以連選，點星期選整天，鍵盤用方向鍵移動。'
      : pk.mode === 'free'
        ? `「${target().n}」沒有課的時段，只列出排得進去的課。`
        : '不限制上課時間。點一下格子就會改成指定時段。';
  const n = find({ ...Q, mode: pk.mode === 'pick' && !pk.slots.size ? 'any' : pk.mode, slots: pk.slots }).length;
  $('#slApply').textContent = `套用，看 ${n.toLocaleString()} 門課`;
  $('#slClear').disabled = pk.mode === 'any';
}
function openSlots() {
  pk = { mode: Q.mode, slots: new Set(Q.slots) };
  showDlg($('#dSlots'));
  slotUI(true);
}
const toPick = () => {
  if (pk.mode !== 'pick') {
    pk = { mode: 'pick', slots: new Set() };
    slotUI(true);
  }
};
$('#slMode').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  pk.mode = b.dataset.v;
  slotUI(true);
});
$('#slClear').addEventListener('click', () => {
  pk = { mode: pk.mode === 'free' ? 'any' : pk.mode, slots: new Set() };
  slotUI(true);
});
$('#slApply').addEventListener('click', () => {
  const any = pk.mode === 'pick' && !pk.slots.size;
  $('#dSlots').close();
  setQ({ mode: any ? 'any' : pk.mode, slots: pk.mode === 'pick' ? pk.slots : new Set() });
});
const flip = ks => {
  const on = ks.every(k => pk.slots.has(k));
  ks.forEach(k => (on ? pk.slots.delete(k) : pk.slots.add(k)));
  slotUI();
};
const pick = $('#pick');
pick.addEventListener('keydown', e => {
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key],
    b = e.target.closest('button');
  if (!m || !b) return;
  e.preventDefault();
  const [d, p] = b.dataset.c ? b.dataset.c.split('-').map(Number) : b.dataset.d ? [+b.dataset.d, 0] : [0, +b.dataset.r],
    D = Math.max(0, Math.min(7, d + m[0])),
    P = Math.max(0, Math.min(14, p + m[1]));
  const n = pick.querySelector(D && P ? `[data-c="${D}-${P}"]` : P ? `[data-r="${P}"]` : D ? `[data-d="${D}"]` : 'x');
  if (n) {
    pick.querySelectorAll('[tabindex="0"]').forEach(x => (x.tabIndex = -1));
    n.tabIndex = 0;
    n.focus();
  }
});
pick.addEventListener('pointerdown', e => {
  const b = e.target.closest('.cell');
  if (!b || e.button) return;
  const k = b.dataset.c;
  toPick();
  drag = { id: e.pointerId, from: k.split('-').map(Number), base: new Set(pk.slots), on: !pk.slots.has(k) };
  pick.setPointerCapture(e.pointerId);
  paint(k);
  e.preventDefault();
});
function paint(k) {
  const [d, p] = k.split('-').map(Number),
    [fd, fp] = drag.from;
  pk.slots = new Set(drag.base);
  for (let x = Math.min(d, fd); x <= Math.max(d, fd); x++)
    for (let y = Math.min(p, fp); y <= Math.max(p, fp); y++) drag.on ? pk.slots.add(`${x}-${y}`) : pk.slots.delete(`${x}-${y}`);
  slotUI();
}
pick.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.cell');
  if (b && b.dataset.c !== drag.last) {
    drag.last = b.dataset.c;
    paint(b.dataset.c);
  }
});
for (const t of ['pointerup', 'pointercancel'])
  pick.addEventListener(t, () => {
    drag = null;
  });
pick.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.d) {
    toPick();
    flip(Array.from({ length: 14 }, (_, i) => `${b.dataset.d}-${i + 1}`));
  } else if (b.dataset.r) {
    toPick();
    flip(Array.from({ length: 7 }, (_, i) => `${i + 1}-${b.dataset.r}`));
  } else if (e.detail === 0) {
    const k = b.dataset.c;
    toPick();
    flip([k]);
    pick.querySelector(`[data-c="${k}"]`).focus();
  }
});

/* 教學計劃 */
let oc = null;
function openCourse(id, p, tab = 'abs') {
  const c = BY.get(id);
  p = p && !p.by ? p : target();
  oc = { id, p, tab };
  const stu = is('student'),
    mine = can('notify') && tPlan().ids.includes(id);
  const on = stu && p.ids.includes(id),
    x = on || !stu ? [] : clashNames(c, p);
  const info = [
    ['課程代碼', c.id],
    ['英文名稱', c.en],
    ['開課單位', `${c.deptName}　${c.sys}　${c.grade} 年級`],
    ['班級', c.cls],
    ['課別', c.type],
    ['學分', `${c.credits} 學分，每週 ${Number(c.hours)} 小時`],
    ['授課教師', c.teacher],
    ['時間', c.time],
    ['教室', c.room.replace(/,/g, ', ')],
    ['上課週次', c.weeks],
    ['修課人數', `${c.people} 人`],
  ];
  const body =
    tab === 'abs'
      ? esc(c.abs || '這門課沒有提供摘要。')
      : tab === 'note'
        ? esc(c.note || '沒有備註。')
        : `<dl class="kv">${info
            .map(
              ([a, b]) =>
                `<dt>${a}</dt><dd>${
                  ['班級', '授課教師', '教室'].includes(a) && b && b !== '另行公布'
                    ? b
                        .split(/[,、，]\s*/)
                        .map(x => `<button type="button" class="nm" data-kw="${esc(x)}">${esc(x)}</button>`)
                        .join('、')
                    : esc(b || '未提供')
                }</dd>`,
            )
            .join('')}</dl>`;
  $('#cBody').innerHTML =
    `<div class="dh2"><div class="hd"><h2 id="cT">${esc(c.name)}</h2><span class="s13">${esc(c.type)}　${esc(c.cls)}　${esc(short(c.teacher))}</span></div><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div>
  <div class="seg wide" role="group" aria-label="教學計劃">${[
    ['abs', '課程摘要'],
    ['note', '課表備註'],
    ['info', '課程資訊'],
  ]
    .map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`)
    .join('')}</div>
  <div class="${tab === 'info' ? 'tx2 in2' : 'tx2'}">${body}</div>${x.length ? `<p class="s13 cl2">和「${esc(p.n)}」的${esc(x.join('、'))}衝堂</p>` : ''}
  <div class="lks"><a href="https://system10.ntunhs.edu.tw/AcadInfoSystem/Modules/QueryCourse/QueryCourse.aspx" target="_blank" rel="noopener">到原系統看完整教學計劃</a><button type="button" data-rep>回報資料有誤</button></div><div class="df">${mine ? `<button class="btn dk grow" type="button" data-noti>${ic('bell')}通知修課學生</button>` : can('course') ? `<button class="btn dk grow" type="button" data-edc>${ic('edit')}修改課程資料</button>` : is('visitor') ? '<button class="btn dk grow" type="button" data-login>登入後加入課表</button>' : !stu ? '' : on ? `<button class="btn" type="button" data-swap>${ic('swap')}換班</button><button class="btn" type="button" data-tg>${ic('trash')}從「${esc(p.n)}」移除</button>` : `<button class="btn dk grow" type="button" data-tg>${ic('plus')}加入「${esc(p.n)}」</button>`}</div>`;
  showDlg($('#dCourse'));
}
$('#dCourse').addEventListener('click', e => {
  const t = e.target.closest('[data-tab]');
  if (t) {
    openCourse(oc.id, oc.p, t.dataset.tab);
    $(`#cBody [data-tab=${t.dataset.tab}]`).focus();
    return;
  }
  const kw = e.target.closest('[data-kw]');
  if (kw) {
    $('#dCourse').close();
    setQ({ kw: kw.dataset.kw, dept: '', grade: '', type: '', sys: '', mode: 'any', slots: new Set(), fav: false });
    location.hash = 'courses';
    return;
  }
  if (e.target.closest('[data-noti]')) {
    $('#dCourse').close();
    return notifyClass(oc.id);
  }
  if (e.target.closest('[data-edc]')) {
    $('#dCourse').close();
    return editCourse(oc.id);
  }
  if (e.target.closest('[data-rep]')) {
    $('#dCourse').close();
    return askUnit('curri', `「${BY.get(oc.id).name}」${BY.get(oc.id).cls}（${oc.id}）的資料有誤：`);
  }
  if (e.target.closest('[data-swap]')) {
    $('#dCourse').close();
    return openSwap(oc.id, oc.p);
  }
  if (e.target.closest('[data-tg]')) {
    $('#dCourse').close();
    toggleCourse(oc.id, oc.p);
  }
});

/* 換班：同名、同學制的其他班 */
let sw = null;
function openSwap(id, p) {
  const c = BY.get(id);
  sw = { id, p };
  const rest = { ids: p.ids.filter(x => x !== id) },
    list = CAT.filter(o => o.id !== id && o.name === c.name && o.sys === c.sys)
      .map(o => ({ o, x: clashNames(o, rest) }))
      .sort(
        (a, b) => (b.o.dept.slice(0, 2) === c.dept.slice(0, 2)) - (a.o.dept.slice(0, 2) === c.dept.slice(0, 2)) || a.x.length - b.x.length,
      );
  $('#swBody').innerHTML =
    `<div class="dh2"><div class="hd"><h2 id="swT">${esc(c.name)}換班</h2><span class="s13">現在是 ${esc(c.cls)}，${esc(c.time)}</span></div><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div>${list.map(({ o, x }) => `<div class="sw"><div><span class="b">${esc(o.cls)}　${esc(o.time)}</span>${o.dept.slice(0, 2) !== c.dept.slice(0, 2) ? `<span class="s13">${esc(o.deptName)}開的班，能不能選請先問系辦</span>` : ''}<span class="s13">${esc(short(o.teacher))}　${esc(o.room)}</span><span class="s13 ${x.length ? 'cl2' : ''}">${x.length ? `和${esc(x.join('、'))}衝堂` : '沒有衝堂'}</span></div><button class="btn sm" type="button" data-to="${esc(o.id)}">換這班</button></div>`).join('') || '<p>這學期沒有其他班開這門課。</p>'}`;
  showDlg($('#dSwap'));
}
$('#dSwap').addEventListener('click', e => {
  const b = e.target.closest('[data-to]');
  if (!b) return;
  const o = BY.get(b.dataset.to);
  $('#dSwap').close();
  edit(() => {
    sw.p.ids = sw.p.ids.map(x => (x === sw.id ? o.id : x));
  }, `已換到${o.cls}`);
});

/* 課表：可以拖曳換班、點空堂找課、留時間給自己；整張可以移除 */
let day = (() => {
  const d = new Date().getDay();
  return d >= 1 && d <= 5 ? d : 1;
})();
const usedBy = cs => {
  const m = new Map();
  cs.forEach(c => c.slots.forEach(k => m.set(k, (m.get(k) || 0) + 1)));
  return m;
};
const curP = () => (is('teacher') ? tPlan() : plan(S.cur) || S.plans[0] || NOP),
  mainP = () => (is('teacher') ? tPlan() : is('student') ? stuMain() : { ids: [] });
const DC = ['#a9d3a5', '#f0d98a', '#a5d5c4', '#e6c08a', '#c0d8dc', '#d3e2a0', '#dcc3d8', '#bcd0ea', '#efc3b2'];
const colOf = (c, cs) => DC[[...new Set(cs.map(x => x.name))].sort().indexOf(c.name) % DC.length];
// 畢業門檻：學分和體育的門數分開算
const gradOf = p => {
  const cs = coursesOf(p);
  return GRAD.map(([k, h, n, u]) => {
    const l = cs.filter(c => (u ? /體育/.test(c.name) : k === '通識' ? c.type.startsWith('通識') && !/體育/.test(c.name) : c.type === k)),
      add = u ? l.length : l.reduce((x, c) => x + c.credits, 0),
      a = Math.min(add, n - h);
    return { k, h, n, a, u, left: n - h - a };
  });
};
const creditLeft = g => g.filter(x => !x.u).reduce((n, x) => n + x.left, 0);
const bar = g =>
  `<span class="gb" role="img" aria-label="${g.k}已修 ${g.h}，這張課表 ${g.a}，還差 ${g.left}，應修 ${g.n}"><i data-s="width:${(g.h / g.n) * 100}%"></i><i class="a" data-s="width:${(g.a / g.n) * 100}%"></i></span>`;
function gradHTML() {
  if (is('teacher'))
    return `<h2>授課班級</h2>${coursesOf(tPlan())
      .map(
        c =>
          `<div class="sw"><div><span class="b">${esc(c.name)}　${esc(c.cls)}</span><span class="s13">${esc(c.time)}　${esc(c.room)}　${c.people} 人</span></div><button class="btn sm" type="button" data-noti="${c.id}">${ic('bell', 16)}通知學生</button></div>`,
      )
      .join(
        '',
      )}<p class="s13">停課或調課要另外送調課單給教學業務組，核准後學生的課表才會改。</p><button class="btn" type="button" data-ask="curri">傳訊息給教學業務組</button>`;
  if (!GRAD.length) return '';
  const g = gradOf(curP()),
    t = creditLeft(g);
  return `<div class="bh"><h2>畢業門檻</h2><p class="b">${t ? `還差 ${t} 學分` : '學分已修滿'}</p></div><p class="s13 lg"><i></i>已修過<i class="a"></i>這張課表</p>${g.map(x => `<div class="gr"><span class="b">${x.k}</span><span class="b num">${x.left ? `還差 ${x.left}${x.u ? ' ' + x.u : ''}` : '已滿'}</span>${bar(x)}<span class="s13 num wd">已修 ${x.h}${x.a ? `，這張課表 ${x.a}` : ''}，應修 ${x.n}${x.u ? ' ' + x.u : ''}</span></div>`).join('')}<p class="s13 mu">這裡只計算課表裡的課，實際以註冊組審查為準。</p>`;
}
document.addEventListener('click', e => {
  const n = e.target.closest('[data-noti]');
  if (n?.dataset.noti) notifyClass(n.dataset.noti);
  const k = e.target.closest('[data-ask]');
  if (k && !k.closest('.spage,.upage')) askUnit(k.dataset.ask, k.dataset.tx || '');
  const c = e.target.closest('[data-course]');
  if (c && !c.closest('.tk')) load().then(() => BY.get(c.dataset.course) && openCourse(c.dataset.course));
  if (e.target.closest('[data-login]')) {
    $$('dialog[open]').forEach(d => d.close());
    setTimeout(login, 30);
  }
});
// 只能看的小課表，用在訊息與預覽
function miniBoard(cs, o = {}) {
  const D = Math.max(5, ...cs.flatMap(c => c.seg.map(s => s.d))),
    P = Math.max(9, ...cs.flatMap(c => c.seg.map(s => s.b))),
    full = o.full;
  let h = '';
  if (full) {
    h += '<span></span>';
    for (let d = 1; d <= D; d++) h += `<b class="mdh">${DAY[d]}</b>`;
    for (let p = 1; p <= P; p++) h += `<span class="pr num" data-s="grid-column:1;grid-row:${p + 1}">${p}</span>`;
  }
  const x = full ? 1 : 0;
  if (o.free)
    for (const k of o.free) {
      const [d, p] = k.split('-').map(Number);
      if (d <= D && p <= P) h += `<i class="fre" data-s="grid-column:${d + x};grid-row:${p + x}"></i>`;
    }
  h += cs
    .flatMap(c =>
      c.seg.map(
        s =>
          `<span class="mc ${o.same?.has(c.id) ? 'sm2' : ''}" data-s="grid-column:${s.d + x};grid-row:${s.a + x}/span ${s.b - s.a + 1};background:${colOf(c, cs)}">${full ? `<b>${esc(c.name)}</b><span class="s12">${esc(s.room.split(',')[0])}</span>` : ''}</span>`,
      ),
    )
    .join('');
  return `<div class="mini ${full ? 'full' : ''}" data-s="--dn:${D};--pn:${P}" ${full ? '' : 'aria-hidden="true"'}>${h}</div>`;
}
/* 畫面 */
const isT = () => is('teacher');
function timetable() {
  const el = $('#tpg');
  if (!is('student') && !isT()) {
    el.innerHTML = store().me
      ? '<div class="blk nada"><h2>這個帳號沒有課表</h2><p>課表是給學生和老師用的，查課不受影響。</p><a class="btn dk" href="#courses">去找課</a></div>'
      : '<div class="blk nada"><h2>登入後可以排課表</h2><p>可以建立好幾張、拖曳換班，也能分享給同學。</p><button class="btn dk" type="button" data-login>登入</button></div>';
    return;
  }
  const p = curP(),
    t = isT();
  if (!t && !p.none) S.cur = p.k;
  const cs = coursesOf(p),
    u = usedBy(cs),
    bl = p.blk || [],
    cr = cs.reduce((n, c) => n + c.credits, 0),
    bad = cs.filter(c => clashNames(c, p).length),
    mn = !t && p.k === stuMain().k;
  const got =
    t || !S.shared.length
      ? ''
      : `<section class="blk got" id="got"><div class="bh"><h2>別人分享給你的</h2></div><p class="s13">先預覽，喜歡再存成自己的。不存也不會影響你的課表。</p><div class="gots">${S.shared.map(x => `<div class="gt">${miniBoard(coursesOf(x))}<div><b>${esc(x.n)}</b><span class="s13">${coursesOf(x).length} 門，${coursesOf(x).reduce((n, c) => n + c.credits, 0)} 學分</span><div class="df"><button type="button" class="btn sm" data-shv="${x.k}">${ic('eye', 16)}預覽</button><button type="button" class="btn sm" data-shd="${x.k}">${ic('trash', 16)}刪除</button></div></div></div>`).join('')}</div></section>`;
  if (p.none) {
    el.innerHTML = `<div class="blk nada"><svg class="art lg2" aria-hidden="true"><use href="#a-cal"/></svg><h2>還沒有課表</h2><p>建立一張空白的，或直接去找課，加入第一門課時會自動建立。</p><div class="df"><button class="btn dk" type="button" data-t="new">${ic('plus')}建立課表</button><a class="btn" href="#courses">${ic('search')}去找課</a></div></div>${got}`;
    return;
  }
  el.innerHTML = `${t ? '' : `<div class="fbar"><div class="seg" role="group" aria-label="我的課表" id="ttabs">${S.plans.map(x => `<button type="button" data-k="${x.k}" aria-pressed="${x === p}">${esc(x.n)}</button>`).join('')}</div><button class="btn dk" type="button" data-t="new">${ic('plus')}新增課表</button></div>`}
  <div class="tt"><div class="stack"><section class="blk bwrap" aria-label="整週課表"><div class="bh"><div class="hd"><h2 id="ttname">${esc(p.n)}</h2></div><b id="ttsum">${cs.length} 門，${cr} 學分</b>${t ? '' : `<div class="tls"><button type="button" class="ib" data-t="undo0" hidden></button><button type="button" class="btn sm" data-t="share">${ic('share', 16)}分享</button><button type="button" class="btn sm" data-t="codes" ${cs.length ? '' : 'disabled'}>${ic('copy', 16)}複製課號</button><button type="button" class="btn sm" data-t="more" aria-haspopup="dialog">${ic('more', 16)}更多</button></div>`}</div>
   <div class="board" id="board"></div><div class="bin" id="bin" hidden>${ic('trash', 24)}<span>放到這裡移除</span></div>
   <p class="s13" id="ttwarn" role="status">${t ? '點課程可以看教學計劃，或通知修課學生。' : mn && !bad.length && cr <= CREDIT_CAP && cs.length ? `首頁與行程用的是這張。${room(cr)}拖曳課程可以換班，點空堂可以找課。` : bad.length ? `<span class="cl2 b">衝堂：${esc(bad.map(c => c.name).join('、'))}。拖到其他時段就能換班。</span>` : cr > CREDIT_CAP ? `<span class="cl2 b">超過 ${CREDIT_CAP} 學分上限</span>` : cs.length ? `沒有衝堂。${room(cr)}拖曳課程可以換班，點空堂可以找課。` : '點任何一格就能找那個時段的課，也可以從旁邊拖課進來。'}</p></section>
   ${t ? '' : '<section class="blk day" id="day" aria-label="單日課程"></section>'}${got}</div>
   <div class="stack">${t ? '' : `<section class="blk tray" id="tray" aria-label="待排的課"></section>`}${is('teacher') || GRAD.length ? `<section class="blk" id="grad">${gradHTML()}</section>` : ''}</div></div>`;
  drawBoard();
  if (!t) {
    drawTray();
    drawDay();
  }
}
function dims() {
  const p = curP(),
    cs = coursesOf(p);
  return [
    Math.max(5, ...cs.flatMap(c => c.seg.map(s => s.d)), ...(p.blk || []).map(b => b.d), wideD ? 7 : 0),
    Math.max(10, ...cs.flatMap(c => c.seg.map(s => s.b)), ...(p.blk || []).map(b => b.b), wideD ? 14 : 0),
  ];
}
let wideD = 0;
function drawBoard() {
  const B = $('#board');
  if (!B) return;
  const p = curP(),
    t = isT(),
    cs = coursesOf(p),
    u = usedBy(cs),
    [D, P] = dims(),
    wd = now().getDay() || 7;
  if (day > D) day = 1;
  B.style.setProperty('--dn', D);
  B.style.setProperty('--pn', P);
  let h = `<button type="button" class="egg" id="eggB" aria-label="課表的圖示">${ic('cal', 24)}</button>`;
  for (let d = 1; d <= D; d++)
    h += `<button type="button" class="dh ${d === wd ? 'td' : ''}" data-day="${d}" aria-pressed="${d === day}" aria-label="週${DAY[d]}${d === wd ? '，今天' : ''}">${DAY[d]}</button>`;
  for (let i = 1; i <= P; i++)
    h += `<span class="pr num" data-s="grid-column:1;grid-row:${i + 1}"><b>${i}</b><span>${PERIODS[i][0]}</span></span>`;
  const bk = new Set(blkOf(p));
  if (!t)
    for (let i = 1; i <= P; i++)
      for (let d = 1; d <= D; d++)
        if (!u.has(`${d}-${i}`) && !bk.has(`${d}-${i}`))
          h += `<button type="button" class="slot" data-c="${d}-${i}" tabindex="-1" data-s="grid-column:${d + 1};grid-row:${i + 1}" aria-label="週${DAY[d]}第 ${i} 節，空堂，找課">${ic('plus', 16)}</button>`;
  for (let d = 1; d <= D; d++) {
    const segs = [
      ...cs.flatMap(c => c.seg.filter(s => s.d === d).map(s => ({ ...s, c }))),
      ...(p.blk || []).filter(b => b.d === d).map(b => ({ d, a: b.a, b: b.b, k: b })),
    ].sort((a, b) => a.a - b.a);
    segs.forEach((s, i) => {
      const ov = segs.filter(o => o !== s && o.a <= s.b && s.a <= o.b),
        lanes = new Set(
          segs
            .slice(0, i)
            .filter(o => ov.includes(o))
            .map(o => o.lane),
        );
      let l = 0;
      while (lanes.has(l)) l++;
      s.lane = l;
      s.n = ov.length ? Math.min(3, ov.length + 1) : 1;
    });
    h += segs
      .map(s => {
        const st = `grid-column:${d + 1};grid-row:${s.a + 1}/span ${s.b - s.a + 1};${s.n > 1 ? `width:${100 / s.n}%;margin-left:${(100 / s.n) * (s.lane % s.n)}%;` : ''}`,
          w = `週${DAY[d]}第 ${rng([s.a, s.b])} 節`;
        return s.k
          ? `<button type="button" class="c mine" data-own="${s.k.id}" data-c="${d}-${s.a}" data-s="${st}" aria-label="${esc(s.k.t)}，${w}，自己留的時間"><b>${esc(s.k.t)}</b></button>`
          : `<button type="button" class="c ${s.n > 1 ? 'x' : ''}" data-id="${esc(s.c.id)}" data-c="${d}-${s.a}" data-s="${st}background:${colOf(s.c, cs)}" aria-label="${esc(s.c.name)}，${w}，${esc(s.room || '教室另行公布')}${s.n > 1 ? '，衝堂' : ''}${t ? '' : '，按 Enter 換班或移除'}"><b>${esc(s.c.name)}</b><span class="s12">${esc(s.room.split(',')[0])}</span></button>`;
      })
      .join('');
  }
  B.innerHTML = h;
  const f = B.querySelector('.c') || B.querySelector('.slot');
  if (f) f.tabIndex = 0;
  B.querySelectorAll('.c').forEach((x, i) => (x.tabIndex = i ? -1 : 0));
}
// 旁邊的待排區：收藏的課，或直接搜尋，拖進課表
let trq = '';
function drawTray() {
  const T = $('#tray'),
    p = curP();
  if (!T) return;
  const hot = document.activeElement?.id === 'trk';
  if (!T.querySelector('#trk'))
    T.innerHTML = `<div class="bh"><h2>待排的課</h2></div><p class="s13">拖進課表就會加入。沒有輸入時，列出收藏的課和同系同年級的課。</p><label class="field"><svg width="20" height="20"><use href="#i-search"/></svg><span class="vh">搜尋要排的課</span><input id="trk" type="search" placeholder="課名、老師或教室" autocomplete="off" value="${esc(trq)}"></label><div id="trl"></div>`;
  const w = nf(trq).split(/\s+/).filter(Boolean),
    names = new Set(coursesOf(p).map(c => c.name)),
    seenN = new Set();
  const src = w.length
    ? CAT.filter(c => w.every(x => c.text.includes(x)))
    : [
        ...S.fav.map(i => BY.get(i)),
        ...CAT.filter(c => c.dept.startsWith(ME().dept || '-') && c.sys === ME().sys && String(c.grade) === ME().grade),
        ...CAT.filter(c => c.type === '通識選修'),
      ];
  const l = [];
  for (const c of src) {
    if (!c || !c.seg.length || names.has(c.name) || p.ids.includes(c.id) || seenN.has(c.name)) continue;
    seenN.add(c.name);
    l.push(c);
    if (l.length >= (w.length ? 8 : 6)) break;
  }
  $('#trl').innerHTML =
    l
      .map(c => {
        const n = altsOf(c).length,
          ok = !clashNames(c, p).length || altsOf(c).some(o => !clashNames(o, p).length);
        return `<div class="tk" data-tray="${c.id}"><span class="gr0" aria-hidden="true">${ic('grip', 20)}</span><button type="button" class="tkm" data-course="${c.id}"><b>${esc(c.name)}</b><span class="s13">${c.credits} 學分　${n > 1 ? `${n} 個班可選` : esc(c.time)}${ok ? '' : '　<span class="cl3">都會衝堂</span>'}</span></button><button type="button" class="ib" data-trp="${c.id}" aria-label="選${esc(c.name)}的班">${ic('plus')}</button></div>`;
      })
      .join('') || `<p class="s13">${w.length ? `找不到「${esc(trq)}」。` : '收藏的課都已經排進去了。'}</p>`;
}
function drawDay() {
  const p = curP(),
    cs = coursesOf(p),
    u = new Set([...usedBy(cs).keys(), ...blkOf(p)]),
    [D, P] = dims(),
    rows = [];
  if (!$('#day')) return;
  for (let i = 1; i <= P;) {
    const here = [
      ...cs.flatMap(c => c.seg.filter(s => s.d === day && s.a <= i && s.b >= i).map(s => ({ ...s, c }))),
      ...(p.blk || []).filter(b => b.d === day && b.a <= i && b.b >= i).map(b => ({ a: b.a, b: b.b, k: b })),
    ];
    if (here.length) {
      here.filter(s => s.a === i).forEach(s => rows.push({ s }));
      i++;
      continue;
    }
    let j = i;
    while (j < P && !u.has(`${day}-${j + 1}`)) j++;
    rows.push({ f: [i, j] });
    i = j + 1;
  }
  $('#day').innerHTML = `<div class="dtabs" data-s="--dn:${D}">${Array.from({ length: D }, (_, i) => {
    const d = i + 1,
      n = cs.filter(c => c.seg.some(s => s.d === d)).length;
    return `<button type="button" data-day="${d}" aria-pressed="${d === day}"><b>${DAY[d]}</b>${n ? `${n} 門` : '空'}</button>`;
  }).join('')}</div>
  <div class="dl">${rows.map(r => (r.f ? `<div class="dr"><span class="s12 num">第 ${rng(r.f)} 節<br>${PERIODS[r.f[0]][0]}</span><button type="button" class="fr" data-free="${r.f}">${ic('search')}空堂，找可修的課</button></div>` : `<div class="dr"><span class="s12 num">第 ${rng([r.s.a, r.s.b])} 節<br>${PERIODS[r.s.a][0]}</span>${r.s.k ? `<div class="dc mine"><b>${esc(r.s.k.t)}</b><div class="df"><button type="button" class="btn sm" data-ork="${r.s.k.id}">${ic('trash', 16)}移除</button></div></div>` : `<div class="dc" data-s="background:${colOf(r.s.c, cs)}"><button type="button" class="nm" data-id="${esc(r.s.c.id)}">${esc(r.s.c.name)}</button><span class="s13">${esc(r.s.room.replace(/,/g, ', ') || '教室另行公布')}　${esc(r.s.c.cls)}</span>${clashNames(r.s.c, p).length ? `<span class="s12 cl2">和${esc(clashNames(r.s.c, p).join('、'))}衝堂</span>` : ''}<div class="df"><button type="button" class="btn sm sw1" data-sw="${esc(r.s.c.id)}">${ic('swap', 16)}換班</button><button type="button" class="btn sm" data-rm="${esc(r.s.c.id)}">${ic('trash', 16)}移除</button></div></div>`}</div>`)).join('')}</div>`;
}
/* 換班與空堂的候選 */
const altsOf = c => CAT.filter(o => o.name === c.name && o.sys === c.sys && o.seg.length);
const near = c => o => (o.dept.slice(0, 2) === c.dept.slice(0, 2) ? 0 : 2) + (o.grade === c.grade ? 0 : 1);
const swapIn = (p, a, b) =>
  edit(
    () => {
      const q = plan(p.k) || p;
      q.ids = q.ids.map(x => (x === a ? b : x));
    },
    `${BY.get(b).name}換到${BY.get(b).cls}${(x => (x.length ? `，和${x.join('、')}衝堂` : ''))(clashNames(BY.get(b), { ...p, ids: p.ids.filter(x => x !== a) }))}`,
  );
// 在課表上先畫出候選的位置
function ghost(c) {
  $$('#board .pv').forEach(x => x.remove());
  if (!c) return;
  const p = curP(),
    bad = clashNames(c, { ...p, ids: p.ids.filter(i => BY.get(i)?.name !== c.name) }).length,
    [D, P] = dims();
  $('#board').insertAdjacentHTML(
    'beforeend',
    c.seg
      .filter(s => s.d <= D && s.b <= P)
      .map(
        s =>
          `<span class="pv ${bad ? 'no' : ''}" data-s="grid-column:${s.d + 1};grid-row:${s.a + 1}/span ${s.b - s.a + 1}"><b>${esc(c.name)}</b><span class="s12">${esc(c.cls)}</span></span>`,
      )
      .join(''),
  );
}
/* 浮出的小選單 */
const PM = $('#pm');
let pmFrom = null;
// 給訊息裡的課表卡片用：一張小課表
export const miniOf = async ids => {
  await load();
  return miniBoard(ids.map(i => BY.get(i)).filter(Boolean));
};
export function openPM(anchor, html, label) {
  if (PM.matches(':popover-open')) PM.hidePopover();
  PM.setAttribute('aria-label', label);
  PM.innerHTML = html;
  pmFrom = anchor;
  PM.style.left = PM.style.top = '0px';
  PM.showPopover();
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : anchor,
    w = PM.offsetWidth,
    h = PM.offsetHeight;
  if (innerWidth < 900) {
    PM.style.left = '0px';
    PM.style.top = innerHeight - h + 'px';
  } else {
    let x = r.right + 8;
    if (x + w > innerWidth - 12) x = r.left - w - 8;
    PM.style.left = Math.max(12, x) + 'px';
    PM.style.top = Math.max(12, Math.min(r.top, innerHeight - h - 12)) + 'px';
  }
  PM.querySelector('button,input,a')?.focus({ preventScroll: true });
}
PM.addEventListener('toggle', e => {
  if (e.newState === 'closed') {
    ghost(null);
    $$('#board .sel2').forEach(x => x.classList.remove('sel2'));
  }
});
const pmH = (t, s) =>
  `<div class="dh2"><div class="hd"><h3>${t}</h3><span class="s13">${s}</span></div><button class="ib" type="button" data-pmx aria-label="關閉">${ic('x')}</button></div>`;
const altRow = (o, p, act, from) => {
  const x = clashNames(o, { ...p, ids: p.ids.filter(i => i !== from && BY.get(i)?.name !== o.name) });
  return `<button type="button" class="alt" data-alt="${o.id}" data-act2="${act}"><b>${act === 'add' ? esc(o.name) : esc(o.cls)}</b><span class="s13">${act === 'add' ? `${esc(o.cls)}　${o.credits} 學分` : `${esc(o.time)}　${esc(short(o.teacher))}`}</span>${x.length ? `<span class="s13 cl3">和${esc(x.join('、'))}衝堂</span>` : ''}</button>`;
};
let ctx = null;
function blockMenu(el) {
  const c = BY.get(el.dataset.id),
    p = curP();
  ctx = { c, p };
  const l = altsOf(c)
    .filter(o => o.id !== c.id)
    .sort(
      (a, b) =>
        near(c)(a) - near(c)(b) ||
        clashNames(a, { ...p, ids: p.ids.filter(i => i !== c.id) }).length -
          clashNames(b, { ...p, ids: p.ids.filter(i => i !== c.id) }).length,
    );
  openPM(
    el,
    pmH(esc(c.name), `${esc(c.time)}　${esc(c.room.replace(/,/g, ', '))}<br>${esc(c.cls)}　${esc(short(c.teacher))}`) +
      (isT()
        ? `<div class="pma"><button type="button" class="btn" data-pp>${ic('doc')}教學計劃</button><button type="button" class="btn dk" data-noti="${c.id}">${ic('bell')}通知學生</button></div>`
        : `<div class="pma"><button type="button" class="btn" data-pp>${ic('doc')}教學計劃</button><button type="button" class="btn" data-prm>${ic('trash')}移除</button></div><h3>${l.length ? `換到其他班（${l.length}）` : '沒有其他班開這門課'}</h3><div class="alts">${l
            .slice(0, 12)
            .map(o => altRow(o, p, 'swap', c.id))
            .join('')}</div>${l.length > 12 ? `<button type="button" class="btn" data-psw>看全部 ${l.length} 班</button>` : ''}`),
    c.name,
  );
}
function slotMenu(d, a, b, el) {
  const p = curP(),
    free = new Set();
  for (let i = a; i <= b; i++) free.add(`${d}-${i}`);
  const busy = new Set([...usedBy(coursesOf(p)).keys(), ...blkOf(p)]),
    names = new Set(coursesOf(p).map(c => c.name));
  // 只點一格：包含這一格、又不和別的課衝堂；選一段：完全落在這一段裡
  const l = CAT.filter(
    c =>
      c.seg.length &&
      !names.has(c.name) &&
      (a === b ? c.slots.has(`${d}-${a}`) && ![...c.slots].some(k => busy.has(k)) : [...c.slots].every(k => free.has(k))),
  )
    .map(c => [
      c,
      (S.fav.includes(c.id) ? -9 : 0) +
        (c.dept.startsWith(ME().dept || '-') && c.sys === ME().sys ? (String(c.grade) === ME().grade ? -6 : -3) : 0) +
        (c.type.startsWith('通識') ? -4 : 0),
    ])
    .sort((x, y) => x[1] - y[1])
    .map(x => x[0]);
  const seg = new Set();
  for (let i = a; i > 0 && !busy.has(`${d}-${i}`); i--) seg.add(`${d}-${i}`);
  for (let i = b; i <= 14 && !busy.has(`${d}-${i}`); i++) seg.add(`${d}-${i}`);
  if (a !== b) {
    seg.clear();
    free.forEach(x => seg.add(x));
  }
  ctx = { p, d, a, b, seg };
  $$('#board .slot').forEach(x => x.classList.toggle('sel2', free.has(x.dataset.c)));
  openPM(
    el,
    pmH(`週${DAY[d]}第 ${rng([a, b])} 節`, `${PERIODS[a][0]} 到 ${PERIODS[b][1]}，空堂`) +
      `<div class="alts">${
        l
          .slice(0, 7)
          .map(o => altRow(o, p, 'add'))
          .join('') || '<p class="s13">這個時段沒有排得進去的課。</p>'
      }</div><div class="pma">${l.length > 7 ? `<button type="button" class="btn" data-pfind>${ic('search')}看全部 ${l.length} 門</button>` : ''}<button type="button" class="btn" data-pown>${ic('clock')}留給自己</button></div>`,
    `週${DAY[d]}第 ${rng([a, b])} 節`,
  );
}
function pickClass(id, el) {
  const c = BY.get(id),
    p = curP();
  ctx = { c, p };
  const l = altsOf(c).sort((a, b) => near(c)(a) - near(c)(b) || clashNames(a, p).length - clashNames(b, p).length);
  openPM(
    el,
    pmH(esc(c.name), `${c.credits} 學分，選一個班加入`) +
      `<div class="alts">${l
        .slice(0, 14)
        .map(o => altRow(o, p, 'pick'))
        .join('')}</div>`,
    c.name,
  );
}
const addTo = (p, id) => {
  PM.hidePopover();
  const c = BY.get(id),
    x = clashNames(c, p);
  edit(() => ensure(p).ids.push(id), `已加入${c.name}${x.length ? `，和${x.join('、')}衝堂` : ''}`);
};
PM.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset,
    { c, p } = ctx || {};
  if ('pmx' in d) {
    PM.hidePopover();
    pmFrom?.focus?.();
    return;
  }
  if (d.alt) {
    if (d.act2 === 'swap') {
      PM.hidePopover();
      return swapIn(p, c.id, d.alt);
    }
    return addTo(p, d.alt);
  }
  if ('pp' in d) {
    PM.hidePopover();
    return openCourse(c.id, p);
  }
  if ('prm' in d) {
    PM.hidePopover();
    return toggleCourse(c.id, p);
  }
  if ('psw' in d) {
    PM.hidePopover();
    return openSwap(c.id, p);
  }
  if ('pfind' in d) {
    PM.hidePopover();
    S.target = S.cur;
    ver++;
    save();
    setQ({ kw: '', type: '', dept: '', grade: '', sys: '', mode: 'pick', slots: ctx.seg, fav: false });
    location.hash = 'courses';
    return;
  }
  if ('pown' in d) {
    PM.hidePopover();
    const q = ctx;
    return formDlg(
      '留給自己的時間',
      [['t', '要做什麼', '打工']],
      '放進課表',
      v => {
        if (!v.t.trim()) {
          toast('寫一下要做什麼');
          return false;
        }
        edit(
          () => {
            const x = ensure(q.p);
            (x.blk ||= []).push({ id: 'b' + Date.now().toString(36), d: q.d, a: q.a, b: q.b, t: v.t.trim() });
          },
          `已留下週${DAY[q.d]}第 ${rng([q.a, q.b])} 節`,
        );
      },
      '排課和找空堂時會避開這段時間。拖曳可以移到別的時段。',
    );
  }
  if ('orm' in d) {
    PM.hidePopover();
    rmOwn(p, d.orm);
  }
  if (d.pt) {
    PM.hidePopover();
    planAct(d.pt);
  }
});
for (const t of ['pointerover', 'focusin'])
  PM.addEventListener(t, e => {
    const b = e.target.closest('[data-alt]');
    ghost(b ? BY.get(b.dataset.alt) : null);
  });
const rmOwn = (p, id) =>
  edit(() => {
    const q = plan(p.k);
    q.blk = q.blk.filter(b => b.id !== id);
  }, '已移除');
/* 點擊與鍵盤 */
$('#tpg').addEventListener('click', e => {
  if (dragged) {
    dragged = false;
    return;
  }
  const b = e.target.closest('button,a');
  if (!b) return;
  const d = b.dataset,
    p = curP();
  if (b.id === 'eggB') return egg();
  if (d.k && b.closest('#ttabs')) {
    S.cur = S.target = d.k;
    return changed();
  }
  if (d.t) return d.t === 'more' ? moreMenu(b) : planAct(d.t);
  if (b.closest('#board')) {
    if (b.matches('.dh')) {
      day = +d.day;
      drawBoard();
      drawDay();
      return;
    }
    if (d.own) {
      const k = p.blk.find(x => x.id === d.own);
      ctx = { p };
      return openPM(
        b,
        pmH(esc(k.t), `週${DAY[k.d]}第 ${rng([k.a, k.b])} 節`) +
          `<div class="pma"><button type="button" class="btn" data-orm="${k.id}">${ic('trash')}移除</button></div>`,
        k.t,
      );
    }
    if (d.id) return blockMenu(b);
    if (b.matches('.slot')) {
      const [x, y] = d.c.split('-').map(Number);
      return slotMenu(x, y, y, b);
    }
  }
  if (d.trp) return pickClass(d.trp, b);
  if (b.closest('#day')) {
    if (d.day) {
      day = +d.day;
      drawBoard();
      drawDay();
      return;
    }
    if (d.id) return openCourse(d.id, p);
    if (d.sw) return openSwap(d.sw, p);
    if (d.rm) return toggleCourse(d.rm, p);
    if (d.ork) return rmOwn(p, d.ork);
    if (d.free) {
      const [a, z] = d.free.split(',').map(Number);
      return slotMenu(day, a, z, b);
    }
  }
});
$('#tpg').addEventListener('input', e => {
  if (e.target.id === 'trk') {
    trq = e.target.value;
    drawTray();
  }
});
$('#tpg').addEventListener('keydown', e => {
  const b = e.target.closest('#board .c,#board .slot');
  if (!b) return;
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if ((e.key === 'Delete' || e.key === 'Backspace') && !isT()) {
    e.preventDefault();
    if (b.dataset.id) toggleCourse(b.dataset.id, curP());
    if (b.dataset.own) rmOwn(curP(), b.dataset.own);
    $('#board [tabindex="0"]')?.focus();
    return;
  }
  if (!m) return;
  e.preventDefault();
  const [D, P] = dims();
  let [d, p] = b.dataset.c.split('-').map(Number);
  const cell = (x, y) =>
    [...$$('#board .c')].find(o => {
      const [cd, ca] = o.dataset.c.split('-').map(Number),
        s = o.style.gridRow.match(/span (\d+)/);
      return cd === x && y >= ca && y < ca + +(s?.[1] || 1);
    }) || $(`#board .slot[data-c="${x}-${y}"]`);
  let n = b;
  while (n === b || !n) {
    d += m[0];
    p += m[1];
    if (d < 1 || d > D || p < 1 || p > P) return;
    n = cell(d, p);
  }
  $$('#board [tabindex="0"]').forEach(x => (x.tabIndex = -1));
  n.tabIndex = 0;
  n.focus();
});
/* 拖曳：換班、加課、移動自己的時間、選一段空堂。觸控要先按住一下 */
let dr = null,
  dragged = false;
const cellAt = (x, y) => {
  const B = $('#board');
  if (!B) return null;
  const r = B.getBoundingClientRect();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
  const d =
      [...B.querySelectorAll('.dh')].findIndex(h => {
        const q = h.getBoundingClientRect();
        return x >= q.left - 3 && x <= q.right + 3;
      }) + 1,
    p =
      [...B.querySelectorAll('.pr')].findIndex(h => {
        const q = h.getBoundingClientRect();
        return y >= q.top - 3 && y <= q.bottom + 3;
      }) + 1;
  return d && p ? [d, p] : null;
};
function dragStart() {
  const p = curP();
  dr.on = true;
  PM.matches(':popover-open') && PM.hidePopover();
  if (dr.kind === 'range') {
    return;
  }
  const r = dr.el.getBoundingClientRect(),
    g = dr.el.cloneNode(true);
  g.classList.add('drg');
  g.removeAttribute('style');
  Object.assign(g.style, {
    position: 'fixed',
    left: r.left + 'px',
    top: r.top + 'px',
    width: Math.min(r.width, 220) + 'px',
    height: Math.min(r.height, 96) + 'px',
    background: getComputedStyle(dr.el).backgroundColor,
    margin: 0,
    zIndex: 80,
    pointerEvents: 'none',
  });
  document.body.append(g);
  dr.g = g;
  dr.r = r;
  dr.dx = Math.min(dr.x0 - r.left, 200);
  dr.dy = Math.min(dr.y0 - r.top, 80);
  dr.el.classList.add('lift');
  document.documentElement.classList.add('dging');
  if (dr.kind !== 'tray') $('#bin').hidden = false;
  if (dr.kind === 'own') return;
  const c = BY.get(dr.id),
    rest = { ...p, ids: p.ids.filter(i => BY.get(i)?.name !== c.name) };
  dr.opt = altsOf(c)
    .filter(o => o.id !== c.id || dr.kind === 'tray')
    .sort((a, b) => near(c)(a) - near(c)(b))
    .slice(0, 40)
    .map(o => ({ o, x: clashNames(o, rest) }));
  const [bD, bP] = dims(),
    far = dr.opt.filter(({ o }) => o.seg.some(s => s.d > bD || s.b > bP)).length;
  const m = new Map();
  dr.opt.forEach(({ o, x }) =>
    o.slots.forEach(k => +k.split('-')[0] <= bD && +k.split('-')[1] <= bP && m.set(k, m.get(k) === 'ok' || !x.length ? 'ok' : 'no')),
  );
  $('#board').insertAdjacentHTML(
    'beforeend',
    [...m]
      .map(([k, v]) => {
        const [d, q] = k.split('-');
        return `<i class="can ${v}" data-s="grid-column:${+d + 1};grid-row:${+q + 1}"></i>`;
      })
      .join(''),
  );
  $('#ttwarn').textContent =
    m.size || far
      ? `${m.size ? '放到有框線的時段就會換過去，紅色框線表示會衝堂。' : ''}${far ? `另有 ${far} 班排在週末或晚上，點課程就能選。` : ''}`
      : `${c.name}這學期只有這一班。`;
}
function dragMove(x, y) {
  dr.g && ((dr.g.style.left = x - dr.dx + 'px'), (dr.g.style.top = y - dr.dy + 'px'));
  const k = cellAt(x, y);
  if (dr.kind === 'range') {
    if (!k) return;
    const [d, a] = dr.from,
      b = Math.max(1, Math.min(dims()[1], k[1]));
    dr.to = b;
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    $$('#board .slot').forEach(s => {
      const [sd, sp] = s.dataset.c.split('-').map(Number);
      s.classList.toggle('sel2', sd === d && sp >= lo && sp <= hi);
    });
    return;
  }
  const bn = $('#bin'),
    q = bn.getBoundingClientRect();
  dr.bin = !bn.hidden && x > q.left && x < q.right && y > q.top - 8 && y < q.bottom + 8;
  bn.classList.toggle('hot', dr.bin);
  dr.hit = null;
  if (dr.bin || !k) {
    ghost(null);
    return;
  }
  if (dr.kind === 'own') {
    dr.hit = k;
    ghost(null);
    const b = curP().blk.find(z => z.id === dr.id);
    $('#board').insertAdjacentHTML(
      'beforeend',
      `<span class="pv" data-s="grid-column:${k[0] + 1};grid-row:${k[1] + 1}/span ${Math.min(b.b - b.a + 1, dims()[1] - k[1] + 1)}"><b>${esc(b.t)}</b></span>`,
    );
    return;
  }
  const l = dr.opt.filter(({ o }) => o.slots.has(k.join('-'))).sort((a, b) => a.x.length - b.x.length);
  dr.hit = l.length ? l : null;
  dr.k = k;
  ghost(l[0]?.o);
}
function dragEnd(cancel) {
  const q = dr;
  dr = null;
  clearTimeout(q.hold);
  if (!q.on) return;
  dragged = true;
  setTimeout(() => (dragged = false), 60);
  document.documentElement.classList.remove('dging');
  $$('.can').forEach(x => x.remove());
  ghost(null);
  const bn = $('#bin');
  if (bn) {
    bn.hidden = true;
    bn.classList.remove('hot');
  }
  q.el.classList.remove('lift');
  $$('.lift').forEach(x => x.classList.remove('lift'));
  const p = curP(),
    done = () => q.g?.remove(),
    back = () => {
      const g = q.g;
      if (!g) return;
      const r = g.getBoundingClientRect();
      if (matchMedia('(prefers-reduced-motion:reduce)').matches || !g.animate) return g.remove();
      g.animate([{ transform: 'none' }, { transform: `translate(${q.r.left - r.left}px,${q.r.top - r.top}px)` }], {
        duration: 220,
        easing: 'ease-out',
      }).onfinish = () => g.remove();
    };
  const wide = wideD;
  wideD = 0;
  if (cancel) {
    back();
    wide && drawBoard();
    return;
  }
  if (q.kind === 'range') {
    const [d, a] = q.from,
      b = q.to || a,
      lo = Math.min(a, b),
      hi = Math.max(a, b),
      busy = new Set([...usedBy(coursesOf(p)).keys(), ...blkOf(p)]);
    let x = lo,
      y = hi;
    for (let i = lo; i <= hi; i++)
      if (busy.has(`${d}-${i}`)) {
        if (i > a) {
          y = i - 1;
          break;
        }
        x = i + 1;
      }
    return setTimeout(() => slotMenu(d, x, y, $(`#board .slot[data-c="${d}-${a}"]`)));
  }
  if (q.bin) {
    done();
    if (q.kind === 'own') return rmOwn(p, q.id);
    return toggleCourse(q.id, p);
  }
  if (q.kind === 'own') {
    if (!q.hit) {
      back();
      return;
    }
    done();
    const [d, a] = q.hit;
    return edit(() => {
      const b = plan(p.k).blk.find(z => z.id === q.id),
        n = b.b - b.a;
      b.d = d;
      b.a = a;
      b.b = Math.min(14, a + n);
    }, `已移到週${DAY[d]}第 ${a} 節`);
  }
  if (!q.hit) {
    back();
    wide && drawBoard();
    if (q.k && cellAt(q.lx, q.ly)) toast(`${BY.get(q.id).name}在週${DAY[q.k[0]]}第 ${q.k[1]} 節沒有開班，已放回原位`);
    timetable();
    return;
  }
  done();
  if (q.hit.length > 1 && q.hit[0].o.id !== q.id) {
    drawBoard();
    const l = q.hit;
    ctx = { c: BY.get(q.id), p };
    return setTimeout(() =>
      openPM(
        { getBoundingClientRect: () => ({ left: q.lx, right: q.lx, top: q.ly }) },
        pmH(esc(BY.get(q.id).name), `這個時段有 ${l.length} 班，選一班`) +
          `<div class="alts">${l
            .slice(0, 12)
            .map(({ o }) => altRow(o, p, q.kind === 'tray' ? 'pick' : 'swap', q.id))
            .join('')}</div>`,
        '選班',
      ),
    );
  }
  q.kind === 'tray' ? addTo(p, q.hit[0].o.id) : swapIn(p, q.id, q.hit[0].o.id);
}
$('#tpg').addEventListener('pointerdown', e => {
  if (e.button || isT()) return;
  const c = e.target.closest('#board .c'),
    s = e.target.closest('#board .slot'),
    t = e.target.closest('.tk'),
    el = c || t || s;
  if (!el || e.target.closest('[data-trp]')) return;
  dr = {
    el,
    kind: c ? (c.dataset.own ? 'own' : 'c') : t ? 'tray' : 'range',
    id: c ? c.dataset.id || c.dataset.own : t?.dataset.tray,
    x0: e.clientX,
    y0: e.clientY,
    pid: e.pointerId,
    touch: e.pointerType !== 'mouse',
  };
  if (s && !c) {
    dr.from = s.dataset.c.split('-').map(Number);
  }
  if (dr.touch)
    dr.hold = setTimeout(() => {
      if (dr && !dr.on) {
        dragStart();
        navigator.vibrate?.(12);
      }
    }, 380);
});
addEventListener('pointermove', e => {
  if (!dr || e.pointerId !== dr.pid) return;
  dr.lx = e.clientX;
  dr.ly = e.clientY;
  const far = Math.hypot(e.clientX - dr.x0, e.clientY - dr.y0);
  if (!dr.on) {
    if (dr.touch) {
      if (far > 10) {
        clearTimeout(dr.hold);
        dr = null;
      }
      return;
    }
    if (far < 6) return;
    dragStart();
  }
  dragMove(e.clientX, e.clientY);
  if (e.clientY > innerHeight - 50) scrollBy(0, 10);
  else if (e.clientY < 50) scrollBy(0, -10);
});
addEventListener('pointerup', e => {
  if (dr && e.pointerId === dr.pid) dragEnd();
});
addEventListener('pointercancel', e => {
  if (dr && e.pointerId === dr.pid) dragEnd(1);
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && dr?.on) dragEnd(1);
});
document.addEventListener(
  'touchmove',
  e => {
    if (dr?.on) e.preventDefault();
  },
  { passive: false },
);
$('#tpg').addEventListener('contextmenu', e => {
  if (dr?.touch) e.preventDefault();
});
$('#tpg').addEventListener('dragstart', e => e.preventDefault());
/* 課表本身的操作 */
const newPlan = (n, ids, blk) => {
  const k = 'u' + Date.now().toString(36);
  S.plans.push({ k, n, ids, ...(blk?.length ? { blk: copyOf(blk) } : {}) });
  if (S.plans.length === 1) S.main = k;
  S.cur = S.target = k;
};
const nextName = () => {
  for (const x of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!S.plans.some(p => p.n === `方案 ${x}`)) return `方案 ${x}`;
  return `方案 ${S.plans.length + 1}`;
};
function moreMenu(b) {
  const p = curP(),
    i = (k, ico, t, x = '') => `<button type="button" class="alt row2" data-pt="${k}" ${x}>${ic(ico)}<b>${t}</b></button>`;
  openPM(
    b,
    pmH(esc(p.n), '課表設定') +
      `<div class="alts">${p.k === stuMain().k ? '' : i('main', 'star', '用在首頁與行程')}${i('ren', 'edit', '改名字')}${i('dup', 'copy', '複製成新的一張')}${i('clear', 'x', '清空課程', p.ids.length || p.blk?.length ? '' : 'disabled')}${srv.plans.get(p.k)?.token ? i('stop', 'link', '停止分享') : ''}${i('del', 'trash', '刪除這張課表')}</div>`,
    '課表設定',
  );
}
function planAct(t) {
  const p = curP();
  if (t === 'new') {
    const n = S.plans.length ? nextName() : '我的課表';
    return edit(() => newPlan(n, []), `已新增「${n}」`);
  }
  if (t === 'codes')
    return copy(
      coursesOf(p)
        .map(c => `${c.id} ${c.group}`)
        .join('\n'),
      `已複製 ${p.ids.length} 個課號，貼到選課系統就能送出`,
    );
  if (t === 'main')
    return edit(() => {
      S.main = p.k;
    }, `首頁與行程改用「${p.n}」`);
  if (t === 'clear')
    return edit(() => {
      const q = plan(p.k);
      q.ids = [];
      q.blk = [];
    }, `已清空「${p.n}」`);
  if (t === 'del')
    return edit(
      () => {
        S.plans = S.plans.filter(x => x.k !== p.k);
        if (S.main === p.k) S.main = S.plans[0]?.k || '';
        S.cur = S.target = S.plans[0]?.k || '';
      },
      `已刪除「${p.n}」${S.main === p.k && S.plans.length > 1 ? `，首頁改用「${S.plans.find(x => x !== p).n}」` : ''}`,
    );
  if (t === 'dup') {
    const n = nextName();
    return edit(() => newPlan(n, [...p.ids], p.blk), `已複製成「${n}」`);
  }
  if (t === 'ren')
    return formDlg('改名字', [['n', '課表名稱', p.n]], '儲存', v => {
      const n = v.n.trim();
      if (!n) {
        toast('名稱不能空白');
        return false;
      }
      edit(() => {
        plan(p.k).n = n;
      }, `已改名為「${n}」`);
    });
  if (t === 'stop') {
    const o = srv.plans.get(p.k);
    return api
      .updateTimetable(o.id, { shared: false })
      .then(() => {
        o.token = null;
        toast('已停止分享，舊的連結打不開了');
      })
      .catch(e => toast(e.message));
  }
  if (t === 'share') return shareDlg(p);
}
// 分享：後端給這張課表一個連結，傳給聊過的人或複製連結
async function shareDlg(p) {
  try {
    await chain;
    const o = srv.plans.get(p.k);
    if (!o.token) o.token = (await api.updateTimetable(o.id, { shared: true })).token;
    const pp = (await api.threads()).threads.filter(t => !['unit', 'club', 'coop', 'root'].includes(t.with.role) && !t.movedTo).slice(0, 6);
    $('#shB').innerHTML =
      `<div class="dh2"><div class="hd"><h2 id="shT">分享「${esc(p.n)}」</h2><span class="s13">對方只能預覽，想要的話會存成他自己的一份。自己留的時間不會分享出去。</span></div><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div>${miniBoard(coursesOf(p), { full: 1 })}<h3>傳給</h3><div class="row">${pp.map((x, i) => `<button type="button" class="btn" data-st="${i}">${ic('send')}${esc(x.with.name)}</button>`).join('')}<button type="button" class="btn" data-sl>${ic('copy')}複製連結</button></div>`;
    showDlg($('#dShare'));
    $('#dShare')._p = [p, pp, `${location.origin}/#shared/${o.token}`];
  } catch (e) {
    toast(e.message);
  }
}
/* 分享的課表：先預覽，不會自己跑進課表 */
let guest = null;
function shared(k, ov = false) {
  const s = S.shared.find(x => x.k === k) || (guest?.k === k ? guest : null);
  if (!s) return toast('這份課表已經刪除');
  const cs = coursesOf(s),
    my = stuMain(),
    mc = coursesOf(my),
    bz = new Set([...usedBy(cs).keys(), ...usedBy(mc).keys(), ...blkOf(my)]),
    same = new Set(cs.filter(c => my.ids.includes(c.id)).map(c => c.id)),
    free = [];
  for (let d = 1; d <= 5; d++) for (let p = 1; p <= 9; p++) if (!bz.has(`${d}-${p}`)) free.push(`${d}-${p}`);
  const ft = [1, 2, 3, 4, 5]
    .map(d => [d, runs(free.filter(x => x[0] == d).map(x => +x.slice(2))).filter(r => r[1] > r[0])])
    .filter(x => x[1].length)
    .map(([d, r]) => `週${DAY[d]} ${r.map(rng).join('、')} 節`);
  $('#shB').innerHTML =
    `<div class="dh2"><div class="hd"><h2 id="shT">${esc(s.n)}</h2><span class="s13">預覽中，還沒有加進你的課表。${cs.length} 門，${cs.reduce((n, c) => n + c.credits, 0)} 學分。</span></div><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div>
  <div class="seg" role="group" aria-label="預覽方式"><button type="button" data-ov="" aria-pressed="${!ov}">只看${esc(s.by)}的</button>${is('student') ? `<button type="button" data-ov="1" aria-pressed="${!!ov}">找共同空堂</button>` : ''}</div>
  ${miniBoard(cs, { full: 1, ...(ov ? { free } : {}), same })}<p class="s13">${ov ? (ft.length ? `有框線的是你們都沒課的時候：${ft.join('，')}。` : '你們沒有連續兩節的共同空堂。') : same.size ? `粗框的 ${same.size} 門你也修同一班。` : is('student') ? '你們沒有修同一班的課。' : ''}</p>
  <div class="df">${is('student') ? `<button class="btn" type="button" data-shd="${k}">${ic('trash')}刪除</button><button class="btn dk grow" type="button" data-shs="${k}">${ic('plus')}存成我的課表</button>` : store().me ? '' : '<button class="btn dk grow" type="button" data-login>登入後存成我的課表</button>'}</div>`;
  showDlg($('#dShare'));
  $('#dShare')._k = k;
}
document.addEventListener('click', e => {
  const v = e.target.closest('[data-shv]');
  if (v) return shared(v.dataset.shv);
  const D = $('#dShare');
  const x = e.target.closest('[data-shd]');
  if (x) {
    D.open && D.close();
    const s = S.shared.find(o => o.k === x.dataset.shd);
    edit(() => {
      S.shared = S.shared.filter(o => o.k !== s.k);
    }, `已刪除「${s.n}」`);
    return;
  }
  const s = e.target.closest('[data-shs]');
  if (s) {
    D.close();
    const o = S.shared.find(z => z.k === s.dataset.shs),
      n = o.by + '的版本';
    edit(() => newPlan(n, [...o.ids]), `已存成「${n}」，可以自己改了`, location.hash === '#timetable' ? null : ['看課表', '#timetable']);
    return;
  }
  const o = e.target.closest('[data-ov]');
  if (o) {
    shared(D._k, !!o.dataset.ov);
    return $(`#shB [data-ov="${o.dataset.ov}"]`).focus();
  }
  if (e.target.closest('[data-sl]')) return copy(D._p[2], '已複製分享連結');
  const t = e.target.closest('[data-st]');
  if (t) {
    const [p, pp, u] = D._p,
      th = pp[+t.dataset.st];
    D.close();
    api
      .send(th.id, { plan: u.split('/').pop() })
      .then(() => toast(`已傳給${th.with.name}`, null, ['看對話', `#messages/${th.id}`]))
      .catch(x => toast(x.message));
  }
});
/* 彩蛋：點一下課表的圖示，課會從上面掉下來 */
let EG = null;
const BEST = () => +(localStorage.getItem('now-egg') || 0);
function egg() {
  if (EG) return eggOff();
  const B = $('#board'),
    p = curP(),
    cs = coursesOf(p);
  if (!B || !cs.length) return toast('先放一門課進來');
  const r = B.getBoundingClientRect(),
    W = r.width,
    H = Math.max(360, Math.min(r.height, innerHeight - 200)),
    cv = document.createElement('canvas'),
    q = Math.min(2, devicePixelRatio || 1),
    calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  B.classList.add('fall');
  cv.id = 'eggC';
  cv.width = W * q;
  cv.height = H * q;
  cv.style.height = H + 'px';
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', '接課遊戲，左右移動課表接住掉下來的課');
  const t0 = [$('#ttname').textContent, $('#ttsum').textContent],
    set = (a, b) => {
      $('#ttname').textContent = a;
      $('#ttsum').textContent = b;
    };
  setTimeout(
    () => {
      B.hidden = true;
      B.after(cv);
      cv.focus({ preventScroll: true });
    },
    calm ? 0 : 520,
  );
  $('#ttwarn').textContent = '左右滑動或用方向鍵移動，接住課，躲開紅框的早八。點一下可以擋一次。再點圖示或按 Esc 離開。';
  set('0 學分', '接住越多學分越好');
  const g = cv.getContext('2d');
  g.scale(q, q);
  const css = getComputedStyle(document.documentElement),
    ink = getComputedStyle(B).color,
    cw = W / 5;
  let px = W / 2,
    items = [],
    sp = 0.6,
    sc = 0,
    life = 3,
    sh = 0,
    cd = 0,
    over = 0,
    last = performance.now(),
    t = 0,
    keys = 0;
  const names = cs.map(c => [c.name, Math.max(1, c.credits), colOf(c, cs)]);
  const tick = n => {
    if (!EG) return;
    if (!$('#eggC') && t > 2) return eggOff();
    const dt = Math.min(0.05, (n - last) / 1000);
    last = n;
    t += dt;
    if (!over && cv.isConnected) {
      px = Math.max(40, Math.min(W - 40, px + keys * W * 0.9 * dt));
      sp -= dt;
      sh = Math.max(0, sh - dt);
      cd = Math.max(0, cd - dt);
      if (sp <= 0) {
        const bad = Math.random() < Math.min(0.42, 0.16 + sc * 0.006),
          c = names[(Math.random() * names.length) | 0];
        items.push({ x: ((Math.random() * 5) | 0) * cw + cw / 2, y: -24, bad, c });
        sp = Math.max(0.36, 1.05 - sc * 0.014);
      }
      const v = H * (0.3 + Math.min(0.5, sc * 0.008));
      items = items.filter(i => {
        i.y += v * dt;
        if (i.y > H - 58 && i.y < H - 10 && Math.abs(i.x - px) < cw * 0.5 + 20) {
          if (i.bad) {
            if (!sh) {
              life--;
              if (life <= 0) {
                over = n;
                const b = Math.max(BEST(), sc);
                try {
                  localStorage.setItem('now-egg', b);
                } catch {}
                set(`${sc} 學分`, `最高 ${b} 學分，點一下再玩`);
              }
            }
          } else {
            sc += i.c[1];
            set(`${sc} 學分`, `還有 ${life} 次機會`);
          }
          return false;
        }
        return i.y < H + 30;
      });
    }
    g.clearRect(0, 0, W, H);
    g.lineWidth = 2;
    g.font = '700 14px "Noto Sans TC",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    items.forEach(i => {
      const w = cw - 10;
      g.fillStyle = i.bad ? 'transparent' : i.c[2];
      g.strokeStyle = '#c0392b';
      if (i.bad) g.strokeRect(i.x - w / 2, i.y - 18, w, 36);
      else g.fillRect(i.x - w / 2, i.y - 18, w, 36);
      g.fillStyle = i.bad ? ink : '#11261b';
      g.fillText(i.bad ? '早八' : i.c[0].slice(0, Math.max(2, (w / 15) | 0)), i.x, i.y, w - 8);
    });
    g.strokeStyle = ink;
    g.lineWidth = 2.4;
    const y = H - 40;
    if (sh) g.strokeRect(px - 42, y - 22, 84, 60);
    g.beginPath();
    g.rect(px - 28, y - 10, 56, 40);
    g.moveTo(px - 28, y + 2);
    g.lineTo(px + 28, y + 2);
    g.moveTo(px - 14, y - 17);
    g.lineTo(px - 14, y - 4);
    g.moveTo(px + 14, y - 17);
    g.lineTo(px + 14, y - 4);
    g.stroke();
    g.fillStyle = ink;
    for (let i = 0; i < life; i++) g.fillRect(12 + i * 16, 12, 10, 10);
    if (!cd && !over) g.fillText('擋一次', W - 36, 18);
    if (over) {
      g.font = '900 28px "Noto Serif TC",serif';
      g.fillText('被早八擊倒', W / 2, H / 2);
    }
    EG.raf = requestAnimationFrame(tick);
  };
  let lx = null,
    mv = 0;
  const reset = () => {
    items = [];
    sc = 0;
    life = 3;
    over = 0;
    sp = 0.6;
    set('0 學分', '接住越多學分越好');
  };
  cv.onpointerdown = e => {
    lx = e.clientX;
    mv = 0;
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = e => {
    if (lx === null) return;
    px += e.clientX - lx;
    mv += Math.abs(e.clientX - lx);
    lx = e.clientX;
  };
  cv.onpointerup = () => {
    lx = null;
    if (mv < 8) {
      if (over) {
        if (performance.now() - over > 500) reset();
      } else if (!cd) {
        sh = 1.4;
        cd = 5;
      }
    }
  };
  const kd = e => {
    const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) {
      e.preventDefault();
      keys = e.type === 'keydown' ? k : 0;
    } else if (e.type === 'keydown' && e.key === ' ' && document.activeElement === cv) {
      e.preventDefault();
      if (over) reset();
      else if (!cd) {
        sh = 1.4;
        cd = 5;
      }
    } else if (e.key === 'Escape') eggOff();
  };
  addEventListener('keydown', kd);
  addEventListener('keyup', kd);
  EG = {
    off: () => {
      removeEventListener('keydown', kd);
      removeEventListener('keyup', kd);
      cv.remove();
      B.hidden = false;
      B.classList.remove('fall');
    },
  };
  EG.raf = requestAnimationFrame(tick);
}
function eggOff() {
  if (!EG) return;
  cancelAnimationFrame(EG.raf);
  const o = EG;
  EG = null;
  o.off();
  if ($('#board')) timetable();
}

/* 接上路由：進到找課、課表或分享連結時才載入 */
export async function openPage(r) {
  wireDialogs();
  try {
    await load();
    if (r.page === 'courses') {
      if (/^\d-\d+$/.test(r.arg))
        setQ({ kw: '', type: '', dept: '', grade: '', sys: '', mode: 'pick', slots: new Set([r.arg]), fav: false });
      else {
        syncOpts();
        results();
      }
      showDate();
    }
    if (r.page === 'timetable') {
      timetable();
      if (r.arg) setTimeout(() => $(r.arg === 'grad' ? '#grad' : '#got')?.scrollIntoView(), 60);
    }
    if (r.page === 'shared') {
      const d = await api.shared(r.arg);
      guest = { k: r.arg, n: d.name, by: d.owner, ids: d.ids };
      if (is('student') && !S.shared.some(x => x.k === r.arg)) {
        const k = await api.keepShared(r.arg, true);
        if (!k.mine) {
          S.shared.push(guest);
          srv.shared.add(r.arg);
        }
      }
      timetable();
      shared(r.arg);
    }
  } catch (e) {
    store().err(e);
  }
}
export const leavePage = () => {
  eggOff();
  if (PM.matches(':popover-open')) PM.hidePopover();
  if (MQ.matches(':popover-open')) MQ.hidePopover();
};
export { openCourse, openSwap };
