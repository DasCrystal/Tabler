// 全部功能、服務與單位、單位頁：依事情找、依組織找，單位可以修改自己的介紹與服務
import { api } from './api.js';
import { skel, failHTML } from './wait.js';
import { esc, ic, nf, rel, plain, headline, unitIcon, left } from './util.js';
import { $, toast, formDlg } from './dlg.js';
import { applyId, formHref, fSt } from './forms.js';
import { askUnit } from './course.js';

const store = () => window.Alpine.store('s'),
  WHO = { 生: '學生', 職: '教職員', 外: '校外人士' },
  whoT = w => [...(w || '生')].map(x => WHO[x]).join('、');
const U = id => store().org.find(u => u.id === id || u.k === id),
  kids = k => store().org.filter(u => u.up === k),
  SV = () => store().org.flatMap(u => (u.sv || []).map(s => ({ ...s, u: u.id })));
let q = '',
  who = '',
  on = '',
  every = false,
  fq = '',
  forms = [],
  posts = [],
  seq = 0,
  wait = '',
  got = ''; // wait 是單位頁右欄還沒到時的佔位

// 大家會用、但服務說明裡沒寫的說法
const ALIAS = {
  創業輔導與進駐: '開公司 startup company',
  '電腦教室、iClass 與教學軟體': '投影機 麥克風 projector classroom software',
  學生團體保險理賠: '住院 車禍 開刀 insurance hospital',
  進修部學生夜間服務: '晚上 下班後 evening night',
  心理諮商: '想找人談談 聊聊 難過 失戀 睡不著 counseling talk stress depressed',
  經費報支與預算: '差旅費 出差 reimbursement',
  '場地、車輛與採購': '借禮堂 借教室 禮堂 venue parking',
  社團活動與場地借用: '借禮堂 借教室 禮堂 club',
  財產與場館租借: '借禮堂 禮堂 rent',
  在學證明與成績單: 'transcript certificate enrollment grades',
  寒暑假與學期住宿: 'dorm dormitory housing room',
  請假: 'absence sick leave',
  '看病、受傷與疫苗': 'doctor clinic vaccine nurse sick injury',
  '網路、信箱與單一登入': 'wifi internet password email account',
  境外學生生活協助: 'visa arc work permit foreigner',
  獎助學金與就學貸款: 'scholarship loan tuition',
  校園報修: 'repair broken fix 燈不亮 冷氣不冷',
  選課與加退選: 'course add drop register enroll',
  交換與短期研修: 'exchange',
  '實習、履歷與徵才': 'internship job resume career',
  '繳費、退費與領款': 'pay tuition refund fee',
  球場重訓室與器材借用: 'gym',
};
const STOP = new Set([
    'the',
    'how',
    'can',
    'get',
    'for',
    'and',
    'where',
    'what',
    'want',
    'need',
    'have',
    'please',
    'to',
    'my',
    'is',
    'a',
    'i',
    'do',
  ]),
  COMMON = ['想要', '我想', '可以', '怎麼', '要去', '哪裡', '麼辦', '申請', '一下', '請問'];
