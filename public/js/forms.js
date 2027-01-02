// 表單：清單、建立與修改、填寫、收件（試算表、摘要、逐筆）。跳題、統計、篩選、匯出都在瀏覽器做，改動再存到後端。
import { api } from './api.js';
import { hold } from './wait.js';
import { esc, ic, nf, today, ymd, dayName, left, rel, size } from './util.js';
import { CAT, catalog, short } from './catalog.js';
import { askUnit } from './course.js';
import { $, $$, copyOf, toast, copy, showDlg, formDlg, ask } from './dlg.js';

const store = () => window.Alpine.store('s'),
  can = p => store().can(p),
  my = () => store().me?.id || '',
  guest = () => !store().me;
const by = id => store().src(id).name,
  unitOf = id => store().org.find(u => u.id === id);
const pad = n => String(n).padStart(2, '0');
const QK = [
  ['short', '簡答', 'text'],
  ['para', '段落', 'list'],
  ['radio', '單選', 'radio'],
  ['check', '複選', 'box'],
  ['select', '下拉選單', 'down'],
  ['scale', '量表 1 到 5', 'scale'],
  ['date', '日期', 'cal'],
  ['time', '時間', 'clock'],
  ['slot', '場次（有名額）', 'people'],
  ['course', '課程', 'book'],
  ['place', '校內地點', 'pin'],
  ['file', '檔案或照片', 'file'],
  ['agree', '同意事項', 'shield'],
  ['sec', '分頁', 'page'],
];
const PLACES = {
  校本部: ['行政大樓', '科技大樓', '親仁樓', '學思樓', '學生活動中心', '體育館', '圖書館', '第一宿舍', '第二宿舍', '戶外'],
  城區部: ['教學大樓', '行政區', '戶外'],
};
const forms = new Map(),
  FM = id => forms.get(id),
  qs = f => f.q.filter(x => x.k !== 'sec'),
  KD = k => QK.find(x => x[0] === k);
const alive = f => f.res.filter(r => r.st !== '已取消');
const localISO = t => {
    const d = new Date(t);
    return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  nowS = () => localISO(Date.now());
// 對象的說法：公告與表單共用
export const audText = a => {
  if (!a) return '所有人';
  const d = store().school?.depts?.[a.dept] || '';
  return a.g
    .map(k =>
      k === '生'
        ? `${d}${a.grade ? `${'一二三四五六七'[a.grade - 1]}年級` : ''}${a.tr || ''}${d || a.grade || a.tr ? '的' : ''}學生`
        : { 職: '教職員', 外: '校外人士' }[k],
    )
    .join('、');
};
// 還沒處理完：不是最後一步，也不是已經有結果
const waiting = (f, st) => {
  const i = f.flow.indexOf(st);
  return /^(待|需|處理中)/.test(st) || (i >= 0 && i < f.flow.length - 1 && !/^(已|退回|不|未|沒有|取消|候補|備取|錄取|核准)/.test(st));
};
export const pend = f => (f.anon ? 0 : Object.entries(f.sts || {}).reduce((n, [k, v]) => n + (waiting(f, k) ? v : 0), 0));
export const fSt = f =>
  f.status === 'draft'
    ? '草稿'
    : f.status === 'closed'
      ? '已截止'
      : f.open && f.open > nowS()
        ? '還沒開放'
        : f.close && f.close < nowS()
          ? '已截止'
          : f.quota && !f.wait && f.n >= f.quota
            ? '額滿'
            : '開放中';
export const dt = s => (s ? `${dayName(s)}${s.slice(11) && s.slice(11) !== '23:59' ? ' ' + s.slice(11, 16) : ''}` : '');
const artOf = f => f.art || 'board';
let qn = 0;
const uid = p => p + Date.now().toString(36) + ++qn;
const nq0 = (k, t = '', o = {}) => ({
  id: uid('n'),
  k,
  t,
  ...(['radio', 'check', 'select'].includes(k) ? { opts: ['選項 1'] } : k === 'slot' ? { opts: ['12/30 12:10|20'] } : {}),
  ...o,
});
// 服務說明的「線上申請」：單位接了表單就用那份，沒有就用後端的通用申請表
export const applyId = (unit, sv) => store().svForms?.find(x => x.by === unit && x.sv === sv)?.id || `sv-${unit}-${sv}`;
export const formHref = (id, sub = '') => `#form/${encodeURIComponent(id)}${sub ? '/' + sub : ''}`;

/* 存檔：畫面直接改表單物件，keep() 稍後把差異送到後端 */
const KEYS = [
  'title',
  'desc',
  'art',
  'ok',
  'notice',
  'flow',
  'idn',
  'quota',
  'wait',
  'anon',
  'sv',
  'cols',
  'q',
  'aud',
  'open',
  'close',
  'once',
  'status',
];
let base = null,
  timer = 0,
  chain = Promise.resolve(),
  renames = [];
const J = JSON.stringify,
  rowKey = r => J([r.name, r.sid, r.dept, r.tel, r.a, r.st, r.own, r.note, r.reply, r.x]);
const mark = f => {
  base = { id: f.id, k: Object.fromEntries(KEYS.map(k => [k, J(f[k] ?? null)])), rows: new Map(f.res.map(r => [r.id, rowKey(r)])) };
};
const badOpts = f =>
  f.q.some(
    q =>
      q.opts &&
      (q.opts.some(o => !o.split('|')[0].trim()) ||
        new Set(q.opts.map(o => (q.k === 'slot' ? o.split('|')[0] : o).trim())).size !== q.opts.length),
  );
async function push() {
  const f = base && FM(base.id);
  if (!f) return;
  const b = base,
    up = {};
  if (f.mine) {
    for (const k of KEYS) if (J(f[k] ?? null) !== b.k[k] && !(k === 'q' && badOpts(f))) up[k] = f[k] ?? null; // 選項打到一半是空的，等填好再存
    if (renames.length) {
      up.renames = renames;
      renames = [];
    }
    if (Object.keys(up).length) {
      const sent = Object.fromEntries(Object.keys(up).map(k => [k, J(up[k])]));
      await api.updateForm(f.id, copyOf(up));
      delete sent.renames;
      Object.assign(b.k, sent);
    }
  }
  const put = f.res.filter(r => rowKey(r) !== b.rows.get(r.id)),
    ids = new Set(f.res.map(r => r.id)),
    del = [...b.rows.keys()].filter(i => !ids.has(i));
  for (let i = 0; i < put.length; i += 50) {
    const l = put.slice(i, i + 50).map(r => [r.id, rowKey(r), copyOf(r)]);
    await api.putResponses(f.id, { put: l.map(x => x[2]) });
    l.forEach(x => b.rows.set(x[0], x[1]));
  }
  if (del.length) {
    await api.putResponses(f.id, { del });
    del.forEach(i => b.rows.delete(i));
  }
}
const flush = () => {
  clearTimeout(timer);
  timer = 0;
  chain = chain.then(push).catch(async e => {
    toast(`沒有存成功：${e.message}`);
    if (fe && base) {
      await loadEdit(base.id);
      editPage();
    }
  });
  return chain;
};
const keep = () => {
  clearTimeout(timer);
  timer = setTimeout(flush, 500);
};
addEventListener('pagehide', () => {
  if (timer) flush();
});
/* 表單首頁 */
async function formsPage() {
  const E = $('#fms'),
    d = await api.forms(),
    vi = guest();
  const mine = d.mine
    .map(f => {
      const w = pend(f);
      return `<div class="fl0"><a class="flm" href="${formHref(f.id, 'responses')}"><b>${esc(f.title)}</b><span class="s13">${fSt(f)}　${f.n} 筆回覆${w ? `，${w} 筆待處理` : ''}${f.close ? `　${dt(f.close)} 截止` : ''}</span></a><a class="ib" href="${formHref(f.id, 'edit')}" aria-label="編輯${esc(f.title)}">${ic('edit')}</a></div>`;
    })
    .join('');
  const done = d.filled
    .map(
      ({ form: f, r }) =>
        `<div class="fl0"><a class="flm" href="${formHref(f.id, r.id)}"><b>${esc(f.title)}</b><span class="s13">${esc(by(f.by))}　${rel(r.at)}送出</span></a><b class="s13">${esc(r.st)}</b></div>`,
    )
    .join('');
  E.innerHTML = `<div class="fmc ${vi ? 'v1' : ''}">${vi ? '' : `<section><div class="fbar"><h2>自己建立的</h2>${can('form') ? `<button class="btn dk" type="button" data-fnew>${ic('plus')}建立表單</button>` : ''}</div>${mine ? `<div class="fls">${mine}</div>` : `<p>${can('form') ? '還沒有建立過表單。報名、登記或問卷都可以，建立後把連結傳給大家。' : '這個帳號還不能建立表單。'}</p>`}</section>`}<section><div class="fbar"><h2>填寫過的</h2></div>${done ? `<div class="fls">${done}</div>` : `<p>${vi ? '登入後可以在這裡看填過的表單和進度。沒有登入也能填開放給校外的表單。' : '還沒有填過表單。送出後可以在這裡看進度，截止前都能修改。'}</p>`}<a class="btn" href="#feed/forms">找開放中的表單</a></section></div>`;
}
const TPL = [
  ['board', '空白表單', '自己加題目', { q: [nq0('short', '題目')] }],
  [
    'cert',
    '活動報名',
    '名額、候補、餐飲、同意事項',
    {
      title: '活動報名',
      quota: 40,
      wait: true,
      flow: ['已報名', '已出席', '未出席'],
      q: [
        nq0('radio', '參加身分', { req: 1, opts: ['學生', '教職員'] }),
        nq0('radio', '用餐', { opts: ['葷食', '素食', '不用'] }),
        nq0('para', '想先問的問題'),
        nq0('agree', '我同意活動拍攝與個人資料的使用方式', { req: 1 }),
      ],
    },
  ],
  [
    'cal',
    '梯次預約',
    '每個場次各有名額',
    {
      title: '梯次預約',
      flow: ['已預約', '已到場', '沒有到'],
      q: [nq0('slot', '場次', { req: 1, opts: ['01/06 09:00|12', '01/06 10:00|12', '01/06 13:00|12'] }), nq0('para', '需要協助的地方')],
    },
  ],
  [
    'folder',
    '申請（要簽核）',
    '依序經過主管與單位',
    {
      title: '申請單',
      once: false,
      flow: ['待主管核准', '待單位審核', '已核准', '退回'],
      q: [
        nq0('short', '申請事項', { req: 1 }),
        nq0('date', '需要日期', { req: 1 }),
        nq0('para', '用途說明', { req: 1 }),
        nq0('file', '附件'),
      ],
    },
  ],
  [
    'tools',
    '報修或通報',
    '地點、狀況、照片',
    {
      title: '報修通報',
      once: false,
      flow: ['待分派', '處理中', '已完成', '退回'],
      q: [
        nq0('place', '地點', { req: 1 }),
        nq0('radio', '狀況', { req: 1, opts: ['故障', '漏水', '其他'] }),
        nq0('para', '說明', { req: 1 }),
        nq0('file', '照片'),
      ],
    },
  ],
  [
    'chart',
    '不記名問卷',
    '只看統計，不留身分',
    {
      title: '滿意度問卷',
      anon: true,
      idn: [],
      flow: ['已收到'],
      q: [
        nq0('scale', '整體滿意度', { req: 1, lo: '很不滿意', hi: '很滿意' }),
        nq0('check', '喜歡的地方', { opts: ['內容', '時間', '場地', '講者'] }),
        nq0('para', '建議'),
      ],
    },
  ],
  [
    'books',
    '課程或班級調查',
    '帶入課程資料',
    {
      title: '課程調查',
      q: [nq0('course', '哪一門課', { req: 1 }), nq0('scale', '進度適合嗎', { lo: '太慢', hi: '太快' }), nq0('para', '想補充的內容')],
    },
  ],
];
function newForm() {
  $('#shB').innerHTML =
    `<div class="dh2"><div class="hd"><h2 id="shT">建立表單</h2><span class="s13">選一個起點，題目之後都能改。</span></div><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="tpls">${TPL.map(([a, t, d], i) => `<button type="button" data-tp="${i}"><svg class="art" aria-hidden="true"><use href="#a-${a}"/></svg><b>${t}</b><span class="s13">${d}</span></button>`).join('')}</div>`;
  showDlg($('#dShare'));
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-fnew]') && store().needLogin()) newForm();
});
document.addEventListener('click', async e => {
  const b = e.target.closest('#shB [data-tp]');
  if (!b) return;
  const t = TPL[+b.dataset.tp];
  $('#dShare').close();
  try {
    const f = await api.createForm({ title: '未命名的表單', art: t[0], aud: { g: ['生', '職'] }, ...copyOf(t[3]) });
    location.hash = formHref(f.id, 'edit').slice(1);
  } catch (err) {
    store().err(err);
  }
});
/* 填寫 */
let fs = null;
const meta = () => Object.fromEntries(store().me?.meta || []);
const idOf = () => {
  const m = store().me;
  if (!m) return { name: '', sid: '', dept: '', tel: '' };
  const t = meta();
  return { name: m.name, sid: t['學號'] || m.id, dept: t['系所'] || t['隸屬'] || '', tel: t['分機'] ? `分機 ${t['分機']}` : '' };
};
const IDL = { name: '姓名', sid: '學號或員工編號', dept: '系所或單位', tel: '聯絡方式（電話或信箱）' };
const used = (f, q, o, not) =>
  (f.used?.[q.id]?.[o] || 0) - (not && f.my?.some(r => r.id === not && r.st !== '已取消' && r.a[q.id] === o) ? 1 : 0);
