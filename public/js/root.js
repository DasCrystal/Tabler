// 帳號與身分（root）：帳號、身分組、可以代表的單位、申請與紀錄。每個改動都能復原，並留下紀錄
import { api } from './api.js';
import { saveCSV } from './forms.js';
import { readFile } from './import.js';
import { esc, ic, nf, clock } from './util.js';
import { $, toast, showDlg, formDlg, ask } from './dlg.js';

const store = () => window.Alpine.store('s'),
  ORGS = ['unit', 'club', 'coop'];
let accs = [],
  roles = [],
  reqs = [],
  logs = [],
  tab = 'acc',
  q = '',
  rf = '',
  rg = 'unit',
  shown = 30,
  PERM = [],
  SCP = {};
const R = k => roles.find(r => r.k === k) || { name: k, perms: {} },
  A = id => accs.find(a => a.id === id),
  nm = id => A(id)?.name || id,
  st = a => (!a.active ? '已停用' : a.locked ? '已鎖定' : a.until && a.until < new Date().toLocaleDateString('sv') ? '已過期' : '啟用');

export async function openRoot(r) {
  const s = store(),
    E = $('#acc'),
    g = s.gen;
  if (!s.can('root')) {
    E.innerHTML = '<p>這一頁只有 root 能使用。</p>';
    return;
  }
  tab = ['req', 'role', 'log', 'mt'].includes(r.arg) ? r.arg : 'acc';
  PERM = s.school.perms;
  SCP = s.school.scopes;
  try {
    await load();
    if (g === s.gen) draw();
  } catch (e) {
    s.err(e);
  }
}
async function load() {
  const [a, r, l, b] = await Promise.all([api.accounts(), api.requests(), api.audit(), api.bootstrap()]);
  accs = a.accounts;
  reqs = r.requests;
  logs = l.audit;
  const s = store();
  s.roles = b.roles;
  s.maint = b.maintenance || null;
  s.sources = Object.fromEntries(b.sources.map(x => [x.id, x])); // 名稱改了，其他頁一起更新
  roles = [...b.roles.filter(x => x.k !== 'root'), ...b.roles.filter(x => x.k === 'root')];
}
const done = async (fn, text, undo) => {
  try {
    await fn();
    await load();
    draw();
    toast(text, undo && (() => done(undo, '已復原')));
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
};

const accRow = a => {
  const n = Object.keys(a.perms || {}).length,
    s = st(a);
  return `<div class="acr"><div><b>${esc(a.name)}</b><span class="s13">${esc(a.id)}　${esc(R(a.role).name)}${a.unit ? `　${esc(nm(a.unit))}` : ''}</span></div><div class="s13">${a.acts.length ? `<span>可以代表${esc(a.acts.map(nm).join('、'))}</span>` : ''}${n ? `<span>另外授權 ${n} 項</span>` : ''}${a.until ? `<span>到 ${a.until.replace(/-/g, '/')}</span>` : ''}</div><span class="s13 ${s === '啟用' && a.login ? '' : 'cl2 b'}">${s === '啟用' && !a.login ? '未設密碼' : s}</span>${s === '已鎖定' ? `<button type="button" class="btn" data-aul="${esc(a.id)}">解除鎖定</button>` : ''}<button type="button" class="btn" data-aed="${esc(a.id)}">${ic('edit')}編輯</button></div>`;
};
function draw() {
  const wait = reqs.filter(r => r.status === 'pending').length,
    cnt = k => accs.filter(a => a.role === k).length;
  $('#acc').innerHTML =
    `<div class="phd"><h1>帳號與身分</h1><a class="btn" href="#courseadmin">學期與課程</a><div class="seg" role="group" aria-label="管理項目">${[
      ['acc', '帳號'],
      ['req', `申請${wait ? `（${wait}）` : ''}`],
      ['role', '身分組'],
      ['log', '紀錄'],
      ['mt', '維護模式'],
    ]
      .map(([k, t]) => `<button type="button" data-at="${k}" aria-pressed="${k === tab}">${t}</button>`)
      .join('')}</div></div>` +
    (tab === 'acc'
      ? `<div class="fbar"><label class="field grow">${ic('search')}<span class="vh">搜尋帳號</span><input id="aQ" type="search" placeholder="姓名、帳號、單位或狀態" value="${esc(q)}" autocomplete="off"></label><span class="sel"><select id="aR" aria-label="身分組"><option value="">全部身分組（${accs.length}）</option>${roles.map(r => `<option value="${r.k}" ${r.k === rf ? 'selected' : ''}>${esc(r.name)}（${cnt(r.k)}）</option>`).join('')}</select>${ic('down', 16)}</span><button type="button" class="btn" data-aimp>${ic('folder')}批次新增</button><button type="button" class="btn dk" data-anew>${ic('plus')}新增帳號</button></div><div id="aL"></div>`
      : tab === 'req'
        ? reqHTML()
        : tab === 'role'
          ? roleHTML()
          : tab === 'mt'
            ? mtHTML()
            : `<div class="tw"><table class="adt"><thead><tr><th>時間</th><th>操作者</th><th>動作</th><th>內容</th></tr></thead><tbody>${logs.map(l => `<tr><td data-h="時間">${clock(l.at)}</td><td data-h="操作者">${esc(nm(l.actor))}</td><td data-h="動作">${esc(l.action)}</td><td data-h="內容">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div>`);
  if (tab === 'acc') list();
}
// 申請：等待核准的在上面，處理過的在下面
const info = r => {
  const d = r.data;
  return (
    {
      account: `帳號 ${d.id}，負責人 ${nm(d.lead)}（${d.lead}）`,
      swap: `${nm(d.from)}（${d.from}）換成 ${nm(d.to)}（${d.to}）`,
      act: `申請人 ${d.id}，單位 ${d.unit}`,
      reset: `帳號 ${d.id}`,
    }[r.kind] || `帳號 ${d.id}`
  );
};
function reqHTML() {
  const w = reqs.filter(r => r.status === 'pending'),
    o = reqs.filter(r => r.status !== 'pending');
  return `<section class="blk"><h2>等你核准</h2>${w.map(r => `<div class="acr"><div><b>${esc(r.title)}</b><span class="s13">${esc(info(r))}</span><span>${esc(r.data.note || '')}</span></div><span class="s13">${esc(nm(r.by))}　${clock(r.at)}</span><button type="button" class="btn" data-rno="${r.id}">退回</button><button type="button" class="btn dk" data-rok="${r.id}">核准</button></div>`).join('') || '<p>申請都處理完了。</p>'}</section>
  ${
    o.length
      ? `<section class="blk"><h2>處理過的申請</h2>${o
          .slice(0, 50)
          .map(
            r =>
              `<div class="acr"><div><b>${esc(r.title)}</b><span class="s13">${esc(nm(r.by))}　${clock(r.done_at || r.at)}${r.reply ? `　原因：${esc(r.reply)}` : ''}</span></div><b>${r.status === 'approved' ? '已核准' : '已退回'}</b></div>`,
          )
          .join('')}</section>`
      : ''
  }`;
}
function mtHTML() {
  const m = store().maint || { on: false, manual: false, missing: [] };
  return `<div class="blk stack"><h2>${m.on ? '維護模式開啟中' : '網站正常開放'}</h2>
  <p>維護模式開啟時，任何網址都只顯示「系統維護中」，除了 root 之外的人不能登入，也讀不到資料。</p>
  ${m.missing.length ? `<p>還沒備齊：${esc(m.missing.join('、'))}。備齊之前維護模式會一直開著。</p><div class="df"><a class="btn dk" href="#courseadmin">去「學期與課程」</a></div>` : ''}
  <div class="df">${m.manual ? '<button type="button" class="btn dk" data-mt="0">關閉手動維護模式</button>' : '<button type="button" class="btn" data-mt="1">手動開啟維護模式</button>'}</div></div>`;
}
function list() {
  const w = nf(q).split(/\s+/).filter(Boolean),
    l = accs.filter(
      a =>
        (!rf || a.role === rf) &&
        w.every(x => nf([a.name, a.id, a.unit && nm(a.unit), R(a.role).name, st(a), ...a.acts.map(nm)].join(' ')).includes(x)),
    );
  $('#aL').innerHTML = l.slice(0, shown).map(accRow).join('') || '<p>沒有符合的帳號。</p>';
}
function roleHTML() {
  if (!roles.some(r => r.k === rg)) rg = roles[0].k;
  const r = R(rg),
    n = accs.filter(a => a.role === r.k).length,
    ro = r.k === 'root';
  return `<div class="rls"><nav class="mls" aria-label="身分組">${roles.map(x => `<button type="button" data-rg="${x.k}" aria-pressed="${x === r}"><b>${esc(x.name)}</b><span class="s13">${accs.filter(a => a.role === x.k).length} 個帳號</span></button>`).join('')}<button type="button" data-rnew>${ic('plus')}<b>新增身分組</b></button></nav>
  <section class="blk"><div class="fbar"><h2>${esc(r.name)}</h2><div class="df">${ro ? '' : `<button type="button" class="btn" data-rren>${ic('edit')}名稱與說明</button>`}${r.k.startsWith('g_') && !n ? `<button type="button" class="btn" data-rdel>${ic('trash')}刪除</button>` : ''}</div></div><p>${esc(r.descr)}</p><div class="prs">${PERM.filter(
    p => ro || p[0] !== 'root',
  )
    .map(([p, t, o]) => prow(p, t, o, r.perms[p] || '', ro))
    .join(
      '',
    )}</div><p class="s13">${ro ? 'root 的授權固定不能改，避免把自己鎖在外面。' : `改了之後，${n} 個帳號立刻套用。單獨授權過的帳號不受影響。`}</p></section></div>`;
}
// 一列一個權限，範圍直接點；_ 代表照身分組
const prow = (p, t, o, v, ro, inh) =>
  `<fieldset class="pr1"><legend>${t}</legend><div class="seg">${(inh !== undefined ? [['_', `照身分組（${SCP[inh]}）`]] : [])
    .concat(o.map(k => [k, SCP[k]]))
    .map(
      ([k, l]) =>
        `<label><input type="radio" name="p-${p}" value="${k}" ${k === v ? 'checked' : ''} ${ro ? 'disabled' : ''}><span>${l}</span></label>`,
    )
    .join('')}</div></fieldset>`;

function accDlg(a) {
  const nw = !a,
    v = a || {
      name: '',
      id: '',
      role: rf && rf !== 'root' ? rf : 'student',
      unit: '',
      active: true,
      until: '',
      acts: [],
      perms: {},
      classes: [],
    },
    self = v.role === 'root';
  let as = [...v.acts];
  const orgs = accs.filter(x => ORGS.includes(x.role)),
    o1 = l => l.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const chips = () =>
    `${as.map(k => `<button type="button" class="btn" data-asx="${esc(k)}" aria-label="移除${esc(nm(k))}">${esc(nm(k))}${ic('x', 18)}</button>`).join('')}<span class="sel"><select id="asN" aria-label="加入單位或社團"><option value="">加入單位或社團</option>${o1(orgs.filter(x => !as.includes(x.id)))}</select>${ic('down', 16)}</span>`;
  const perms = r =>
    PERM.filter(x => x[0] !== 'root' || self)
      .map(([p, t, o]) => prow(p, t, o, v.perms[p] ?? '_', self, R(r).perms[p] || ''))
      .join('');
  $('#dBigB').innerHTML =
    `<form id="aF"><div class="dh2"><h2 id="bigT">${nw ? '新增帳號' : esc(v.name)}</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="dlgs stack">
  <div class="f2"><label class="fl"><span class="s13">名稱</span><input class="tin" name="n" value="${esc(v.name)}" maxlength="40" autocomplete="off"></label><label class="fl"><span class="s13">帳號</span><input class="tin" name="id" value="${esc(v.id)}" autocomplete="off" ${nw ? '' : 'readonly'}></label></div>
  <div class="f2"><label class="fl"><span class="s13">身分組</span><span class="sel"><select name="r" ${self ? 'disabled' : ''}>${roles
    .filter(r => r.k !== 'root' || self)
    .map(r => `<option value="${r.k}" ${r.k === v.role ? 'selected' : ''}>${esc(r.name)}</option>`)
    .join(
      '',
    )}</select>${ic('down', 16)}</span></label><label class="fl"><span class="s13">上級或所屬單位</span><span class="sel"><select name="u"><option value="">沒有</option>${orgs
    .filter(x => x.id !== v.id)
    .map(x => `<option value="${esc(x.id)}" ${x.id === v.unit ? 'selected' : ''}>${esc(x.name)}</option>`)
    .join('')}</select>${ic('down', 16)}</span></label></div>
  <div class="f2"><label class="fl"><span class="s13">狀態</span><span class="sel"><select name="st" ${self ? 'disabled' : ''}><option value="1">啟用</option><option value="" ${v.active ? '' : 'selected'}>停用</option></select>${ic('down', 16)}</span></label><label class="fl"><span class="s13">有效期限（不填就是沒有期限）</span><input class="tin" type="date" name="until" value="${esc(v.until)}" ${self ? 'disabled' : ''}></label></div>
  <div class="f2" id="aD" ${['teacher', 'ta', 'student'].includes(v.role) ? '' : 'hidden'}><label class="fl"><span class="s13">系所代碼（例如 11）</span><input class="tin" name="dp" value="${esc(v.dept || '')}" maxlength="8" autocomplete="off"></label><label class="fl"><span class="s13">年級</span><input class="tin" name="gr" type="number" min="1" max="7" value="${esc(v.grade || '')}"></label></div>
  <label class="fl" id="aC" ${['teacher', 'ta'].includes(v.role) ? '' : 'hidden'}><span class="s13">負責的班級（課號，用空白分開）</span><input class="tin" name="c" value="${esc(v.classes.join(' '))}" autocomplete="off"></label>
  <label class="fl"><span class="s13">信箱（忘記密碼時收驗證碼，學生不填就用學校信箱）</span><input class="tin" type="email" name="em" value="${esc(v.email || '')}" maxlength="100" autocomplete="off"></label>
  <label class="fl"><span class="s13">${nw ? '初始密碼（至少 10 個字）' : '重設密碼（不改就留空，至少 10 個字）'}</span><input class="tin" type="password" name="pw" autocomplete="new-password"></label>
  ${ORGS.includes(v.role) || self ? '' : `<div class="fl" id="asW"><h3>可以代表的單位或社團</h3><p class="s13">登入後可以切換成這些身分發公告、收訊息和管理表單。</p><div class="row" id="asB">${chips()}</div></div>`}
  <div class="fl"><h3>授權範圍</h3><div class="prs" id="aP">${perms(v.role)}</div></div></div><div class="df"><button class="btn" type="button" data-close>取消</button><button class="btn dk grow" type="submit">${nw ? '新增' : '儲存'}</button></div></form>`;
  const F = $('#aF'),
    body = x => ({
      name: x.name,
      role: x.role,
      unit: x.unit || null,
      active: x.active,
      until: x.until || '',
      acts: x.acts,
      perms: x.perms,
      classes: x.classes,
      dept: x.dept || null,
      grade: x.grade || null,
      email: x.email || '',
    });
  F.onchange = e => {
    if (e.target.name === 'r') {
      $('#aP').innerHTML = perms(e.target.value);
      $('#aC').hidden = !['teacher', 'ta'].includes(e.target.value);
      $('#aD').hidden = !['teacher', 'ta', 'student'].includes(e.target.value);
      if ($('#asW')) $('#asW').hidden = ORGS.includes(e.target.value);
    }
    if (e.target.id === 'asN' && e.target.value) {
      as.push(e.target.value);
      $('#asB').innerHTML = chips();
      $('#asN').focus();
    }
  };
  F.onclick = e => {
    const b = e.target.closest('[data-asx]');
    if (b) {
      as = as.filter(k => k !== b.dataset.asx);
      $('#asB').innerHTML = chips();
      $('#asN').focus();
    }
  };
  F.onsubmit = async e => {
    e.preventDefault();
    const name = F.n.value.trim(),
      id = F.id.value.trim().toLowerCase(),
      pw = F.pw.value;
    if (!name || !id) return toast('名稱和帳號都要填');
    if (nw && pw.length < 10) {
      F.pw.focus();
      return toast('初始密碼至少 10 個字');
    }
    const p = {};
    for (const [k] of PERM) {
      const x = F.querySelector(`[name=p-${k}]:checked`)?.value;
      if (x !== undefined && x !== '_') p[k] = x;
    }
    const role = self ? 'root' : F.r.value,
      d = body({
        name,
        role,
        unit: F.u.value,
        active: self || !!F.st.value,
        until: self ? '' : F.until.value,
        acts: ORGS.includes(role) ? [] : as,
        perms: self ? v.perms : p,
        classes: F.c.value.split(/[\s,，、]+/).filter(Boolean),
        dept: F.dp.value.trim(),
        grade: Number(F.gr.value) || 0,
        email: F.em.value.trim(),
      }),
      old = a && body(a);
    if (pw) d.password = pw;
    const b = F.querySelector('[type=submit]');
    b.disabled = true;
    const ok = await done(
      () => (nw ? api.createAccount({ ...d, id }) : api.updateAccount(a.id, d)),
      nw ? `已新增${name}` : `已更新${name}`,
      nw || pw ? null : () => api.updateAccount(a.id, old),
    );
    b.disabled = false;
    if (ok) $('#dBig').close();
  };
  showDlg($('#dBig'));
}
// ---------- 批次新增帳號 ----------
const HEAD = ['帳號', '名稱', '身分組', '密碼', '所屬單位', '系所代碼', '年級', '授課班級', '信箱'],
  KEYS = ['id', 'name', 'role', 'password', 'unit', 'dept', 'grade', 'classes', 'email'];
// 範本：標題列、還不能登入的帳號（填上密碼就能啟用），和一列範例
function template() {
  const wait = accs
    .filter(a => !a.login && a.role !== 'root')
    .map(a => [a.id, a.name, R(a.role).name, '', a.unit || '', a.dept || '', a.grade || '', a.classes.join(' '), a.email || '']);
  saveCSV('北護NOW_帳號範本.csv', [HEAD, ['範例-這一列不會匯入', '王小明', '學生', '至少十個字的密碼', '', '11', '2', '', ''], ...wait]);
}
function readRows(table) {
  const head = (table[0] || []).map(x => String(x ?? '').trim()),
    at = HEAD.map(h => head.indexOf(h));
  if (at[0] < 0) throw new Error('第一列要有「帳號」這個欄位，請照範本填');
  const out = [],
    errs = [],
    seen = new Set(),
    made = new Set(
      table.slice(1).map(r =>
        String(r[at[0]] ?? '')
          .trim()
          .toLowerCase(),
      ),
    );
  table.slice(1).forEach((r, n) => {
    const v = Object.fromEntries(KEYS.map((k, i) => [k, at[i] < 0 ? '' : String(r[at[i]] ?? '').trim()])),
      line = `第 ${n + 2} 列`;
    v.id = v.id.toLowerCase();
    if (!v.id || v.id.startsWith('範例')) return;
    const old = A(v.id),
      role = v.role && roles.find(x => x.k !== 'root' && (x.name === v.role || x.k === v.role)),
      bad = m => errs.push(`${line} ${v.id}：${m}`);
    if (!/^[a-z0-9._-]{2,40}$/.test(v.id)) return bad('帳號只能用英文小寫、數字和 . _ -，至少 2 個字');
    if (seen.has(v.id)) return bad('帳號重複');
    seen.add(v.id);
    if (old?.role === 'root') return;
    if (v.role && !role) return bad(`沒有「${v.role}」這個身分組`);
    if (v.password && v.password.length < 10) return bad('密碼至少 10 個字');
    if (!old && !(v.name && role && v.password)) return bad('新帳號要填名稱、身分組和密碼');
    if (v.unit && !A(v.unit) && !made.has(v.unit)) return bad(`找不到所屬單位 ${v.unit}`);
    const d = {},
      cls = v.classes.split(/[\s,，、]+/).filter(Boolean);
    if (v.password) d.password = v.password;
    if (v.name && v.name !== old?.name) d.name = v.name;
    if (role && role.k !== old?.role) d.role = role.k;
    if (v.email && v.email !== old?.email) d.email = v.email;
    if (v.unit && v.unit !== old?.unit) d.unit = v.unit;
    if (v.dept && v.dept !== old?.dept) d.dept = v.dept;
    if (v.grade && Number(v.grade) !== old?.grade) d.grade = Number(v.grade);
    if (cls.length && cls.join(' ') !== old?.classes.join(' ')) d.classes = cls;
    if (Object.keys(d).length) out.push({ id: v.id, nw: !old, d });
  });
  return { out, errs };
}
function impDlg() {
  let plan = null;
  $('#dBigB').innerHTML =
    `<div class="dh2"><h2 id="bigT">批次新增帳號</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="dlgs stack">
  <p>下載範本，一列填一個帳號，存檔後選那個檔案。可以用 xlsx 或 csv。</p>
  <p class="s13">欄位是${HEAD.join('、')}。身分組填${esc(
    roles
      .filter(r => r.k !== 'root')
      .map(r => r.name)
      .join('、'),
  )}。範本裡已經列出還不能登入的單位，填上密碼就能啟用；密碼留空的列不會動。已經有的帳號只改有填的欄位，有填密碼就會重設密碼。</p>
  <div class="df"><button type="button" class="btn" id="iT">${ic('down')}下載範本</button><label class="btn dk">${ic('folder')}選擇檔案<input class="vh" type="file" id="iF" accept=".xlsx,.csv"></label></div>
  <div id="iR" class="stack" role="status"></div></div>`;
  $('#iT').onclick = template;
  $('#iF').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      plan = readRows(await readFile(f));
    } catch (x) {
      return toast(x.message);
    }
    const n = plan.out.filter(x => x.nw).length,
      m = plan.out.length - n;
    $('#iR').innerHTML =
      `<p class="b">新增 ${n} 個、修改 ${m} 個${plan.errs.length ? `，${plan.errs.length} 列有問題不會匯入` : ''}</p>${plan.errs
        .slice(0, 20)
        .map(x => `<p class="s13">${esc(x)}</p>`)
        .join('')}${plan.out.length ? '<button type="button" class="btn dk" id="iGo">匯入</button>' : ''}`;
    if ($('#iGo')) $('#iGo').onclick = run;
  };
  // 一個一個送；要掛在別的帳號底下的排後面
  async function run() {
    const ids = new Set(plan.out.map(x => x.id)),
      l = [...plan.out].sort((a, b) => ids.has(a.d.unit) - ids.has(b.d.unit)),
      fail = [];
    $('#iGo').disabled = true;
    $('#iF').disabled = true;
    for (const [i, x] of l.entries()) {
      $('#iGo').textContent = `匯入中 ${i + 1}／${l.length}`;
      try {
        await (x.nw ? api.createAccount({ ...x.d, id: x.id }) : api.updateAccount(x.id, x.d));
      } catch (e) {
        fail.push(`${x.id}：${e.message}`);
      }
    }
    $('#iF').disabled = false;
    await load();
    draw();
    $('#iR').innerHTML = `<p class="b">完成 ${l.length - fail.length} 個${fail.length ? `，${fail.length} 個沒有成功` : ''}</p>${fail
      .slice(0, 20)
      .map(x => `<p class="s13">${esc(x)}</p>`)
      .join('')}`;
  }
  showDlg($('#dBig'));
}
async function decide(r, ok) {
  const run = o => done(() => api.decide(r.id, ok, o), ok ? `已核准「${r.title}」` : `已退回「${r.title}」`);
  if (!ok)
    return formDlg(
      '退回這個申請',
      [['why', '原因（申請人會看到，可以不填）', '', 'area']],
      '退回',
      v => () => run({ reply: v.why.trim() }),
      esc(r.title),
    );
  if (r.kind !== 'reset') return ask('核准這個申請？', [r.title, info(r), r.data.note || ''].filter(Boolean), '核准', () => run());
  formDlg(
    `核准「${r.title}」`,
    [['pw', '新密碼（至少 10 個字）', '', 'password']],
    '重設密碼',
    v => {
      if (v.pw.length < 10) {
        toast('新密碼至少 10 個字');
        return false;
      }
      return () => run({ password: v.pw });
    },
    '請先確認是本人，再把新密碼交給對方，並請對方登入後自己改掉。',
  );
}
document.addEventListener('input', e => {
  if (e.target.id === 'aQ') {
    q = e.target.value;
    shown = 30;
    list();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'aR') {
    rf = t.value;
    shown = 30;
    return list();
  }
  if (!t.closest?.('#acc') || !t.name?.startsWith('p-')) return;
  const r = R(rg),
    p = t.name.slice(2),
    old = r.perms[p] || '',
    n = PERM.find(x => x[0] === p)[1],
    set = (v, w) => api.updateRole(r.k, { perms: { [p]: v }, text: `${r.name}：${n}由「${SCP[w]}」改為「${SCP[v]}」` }),
    v = t.value;
  done(
    () => set(v, old),
    `${r.name}：${n}改成「${SCP[v]}」`,
    () => set(old, v),
  );
});
document.addEventListener('click', e => {
  if (!e.target.closest?.('#acc')) return;
  const T = s => e.target.closest(s);
  let b;
  if ((b = T('[data-at]'))) {
    tab = b.dataset.at;
    history.replaceState(history.state, '', '#admin' + (tab === 'acc' ? '' : '/' + tab));
    draw();
    return $(`#acc [data-at=${tab}]`).focus();
  }
  if ((b = T('[data-mt]'))) {
    const on = b.dataset.mt === '1',
      run = () => done(() => api.saveMaintenance(on), on ? '維護模式已開啟' : '已關閉手動維護模式');
    return on ? ask('開啟維護模式', ['除了 root 之外的人會立刻無法使用網站。'], '開啟', run) : run();
  }
  if ((b = T('[data-rg]'))) {
    rg = b.dataset.rg;
    draw();
    return $(`#acc [data-rg="${rg}"]`).focus({ preventScroll: true });
  }
  if ((b = T('[data-aul]'))) return done(() => api.updateAccount(b.dataset.aul, { unlock: true }), `已解除${nm(b.dataset.aul)}的鎖定`);
  if ((b = T('[data-aed]'))) return accDlg(A(b.dataset.aed));
  if (T('[data-anew]')) return accDlg();
  if (T('[data-aimp]')) return impDlg();
  if ((b = T('[data-rok],[data-rno]')))
    return decide(
      reqs.find(r => r.id === (b.dataset.rok || b.dataset.rno)),
      !!b.dataset.rok,
    );
  if (T('[data-rnew]'))
    return formDlg(
      '新增身分組',
      [
        ['n', '名稱', ''],
        ['d', '說明', ''],
        ['f', '授權先照著', 'student', 'sel', roles.filter(r => r.k !== 'root').map(r => [r.k, r.name])],
      ],
      '新增',
      async v => {
        if (!v.n.trim()) {
          toast('請寫名稱');
          return false;
        }
        rg = (await api.createRole({ name: v.n.trim(), descr: v.d.trim(), from: v.f })).k;
        await load();
        draw();
        toast(`已新增「${v.n.trim()}」`);
      },
    );
  if (T('[data-rren]')) {
    const r = R(rg);
    return formDlg(
      '名稱與說明',
      [
        ['n', '名稱', r.name],
        ['d', '說明', r.descr, 'area'],
      ],
      '儲存',
      async v => {
        if (!v.n.trim()) {
          toast('請寫名稱');
          return false;
        }
        await api.updateRole(r.k, { name: v.n.trim(), descr: v.d.trim() });
        await load();
        draw();
        toast('已更新');
      },
    );
  }
  if (T('[data-rdel]')) {
    const r = R(rg);
    return ask(`刪除「${r.name}」？`, ['目前沒有帳號用這個身分組。刪除後要重新建立才能再用。'], '刪除', () =>
      done(() => api.deleteRole(r.k), `已刪除「${r.name}」`),
    );
  }
});
addEventListener(
  'scroll',
  () => {
    const l = $('#aL');
    if (l?.checkVisibility() && l.children.length >= shown && l.getBoundingClientRect().bottom < innerHeight + 600) {
      shown += 30;
      list();
    }
  },
  { passive: true },
);