// 先找每個詞都有的；沒有的話，用兩個字一組比對，列出最像的
export function svSearch(text) {
  const t = nf(text).trim();
  if (!t) return { l: [], near: false };
  const L = SV(),
    txt = s => nf([s.t, s.how, s.kw, s.need, U(s.u).name, ALIAS[s.t]].join(' ')),
    ws = t.split(/[\s,.?!，。？！]+/).filter(Boolean);
  const hit = L.filter(s => {
    const x = txt(s);
    return ws.every(w => x.includes(w));
  });
  if (hit.length) return { l: hit.sort((a, b) => nf(b.t).includes(t) - nf(a.t).includes(t)), near: false };
  const gr = ws.flatMap(w =>
    /^[\x00-\x7f]+$/.test(w)
      ? w.length > 2 && !STOP.has(w)
        ? [w]
        : []
      : w.length < 2
        ? []
        : [...Array(w.length - 1)].map((_, i) => w.slice(i, i + 2)).filter(g => !COMMON.includes(g)),
  );
  const sc = L.map(s => {
      const x = txt(s),
        y = nf(s.t + s.kw + (ALIAS[s.t] || ''));
      return [s, gr.reduce((n, g) => n + (y.includes(g) ? 2 : x.includes(g) ? 1 : 0), 0)];
    })
      .filter(x => x[1])
      .sort((a, b) => b[1] - a[1]),
    top = sc[0]?.[1] || 0;
  return {
    l: sc
      .filter(x => x[1] >= Math.max(1, top * 0.6))
      .slice(0, 6)
      .map(x => x[0]),
    near: true,
  };
}
const svHTML = s => {
  const u = U(s.u),
    o = on === s.u + s.t,
    me = store().me?.id === u.id;
  return `<div class="sv ${o ? 'on' : ''}"><button type="button" class="svh" data-so="${esc(s.u + s.t)}" aria-expanded="${o}">${ic(unitIcon(u), 24)}<span><b>${esc(s.t)}</b><span class="s13">${esc(u.name)}　${whoT(s.who)}</span></span>${ic('down')}</button>${o ? `<div class="svb"><p>${esc(s.how)}${/[。！？!?.」）)]$/.test(s.how) ? '' : '。'}</p><dl class="kv"><dt>要準備</dt><dd>${esc(s.need || '不用另外準備')}</dd>${kvOf(u)}</dl><div class="df">${me ? `<button class="btn dk" type="button" data-es="${esc(s.t)}">${ic('edit')}修改這項說明</button>` : `<a class="btn dk" href="${formHref(applyId(s.u, s.t))}">${ic('form')}線上申請</a><button class="btn" type="button" data-asku="${u.id}" data-tx="想請問「${esc(s.t)}」：">${ic('send')}傳訊息給${esc(u.name)}</button>`}<a class="btn" href="#unit/${u.id}">看單位介紹</a></div></div>` : ''}</div>`;
};
const kvOf = u =>
  [
    ['服務時間', u.h],
    ['電話', u.ext && `02-2822-7101 轉 ${u.ext}`],
    ['地點', u.at],
  ]
    .filter(x => x[1])
    .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('');
const li = (l, m, h) => `<a class="li" href="${h}"><span class="s13 num">${l}</span><span>${m}</span></a>`;

/* 服務頁 */
function service() {
  const s = store(),
    w = who || (s.role === 'student' ? '生' : s.me ? '職' : '外'),
    m = svSearch(q),
    l = q.trim() ? m.l : SV().filter(x => (x.who || '生').includes(w));
  $('#svWho').hidden = !!q.trim();
  for (const b of $('#svWho').children) b.setAttribute('aria-pressed', b.dataset.v === w);
  $('#svR').innerHTML =
    `<h2>${q.trim() ? (m.near ? '沒有完全相同的，可能是這些' : `找到 ${l.length} 項服務`) : `${WHO[w]}可以辦的事`}</h2><div class="svl">${(q.trim() || every || l.length < 14 ? l : l.slice(0, 12)).map(svHTML).join('') || (!q.trim() ? '<div class="empty"><p>各單位還沒有列出服務。可以從右邊找單位，直接傳訊息詢問。</p></div>' : `<div class="empty"><p>沒有找到「${esc(q)}」。換個說法，或打總機 02-2822-7101，由總機轉接。</p><div class="df">${['registrar', 'affairs', 'general'].map(k => `<a class="btn" href="#unit/${k}">${esc(U(k)?.name)}</a>`).join('')}</div></div>`)}</div>${!q.trim() && !every && l.length >= 14 ? `<button class="btn" type="button" data-all>看全部 ${l.length} 項</button>` : ''}`;
  $('#org').innerHTML = s.org
    .filter(u => !u.up)
    .map(
      u =>
        `<section><button type="button" class="orh" data-hr="#unit/${u.id}">${ic(unitIcon(u), 24)}<b>${esc(u.name)}</b></button>${
          kids(u.k).length
            ? `<div>${kids(u.k)
                .map(c => `<button type="button" data-hr="#unit/${c.id}">${esc(c.name)}</button>`)
                .join('')}</div>`
            : ''
        }</section>`,
    )
    .join('');
}