const secs = f => {
  const o = [{ q: [] }];
  f.q.forEach(x => (x.k === 'sec' ? o.push({ id: x.id, t: x.t, help: x.help, nx: x.nx, q: [] }) : o[o.length - 1].q.push(x)));
  return o.filter((s, i) => i || s.q.length || o.length === 1);
};
const pgNo = (f, i) => {
  let n = f.q[0]?.k === 'sec' ? 0 : 1;
  for (let j = 0; j <= i; j++) if (f.q[j].k === 'sec') n++;
  return n;
};
// 填到一半的內容留在這台裝置；沒有登入的人關掉分頁就清掉
const draftOf = () => (guest() ? sessionStorage : localStorage),
  dKey = id => `now-fill|${my()}|${id}`;
const getDraft = id => {
    try {
      return JSON.parse(draftOf().getItem(dKey(id)));
    } catch {
      return null;
    }
  },
  setDraft = (id, v) => {
    try {
      v ? draftOf().setItem(dKey(id), J(v)) : draftOf().removeItem(dKey(id));
    } catch {}
  };
function startFill(id, rid) {
  const f = FM(id);
  if (!f) return (fs = null);
  const r = rid && f.my?.find(x => x.id === rid),
    d = getDraft(id);
  fs = {
    id,
    rid: r ? rid : '',
    view: !!r,
    a: r ? copyOf(r.a) : d?.a || {},
    i: r ? { name: r.name, sid: r.sid, dept: r.dept, tel: r.tel } : { ...idOf(), ...(d?.i || {}) },
    s: 0,
    path: [],
    err: {},
    back: !r && !!d,
  };
}
function qField(f, q) {
  const v = fs.a[q.id] ?? '',
    n = 'q-' + q.id,
    er = fs.err[q.id],
    ds = er ? `aria-invalid="true" aria-describedby="e-${q.id}"` : '';
  let h = '';
  if (q.k === 'short') h = `<input class="tin" data-q1="${q.id}" id="${n}" value="${esc(v)}" ${ds}>`;
  if (q.k === 'para') h = `<textarea data-q1="${q.id}" id="${n}" ${ds}>${esc(v)}</textarea>`;
  if (q.k === 'date' || q.k === 'time') h = `<input class="tin nar" type="${q.k}" data-q1="${q.id}" id="${n}" value="${esc(v)}" ${ds}>`;
  if (q.k === 'select')
    h = `<span class="sel"><select data-q1="${q.id}" id="${n}" ${ds}><option value="">請選擇</option>${q.opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>${ic('down', 16)}</span>`;
  if (q.k === 'radio')
    h = `<div class="ops">${q.opts.map((o, i) => `<label class="opz"><input type="radio" name="${n}" data-q1="${q.id}" value="${esc(o)}" ${o === v ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
  if (q.k === 'check')
    h = `<div class="ops">${q.opts.map(o => `<label class="opz"><input type="checkbox" data-qm="${q.id}" value="${esc(o)}" ${v.includes?.(o) && Array.isArray(v) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>`;
  if (q.k === 'scale')
    h = `<div class="scl"><span class="s13">${esc(q.lo || '低')}</span>${[1, 2, 3, 4, 5].map(o => `<label><input type="radio" name="${n}" data-q1="${q.id}" value="${o}" ${String(o) === v ? 'checked' : ''}><span>${o}</span></label>`).join('')}<span class="s13">${esc(q.hi || '高')}</span></div>`;
  if (q.k === 'slot')
    h = `<div class="ops">${q.opts
      .map(x => {
        const [o, m] = x.split('|'),
          l = m ? +m - used(f, q, o, fs.rid) : 99;
        return `<label class="opz ${l < 1 && o !== v ? 'off' : ''}"><input type="radio" name="${n}" data-q1="${q.id}" value="${esc(o)}" ${o === v ? 'checked' : ''} ${l < 1 && o !== v ? 'disabled' : ''}><span>${esc(o)}</span>${m ? `<span class="s13">${l < 1 ? '額滿' : `剩 ${l} 位`}</span>` : ''}</label>`;
      })
      .join('')}</div>`;
  if (q.k === 'course')
    h = `<div class="cpk"><label class="field"><svg width="20" height="20"><use href="#i-search"/></svg><span class="vh">搜尋課程</span><input data-qc="${q.id}" id="${n}" value="${esc(v)}" placeholder="課名、班級、老師或課號" autocomplete="off" ${ds}></label><div class="cpl"></div></div>`;
  if (q.k === 'place') {
    const [a = '', b = '', ...c] = v.split(' ');
    h = `<div class="f3"><span class="sel"><select data-qp="${q.id}" id="${n}" aria-label="校區" ${ds}><option value="">校區</option>${Object.keys(
      PLACES,
    )
      .map(x => `<option ${x === a ? 'selected' : ''}>${x}</option>`)
      .join(
        '',
      )}</select>${ic('down', 16)}</span><span class="sel"><select data-qp="${q.id}" aria-label="建築"><option value="">建築</option>${(PLACES[a] || []).map(x => `<option ${x === b ? 'selected' : ''}>${x}</option>`).join('')}</select>${ic('down', 16)}</span><input class="tin" data-qp="${q.id}" aria-label="樓層與空間" placeholder="樓層、教室或位置" value="${esc(c.join(' '))}"></div>`;
  }
  if (q.k === 'file')
    h = `<div class="fup">${v ? `<span class="b">${ic('file')}${esc(v.name || v)}</span><button type="button" class="btn sm" data-fx="${q.id}">移除</button>` : `<label class="btn" for="${n}">${ic('file')}選擇檔案</label>`}<input class="vh" type="file" id="${n}" data-qf="${q.id}" accept="image/*,video/*,application/pdf,audio/*"><span class="s13">${fs.up === q.id ? '上傳中…' : '10 MB 以內'}</span></div>`;
  if (q.k === 'agree')
    h = `<label class="opz"><input type="checkbox" data-qa="${q.id}" ${v ? 'checked' : ''}><span>${esc(q.t)}</span></label>`;
  const lb = ['radio', 'check', 'scale', 'slot', 'agree'].includes(q.k);
  return `<${lb ? 'fieldset' : 'div'} class="qf" data-qw="${q.id}">${lb ? `<legend>` : `<label class="qt" for="${n}">`}${q.k === 'agree' ? '同意事項' : esc(q.t)}${q.req ? '<span class="rq">必填</span>' : ''}${lb ? '</legend>' : '</label>'}${q.help ? `<p class="s13">${esc(q.help)}</p>` : ''}${h}${er ? `<p class="cl2 b s13" id="e-${q.id}">${er}</p>` : ''}</${lb ? 'fieldset' : 'div'}>`;
}
const flowHTML = (f, r) => {
  const o = ['退回', '不核准', '未錄取', '已取消', '未出席', '沒有到', '取消'],
    i = f.flow.indexOf(r.st),
    st = o.includes(r.st)
      ? [f.flow[0], r.st]
      : f.flow.filter(x => !o.includes(x) && (!['需補件', '候補', '備取'].includes(x) || x === r.st));
  const n = st.indexOf(r.st);
  return `<ol class="flw">${st.map((x, j) => `<li class="${j < n ? 'dn' : j === n ? 'cu' : ''}"><i>${j <= n ? ic('check', 16) : ''}</i><span>${esc(x)}</span></li>`).join('')}</ol>`;
};
const show = v => (Array.isArray(v) ? v.join('、') : (v?.name ?? v ?? ''));
const showH = v => (v?.id ? `<a href="/media/${esc(v.id)}" target="_blank" rel="noopener">${esc(v.name)}</a>` : esc(show(v)));
function fillPage() {
  const f = fs && FM(fs.id),
    E = $('#fill');
  if (!f) {
    E.innerHTML = '<div class="blk nada"><h1>找不到這份表單</h1><a class="btn" href="#forms">看所有表單</a></div>';
    return;
  }
  if (f.blocked) {
    E.innerHTML = `<div class="fw"><div class="blk"><h1>這份表單給${audText(f.aud)}填寫</h1>${guest() ? '<p>登入後再試一次。</p><button class="btn dk" type="button" data-login>登入</button>' : '<a class="btn" href="#forms">我的表單</a>'}</div></div>`;
    return;
  }
  const own = f.mine,
    r = fs.rid && f.my.find(x => x.id === fs.rid),
    st = fSt(f),
    m = f.my.filter(x => x.st !== '已取消');
  const bk = `<button type="button" class="btn bk2" data-fbk>${ic('back')}返回${own ? '編輯' : '我的表單'}</button>`;
  const head = `<div class="fhd"><div><h1>${esc(f.title)}</h1><p>${esc(f.desc).replace(/\n/g, '<br>')}</p><p class="s13">${[esc(by(f.by)), f.open && st === '還沒開放' ? `${dt(f.open)} 開放` : '', f.close ? `${dt(f.close)} 截止，${left(f.close)}` : '', f.quota ? `名額 ${f.quota}，已有 ${f.n} 人` : '', f.aud ? `對象：${audText(f.aud)}` : ''].filter(Boolean).join('　')}</p></div></div>`;
  const box = x => `<div class="fw">${bk}${head}${x}</div>`;
  const vr = fs.view ? r : m.length && f.once && !fs.rid ? m[0] : null;
  if (vr) {
    const ed = !guest() && (st === '開放中' || st === '額滿'),
      id = f.idn.filter(k => vr[k]);
    E.innerHTML = box(
      `<section class="blk"><div class="bh"><h2>${fs.done ? '已經送出' : '你填的內容'}</h2><span class="b">${esc(vr.st)}</span></div>${fs.done ? `<p>${esc(f.ok)}</p>` : ''}${f.anon ? '' : flowHTML(f, vr)}${vr.reply ? `<p class="rpl"><b>${esc(by(f.by))}回覆</b><br>${esc(vr.reply)}</p>` : ''}<dl class="kv">${id.map(k => `<dt>${IDL[k].split('（')[0]}</dt><dd>${esc(vr[k])}</dd>`).join('')}${qs(
        f,
      )
        .filter(q => show(vr.a[q.id]) !== '')
        .map(q => `<dt>${q.k === 'agree' ? '同意事項' : esc(q.t)}</dt><dd>${showH(vr.a[q.id])}</dd>`)
        .join(
          '',
        )}</dl><div class="df">${vr.st === '已取消' || guest() ? '' : `${ed ? `<button class="btn" type="button" data-fe="${vr.id}">${ic('edit')}修改</button><button class="btn" type="button" data-fc="${vr.id}">${ic('x')}取消這份</button>` : '<span class="s13">已經截止，要修改請傳訊息給單位。</span>'}`}${f.once ? '' : `<button class="btn" type="button" data-fagain>${ic('plus')}再填一份</button>`}${!guest() ? `<button class="btn" type="button" data-ask="${f.by}" data-tx="想請問「${esc(f.title)}」：">${ic('send')}傳訊息給單位</button>` : ''}</div></section>`,
    );
    return;
  }
  if (st !== '開放中' && !own) {
    E.innerHTML = box(
      `<div class="blk"><h2>${st === '還沒開放' ? `${dt(f.open)} 開放` : st === '額滿' ? '名額已滿' : '已經截止'}</h2><p>${unitOf(f.by)?.ext ? `有問題可以打分機 ${unitOf(f.by).ext}。` : ''}</p><button class="btn" type="button" data-ask="${f.by}">${ic('send')}問${esc(by(f.by))}</button></div>`,
    );
    return;
  }
  if (f.anon && f.once && !own && f.done) {
    E.innerHTML = box('<div class="blk"><h2>你已經填過了</h2><p>這份問卷每人填一次。因為不記名，送出後沒辦法查看或修改。</p></div>');
    return;
  }
  const S2 = secs(f),
    s = S2[fs.s],
    last = !nextSec(f, S2),
    i = fs.i,
    ro = !guest() && !own;
  const idb = fs.s
    ? ''
    : f.anon
      ? `<div class="blk idb">${ic('shield', 28)}<p>這份問卷不記名，單位看不到是誰填的。</p></div>`
      : f.idn.length
        ? `<div class="blk idb2"><div class="bh"><h2>你的資料</h2>${ro ? '<span class="s13">登入後自動帶入</span>' : ''}</div><div class="f3">${f.idn.map(k => (ro && k !== 'tel' ? `<p><span class="s13">${IDL[k]}</span><br><b>${esc(i[k])}</b></p>` : `<label class="fl"><span class="s13">${IDL[k]}</span><input class="tin" data-id1="${k}" value="${esc(i[k])}">${fs.err['i' + k] ? `<span class="cl2 b s13">${fs.err['i' + k]}</span>` : ''}</label>`)).join('')}</div></div>`
        : '';
  E.innerHTML = box(
    `${own ? `<p class="b s13">這是預覽，送出不會留下紀錄。</p>` : ''}${fs.back ? `<p class="s13">已接回上次填到一半的內容。<button type="button" class="tl" data-fclr>清空重填</button></p>` : ''}${idb}<form class="blk fform" id="ffm" novalidate>${S2.length > 1 ? `<div class="pgp"><span class="b">第 ${fs.s + 1} 頁，共 ${S2.length} 頁</span><i><i data-s="width:${((fs.s + 1) / S2.length) * 100}%"></i></i></div>` : ''}${s.t ? `<div><h2>${esc(s.t)}</h2>${s.help ? `<p class="s13">${esc(s.help)}</p>` : ''}</div>` : ''}${s.q.map(q => qField(f, q)).join('') || '<p>這一頁沒有題目。</p>'}${last && f.notice ? `<p class="s13 ntc">${ic('shield')}<span>${esc(f.notice)}</span></p>` : ''}<div class="df">${fs.path.length ? `<button class="btn" type="button" data-fprev>${ic('back')}上一頁</button>` : ''}<button class="btn dk grow" type="submit">${last ? (fs.rid ? '儲存修改' : f.quota && f.n >= f.quota ? '送出候補' : '送出') : '下一頁'}</button></div></form>`,
  );
}
// 有設定跳題時，依選到的答案決定下一段
function nextSec(f, S2) {
  const s = S2[fs.s];
  for (const q of s.q) {
    const g = q.go?.[fs.a[q.id]];
    if (g === 'end') return null;
    if (g) {
      const i = S2.findIndex(x => x.id === g);
      if (i > fs.s) return i;
    }
  }
  if (s.nx === 'end') return null;
  if (s.nx) {
    const i = S2.findIndex(x => x.id === s.nx);
    if (i > fs.s) return i;
  }
  return fs.s + 1 < S2.length ? fs.s + 1 : null;
}
const saveFill = () => {
  const f = FM(fs.id);
  if (fs.rid || f.mine) return;
  setDraft(fs.id, { a: fs.a, i: guest() ? {} : { tel: fs.i.tel } });
};
$('#fill').addEventListener('input', async e => {
  const t = e.target,
    d = t.dataset;
  if (!fs) return;
  if (d.q1) {
    fs.a[d.q1] = t.value;
    if (t.type === 'radio') {
      const f = FM(fs.id),
        q = f.q.find(x => x.id === d.q1);
      if (q.go) {
        const l = !nextSec(f, secs(f)),
          b = $('#ffm button[type=submit]');
        b.textContent = l ? '送出' : '下一頁';
      }
    }
  }
  if (d.qm) fs.a[d.qm] = [...$$(`#fill [data-qm="${d.qm}"]:checked`)].map(x => x.value);
  if (d.qa) fs.a[d.qa] = t.checked ? '同意' : '';
  if (d.id1) fs.i[d.id1] = t.value;
  if (d.qp) {
    const l = [...$$(`#fill [data-qp="${d.qp}"]`)].map(x => x.value.trim());
    if (t === $(`#fill [data-qp="${d.qp}"]`)) {
      const n = $$(`#fill [data-qp="${d.qp}"]`)[1];
      n.innerHTML = '<option value="">建築</option>' + (PLACES[t.value] || []).map(x => `<option>${x}</option>`).join('');
      l[1] = '';
    }
    fs.a[d.qp] = l.filter(Boolean).join(' ');
  }
  if (d.qc) {
    const w = nf(t.value).split(/\s+/).filter(Boolean),
      L = w.length ? CAT.filter(c => w.every(x => c.text.includes(x))).slice(0, 6) : [];
    fs.a[d.qc] = '';
    t.closest('.cpk').querySelector('.cpl').innerHTML =
      L.map(
        c =>
          `<button type="button" class="alt" data-cp="${esc(`${c.name} ${c.cls}（${c.id}）`)}"><b>${esc(c.name)}　${esc(c.cls)}</b><span class="s13">${esc(c.time)}　${esc(short(c.teacher))}</span></button>`,
      ).join('') || (w.length ? '<p class="s13">找不到這門課。</p>' : '');
  }
  if (d.qf && t.files[0]) {
    const file = t.files[0],
      me = fs;
    fs.up = d.qf;
    fillPage();
    try {
      me.a[d.qf] = await api.upload(file, fs.id);
    } catch (err) {
      store().err(err);
    }
    me.up = '';
    if (fs !== me) return;
    saveFill();
    return fillPage();
  }
  saveFill();
});
const vErr = (q, v) =>
  q.req && (v === undefined || v === '' || (Array.isArray(v) && !v.length))
    ? q.k === 'agree'
      ? '要同意才能送出'
      : q.k === 'course'
        ? '請從搜尋結果選一門課'
        : ['radio', 'check', 'select', 'slot', 'scale'].includes(q.k)
          ? '請選一個'
          : '請填寫'
    : q.k === 'place' && q.req && v.split(' ').length < 3
      ? '校區、建築和位置都要填'
      : '';
$('#fill').addEventListener('submit', async e => {
  e.preventDefault();
  if (fs.busy) return;
  const f = FM(fs.id),
    S2 = secs(f),
    s = S2[fs.s];
  fs.err = {};
  if (!fs.s && !f.anon)
    f.idn.forEach(k => {
      if (['name', 'tel'].includes(k) && !String(fs.i[k] || '').trim()) fs.err['i' + k] = '請填寫';
    });
  s.q.forEach(q => {
    const x = vErr(q, fs.a[q.id]);
    if (x) fs.err[q.id] = x;
  });
  if (Object.keys(fs.err).length) {
    fillPage();
    const k = Object.keys(fs.err)[0],
      el = $(`#fill [data-qw="${k}"] :is(input,select,textarea)`) || $(`#fill [data-id1="${k.slice(1)}"]`);
    el?.focus();
    return toast(`還有 ${Object.keys(fs.err).length} 題要填`);
  }
  const n = nextSec(f, S2);
  if (n) {
    fs.path.push(fs.s);
    fs.s = n;
    fillPage();
    scrollTo(0, 0);
    return;
  }
  if (f.mine) return toast('預覽完成，沒有留下紀錄');
  if (fs.up) return toast('檔案還在上傳，請等一下');
  // 跳過的段落不留答案
  const keepQ = new Set([...fs.path, fs.s].flatMap(i => S2[i].q.map(q => q.id))),
    a = Object.fromEntries(Object.entries(fs.a).filter(([k]) => keepQ.has(k)));
  const sq = f.q.find(q => q.k === 'slot' && a[q.id]),
    body = { a, who: fs.i, ev: sq ? slotAt(sq, a[sq.id]) : '' },
    me = fs;
  let r;
  me.busy = 1;
  try {
    r = (fs.rid ? await api.editResponse(f.id, fs.rid, body) : await api.respond(f.id, body)).r;
  } catch (err) {
    me.busy = 0;
    if (err.status === 409) {
      await loadFill(f.id);
      if (sq) fs.err[sq.id] = err.message;
      fillPage();
    }
    return store().err(err);
  }
  me.busy = 0;
  setDraft(f.id, null);
  if (guest()) {
    FM(f.id).my = r ? [r] : [];
  } else await loadFill(f.id);
  if (f.anon) {
    fs = { ...fs, rid: '', view: false, a: {}, s: 0, path: [] };
    $('#fill').innerHTML =
      `<div class="fw"><div class="blk nada"><svg class="art lg2" aria-hidden="true"><use href="#a-${artOf(f)}"/></svg><h1>已經送出</h1><p>${esc(f.ok)}</p><a class="btn" href="#forms">看其他表單</a></div></div>`;
  } else {
    fs = { ...fs, rid: r.id, view: true, done: 1, s: 0, path: [] };
    fillPage();
  }
  scrollTo(0, 0);
  toast(sq && !guest() && body.ev ? '已送出，時間也放進行程了' : '已送出');
});
$('#fill').addEventListener('click', async e => {
  const T = s => e.target.closest(s);
  let b;
  if (T('[data-fbk]')) {
    const f = FM(fs?.id);
    location.hash = f?.mine ? formHref(f.id, 'edit').slice(1) : 'forms';
    return;
  }
  if ((b = T('[data-cp]'))) {
    const i = b.closest('.cpk').querySelector('input');
    i.value = b.dataset.cp;
    fs.a[i.dataset.qc] = b.dataset.cp;
    b.parentNode.innerHTML = '';
    saveFill();
    return;
  }
  if ((b = T('[data-fx]'))) {
    delete fs.a[b.dataset.fx];
    saveFill();
    return fillPage();
  }
  if (T('[data-fclr]')) {
    setDraft(fs.id, null);
    startFill(fs.id);
    return fillPage();
  }
  if (T('[data-fprev]')) {
    fs.s = fs.path.pop();
    fs.err = {};
    return fillPage();
  }
  if ((b = T('[data-fe]'))) {
    startFill(fs.id, b.dataset.fe);
    fs.view = false;
    fs.rid = b.dataset.fe;
    return fillPage();
  }
  if (T('[data-fagain]')) {
    startFill(fs.id);
    fillPage();
    return scrollTo(0, 0);
  }
  if ((b = T('[data-fc]'))) {
    const id = fs.id,
      rid = b.dataset.fc,
      go = async body => {
        try {
          await api.editResponse(id, rid, body);
          await loadFill(id);
          fs = { ...fs, rid, view: true, done: 0 };
          fillPage();
        } catch (err) {
          store().err(err);
        }
      },
      q = FM(id).q.find(x => x.k === 'slot'),
      v = q && FM(id).my.find(x => x.id === rid)?.a[q.id];
    await go({ cancel: true });
    toast('已取消，名額會讓給其他人', () => go({ restore: true, ev: v ? slotAt(q, v) : '' }));
  }
});
/* 編輯：題目、回覆、設定 */
let fe = null;
const mT = [
  ['q', 'edit', '題目'],
  ['res', 'table', '回覆'],
  ['set', 'gear', '設定'],
];
function startEdit(id, t = 'q') {
  const same = fe?.id === id;
  fe = { ...(same ? fe : { qv: 'card', rv: FM(id)?.anon ? 'sum' : 'grid', flt: '', fst: '', sort: null, sel: new Set(), one: 0 }), id, t };
}
let undoS = [];
const snap = f => {
  undoS.push([f.id, copyOf({ q: f.q, res: f.res, cols: f.cols })]);
  if (undoS.length > 40) undoS.shift();
};
const unDo = () => {
  const i = undoS.findLastIndex(x => x[0] === fe?.id);
  if (i < 0) return toast('沒有可以復原的步驟');
  Object.assign(FM(fe.id), undoS.splice(i, 1)[0][1]);
  keep();
  editPage();
};
function editPage() {
  const f = fe && FM(fe.id),
    E = $('#fed');
  if (!f || !(f.mine || f.canRes)) {
    E.innerHTML = '<div class="blk nada"><h1>找不到這份表單</h1><a class="btn" href="#forms">看所有表單</a></div>';
    return;
  }
  if (!f.mine) fe.t = 'res';
  const st = fSt(f);
  E.innerHTML = `<div class="feh"><a class="btn bk2" href="#forms">${ic('back')}返回表單</a>${f.mine ? `<label class="fti"><span class="vh">表單名稱</span><input id="fti" value="${esc(f.title)}" maxlength="80">${ic('edit')}</label>` : `<h1 class="fti">${esc(f.title)}</h1>`}<span class="b s13">${st}</span><div class="df">${f.mine ? `<a class="btn" href="${formHref(f.id)}">${ic('eye')}預覽</a>${st === '開放中' || st === '還沒開放' || st === '額滿' ? `${can('post') ? `<button class="btn" type="button" data-fp="feed">${ic('feed')}附到公告</button>` : `<button class="btn" type="button" data-sact="link">${ic('copy')}複製連結</button>`}<button class="btn" type="button" data-fp="stop">停止收件</button>` : `<button class="btn dk" type="button" data-fp="go">${f.status === 'draft' ? '發布' : '重新開放'}</button>`}` : ''}</div></div>
  <nav class="seg" aria-label="表單編輯">${mT
    .filter(x => f.mine || x[0] === 'res')
    .map(
      ([k, i, t]) =>
        `<a href="${formHref(f.id, { q: 'edit', res: 'responses', set: 'set' }[k])}" ${fe.t === k ? 'aria-current="page"' : ''}>${ic(i)}${t}${k === 'res' ? ` ${f.res.length}` : ''}</a>`,
    )
    .join('')}</nav><div id="feb"></div>`;
  ({ q: edQ, res: edR, set: edS })[fe.t](f);
}
const optT = q => (q.opts || []).join('\n');
function edQ(f) {
  const ss = f.q.filter(x => x.k === 'sec');
  const vs = `<div class="fbar"><div class="seg" role="group" aria-label="編輯方式"><button type="button" data-qv="card" aria-pressed="${fe.qv === 'card'}">${ic('list')}卡片</button><button type="button" data-qv="grid" aria-pressed="${fe.qv === 'grid'}">${ic('table')}試算表</button></div><button type="button" class="btn" data-undo>${ic('undo')}復原</button></div>`;
  if (fe.qv === 'grid') {
    $('#feb').innerHTML =
      vs +
      '<div class="gwr" id="gw"></div><p class="s13">一列一題。選項用頓號分開，場次的名額寫成「12:00|12」。可以直接從 Excel 或 Google 試算表複製貼上。</p>';
    qGrid(f);
    return;
  }
  const card = (q, i) => {
    if (q.k === 'sec') return pcard(q, i);
    const o = ['radio', 'check', 'select', 'slot'].includes(q.k);
    return `<article class="qc ${q.k === 'sec' ? 'qs' : ''}" data-qi="${i}"><span class="qg" draggable="true" title="拖曳調整順序" aria-hidden="true">${ic('grip')}</span><div class="qb2"><div class="qh"><input class="tin qtt" data-k="t" value="${esc(q.t)}" placeholder="${q.k === 'sec' ? '段落名稱' : '題目'}" aria-label="第 ${i + 1} 題的題目"><span class="sel">${ic(KD(q.k)[2]).replace('<svg', '<svg class="ki"')}<select data-k="k" aria-label="題型">${QK.map(x => `<option value="${x[0]}" ${x[0] === q.k ? 'selected' : ''}>${x[1]}</option>`).join('')}</select>${ic('down', 16)}</span></div>
   <input class="tin" data-k="help" value="${esc(q.help || '')}" placeholder="補充說明（可不填）" aria-label="補充說明">
   ${
     o
       ? `<div class="qo">${q.opts
           .map((x, j) => {
             const [a, m = ''] = q.k === 'slot' ? x.split('|') : [x];
             return `<div class="qor"><i class="${q.k === 'check' ? 'sqr' : 'rnd'}" aria-hidden="true"></i><input class="tin" data-o="${j}" value="${esc(a)}" aria-label="選項 ${j + 1}">${q.k === 'slot' ? `<input class="tin qm" data-m="${j}" type="number" min="1" value="${m}" placeholder="名額" aria-label="名額">` : ''}${ss.length && ['radio', 'select'].includes(q.k) ? `<span class="sel"><select data-g="${j}" aria-label="選了之後跳到"><option value="">接著下一頁</option>${ss.map(z => `<option value="${z.id}" ${q.go?.[x] === z.id ? 'selected' : ''}>跳到第 ${pgNo(f, f.q.indexOf(z))} 頁${z.t ? `「${esc(z.t)}」` : ''}</option>`).join('')}<option value="end" ${q.go?.[x] === 'end' ? 'selected' : ''}>直接送出</option></select>${ic('down', 16)}</span>` : ''}<button type="button" class="ib" data-ox="${j}" aria-label="刪除選項 ${j + 1}" ${q.opts.length < 2 ? 'disabled' : ''}>${ic('x')}</button></div>`;
           })
           .join('')}<button type="button" class="btn sm" data-oa>${ic('plus', 16)}加選項</button></div>`
       : ''
   }
   ${q.k === 'scale' ? `<div class="f2"><input class="tin" data-k="lo" value="${esc(q.lo || '')}" placeholder="1 分代表" aria-label="1 分代表"><input class="tin" data-k="hi" value="${esc(q.hi || '')}" placeholder="5 分代表" aria-label="5 分代表"></div>` : ''}
   <div class="qf2">${q.k === 'sec' ? '' : `<label class="chk"><input type="checkbox" data-k="req" ${q.req ? 'checked' : ''}>必填</label>`}<span class="grow"></span><button type="button" class="ib" data-qa1="up" aria-label="上移" ${i ? '' : 'disabled'}>${ic('up')}</button><button type="button" class="ib" data-qa1="dn" aria-label="下移" ${i < f.q.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button type="button" class="ib" data-qa1="cp" aria-label="複製這題">${ic('copy')}</button><button type="button" class="ib" data-qa1="rm" aria-label="刪除這題">${ic('trash')}</button></div></div></article>`;
  };
  const pcard = (q, i) => {
    const lat = ss.filter(z => f.q.indexOf(z) > i);
    return `<article class="qc qs" data-qi="${i}"><span class="qg" draggable="true" aria-hidden="true">${ic('grip')}</span><div class="qb2"><div class="qph"><b>第 ${pgNo(f, i)} 頁</b><input class="tin qtt" data-k="t" value="${esc(q.t)}" placeholder="這一頁的標題" aria-label="第 ${pgNo(f, i)} 頁的標題"></div><input class="tin" data-k="help" value="${esc(q.help || '')}" placeholder="補充說明（可不填）" aria-label="補充說明"><div class="qf2"><label class="pnx"><span class="s13">填完這頁後</span><span class="sel"><select data-nx><option value="">到下一頁</option>${lat.map(z => `<option value="${z.id}" ${q.nx === z.id ? 'selected' : ''}>到第 ${pgNo(f, f.q.indexOf(z))} 頁${z.t ? `「${esc(z.t)}」` : ''}</option>`).join('')}<option value="end" ${q.nx === 'end' ? 'selected' : ''}>直接送出</option></select>${ic('down', 16)}</span></label><span class="grow"></span><button type="button" class="ib" data-qa1="up" aria-label="上移" ${i ? '' : 'disabled'}>${ic('up')}</button><button type="button" class="ib" data-qa1="dn" aria-label="下移" ${i < f.q.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button type="button" class="ib" data-qa1="rm" aria-label="拿掉這個分頁，題目會併到上一頁">${ic('trash')}</button></div></div></article>`;
  };
  $('#feb').innerHTML =
    vs +
    `<div class="qwr"><div class="qls">${ss.length && f.q[0]?.k !== 'sec' ? '<h3 class="p1">第 1 頁</h3>' : ''}${f.q.map(card).join('') || '<p>還沒有題目，從旁邊選一種題型加進來。</p>'}<button type="button" class="btn" data-qn="sec">${ic('page')}加一頁</button></div><aside class="blk qad"><h2>加題目</h2><div>${QK.filter(
      x => x[0] !== 'sec',
    )
      .map(x => `<button type="button" data-qn="${x[0]}">${ic(x[2], 24)}<span>${x[1]}</span></button>`)
      .join('')}</div></aside></div>`;
}
$('#fed').addEventListener('input', e => {
  const f = FM(fe.id),
    t = e.target,
    d = t.dataset,
    c = t.closest('[data-qi]');
  if (t.id === 'fti') {
    f.title = t.value.trim() || '未命名的表單';
    return keep();
  }
  if (c && !t.closest('#gw')) {
    const q = f.q[+c.dataset.qi];
    if (d.k === 't' || d.k === 'help' || d.k === 'lo' || d.k === 'hi') q[d.k] = t.value;
    if (d.k === 'req') q.req = t.checked ? 1 : 0;
    if (d.o) {
      const j = +d.o,
        old = q.opts[j],
        m = old.split('|')[1];
      q.opts[j] = q.k === 'slot' ? t.value + (m ? '|' + m : '') : t.value;
      if (q.go?.[old]) {
        q.go[t.value] = q.go[old];
        delete q.go[old];
      }
    }
    if (d.m) q.opts[+d.m] = q.opts[+d.m].split('|')[0] + (t.value ? '|' + t.value : '');
    return keep();
  }
  if (t.id === 'gq') {
    fe.flt = t.value;
    fe.sel.clear();
    drawGrid();
  }
  if (d.set) setF(f, d.set, t);
});
$('#fed').addEventListener('change', e => {
  const f = FM(fe.id),
    t = e.target,
    d = t.dataset,
    c = t.closest('[data-qi]');
  if (c && d.k === 'k') {
    snap(f);
    const q = f.q[+c.dataset.qi],
      w = t.value;
    q.k = w;
    if (['radio', 'check', 'select', 'slot'].includes(w)) {
      q.opts = (q.opts || ['選項 1']).map(x => (w === 'slot' ? x : x.split('|')[0]));
    }
    keep();
    editPage();
    $(`#feb [data-qi="${c.dataset.qi}"] [data-k=k]`).focus();
  }
  if (c && 'nx' in d) {
    snap(f);
    f.q[+c.dataset.qi].nx = t.value;
    return keep();
  }
  if (c && d.o) return reOpt(f, f.q[+c.dataset.qi], +d.o, t);
  if (c && d.g) {
    const q = f.q[+c.dataset.qi],
      o = q.opts[+d.g];
    q.go ||= {};
    t.value ? (q.go[o] = t.value) : delete q.go[o];
    keep();
  }
  if (t.id === 'gst') {
    fe.fst = t.value;
    fe.sel.clear();
    drawGrid();
  }
  if (t.id === 'ost') {
    const r = f.res[fe.one];
    snap(f);
    r.st = t.value;
    keep();
  }
});
$('#fed').addEventListener('keydown', e => {
  const o = e.target.closest('[data-o]');
  if (o && e.key === 'Enter') {
    e.preventDefault();
    addOpt(o.closest('[data-qi]'), +o.dataset.o + 1);
  }
});
$('#fed').addEventListener('paste', e => {
  const o = e.target.closest('[data-o]');
  if (!o) return;
  const t = e.clipboardData
    .getData('text')
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean);
  if (t.length < 2) return;
  e.preventDefault();
  const f = FM(fe.id),
    q = f.q[+o.closest('[data-qi]').dataset.qi];
  snap(f);
  q.opts.splice(+o.dataset.o, o.value ? 0 : 1, ...t);
  keep();
  editPage();
});
// 選項或場次改名時，已經收到的回覆、行程一起改，並通知填過的人
$('#fed').addEventListener('focusin', e => {
  const t = e.target;
  if (t.dataset?.o) t.dataset.was = t.value;
});
function reName(f, q, a, b) {
  let n = 0;
  f.res.forEach(r => {
    const v = r.a[q.id];
    if (Array.isArray(v) ? !v.includes(a) : v !== a) return;
    n++;
    r.a[q.id] = Array.isArray(v) ? v.map(x => (x === a ? b : x)) : b;
  });
  renames.push({ q: q.id, from: a, to: b, at: q.k === 'slot' ? slotAt(q, b) : '' });
  return n;
}
function reOpt(f, q, j, t) {
  const a = t.dataset.was,
    b = t.value.trim();
  if (a === undefined || a === b) return;
  if (!b || q.opts.some((x, i) => i !== j && x.split('|')[0] === b)) {
    q.opts[j] = a + (q.opts[j].includes('|') ? '|' + q.opts[j].split('|')[1] : '');
    t.value = a;
    keep();
    return toast(b ? `已經有「${b}」了` : '選項不能空白');
  }
  t.dataset.was = b;
  const n = reName(f, q, a, b);
  keep();
  if (n) toast(`${n} 筆回覆一起改成「${b}」${q.k === 'slot' ? '，已通知他們' : ''}`);
}
// 場次只寫月和日，年份取離今天最近的那一個
const nearYear = (m, d) => {
  const y = +today().slice(0, 4);
  return [y - 1, y, y + 1]
    .map(n => `${n}-${pad(m)}-${pad(d)}`)
    .sort((a, b) => Math.abs(new Date(a) - Date.now()) - Math.abs(new Date(b) - Date.now()))[0];
};
const slotAt = (q, v) => {
  const m = v.match(/(\d{1,2})\/(\d{1,2})/),
    h = v.match(/\d{1,2}:\d{2}/)?.[0] || '00:00',
    D = q.date || (m ? nearYear(m[1], m[2]) : '');
  return D ? `${D}T${h.padStart(5, '0')}` : '';
};
function addOpt(c, j) {
  const f = FM(fe.id),
    i = +c.dataset.qi,
    q = f.q[i];
  snap(f);
  q.opts.splice(j, 0, q.k === 'slot' ? '新場次|10' : `選項 ${q.opts.length + 1}`);
  keep();
  editPage();
  const x = $(`#feb [data-qi="${i}"] [data-o="${j}"]`);
  x.focus();
  x.select();
}
function goForm(f) {
  const live = () => {
      f.status = 'open';
      keep();
      editPage();
      toast('已發布，連結可以開始填了', null, ['看填寫頁', formHref(f.id)]);
    },
    old = f.close && f.close < nowS();
  if (old)
    return formDlg(
      '重新開放',
      [['c', `原本的截止時間 ${dt(f.close)} 已經過了，改到什麼時候？不填就一直開放`, '', 'datetime-local']],
      '重新開放',
      v => {
        if (v.c && v.c < nowS()) {
          toast('這個時間也過了');
          return false;
        }
        f.close = v.c;
        return live;
      },
    );
  if (f.res.length) return live();
  const w = [
    f.title === '未命名的表單' && '還沒取名字。',
    !f.close && '沒有截止時間，會一直開放。',
    !f.anon && f.idn.length && !f.notice && '會收個人資料，但還沒寫使用說明。',
  ].filter(Boolean);
  ask(
    '發布這份表單？',
    [
      `${f.title}，${qs(f).length} 題${f.q.some(q => q.k === 'sec') ? `、${secs(f).length} 頁` : ''}。`,
      `給${audText(f.aud)}填寫${f.close ? `，${dt(f.close)} 截止` : ''}。`,
      ...w,
    ],
    '發布',
    live,
  );
}
let dq = null;
$('#fed').addEventListener('dragstart', e => {
  const g = e.target.closest?.('.qg');
  if (!g) return;
  dq = +g.closest('[data-qi]').dataset.qi;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setDragImage(g.closest('.qc'), 20, 20);
});
$('#fed').addEventListener('dragover', e => {
  if (dq === null) return;
  const c = e.target.closest('.qc');
  if (!c) return;
  e.preventDefault();
  $$('.qc.ov').forEach(x => x.classList.remove('ov'));
  c.classList.add('ov');
});
$('#fed').addEventListener('drop', e => {
  const c = e.target.closest('.qc');
  if (dq === null || !c) return;
  e.preventDefault();
  const f = FM(fe.id),
    to = +c.dataset.qi;
  snap(f);
  const [x] = f.q.splice(dq, 1);
  f.q.splice(to, 0, x);
  dq = null;
  keep();
  editPage();
});
$('#fed').addEventListener('dragend', () => {
  dq = null;
  $$('.qc.ov').forEach(x => x.classList.remove('ov'));
});
$('#fed').addEventListener('click', e => {
  const T = s => e.target.closest(s),
    f = fe && FM(fe.id);
  if (!f) return;
  let b;
  if ((b = T('[data-qv]'))) {
    fe.qv = b.dataset.qv;
    return editPage();
  }
  if (T('[data-undo]')) return unDo();
  if ((b = T('[data-qn]'))) {
    snap(f);
    const q = nq0(b.dataset.qn, b.dataset.qn === 'agree' ? '我同意以上事項' : '');
    f.q.push(q);
    keep();
    editPage();
    const c = $$('#feb .qc').pop();
    c?.scrollIntoView({ block: 'center' });
    return c?.querySelector('.qtt').focus({ preventScroll: true });
  }
  const c = T('[data-qi]');
  if (c && !T('#gw')) {
    const i = +c.dataset.qi,
      q = f.q[i];
    if ((b = T('[data-ox]'))) {
      snap(f);
      q.opts.splice(+b.dataset.ox, 1);
      keep();
      return editPage();
    }
    if (T('[data-oa]')) return addOpt(c, q.opts.length);
    if ((b = T('[data-qa1]'))) {
      const a = b.dataset.qa1;
      snap(f);
      if (a === 'rm') {
        f.q.splice(i, 1);
        toast('已刪除這題', unDo);
      }
      if (a === 'cp') f.q.splice(i + 1, 0, { ...copyOf(q), id: nq0('short').id });
      if (a === 'up' || a === 'dn') {
        const j = i + (a === 'up' ? -1 : 1);
        [f.q[i], f.q[j]] = [f.q[j], f.q[i]];
        keep();
        editPage();
        return $(`#feb [data-qi="${j}"] [data-qa1=${a}]`).focus();
      }
      keep();
      return editPage();
    }
  }
  if ((b = T('[data-fp]'))) {
    const a = b.dataset.fp;
    if (a === 'go') {
      if (!qs(f).length) return toast('先加一題');
      if (qs(f).some(q => !q.t.trim())) return toast('有題目還沒寫名稱');
      return goForm(f);
    }
    if (a === 'stop') {
      f.status = 'closed';
      keep();
      editPage();
      return toast('已停止收件', () => {
        f.status = 'open';
        keep();
        editPage();
      });
    }
    if (a === 'feed') {
      flush();
      dispatchEvent(new CustomEvent('now:compose', { detail: { form: { id: f.id, title: f.title, close: f.close, aud: f.aud } } }));
    }
  }
  if ((b = T('[data-rv]'))) {
    fe.rv = b.dataset.rv;
    return editPage();
  }
  if ((b = T('[data-one]'))) {
    fe.one = Math.max(0, Math.min(f.res.length - 1, fe.one + +b.dataset.one));
    return editPage();
  }
  if ((b = T('[data-gx]'))) gAct(b.dataset.gx);
  if ((b = T('[data-sact]'))) sAct(b.dataset.sact, f);
  if ((b = T('[data-reply]'))) replyTo(f, [f.res.find(r => r.id === b.dataset.reply)]);
});
/* 回覆 */
function edR(f) {
  const an = f.anon;
  $('#feb').innerHTML = `<div class="fbar"><div class="seg" role="group" aria-label="檢視方式">${[
    ['grid', 'table', '試算表'],
    ['sum', 'list', '摘要'],
    ['one', 'doc', '逐筆'],
  ]
    .map(([k, i, t]) => `<button type="button" data-rv="${k}" aria-pressed="${fe.rv === k}">${ic(i)}${t}</button>`)
    .join('')}</div><button class="btn dk" type="button" data-gx="csv">${ic('dl')}匯出 CSV</button></div><div id="rvb"></div>`;
  const E = $('#rvb');
  if (fe.rv === 'grid') {
    E.innerHTML = `<div class="gst2"><div class="gtb" id="gtb"><label class="field"><svg width="20" height="20"><use href="#i-search"/></svg><span class="vh">篩選</span><input id="gq" type="search" placeholder="篩選任何欄位" value="${esc(fe.flt)}"></label>${
      an
        ? ''
        : `<span class="sel"><select id="gst" aria-label="狀態"><option value="">全部狀態</option>${stL(f)
            .map(x => `<option ${x === fe.fst ? 'selected' : ''}>${esc(x)}</option>`)
            .join('')}</select>${ic('down', 16)}</span>`
    }<button class="btn" type="button" data-gx="row">${ic('plus')}加一列</button><button class="btn" type="button" data-gx="col">${ic('plus')}加一欄</button><button class="btn" type="button" data-undo>${ic('undo')}復原</button></div><div class="gbk" id="gbk" hidden></div></div><div class="gwr" id="gw"></div><p class="s13" id="gft"></p>`;
    drawGrid();
    return;
  }
  if (!f.res.length) {
    E.innerHTML = '<div class="blk nada"><svg class="art lg2" aria-hidden="true"><use href="#a-chart"/></svg><h2>還沒有回覆</h2></div>';
    return;
  }
  if (fe.rv === 'one') {
    const r = f.res[Math.min(fe.one, f.res.length - 1)];
    E.innerHTML = `<div class="blk"><div class="bh"><button class="ib" type="button" data-one="-1" aria-label="上一筆" ${fe.one ? '' : 'disabled'}>${ic('back')}</button><h2>第 ${r.no} 筆${r.name ? `　${esc(r.name)}` : ''}</h2><span class="s13 num">${fe.one + 1}／${f.res.length}</span><button class="ib" type="button" data-one="1" aria-label="下一筆" ${fe.one < f.res.length - 1 ? '' : 'disabled'}>${ic('chev')}</button></div><dl class="kv">${an ? '' : f.idn.map(k => `<dt>${IDL[k].split('（')[0]}</dt><dd>${esc(r[k])}</dd>`).join('')}<dt>送出時間</dt><dd>${dt(r.at)}</dd>${qs(
      f,
    )
      .map(q => `<dt>${esc(q.t)}</dt><dd>${showH(r.a[q.id]) || '沒有填'}</dd>`)
      .join('')}</dl>${
      an
        ? ''
        : `<div class="df"><span class="sel"><select id="ost" aria-label="狀態">${stL(f)
            .map(x => `<option ${x === r.st ? 'selected' : ''}>${esc(x)}</option>`)
            .join(
              '',
            )}</select>${ic('down', 16)}</span><button class="btn" type="button" data-reply="${r.id}">${ic('send')}回覆本人</button></div>${r.reply ? `<p class="rpl"><b>已回覆</b><br>${esc(r.reply)}</p>` : ''}`
    }</div>`;
    return;
  }
  const LV = alive(f),
    N = LV.length,
    cx = f.res.length - N;
  if (!N) {
    E.innerHTML = '<div class="blk nada"><h2>回覆都取消了</h2></div>';
    return;
  }
  const days = [...LV.reduce((m, r) => m.set(r.at.slice(5, 10), (m.get(r.at.slice(5, 10)) || 0) + 1), new Map())].sort(),
    mx = Math.max(...days.map(x => x[1]));
  const br = (t, n, d) =>
    `<div class="sb"><span>${esc(t)}</span><span class="num">${n}（${Math.round((n / d) * 100)}%）</span><i data-s="width:${(n / d) * 100}%"></i></div>`;
  E.innerHTML = `<div class="sums"><section class="blk"><h2>${N} 筆回覆</h2>${cx ? `<p class="s13">另有 ${cx} 筆已取消，沒有算進來。</p>` : ''}<div class="dys">${days.map(([d, n]) => `<div><b class="num">${n}</b><i data-s="height:${Math.max(6, (n / mx) * 90)}px"></i><span class="s13 num">${d.replace('-', '/')}</span></div>`).join('')}</div>${
    an
      ? ''
      : f.flow
          .map(s => [s, LV.filter(r => r.st === s).length])
          .filter(x => x[1])
          .map(([s, n]) => br(s, n, N))
          .join('')
  }</section>${qs(f)
    .filter(q => q.k !== 'agree')
    .map(q => {
      const v = LV.map(r => r.a[q.id]).filter(x => x !== undefined && show(x) !== '');
      let h;
      if (['radio', 'select', 'check', 'slot'].includes(q.k)) {
        const m = new Map(q.opts.map(o => [o.split('|')[0], 0]));
        v.flat().forEach(x => m.set(x, (m.get(x) || 0) + 1));
        h = [...m].map(([o, n]) => br(o, n, v.length || 1)).join('');
      } else if (q.k === 'scale') {
        const a = v.map(Number);
        h =
          `<p class="big num">${(a.reduce((x, y) => x + y, 0) / (a.length || 1)).toFixed(1)}<span class="s13">　平均，滿分 5</span></p>` +
          [5, 4, 3, 2, 1]
            .map(o =>
              br(
                `${o} 分${o === 5 && q.hi ? `　${q.hi}` : o === 1 && q.lo ? `　${q.lo}` : ''}`,
                a.filter(x => x === o).length,
                a.length || 1,
              ),
            )
            .join('');
      } else if (q.k === 'file') h = `<p>${v.length} 個檔案</p>`;
      else {
        const m = new Map();
        v.forEach(x => m.set(x, (m.get(x) || 0) + 1));
        h =
          `<ul class="txs">${[...m]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([x, n]) => `<li>${esc(x)}${n > 1 ? `<span class="s13">　${n} 人</span>` : ''}</li>`)
            .join('')}</ul>` || '<p>沒有人填。</p>';
      }
      return `<section class="blk"><h2>${esc(q.t)}</h2><p class="s13">${v.length} 人回答</p>${h}</section>`;
    })
    .join('')}</div>`;
}
const stL = f => [...new Set([...f.flow, ...f.res.map(r => r.st), '已取消'])];
/* 試算表：點一下選格子，直接打字或按 Enter 修改，可以貼上多格 */
let G = null;
function gridHTML(g) {
  return `<table class="gd" role="grid"><thead><tr><th class="g0">${g.check ? `<input type="checkbox" data-all aria-label="全選">` : ''}</th>${g.cols.map((c, i) => `<th data-s="min-width:${c.w || 140}px" ${g.sort?.[0] === c.k ? `aria-sort="${g.sort[1] > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-so1="${i}">${esc(c.t)}${g.sort?.[0] === c.k ? ic(g.sort[1] > 0 ? 'up' : 'down', 16) : ''}</button>${c.own ? `<button type="button" class="gcx" data-cx="${c.k}" aria-label="刪除欄位${esc(c.t)}">${ic('x', 16)}</button>` : ''}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r, y) => `<tr class="${g.sel?.has(r.id) ? 'on' : ''}"><td class="g0">${g.check ? `<label><input type="checkbox" data-rs="${r.id}" ${g.sel.has(r.id) ? 'checked' : ''} aria-label="選第 ${y + 1} 列"><span class="num">${r.no ?? y + 1}</span></label>` : y + 1}</td>${g.cols.map((c, x) => `<td data-y="${y}" data-x="${x}" tabindex="${x || y ? -1 : 0}" ${c.ro ? 'aria-readonly="true"' : ''} class="${c.type === 'sel' ? 'gs' : ''} ${c.big ? 'gbg' : ''}">${cellV(g, r, c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const cellV = (g, r, c) =>
  c.q?.k === 'file' && r.a[c.q.id]?.id
    ? showH(r.a[c.q.id])
    : c.type === 'chk'
      ? g.get(r, c)
        ? ic('check', 16) + '<span class="vh">是</span>'
        : ''
      : esc(c.fmt ? c.fmt(g.get(r, c)) : g.get(r, c));
function mount(g) {
  G = g;
  $('#gw').innerHTML = gridHTML(g);
}
const td = (y, x) => $(`#gw td[data-y="${y}"][data-x="${x}"]`);
function focusC(y, x) {
  const t = td(Math.max(0, Math.min(G.rows.length - 1, y)), Math.max(0, Math.min(G.cols.length - 1, x)));
  if (!t) return;
  $$('#gw td[tabindex="0"]').forEach(z => (z.tabIndex = -1));
  t.tabIndex = 0;
  t.focus({ preventScroll: true });
  t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function commit(y, x, v) {
  const r = G.rows[y],
    c = G.cols[x];
  if (c.ro) return false;
  if (String(G.get(r, c) ?? '') === String(v)) return false;
  snap(FM(fe.id));
  const er = G.set(r, c, v);
  if (er) {
    undoS.pop();
    toast(er);
    return false;
  }
  keep();
  const t = td(y, x);
  if (t) t.innerHTML = cellV(G, r, c);
  G.after?.();
  return true;
}
function editC(t, first) {
  if (t.querySelector('input,select,textarea')) return;
  const y = +t.dataset.y,
    x = +t.dataset.x,
    r = G.rows[y],
    c = G.cols[x];
  if (c.ro) return toast(`「${c.t}」由系統填寫，不能修改`);
  if (c.type === 'chk') {
    commit(y, x, G.get(r, c) ? '' : '1');
    return;
  }
  const v = G.get(r, c) ?? '';
  let el;
  if (c.type === 'sel') {
    el = document.createElement('select');
    el.innerHTML =
      (c.opts.some(o => (o[0] ?? o) === '' || v !== '') ? '' : '<option value=""></option>') +
      c.opts.map(o => (Array.isArray(o) ? `<option value="${esc(o[0])}">${esc(o[1])}</option>` : `<option>${esc(o)}</option>`)).join('');
    el.value = v;
  } else {
    el = document.createElement(c.big ? 'textarea' : 'input');
    if (c.type === 'date') el.type = 'date';
    el.value = first ?? v;
  }
  el.setAttribute('aria-label', c.t);
  t.innerHTML = '';
  t.append(el);
  t.classList.add('ed1');
  el.focus();
  if (el.select && first === undefined) el.select();
  let fin = false;
  const done = (ok, dy = 0, dx = 0) => {
    if (fin) return;
    fin = true;
    const nv = el.value;
    t.classList.remove('ed1');
    t.innerHTML = cellV(G, r, c);
    if (ok) commit(y, x, nv);
    if (dy || dx || !ok) focusC(y + dy, x + dx);
  };
  el.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      done(true, 1);
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      done(true, 0, e.shiftKey ? -1 : 1);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      done(false);
    }
  });
  el.addEventListener('blur', () => done(true));
  if (c.type === 'sel')
    el.addEventListener('change', () => {
      done(true);
      focusC(y, x);
    });
  if (c.type === 'sel')
    try {
      el.showPicker?.();
    } catch {}
}
$('#fed').addEventListener('dblclick', e => {
  const t = e.target.closest('#gw td[data-y]');
  if (t) editC(t);
});
$('#fed').addEventListener('click', e => {
  const t = e.target.closest('#gw td[data-y]');
  if (t && !e.target.closest('input,select,textarea')) {
    const w = document.activeElement === t && t.dataset.act;
    $$('#gw [data-act]').forEach(x => delete x.dataset.act);
    t.dataset.act = 1;
    focusC(+t.dataset.y, +t.dataset.x);
    if (w || (e.pointerType === 'touch' && !G.cols[+t.dataset.x].ro) || G.cols[+t.dataset.x].type) editC(t);
    return;
  }
  const h = e.target.closest('#gw [data-so1]');
  if (h) {
    const c = G.cols[+h.dataset.so1];
    G.onSort?.(c);
    return;
  }
  const x = e.target.closest('#gw [data-cx]');
  if (x) G.onCol?.(x.dataset.cx);
});
$('#fed').addEventListener('change', e => {
  const f = fe && FM(fe.id);
  if (e.target.matches('[data-rs]')) {
    e.target.checked ? fe.sel.add(e.target.dataset.rs) : fe.sel.delete(e.target.dataset.rs);
    e.target.closest('tr').classList.toggle('on', e.target.checked);
    bulk(f);
  }
  if (e.target.matches('[data-all]')) {
    fe.sel = new Set(e.target.checked ? G.rows.map(r => r.id) : []);
    G.sel = fe.sel;
    $$('#gw [data-rs]').forEach(x => {
      x.checked = e.target.checked;
      x.closest('tr').classList.toggle('on', x.checked);
    });
    bulk(f);
  }
});
$('#fed').addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'z' && $('#gw') && !e.target.matches('input,textarea')) {
    e.preventDefault();
    return unDo();
  }
  const t = e.target.closest?.('#gw td[data-y]');
  if (!t || e.target !== t) return;
  const y = +t.dataset.y,
    x = +t.dataset.x,
    m = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (m) {
    e.preventDefault();
    return focusC(y + m[0], x + m[1]);
  }
  if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    return editC(t);
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    return commit(y, x, '');
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
    navigator.clipboard?.writeText(String(G.get(G.rows[y], G.cols[x]) ?? '')).catch(() => {});
    return;
  }
  if ((e.key === 'Process' || e.keyCode === 229) && !G.cols[x].ro && !G.cols[x].type) return editC(t, '');
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !G.cols[x].ro && !G.cols[x].type) {
    e.preventDefault();
    editC(t, e.key);
  }
});
$('#fed').addEventListener('paste', e => {
  const t = e.target.closest?.('#gw td[data-y]');
  if (!t || e.target !== t) return;
  e.preventDefault();
  const L = e.clipboardData
      .getData('text')
      .replace(/\r?\n$/, '')
      .split(/\r?\n/)
      .map(l => l.split('\t')),
    y = +t.dataset.y,
    x = +t.dataset.x;
  let n = 0;
  const f = FM(fe.id);
  snap(f);
  L.forEach((l, i) => {
    if (!G.rows[y + i] && G.add) G.add();
    l.forEach((v, j) => {
      const r = G.rows[y + i],
        c = G.cols[x + j];
      if (r && c && !c.ro && !G.set(r, c, v.trim())) n++;
    });
  });
  keep();
  G.redraw();
  focusC(y, x);
  toast(`已貼上 ${n} 格`, unDo);
});
// 題目也能用試算表改
function qGrid(f) {
  const lab = Object.fromEntries(QK.map(x => [x[0], x[1]]));
  mount({
    cols: [
      { k: 't', t: '題目', w: 260 },
      { k: 'k', t: '題型', w: 150, type: 'sel', opts: QK.map(x => [x[0], x[1]]), fmt: v => lab[v] },
      { k: 'req', t: '必填', w: 80, type: 'chk' },
      { k: 'opts', t: '選項', w: 320 },
      { k: 'help', t: '補充說明', w: 240 },
    ],
    rows: f.q,
    get: (r, c) => (c.k === 'opts' ? (r.opts || []).join('、') : (r[c.k] ?? '')),
    set: (r, c, v) => {
      if (c.k === 'k') {
        const k = lab[v] ? v : QK.find(x => x[1] === v)?.[0];
        if (!k) return `沒有「${v}」這種題型`;
        r.k = k;
        if (['radio', 'check', 'select', 'slot'].includes(k)) r.opts ||= ['選項 1'];
        return;
      }
      if (c.k === 'opts') {
        if (!['radio', 'check', 'select', 'slot'].includes(r.k)) return '這種題型沒有選項';
        const l = v
          .split(/[、,，;；\n]/)
          .map(x => x.trim())
          .filter(Boolean);
        if (!l.length) return '至少要有一個選項';
        const o = r.opts.map(x => x.split('|')[0]);
        if (o.length === l.length) {
          const F = FM(fe.id);
          l.forEach((x, i) => {
            const b = x.split('|')[0];
            if (b !== o[i] && !o.includes(b)) reName(F, r, o[i], b);
          });
        }
        r.opts = l;
        return;
      }
      if (c.k === 'req') r.req = v && !['0', '否', '不', 'N', 'n'].includes(v) ? 1 : 0;
      else r[c.k] = v;
    },
    add: () => f.q.push(nq0('short', '')),
    redraw: () => edQ(f),
  });
  $('#gw').insertAdjacentHTML(
    'afterend',
    `<div class="df"><button type="button" class="btn" data-gx="qrow">${ic('plus')}加一題</button></div>`,
  );
}
const gCols = f => [
  ...(f.anon ? [] : [{ k: 'st', t: '狀態', w: 132, type: 'sel', opts: stL(f) }]),
  ...(f.anon ? [] : f.idn.map(k => ({ k, t: IDL[k].split('（')[0], w: k === 'dept' ? 170 : k === 'tel' ? 190 : 120 }))),
  ...qs(f).map(q => ({
    k: 'q:' + q.id,
    t: q.t,
    q,
    ...(['agree', 'file'].includes(q.k) ? { ro: 1 } : {}),
    w: ['para', 'place', 'course'].includes(q.k) ? 260 : q.k === 'check' ? 200 : 150,
    big: q.k === 'para',
    ...(['radio', 'select'].includes(q.k)
      ? { type: 'sel', opts: ['', ...q.opts] }
      : q.k === 'slot'
        ? { type: 'sel', opts: ['', ...q.opts.map(o => o.split('|')[0])] }
        : q.k === 'date'
          ? { type: 'date' }
          : q.k === 'scale'
            ? { type: 'sel', opts: ['', '1', '2', '3', '4', '5'] }
            : {}),
  })),
  ...(f.anon ? [] : [{ k: 'own', t: '承辦人', w: 120 }]),
  { k: 'note', t: '內部備註', w: 200, big: 1 },
  ...f.cols.map(c => ({ k: 'x:' + c.id, t: c.t, w: 140, own: 1 })),
  { k: 'at', t: '送出時間', w: 140, ro: 1, fmt: v => (v ? `${v.slice(5, 10).replace('-', '/')} ${v.slice(11, 16)}` : '') },
];
const gGet = (r, c) => (c.q ? show(r.a[c.q.id]) : c.k.startsWith('x:') ? (r.x?.[c.k.slice(2)] ?? '') : (r[c.k] ?? ''));
const gSet = f => (r, c, v) => {
  if (c.ro) return '不能修改';
  if (c.type === 'date' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '日期請寫成 2027-01-05';
  if (c.q) {
    if (v && c.q.opts && c.q.k !== 'check' && !c.q.opts.some(o => o.split('|')[0] === v)) return `「${v}」不在選項裡`;
    r.a[c.q.id] =
      c.q.k === 'check'
        ? v
            .split(/[、,，]/)
            .map(x => x.trim())
            .filter(Boolean)
        : v;
  } else if (c.k.startsWith('x:')) (r.x ||= {})[c.k.slice(2)] = v;
  else r[c.k] = v;
};
function gRows(f) {
  const w = nf(fe.flt).split(/\s+/).filter(Boolean),
    C = gCols(f);
  let l = f.res.filter(
    r => (!fe.fst || r.st === fe.fst) && (!w.length || (t => w.every(x => t.includes(x)))(nf(C.map(c => gGet(r, c)).join(' ')))),
  );
  if (fe.sort) {
    const c = C.find(x => x.k === fe.sort[0]);
    if (c) l = [...l].sort((a, b) => String(gGet(a, c)).localeCompare(String(gGet(b, c)), 'zh-Hant', { numeric: true }) * fe.sort[1]);
  }
  return l;
}
function drawGrid() {
  const f = FM(fe.id),
    rows = gRows(f);
  mount({
    check: 1,
    sel: fe.sel,
    sort: fe.sort,
    cols: gCols(f),
    rows,
    get: gGet,
    set: gSet(f),
    redraw: drawGrid,
    add: () => {
      const r = newRow(f);
      G.rows.push(r);
    },
    after: () => ft(),
    onSort: c => {
      fe.sort = fe.sort?.[0] === c.k ? (fe.sort[1] > 0 ? [c.k, -1] : null) : [c.k, 1];
      drawGrid();
    },
    onCol: k => {
      const id = k.slice(2),
        c = f.cols.find(x => x.id === id);
      snap(f);
      f.cols = f.cols.filter(x => x !== c);
      keep();
      drawGrid();
      toast(`已刪除欄位「${c.t}」`, unDo);
    },
  });
  const ft = () =>
    ($('#gft').textContent =
      `${rows.length === f.res.length ? `共 ${rows.length} 筆` : `篩選出 ${rows.length} 筆，共 ${f.res.length} 筆`}。點一下選格子，再點一次、按 Enter 或直接打字就能改；方向鍵移動，也可以貼上試算表的內容。`);
  ft();
  bulk(f);
}
const newRow = f => {
  const r = {
    id: uid('m'),
    no: Math.max(0, ...f.res.map(x => x.no)) + 1,
    at: nowS(),
    who: '',
    name: '',
    sid: '',
    dept: '',
    tel: '',
    a: {},
    st: f.flow[0],
    own: '',
    note: '單位代填',
    reply: '',
    x: {},
  };
  f.res.push(r);
  return r;
};
function bulk(f) {
  const b = $('#gbk');
  if (!b) return;
  const n = fe.sel.size;
  b.hidden = !n;
  $('#gtb').classList.toggle('inv', !!n);
  $('#gtb').inert = !!n;
  if (n)
    b.innerHTML = `<b>已選 ${n} 筆</b>${f.anon ? '' : `<button type="button" class="btn sm" data-gx="st">改狀態</button><button type="button" class="btn sm" data-gx="own">指派承辦人</button><button type="button" class="btn sm" data-gx="msg">${ic('send', 16)}通知</button>`}<button type="button" class="btn sm" data-gx="csvs">${ic('dl', 16)}匯出選取</button><button type="button" class="btn sm" data-gx="del">${ic('trash', 16)}刪除</button><button type="button" class="btn sm" data-gx="none">取消選取</button>`;
}
const pickd = f => f.res.filter(r => fe.sel.has(r.id));
function replyTo(f, l) {
  formDlg(
    `通知 ${l.length} 位`,
    [['m', '內容', `「${f.title}」目前的狀態是「${l[0].st}」。`, 'area']],
    '送出',
    async v => {
      const m = v.m.trim();
      if (!m) {
        toast('請寫內容');
        return false;
      }
      await flush();
      const r = await api.putResponses(f.id, { tell: { ids: l.map(x => x.id), text: m } });
      l.forEach(x => {
        x.reply = m;
        base?.rows.set(x.id, rowKey(x));
      });
      editPage();
      const no = l.filter(x => !x.who).length;
      toast(`已傳給 ${r.sent} 位${no ? `；${no} 位沒有帳號，請用留下的方式聯絡` : ''}`);
    },
    '有帳號的人會在訊息收到，填答頁也看得到這段回覆。沒有帳號的人要用留下的聯絡方式另外通知。',
  );
}
function gAct(a) {
  const f = FM(fe.id),
    l = pickd(f);
  if (a === 'row') {
    snap(f);
    const r = newRow(f);
    fe.flt = '';
    fe.fst = '';
    fe.sort = null;
    keep();
    editPage();
    focusC(f.res.length - 1, f.anon ? 0 : 1);
    return;
  }
  if (a === 'qrow') {
    snap(f);
    f.q.push(nq0('short', ''));
    keep();
    edQ(f);
    return focusC(f.q.length - 1, 0);
  }
  if (a === 'col')
    return formDlg(
      '加一欄',
      [['t', '欄位名稱', '']],
      '加入',
      v => {
        if (!v.t.trim()) {
          toast('請寫名稱');
          return false;
        }
        snap(f);
        f.cols.push({ id: 'c' + Date.now().toString(36), t: v.t.trim() });
        keep();
        drawGrid();
        toast('已加入，只有你們看得到');
      },
      '例如：繳費、點名、預計完成。填表的人看不到。',
    );
  if (a === 'csv' || a === 'csvs') {
    const C = gCols(f),
      R = a === 'csvs' ? l : gRows(f);
    return saveCSV(
      `${f.title}-${today()}.csv`,
      [['編號', ...C.map(c => c.t)], ...R.map(r => [r.no, ...C.map(c => (c.k === 'at' ? r.at.replace('T', ' ') : gGet(r, c)))])],
      R.length,
    );
  }
  if (a === 'st')
    return formDlg(
      `改 ${l.length} 筆的狀態`,
      [['s', '狀態', f.flow[1] || f.flow[0], 'sel', stL(f).map(x => [x, x])]],
      '套用',
      v => {
        snap(f);
        l.forEach(r => (r.st = v.s));
        fe.sel.clear();
        keep();
        drawGrid();
        toast(`已改成「${v.s}」`, unDo);
      },
      '填表的人會在自己的填答頁看到。要另外提醒可以按「通知」。',
    );
  if (a === 'own')
    return formDlg(`指派 ${l.length} 筆`, [['s', '承辦人或組別', l[0].own]], '套用', v => {
      snap(f);
      l.forEach(r => (r.own = v.s.trim()));
      fe.sel.clear();
      keep();
      drawGrid();
      toast('已指派', unDo);
    });
  if (a === 'msg') return replyTo(f, l);
  if (a === 'none') {
    fe.sel.clear();
    return drawGrid();
  }
  if (a === 'del') {
    snap(f);
    f.res = f.res.filter(r => !fe.sel.has(r.id));
    fe.sel.clear();
    keep();
    editPage();
    toast(`已刪除 ${l.length} 筆`, unDo);
  }
}
// 逗號、換行與引號照 CSV 規則包起來；開頭是公式符號的加單引號，避免在 Excel 被當成公式
export function saveCSV(name, rows, n) {
  const q = v => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d\s-]*$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const u = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
  toast(`已匯出${n !== undefined ? ` ${n} 筆` : ''}，Excel 和 Google 試算表都能開`);
}
/* 設定 */
function edS(f) {
  const c = (k, l, v, h = '') =>
      `<label class="chk"><input type="checkbox" data-set="${k}" ${v ? 'checked' : ''}><span>${l}${h ? `<br><span class="s13">${h}</span>` : ''}</span></label>`,
    g = f.aud?.g || ['生', '職', '外'],
    i = (k, l, v, t = 'text', x = '') =>
      `<label class="fl"><span class="s13">${l}</span><input class="tin" type="${t}" data-set="${k}" value="${esc(v)}" ${x}></label>`;
  $('#feb').innerHTML =
    `<div class="sets"><section class="blk"><div class="bh"><h2>說明與時間</h2></div><label class="fl"><span class="s13">表單說明</span><textarea data-set="desc">${esc(f.desc)}</textarea></label><div class="f2">${i('open', '開放時間（不填就是馬上）', f.open, 'datetime-local')}${i('close', '截止時間（不填就一直開放）', f.close, 'datetime-local')}</div><p class="cl2 b s13" id="stw" role="status"></p><label class="fl"><span class="s13">插圖</span><span class="arts">${['board', 'cal', 'cert', 'folder', 'tools', 'chart', 'books', 'cup', 'screen', 'room', 'hands', 'stet', 'syr', 'gate', 'dance', 'guitar', 'mount', 'gym'].map(a => `<button type="button" data-sact="art-${a}" aria-pressed="${artOf(f) === a}" aria-label="插圖 ${a}"><svg width="40" height="40"><use href="#a-${a}"/></svg></button>`).join('')}</span></label></section>
  <section class="blk"><div class="bh"><h2>誰可以填</h2></div><div class="cks">${[
    ['生', '學生'],
    ['職', '教職員'],
    ['外', '校外人士（不用登入）'],
  ]
    .map(([k, t]) => c('g' + k, t, g.includes(k)))
    .join(
      '',
    )}</div><div class="f2"><label class="fl"><span class="s13">限定系所</span><span class="sel"><select data-set="dept"><option value="">不限</option>${Object.entries(
    store().school.depts,
  )
    .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
    .join(
      '',
    )}</select>${ic('down', 16)}</span></label><label class="fl"><span class="s13">限定年級</span><span class="sel"><select data-set="grade"><option value="">不限</option>${[1, 2, 3, 4].map(x => `<option value="${x}">${x} 年級</option>`).join('')}</select>${ic('down', 16)}</span></label></div><div class="f2">${i('quota', '名額（0 是不限）', f.quota, 'number', 'min="0"')}<div>${c('wait', '額滿後可以候補', f.wait)}</div></div>${c('once', '每人只能填一次', f.once)}${c('anon', '不記名', f.anon, '只留答案，不留姓名與學號。已經收到的回覆不受影響。')}<p class="s13">要自動帶入的資料</p><div class="cks">${Object.entries(
    IDL,
  )
    .map(([k, t]) => c('i' + k, t.split('（')[0], f.idn.includes(k)))
    .join('')}</div></section>
  <section class="blk"><div class="bh"><h2>處理流程</h2></div><label class="fl"><span class="s13">狀態，依順序用頓號分開。要簽核就寫成「待導師核准、待系所核准、已核准、退回」</span><input class="tin" data-set="flow" value="${esc(f.flow.join('、'))}"></label><div id="flp">${flowHTML(f, { st: f.flow[Math.min(1, f.flow.length - 1)] })}</div>${
    unitOf(f.by)?.sv?.length
      ? `<label class="fl"><span class="s13">接到服務說明的「線上申請」</span><span class="sel"><select data-set="sv"><option value="">不連結</option>${unitOf(
          f.by,
        )
          .sv.map(s => `<option ${s.t === f.sv ? 'selected' : ''}>${esc(s.t)}</option>`)
          .join('')}</select>${ic('down', 16)}</span></label>`
      : ''
  }</section>
  <section class="blk"><div class="bh"><h2>送出與個資</h2></div><label class="fl"><span class="s13">送出後顯示</span><textarea data-set="ok">${esc(f.ok)}</textarea></label><label class="fl"><span class="s13">個人資料使用說明（目的、保存多久、誰看得到）</span><textarea data-set="notice">${esc(f.notice)}</textarea></label><div class="df"><button type="button" class="btn" data-sact="link">${ic('copy')}複製填寫連結</button><button type="button" class="btn" data-sact="dup">${ic('copy')}複製成新表單</button><button type="button" class="btn bad" data-sact="del">${ic('trash')}刪除表單</button></div></section></div>`;
  setW(f);
  if (!can('ext')) {
    const x = $('#feb [data-set=g外]');
    if (!x.checked) x.disabled = true;
    x.nextElementSibling.textContent = '校外人士（要先授權）';
  }
  $('#feb [data-set=dept]').value = f.aud?.dept || '';
  $('#feb [data-set=grade]').value = f.aud?.grade || '';
}
const setW = f => {
  const w = $('#stw');
  if (w)
    w.textContent =
      f.open && f.close && f.open >= f.close
        ? '開放時間比截止時間晚，這樣沒有人填得到。'
        : f.close && f.close < nowS()
          ? '截止時間已經過了。'
          : '';
};
function setF(f, k, t) {
  const ck = t.type === 'checkbox';
  if (/^g[生職外]$/.test(k) || k === 'dept' || k === 'grade') {
    const g = ['生', '職', '外'].filter(x => $(`#feb [data-set=g${x}]`).checked);
    if (!g.length) {
      t.checked = true;
      return toast('至少選一種對象');
    }
    const d = $('#feb [data-set=dept]').value,
      y = $('#feb [data-set=grade]').value;
    f.aud = g.length === 3 && !d && !y ? null : { g, dept: d, grade: y ? +y : '', tr: f.aud?.tr || '' };
  } else if (/^i(name|sid|dept|tel)$/.test(k)) f.idn = Object.keys(IDL).filter(x => $(`#feb [data-set=i${x}]`).checked);
  else if (k === 'flow') {
    const l = t.value
      .split(/[、,，]/)
      .map(x => x.trim())
      .filter(Boolean);
    if (l.length) {
      f.flow = l;
      $('#flp').innerHTML = flowHTML(f, { st: l[Math.min(1, l.length - 1)] });
    }
  } else if (k === 'quota') {
    const n = parseInt(t.value) || 0;
    t.setAttribute('aria-invalid', n < 0);
    if (n < 0) return toast('名額不能是負數，沒有更改');
    f.quota = n;
  } else f[k] = ck ? t.checked : t.value;
  setW(f);
  keep();
}
async function sAct(a, f) {
  if (a.startsWith('art-')) {
    f.art = a.slice(4);
    keep();
    const y = scrollY;
    edS(f);
    scrollTo(0, y);
    return;
  }
  if (a === 'link') return copy(`${location.origin}/${formHref(f.id)}`, '已複製填寫連結');
  if (a === 'dup') {
    try {
      await flush();
      const n = await api.createForm({
        ...Object.fromEntries(KEYS.map(k => [k, f[k]])),
        title: (f.title + '（副本）').slice(0, 80),
        status: 'draft',
        sv: '',
      });
      location.hash = formHref(n.id, 'edit').slice(1);
      toast('已複製，回覆沒有一起複製');
    } catch (e) {
      store().err(e);
    }
    return;
  }
  if (a === 'del')
    ask(
      '刪除這份表單？',
      [`「${f.title}」和 ${f.res.length} 筆回覆都會刪除，七天後完全清掉。`, '要保留資料，請先匯出 CSV。'],
      '刪除',
      async () => {
        const st = f.status;
        await flush();
        await api.deleteForm(f.id);
        base = null;
        location.hash = 'forms';
        toast('已刪除表單', async () => {
          try {
            await api.updateForm(f.id, { status: st });
            formsPage();
          } catch (e) {
            store().err(e);
          }
        });
      },
    );
}
/* 載入與換頁 */
async function loadFill(id) {
  const f = await api.form(id);
  if (!f.blocked) f.my = (f.my || []).map(r => ({ ...r, at: localISO(r.at) }));
  forms.set(id, f);
}
async function loadEdit(id) {
  const f = await api.form(id);
  f.res = f.canRes || f.mine ? (await api.responses(id)).res.map(r => ({ ...r, at: localISO(r.at) })) : [];
  forms.set(id, f);
  if (f.title !== undefined) mark(f);
}
const SUB = { edit: 'q', responses: 'res', set: 'set' };
export async function openForms(r) {
  const s = store(),
    g = s.gen,
    ok = () => g === s.gen && s.route === r;
  try {
    if (r.page === 'forms' || r.page === 'newform') {
      await formsPage();
      if (r.page === 'newform') {
        history.replaceState(null, '', '#forms');
        if (can('form')) newForm();
        else toast('這個帳號還不能建立表單');
      }
      return;
    }
    const t = SUB[r.sub];
    if (t) {
      if (fe?.id !== r.arg || base?.id !== r.arg) {
        hold($('#fed'), 'form', r.arg, '', true);
        await loadEdit(r.arg);
        if (!ok()) return;
      }
      startEdit(r.arg, t);
      return editPage();
    }
    hold($('#fill'), 'form', r.arg, '', true);
    const j = [loadFill(r.arg)];
    if (!CAT.length) j.push(catalog(s.school));
    await Promise.all(j);
    if (!ok()) return;
    startFill(r.arg, r.sub);
    fillPage();
  } catch (e) {
    const E = $(SUB[r.sub] ? '#fed' : '#fill');
    if (ok() && r.page === 'form')
      E.innerHTML = `<div class="blk nada"><h1>${esc(e.message)}</h1><div class="df">${e.status === 404 || e.status === 403 ? '' : '<button class="btn dk" type="button" data-retry>再試一次</button>'}<a class="btn" href="#forms">看所有表單</a></div></div>`;
    else s.err(e);
  }
}
export function leaveForms(r) {
  if (base && (r.page !== 'form' || !SUB[r.sub] || r.arg !== base.id)) {
    if (timer) flush();
    const b = base;
    chain.then(() => {
      if (base === b) {
        base = null;
        fe = null;
      }
    });
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('#fill [data-ask]');
  if (b) askUnit(b.dataset.ask, b.dataset.tx);
});
document.addEventListener('click', e => {
  if (e.target.closest('#fill [data-login]')) store().needLogin();
});
