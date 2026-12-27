// 帳號與身分（root）：帳號、身分組、可以代表的單位、申請與紀錄。每個改動都能復原，並留下紀錄
import { api } from './api.js';
import { esc, ic, nf, clock } from './util.js';
import { $, toast, showDlg, formDlg, ask } from './dlg.js';

const store = () => window.Alpine.store('s'), ORGS = ['unit', 'club', 'coop'];
let accs = [], roles = [], reqs = [], logs = [], tab = 'acc', q = '', rf = '', rg = 'unit', shown = 30, PERM = [], SCP = {};
const R = k => roles.find(r => r.k === k) || { name: k, perms: {} }, A = id => accs.find(a => a.id === id), nm = id => A(id)?.name || id, st = a => (!a.active ? '已停用' : a.locked ? '已鎖定' : a.until && a.until < new Date().toLocaleDateString('sv') ? '已過期' : '啟用');

export async function openRoot(r) {
  const s = store(), E = $('#acc'), g = s.gen; if (!s.can('root')) { E.innerHTML = '<p>這一頁只有 root 能使用。</p>'; return; }
  tab = ['role', 'log'].includes(r.arg) ? r.arg : 'acc'; PERM = s.school.perms; SCP = s.school.scopes;
  try { await load(); if (g === s.gen) draw(); } catch (e) { s.err(e); }
}
async function load() {
  const [a, r, l, b] = await Promise.all([api.accounts(), api.requests(), api.audit(), api.bootstrap()]);
  accs = a.accounts; reqs = r.requests.filter(x => x.status === 'pending'); logs = l.audit; const s = store(); s.roles = b.roles; s.sources = Object.fromEntries(b.sources.map(x => [x.id, x])); // 名稱改了，其他頁一起更新
  roles = [...b.roles.filter(x => x.k !== 'root'), ...b.roles.filter(x => x.k === 'root')];
}
const done = async (fn, text, undo) => { try { await fn(); await load(); draw(); toast(text, undo && (() => done(undo, '已復原'))); return true; } catch (e) { toast(e.message); return false; } };