/* 單位頁 */
function unitPage() {
  const s = store(),
    u = U(s.route.arg),
    E = $('#unit');
  if (!u) {
    E.innerHTML = `<a class="bk" href="#service">${ic('back')}全部單位</a><p>找不到這個單位。</p>`;
    return;
  }
  const up = u.up && U(u.up),
    ks = kids(u.k),
    mine = s.me?.id === u.id,
    fo = s.follows.includes(u.id),
    fs = forms.filter(f => f.by === u.id),
    sib = ks.length ? ks : up ? [up, ...kids(up.k).filter(x => x !== u)] : [];
  const ps = posts.filter(p => p.author === u.id || U(p.author)?.up === u.k).slice(0, 5);
  E.innerHTML = `<a class="bk" href="#service">${ic('back')}全部單位</a><div class="uh"><h1>${esc(u.name)}</h1><dl class="kv">${up ? `<dt>隸屬</dt><dd>${esc(up.name)}</dd>` : ''}${kvOf(u)}</dl><div class="df">${mine ? `<button class="btn" type="button" data-eu>${ic('edit')}修改單位資料</button>${s.can('post') ? `<button class="btn" type="button" data-act="compose">${ic('plus')}發布公告</button>` : ''}` : `<button class="btn" type="button" data-asku="${u.id}">${ic('send')}傳訊息</button>${s.me ? `<button class="btn" type="button" data-fu="${u.id}" aria-pressed="${fo}">${fo ? '追蹤中' : '追蹤公告'}</button>` : ''}`}</div></div>
  <div class="ug"><section><h2>負責的事</h2><div class="svl">${(u.sv || []).map(x => svHTML({ ...x, u: u.id })).join('') || '<p>還沒有列出服務，可以傳訊息詢問。</p>'}</div>${mine ? `<button class="btn" type="button" data-es="">${ic('plus')}新增一項服務</button>` : ''}</section><section>${wait ? `<h2>最近公告</h2>${wait}` : `${fs.length ? `<h2>可以填的表單</h2>${fs.map(f => `<a class="btn fbt" href="${formHref(f.id)}">${ic('form')}${esc(f.title)}</a>`).join('')}` : ''}<h2>最近公告</h2>${ps.map(p => li(rel(p.at), `<b>${esc(headline(p.md))}</b>${p.author !== u.id ? `<span class="s13">${esc(s.src(p.author).name)}</span>` : ''}`, '#post/' + encodeURIComponent(p.id))).join('') || '<p>最近沒有公告。</p>'}`}${sib.length ? `<h2>${ks.length ? '所屬各組' : '同處的單位'}</h2><div class="row">${sib.map(c => `<a class="btn" href="#unit/${c.id}">${esc(c.name)}</a>`).join('')}</div>` : ''}</section></div>`;
}
async function saveUnit(d, text) {
  const s = store();
  await api.saveUnit(d);
  s.org0 = s.org0.map(u => (u.id === s.me.id ? { ...u, ...d } : u));
  s.org = s.org.map(u => (u.id === s.me.id ? { ...u, ...d } : u));
  draw();
  toast(text);
}
function editService(t) {
  const u = U(store().me.id),
    old = (u.sv || []).find(x => x.t === t),
    o = old || { t: '', who: '生', how: '', need: '', kw: '' };
  formDlg(
    old ? '修改服務說明' : '新增服務',
    [
      ['t', '事情（用來辦事的人會說的話）', o.t],
      [
        'who',
        '對象',
        [...'生職外'].filter(x => o.who.includes(x)).join(''),
        'sel',
        [
          ['生', '學生'],
          ['職', '教職員'],
          ['外', '校外人士'],
          ['生職', '學生與教職員'],
          ['職外', '教職員與校外'],
          ['生外', '學生與校外'],
          ['生職外', '所有人'],
        ],
      ],
      ['how', '怎麼辦', o.how, 'area'],
      ['need', '要準備什麼', o.need],
      ['kw', '也會用這些詞搜尋到', o.kw],
    ],
    '儲存',
    async v => {
      v.t = v.t.trim();
      v.how = v.how.trim();
      if (!v.t || !v.how) {
        toast('請填事情和怎麼辦');
        return false;
      }
      const sv = old ? u.sv.map(x => (x === old ? { ...x, ...v } : x)) : [...(u.sv || []), v];
      on = u.id + v.t;
      await saveUnit({ sv }, '已更新，服務頁也同步改好了');
    },
  );
}

/* 全部功能 */
function groups() {
  const s = store(),
    st = s.role === 'student',
    te = ['teacher', 'ta'].includes(s.role),
    alias = f => (f.sv ? (ALIAS[f.sv] || '') + ' ' + (SV().find(x => x.t === f.sv)?.kw || '') : '');
  return [
    [
      '每天會用到',
      [
        ['feed', '校園動態', '#feed', '公告 貼文 社團'],
        ['msg', '訊息', '#messages', '聊天 私訊 問單位'],
        ['cal', '行程', '#agenda', '行事曆 日曆 校曆 截止'],
        s.can('post') && ['edit', '發布公告', '@compose', '發文 貼文'],
      ],
    ],
    [
      '課程',
      [
        ['search', '找課', '#courses', '查課 選課 通識 教室 老師'],
        (st || !s.me) && ['grid', '課表', '#timetable', '排課 預選 空堂 換班 衝堂'],
        te && ['grid', '授課課表', '#timetable', '停課 調課 通知'],
        (st || te) && ['folder', '教材', '#mats', '講義 投影片 筆記'],
        st && ['overlap', '別人分享的課表', '#timetable/shared', '分享 共同空堂'],
        st && s.school.grad.length && ['cap', '畢業門檻', '#timetable/grad', '學分 畢業'],
        s.can('course') && ['doc', '學期與課程', '#courseadmin', '行事曆 課表 學期 開學 週次 節次 系所 匯入 版本 紀錄'],
      ],
    ],
    [
      '辦事',
      [
        ['doc', '開放中的表單', '#feed/forms', '填寫 報名 申請 問卷'],
        s.me && ['form', '我的表單', '#forms', '報名 問卷 申請 google csv 試算表 回覆'],
        s.me && s.role !== 'root' && ['check', '申請與進度', '#apply', '申請 權限 代表單位 社團 負責人 跑馬燈 核准'],
        s.can('form') && ['plus', '建立表單', '#newform', '問卷 報名 google'],
        ['people', '服務與單位', '#service', '處室 電話 分機'],
        s.can('root') && ['shield', '帳號與身分', '#admin', '授權 權限 單位 社團 root'],
      ],
    ],
    fq.trim() && [
      '開放中的表單',
      forms.map(f => ['form', f.title, formHref(f.id), plain(f.desc) + ' ' + alias(f), f.close ? left(f.close) : '']),
    ],
    [
      '校內其他系統',
      [
        ['bld', '學校首頁', 'https://www.ntunhs.edu.tw/', '官網 首頁'],
        ['list', '選課系統', '!選課系統', '加選 退選'],
        ['scr', 'iClass', '!iClass', '作業 點名'],
        ['id', '學習歷程', '!學習歷程 e-Portfolio', '畢業審查 portfolio'],
        ['book', '圖書館', '!圖書館', '借書'],
      ],
    ],
  ]
    .filter(Boolean)
    .map(([t, l]) => [t, l.filter(Boolean)])
    .filter(x => x[1].length);
}
function func() {
  const row = ([i, t, h, , s]) => {
    const b = `${ic(i, 24)}<span>${esc(t)}${s ? `<span class="s13">${s}</span>` : ''}</span>`;
    return h.startsWith('https:')
      ? `<a class="fn" href="${h}" target="_blank" rel="noopener">${b}</a>`
      : h[0] === '#'
        ? `<a class="fn" href="${esc(h)}">${b}</a>`
        : h[0] === '!'
          ? `<button type="button" class="fn" data-sys="${h.slice(1)}">${b}</button>`
          : `<button type="button" class="fn" data-act="compose">${b}</button>`;
  };
  const t = nf(fq).trim(),
    G = groups(),
    sec = (n, x, c = 'fnl') => `<section class="fng"><h2>${n}</h2><div class="${c}">${x}</div></section>`,
    uns = l => l.map(u => `<a class="fn" href="#unit/${u.id}">${ic(unitIcon(u), 24)}<span>${esc(u.name)}</span></a>`).join('');
  if (!t) {
    $('#fnR').innerHTML = G.map(([n, l]) => sec(n, l.map(row).join(''))).join('') + sec('依單位找', uns(store().org.filter(u => !u.up)));
    return;
  }
  const f = G.flatMap(x => x[1]).filter(x => nf(x[1] + x[3]).includes(t)),
    s = svSearch(fq),
    us = store().org.filter(u => nf(u.name).includes(t));
  $('#fnR').innerHTML =
    (f.length ? sec('功能與表單', f.map(row).join('')) : '') +
      (us.length ? sec('單位', uns(us)) : '') +
      (s.l.length ? sec(s.near ? '可能是這些服務' : '可以辦的事', s.l.slice(0, 8).map(svHTML).join(''), 'svl') : '') ||
    `<div class="empty"><p>沒有找到「${esc(fq)}」。換個說法，或打總機 02-2822-7101，由總機轉接。</p></div>`;
}