const accRow = a => { const n = Object.keys(a.perms || {}).length, s = st(a); return `<div class="acr"><div><b>${esc(a.name)}</b><span class="s13">${esc(a.id)}　${esc(R(a.role).name)}${a.unit ? `　${esc(nm(a.unit))}` : ''}</span></div><div class="s13">${a.acts.length ? `<span>可以代表${esc(a.acts.map(nm).join('、'))}</span>` : ''}${n ? `<span>另外授權 ${n} 項</span>` : ''}${a.until ? `<span>到 ${a.until.replace(/-/g, '/')}</span>` : ''}</div><span class="s13 ${s === '啟用' ? '' : 'cl2 b'}">${s}</span>${s === '已鎖定' ? `<button type="button" class="btn" data-aul="${esc(a.id)}">解除鎖定</button>` : ''}<button type="button" class="btn" data-aed="${esc(a.id)}">${ic('edit')}編輯</button></div>`; };
function draw() {
  const cnt = k => accs.filter(a => a.role === k).length;
  $('#acc').innerHTML = `<div class="phd"><h1>帳號與身分</h1><div class="seg" role="group" aria-label="管理項目">${[['acc', '帳號'], ['role', '身分組'], ['log', '紀錄']].map(([k, t]) => `<button type="button" data-at="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div></div>` + (tab === 'acc' ? `${reqs.length ? `<section class="blk"><h2>等你核准的申請</h2>${reqs.map(r => `<div class="acr"><div><b>${esc(r.title)}</b><span class="s13">${esc(r.data.note || '')}</span></div><span class="s13">${esc(nm(r.by))}　${clock(r.at)}</span><button type="button" class="btn" data-rno="${r.id}">退回</button><button type="button" class="btn dk" data-rok="${r.id}">核准</button></div>`).join('')}</section>` : ''}
   <div class="fbar"><label class="field grow">${ic('search')}<span class="vh">搜尋帳號</span><input id="aQ" type="search" placeholder="姓名、帳號、單位或狀態" value="${esc(q)}" autocomplete="off"></label><span class="sel"><select id="aR" aria-label="身分組"><option value="">全部身分組（${accs.length}）</option>${roles.map(r => `<option value="${r.k}" ${r.k === rf ? 'selected' : ''}>${esc(r.name)}（${cnt(r.k)}）</option>`).join('')}</select>${ic('down', 16)}</span><button type="button" class="btn dk" data-anew>${ic('plus')}新增帳號</button></div><div id="aL"></div>`
    : tab === 'role' ? roleHTML() : `<div class="tw"><table class="adt"><thead><tr><th>時間</th><th>操作者</th><th>動作</th><th>內容</th></tr></thead><tbody>${logs.map(l => `<tr><td data-h="時間">${clock(l.at)}</td><td data-h="操作者">${esc(nm(l.actor))}</td><td data-h="動作">${esc(l.action)}</td><td data-h="內容">${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div>`);
  if (tab === 'acc') list();
}
function list() {
  const w = nf(q).split(/\s+/).filter(Boolean), l = accs.filter(a => (!rf || a.role === rf) && w.every(x => nf([a.name, a.id, a.unit && nm(a.unit), R(a.role).name, st(a), ...a.acts.map(nm)].join(' ')).includes(x)));
  $('#aL').innerHTML = l.slice(0, shown).map(accRow).join('') || '<p>沒有符合的帳號。</p>';
}
function roleHTML() {
  if (!roles.some(r => r.k === rg)) rg = roles[0].k; const r = R(rg), n = accs.filter(a => a.role === r.k).length, ro = r.k === 'root';
  return `<div class="rls"><nav class="mls" aria-label="身分組">${roles.map(x => `<button type="button" data-rg="${x.k}" aria-pressed="${x === r}"><b>${esc(x.name)}</b><span class="s13">${accs.filter(a => a.role === x.k).length} 個帳號</span></button>`).join('')}<button type="button" data-rnew>${ic('plus')}<b>新增身分組</b></button></nav>
  <section class="blk"><div class="fbar"><h2>${esc(r.name)}</h2><div class="df">${ro ? '' : `<button type="button" class="btn" data-rren>${ic('edit')}名稱與說明</button>`}${r.k.startsWith('g_') && !n ? `<button type="button" class="btn" data-rdel>${ic('trash')}刪除</button>` : ''}</div></div><p>${esc(r.descr)}</p><div class="prs">${PERM.filter(p => ro || p[0] !== 'root').map(([p, t, o]) => prow(p, t, o, r.perms[p] || '', ro)).join('')}</div><p class="s13">${ro ? 'root 的授權固定不能改，避免把自己鎖在外面。' : `改了之後，${n} 個帳號立刻套用。單獨授權過的帳號不受影響。`}</p></section></div>`;
}
// 一列一個權限，範圍直接點；_ 代表照身分組
const prow = (p, t, o, v, ro, inh) => `<fieldset class="pr1"><legend>${t}</legend><div class="seg">${(inh !== undefined ? [['_', `照身分組（${SCP[inh]}）`]] : []).concat(o.map(k => [k, SCP[k]])).map(([k, l]) => `<label><input type="radio" name="p-${p}" value="${k}" ${k === v ? 'checked' : ''} ${ro ? 'disabled' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>`;

function accDlg(a) {
  const nw = !a, v = a || { name: '', id: '', role: rf && rf !== 'root' ? rf : 'student', unit: '', active: true, until: '', acts: [], perms: {}, classes: [] }, self = v.role === 'root'; let as = [...v.acts];
  const orgs = accs.filter(x => ORGS.includes(x.role)), o1 = l => l.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('');
  const chips = () => `${as.map(k => `<button type="button" class="btn" data-asx="${esc(k)}" aria-label="移除${esc(nm(k))}">${esc(nm(k))}${ic('x', 18)}</button>`).join('')}<span class="sel"><select id="asN" aria-label="加入單位或社團"><option value="">加入單位或社團</option>${o1(orgs.filter(x => !as.includes(x.id)))}</select>${ic('down', 16)}</span>`;
  const perms = r => PERM.filter(x => x[0] !== 'root' || self).map(([p, t, o]) => prow(p, t, o, v.perms[p] ?? '_', self, R(r).perms[p] || '')).join('');
  $('#dBigB').innerHTML = `<form id="aF"><div class="dh2"><h2 id="bigT">${nw ? '新增帳號' : esc(v.name)}</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="dlgs stack">
  <div class="f2"><label class="fl"><span class="s13">名稱</span><input class="tin" name="n" value="${esc(v.name)}" maxlength="40" autocomplete="off"></label><label class="fl"><span class="s13">帳號</span><input class="tin" name="id" value="${esc(v.id)}" autocomplete="off" ${nw ? '' : 'readonly'}></label></div>
  <div class="f2"><label class="fl"><span class="s13">身分組</span><span class="sel"><select name="r" ${self ? 'disabled' : ''}>${roles.filter(r => r.k !== 'root' || self).map(r => `<option value="${r.k}" ${r.k === v.role ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>${ic('down', 16)}</span></label><label class="fl"><span class="s13">上級或所屬單位</span><span class="sel"><select name="u"><option value="">沒有</option>${orgs.filter(x => x.id !== v.id).map(x => `<option value="${esc(x.id)}" ${x.id === v.unit ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>${ic('down', 16)}</span></label></div>
  <div class="f2"><label class="fl"><span class="s13">狀態</span><span class="sel"><select name="st" ${self ? 'disabled' : ''}><option value="1">啟用</option><option value="" ${v.active ? '' : 'selected'}>停用</option></select>${ic('down', 16)}</span></label><label class="fl"><span class="s13">有效期限（不填就是沒有期限）</span><input class="tin" type="date" name="until" value="${esc(v.until)}" ${self ? 'disabled' : ''}></label></div>
  <label class="fl" id="aC" ${['teacher', 'ta'].includes(v.role) ? '' : 'hidden'}><span class="s13">負責的班級（課號，用空白分開）</span><input class="tin" name="c" value="${esc(v.classes.join(' '))}" autocomplete="off"></label>
  <label class="fl"><span class="s13">${nw ? '初始密碼（至少 10 個字）' : '重設密碼（不改就留空，至少 10 個字）'}</span><input class="tin" type="password" name="pw" autocomplete="new-password"></label>
  ${ORGS.includes(v.role) || self ? '' : `<div class="fl" id="asW"><h3>可以代表的單位或社團</h3><p class="s13">登入後可以切換成這些身分發公告、收訊息和管理表單。</p><div class="row" id="asB">${chips()}</div></div>`}
  <div class="fl"><h3>授權範圍</h3><div class="prs" id="aP">${perms(v.role)}</div></div></div><div class="df"><button class="btn" type="button" data-close>取消</button><button class="btn dk grow" type="submit">${nw ? '新增' : '儲存'}</button></div></form>`;
  const F = $('#aF'), body = x => ({ name: x.name, role: x.role, unit: x.unit || null, active: x.active, until: x.until || '', acts: x.acts, perms: x.perms, classes: x.classes });
  F.onchange = e => {
    if (e.target.name === 'r') { $('#aP').innerHTML = perms(e.target.value); $('#aC').hidden = !['teacher', 'ta'].includes(e.target.value); if ($('#asW')) $('#asW').hidden = ORGS.includes(e.target.value); }
    if (e.target.id === 'asN' && e.target.value) { as.push(e.target.value); $('#asB').innerHTML = chips(); $('#asN').focus(); }
  };
  F.onclick = e => { const b = e.target.closest('[data-asx]'); if (b) { as = as.filter(k => k !== b.dataset.asx); $('#asB').innerHTML = chips(); $('#asN').focus(); } };
  F.onsubmit = async e => {
    e.preventDefault(); const name = F.n.value.trim(), id = F.id.value.trim().toLowerCase(), pw = F.pw.value; if (!name || !id) return toast('名稱和帳號都要填'); if (nw && pw.length < 10) { F.pw.focus(); return toast('初始密碼至少 10 個字'); }
    const p = {}; for (const [k] of PERM) { const x = F.querySelector(`[name=p-${k}]:checked`)?.value; if (x !== undefined && x !== '_') p[k] = x; }
    const role = self ? 'root' : F.r.value, d = body({ name, role, unit: F.u.value, active: self || !!F.st.value, until: self ? '' : F.until.value, acts: ORGS.includes(role) ? [] : as, perms: self ? v.perms : p, classes: F.c.value.split(/[\s,，、]+/).filter(Boolean) }), old = a && body(a);
    if (pw) d.password = pw; const b = F.querySelector('[type=submit]'); b.disabled = true;
    const ok = await done(() => (nw ? api.createAccount({ ...d, id }) : api.updateAccount(a.id, d)), nw ? `已新增${name}` : `已更新${name}`, nw || pw ? null : () => api.updateAccount(a.id, old)); b.disabled = false; if (ok) $('#dBig').close();
  };
  showDlg($('#dBig'));
}
async function decide(r, ok) {
  const run = pw => done(() => api.decide(r.id, ok, pw), ok ? `已核准「${r.title}」` : `已退回「${r.title}」`);
  if (!ok) return ask('退回這個申請？', [`「${r.title}」會標成已退回，申請人要重新送出。`], '退回', () => run());
  if (r.kind !== 'account') return ask('核准這個申請？', [r.title, r.data.note || ''].filter(Boolean), '核准', () => run());
  formDlg(`核准「${r.title}」`, [['pw', '初始密碼（至少 10 個字）', '', 'password']], '核准並建立帳號', v => { if (v.pw.length < 10) { toast('初始密碼至少 10 個字'); return false; } return () => run(v.pw); }, `會建立帳號 ${esc(r.data.id)}${r.data.until ? `，期限到 ${r.data.until.replace(/-/g, '/')}` : ''}。`);
}
document.addEventListener('input', e => { if (e.target.id === 'aQ') { q = e.target.value; shown = 30; list(); } });
document.addEventListener('change', e => {
  const t = e.target; if (t.id === 'aR') { rf = t.value; shown = 30; return list(); }
  if (!t.closest?.('#acc') || !t.name?.startsWith('p-')) return;
  const r = R(rg), p = t.name.slice(2), old = r.perms[p] || '', n = PERM.find(x => x[0] === p)[1], set = (v, w) => api.updateRole(r.k, { perms: { [p]: v }, text: `${r.name}：${n}由「${SCP[w]}」改為「${SCP[v]}」` }), v = t.value;
  done(() => set(v, old), `${r.name}：${n}改成「${SCP[v]}」`, () => set(old, v));
});
document.addEventListener('click', e => {
  if (!e.target.closest?.('#acc')) return; const T = s => e.target.closest(s); let b;
  if (b = T('[data-at]')) { tab = b.dataset.at; history.replaceState(history.state, '', '#admin' + (tab === 'acc' ? '' : '/' + tab)); draw(); return $(`#acc [data-at=${tab}]`).focus(); }
  if (b = T('[data-rg]')) { rg = b.dataset.rg; draw(); return $(`#acc [data-rg="${rg}"]`).focus({ preventScroll: true }); }
  if (b = T('[data-aul]')) return done(() => api.updateAccount(b.dataset.aul, { unlock: true }), `已解除${nm(b.dataset.aul)}的鎖定`);
  if (b = T('[data-aed]')) return accDlg(A(b.dataset.aed)); if (T('[data-anew]')) return accDlg();
  if (b = T('[data-rok],[data-rno]')) return decide(reqs.find(r => r.id === (b.dataset.rok || b.dataset.rno)), !!b.dataset.rok);
  if (T('[data-rnew]')) return formDlg('新增身分組', [['n', '名稱', ''], ['d', '說明', ''], ['f', '授權先照著', 'student', 'sel', roles.filter(r => r.k !== 'root').map(r => [r.k, r.name])]], '新增', async v => { if (!v.n.trim()) { toast('請寫名稱'); return false; } rg = (await api.createRole({ name: v.n.trim(), descr: v.d.trim(), from: v.f })).k; await load(); draw(); toast(`已新增「${v.n.trim()}」`); });
  if (T('[data-rren]')) { const r = R(rg); return formDlg('名稱與說明', [['n', '名稱', r.name], ['d', '說明', r.descr, 'area']], '儲存', async v => { if (!v.n.trim()) { toast('請寫名稱'); return false; } await api.updateRole(r.k, { name: v.n.trim(), descr: v.d.trim() }); await load(); draw(); toast('已更新'); }); }
  if (T('[data-rdel]')) { const r = R(rg); return ask(`刪除「${r.name}」？`, ['目前沒有帳號用這個身分組。刪除後要重新建立才能再用。'], '刪除', () => done(() => api.deleteRole(r.k), `已刪除「${r.name}」`)); }
});
addEventListener('scroll', () => { const l = $('#aL'); if (l?.checkVisibility() && l.children.length >= shown && l.getBoundingClientRect().bottom < innerHeight + 600) { shown += 30; list(); } }, { passive: true });