const draw = () => {
  const p = store().route.page;
  if (p === 'service') service();
  if (p === 'unit') unitPage();
  if (p === 'func') func();
};
export async function openUnits() {
  const s = store(),
    n = ++seq,
    p = s.route.page;
  on = '';
  if (p === 'unit' && got !== s.route.arg) wait = skel('aside');
  if (p === 'service' && s.find) {
    q = s.find;
    s.find = '';
  }
  $('#svk').value = q;
  $('#fnk').value = fq;
  draw();
  if (p === 'service') return;
  try {
    const u = p === 'unit' && U(s.route.arg),
      [f, ps] = await Promise.all([
        api.forms(),
        u ? api.posts({ source: [u.id, ...kids(u.k).map(x => x.id)].join(','), limit: 5 }) : { posts: [] },
      ]);
    if (n !== seq) return;
    forms = f.open.filter(x => fSt(x) === '開放中');
    posts = ps.posts;
    wait = '';
    got = p === 'unit' ? s.route.arg : got;
    draw();
  } catch (e) {
    if (n === seq && wait) {
      wait = failHTML(e.message);
      draw();
    }
    s.err(e);
  }
}
window.addEventListener('now:reload', () => {
  q = fq = who = on = got = '';
  every = false;
});

document.addEventListener('input', e => {
  if (e.target.id === 'svk') {
    q = e.target.value;
    on = '';
    service();
  }
  if (e.target.id === 'fnk') {
    fq = e.target.value;
    on = '';
    func();
  }
});
document.addEventListener('click', async e => {
  if (!e.target.closest?.('.spage,.fnpage')) return;
  const T = s => e.target.closest(s);
  let b;
  if ((b = T('[data-so]'))) {
    const t = b.dataset.so;
    on = on === t ? '' : t;
    draw();
    return [...document.querySelectorAll('[data-so]')].find(x => x.dataset.so === t && x.checkVisibility())?.focus();
  }
  if ((b = T('[data-asku]'))) return askUnit(b.dataset.asku, b.dataset.tx || '');
  if ((b = T('[data-hr]'))) {
    location.hash = b.dataset.hr;
    return;
  }
  if (T('[data-all]')) {
    every = true;
    service();
    return document.querySelectorAll('#svR .svh')[12]?.focus();
  }
  if ((b = T('#svWho button'))) {
    who = b.dataset.v;
    on = '';
    return service();
  }
  if ((b = T('[data-sys]'))) return toast(`學校開放單一登入後，這裡會直接打開${b.dataset.sys}`);
  if ((b = T('[data-es]'))) return editService(b.dataset.es);
  if (T('[data-eu]')) {
    const u = U(store().me.id);
    return formDlg(
      '修改單位資料',
      [
        ['ext', '分機', u.ext],
        ['at', '地點', u.at],
        ['h', '服務時間', u.h],
      ],
      '儲存',
      v => saveUnit({ ext: v.ext.trim(), at: v.at.trim(), h: v.h.trim() }, '已更新單位資料'),
    );
  }
  if ((b = T('[data-fu]'))) {
    const s = store(),
      id = b.dataset.fu,
      f = !s.follows.includes(id);
    try {
      await api.follow(id, f);
      s.follows = f ? [...s.follows, id] : s.follows.filter(x => x !== id);
      draw();
      $('[data-fu]').focus();
    } catch (x) {
      s.err(x);
    }
  }
});
