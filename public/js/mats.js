// 教材：老師和助教放，依週次分組，可以先排好公開日期；學生另外有只有自己看得到的筆記
import { api } from './api.js';
import { esc, ic, md, clock, dayName, today } from './util.js';
import { $, toast, showDlg, formDlg } from './dlg.js';
import { myCourses, settled, openCatalog } from './course.js';
import { BY, short } from './catalog.js';

const store = () => window.Alpine.store('s'),
  teach = () => ['teacher', 'ta'].includes(store().role),
  WEEKS = () => store().weeks();
let L = [],
  N = {},
  cls = '',
  tab = 'mat',
  list = [],
  R = {},
  ni = '',
  editing = false,
  ed = null,
  seq = 0,
  saveT = 0;

export const matsBusy = () => editing;
export async function openMats(r) {
  const E = $('#matB'),
    s = store(),
    g = s.gen;
  if (!s.me) {
    E.innerHTML =
      '<div class="blk nada"><h2>登入後可以看教材</h2><p>老師放的講義、影片和連結，還有只有自己看得到的筆記，都在這裡。</p><button class="btn dk" type="button" data-login>登入</button></div>';
    return;
  }
  try {
    await settled();
    await openCatalog();
    const my = await myCourses(),
      c = await api.materialCounts(my.map(x => x.id));
    if (g !== s.gen) return;
    N = c.n;
    L = [...new Map([...my, ...(s.role === 'student' ? c.notes.map(id => BY.get(id)).filter(Boolean) : [])].map(x => [x.id, x])).values()];
    if (r?.arg) cls = r.arg;
    if (!L.some(x => x.id === cls)) cls = L[0]?.id || '';
    editing = false;
    await get();
  } catch (e) {
    s.err(e);
  }
}
async function get() {
  const n = ++seq;
  if (cls) {
    R = await api.materials(cls);
    if (n !== seq) return;
    list = R.materials;
    N[cls] = pub().length;
  }
  draw();
}
const pub = () => list.filter(m => !m.private).sort((a, b) => (b.week || 99) - (a.week || 99)),
  notes = () => list.filter(m => m.private);

function draw() {
  const E = $('#matB'),
    T = teach();
  if (!L.length) {
    E.innerHTML = `<div class="blk nada"><h2>${T ? '沒有負責的班級' : '還沒有課程'}</h2><p>${T ? '授課老師把你加為助教後，班級會出現在這裡。' : '把課加進課表後，教材會出現在這裡。'}</p>${T ? '' : '<a class="btn dk" href="#courses">去找課</a>'}</div>`;
    return;
  }
  const c = BY.get(cls),
    st = store().role === 'student',
    can = R.canPost,
    note = st && tab === 'note',
    g = new Map(),
    tas = (R.tas || []).filter(t => t.on);
  for (const m of pub()) {
    const k = m.week ? `第 ${m.week} 週` : '整學期';
    g.has(k) || g.set(k, []);
    g.get(k).push(m);
  }
  E.innerHTML = `<nav class="mls" aria-label="課程">${L.map(x => `<button type="button" data-mc="${x.id}" aria-pressed="${x.id === cls}"><b>${esc(x.name)}</b><span class="s13">${esc(T ? x.cls : short(x.teacher))}　${N[x.id] ? `${N[x.id]} 份教材` : '還沒有教材'}</span></button>`).join('')}</nav>
  <div class="mbd"><div class="fbar"><h2>${esc(c.name)}</h2><label class="sel msel"><span class="vh">課程</span><select id="mSel">${L.map(x => `<option value="${x.id}" ${x.id === cls ? 'selected' : ''}>${esc(x.name)}${T ? `　${esc(x.cls)}` : ''}（${N[x.id] || 0}）</option>`).join('')}</select>${ic('down', 16)}</label><div class="df">${st ? `<div class="seg" role="group" aria-label="內容"><button type="button" data-mt="mat" aria-pressed="${!note}">教材</button><button type="button" data-mt="note" aria-pressed="${note}">我的筆記</button></div>` : ''}<button class="btn" type="button" data-course="${esc(cls)}">教學計劃</button>${can ? `<button class="btn dk" type="button" data-mnew>${ic('plus')}放教材</button>` : ''}</div></div>
  ${can ? `<p class="tar"><span>助教：${tas.length ? esc(tas.map(t => t.name).join('、')) : '還沒有'}</span>${R.canTa ? '<button type="button" class="tl" data-mta>修改助教</button>' : ''}</p>` : ''}
  ${note ? noteHTML() : [...g].map(([k, l]) => `<section class="mwk"><h3>${k}</h3><div>${l.map(m => `<article class="mt"><div class="mth"><h4>${esc(m.title)}</h4>${can ? `<button type="button" class="ib" data-med="${m.id}" aria-label="修改${esc(m.title)}">${ic('edit')}</button><button type="button" class="ib" data-mdel="${m.id}" aria-label="刪除${esc(m.title)}">${ic('trash')}</button>` : ''}</div>${m.md ? `<div class="md">${md(m.md)}</div>` : ''}${m.att.length ? `<now-files data-f="${m.id}"></now-files>` : ''}<p class="s13">${esc(m.ownerName || '')}　${clock(m.at)}${m.openOn > today() ? `　<b>${dayName(m.openOn)} 才會公開</b>` : ''}</p></article>`).join('')}</div></section>`).join('') || `<div class="blk nada"><h2>還沒有教材</h2><p>${can ? '講義、影片、連結都可以放，也可以先排好公開的日期。' : '老師或助教放上來之後，會出現在這裡。'}</p></div>`}</div>`;
  for (const f of E.querySelectorAll('[data-f]')) f.files = list.find(m => m.id === f.dataset.f).att;
}
function noteHTML() {
  const l = notes(),
    n = l.find(x => x.id === ni) || l[0];
  ni = n?.id || '';
  return `<div class="blk note"><div class="fbar"><div class="seg" role="group" aria-label="筆記">${l.map(x => `<button type="button" data-ni="${x.id}" aria-pressed="${x === n}">${esc(x.title)}</button>`).join('')}</div><button class="btn" type="button" data-n="new">${ic('plus')}新增筆記</button></div>
  ${n ? `${editing ? `<label class="vh" for="nT">標題</label><input class="tin ti" id="nT" value="${esc(n.title)}" maxlength="80"><div><now-tb for="nB"></now-tb><textarea id="nB" aria-label="內容" placeholder="寫下重點">${esc(n.md)}</textarea></div>` : `<div class="ed md">${md(n.md) || '<p>還沒有內容，按「編輯」開始寫。</p>'}</div>`}${n.att.length ? `<now-files data-f="${n.id}"></now-files>` : ''}<div class="bh"><p class="s13" data-s="flex:1">${clock(n.at)} 編輯，只有自己看得到</p>${editing ? '' : `<button class="btn" type="button" data-n="del">${ic('trash')}刪除</button>`}<button class="btn ${editing ? 'dk' : ''}" type="button" data-n="edit">${editing ? '完成' : `${ic('edit')}編輯`}</button></div>` : '<p>還沒有筆記。</p>'}</div>`;
}
// 筆記邊寫邊存：停下來一秒就存一次
async function saveNote() {
  clearTimeout(saveT);
  const n = notes().find(x => x.id === ni);
  if (!n?.dirty) return;
  n.dirty = false;
  try {
    await api.updateMaterial(n.id, { title: n.title.trim() || '未命名', md: n.md, week: n.week, keep: n.att.map(a => a.id || a.name) });
    n.at = new Date().toISOString();
  } catch (e) {
    n.dirty = true;
    toast(`筆記沒有存成功：${e.message}`);
  }
}
async function change(fn) {
  try {
    await fn();
    await get();
  } catch (e) {
    toast(e.message);
  }
}
const removed = (m, t) => toast(t, () => change(() => api.updateMaterial(m.id, { back: true })));

function matDlg(m) {
  const wk = store().week(),
    v = m || { week: wk, title: '', md: '', openOn: '' };
  ed = { id: m?.id, att: [...(m?.att || [])], up: 0 };
  $('#dBigB').innerHTML =
    `<form id="mF"><div class="dh2"><h2 id="bigT">${m ? '修改教材' : '放教材'}</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="dlgs stack"><div class="f2"><label class="fl"><span class="s13">標題</span><input class="tin" name="t" value="${esc(v.title)}" maxlength="80" autocomplete="off" required></label><label class="fl"><span class="s13">週次</span><span class="sel"><select name="w"><option value="0">整學期</option>${Array.from({ length: WEEKS() }, (_, i) => `<option value="${i + 1}" ${i + 1 === v.week ? 'selected' : ''}>第 ${i + 1} 週${i + 1 === wk ? '（本週）' : ''}</option>`).join('')}</select>${ic('down', 16)}</span></label></div>
  <div class="fl"><label class="s13" for="mTx">說明</label><now-tb for="mTx"></now-tb><textarea id="mTx" name="md">${esc(v.md)}</textarea></div>
  <div class="fl"><span class="s13">檔案</span><div class="mda" id="mAtt"><now-files edit></now-files><span class="s13" hidden>上傳中…</span></div><label class="btn" for="mFile">${ic('clip')}加入檔案</label><input class="vh" id="mFile" type="file" multiple></div>
  <div class="f2"><label class="fl"><span class="s13">公開日期（不填就是現在）</span><input class="tin" type="date" name="on" value="${esc(v.openOn)}"></label>${m || !store().can('notify') ? '' : '<label class="chk mab"><input type="checkbox" name="no" checked>傳訊息通知學生</label>'}</div></div><div class="df"><button class="btn" type="button" data-close>取消</button><button class="btn dk grow" type="submit">${m ? '儲存' : '放上去'}</button></div></form>`;
  drawAtt();
  showDlg($('#dBig'));
  $('#mF').t.focus();
}
const drawAtt = () => {
  const b = $('#mAtt');
  if (!b) return;
  b.firstChild.files = ed.att;
  b.lastChild.hidden = !ed.up;
  b.hidden = !ed.att.length && !ed.up;
};

document.addEventListener('act', e => {
  if (e.target.closest?.('#mAtt')) {
    ed.att = ed.att.filter(a => a.id !== e.detail.id);
    drawAtt();
  }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'mSel') {
    await saveNote();
    cls = e.target.value;
    ni = '';
    editing = false;
    await get().catch(x => toast(x.message));
    $('#mSel').focus();
  }
  if (e.target.id === 'mFile') {
    const mine = ed;
    for (const f of [...e.target.files]) {
      mine.up++;
      drawAtt();
      try {
        mine.att.push(await api.upload(f));
      } catch (x) {
        toast(x.message);
      }
      mine.up--;
      if (mine === ed) drawAtt();
    }
    if (e.target.isConnected) e.target.value = '';
  }
});
document.addEventListener('input', e => {
  if (!['nT', 'nB'].includes(e.target.id)) return;
  const n = notes().find(x => x.id === ni);
  if (!n) return;
  n[e.target.id === 'nT' ? 'title' : 'md'] = e.target.value;
  n.dirty = true;
  clearTimeout(saveT);
  saveT = setTimeout(saveNote, 1000);
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'mF') return;
  e.preventDefault();
  const f = e.target,
    t = f.t.value.trim(),
    c = BY.get(cls);
  if (ed.up) return toast('檔案還在上傳，請等一下');
  const had = new Set((list.find(m => m.id === ed.id)?.att || []).map(a => a.id || a.name)),
    body = {
      title: t,
      week: +f.w.value,
      md: f.md.value.trim(),
      openOn: f.on.value,
      att: ed.att.filter(a => !had.has(a.id || a.name)).map(a => a.id),
    },
    b = f.querySelector('[type=submit]');
  b.disabled = true;
  try {
    const r = ed.id
      ? await api.updateMaterial(ed.id, { ...body, keep: ed.att.map(a => a.id || a.name).filter(x => had.has(x)) })
      : await api.createMaterial({ ...body, cls, tell: f.no?.checked ? `**${c.name}** 有新教材：${t}` : '' });
    $('#dBig').close();
    await get();
    toast(
      f.on.value > today()
        ? `已排好，${dayName(f.on.value)} 公開`
        : r.sent
          ? `已放上去，也通知了 ${r.sent} 位學生`
          : ed.id
            ? '已儲存'
            : '已放上去',
    );
  } catch (x) {
    b.disabled = false;
    toast(x.message);
  }
});
document.addEventListener('click', async e => {
  if (!e.target.closest?.('#matB')) return;
  const T = s => e.target.closest(s);
  let b;
  if ((b = T('[data-mc]'))) {
    await saveNote();
    cls = b.dataset.mc;
    ni = '';
    editing = false;
    await get().catch(x => toast(x.message));
    return $(`[data-mc="${cls}"]`)?.focus({ preventScroll: true });
  }
  if ((b = T('[data-mt]'))) {
    await saveNote();
    tab = b.dataset.mt;
    editing = false;
    draw();
    return $(`[data-mt=${tab}]`).focus();
  }
  if ((b = T('[data-ni]'))) {
    await saveNote();
    ni = b.dataset.ni;
    editing = false;
    return draw();
  }
  if ((b = T('[data-n]'))) {
    const a = b.dataset.n;
    if (a === 'edit') {
      if (editing) await saveNote();
      editing = !editing;
      draw();
      if (editing) $('#nB').focus();
    }
    if (a === 'new') {
      await saveNote();
      await change(async () => {
        ni = (await api.createMaterial({ cls, private: true, title: '新筆記', md: '' })).id;
        editing = true;
      });
      $('#nT')?.select();
    }
    if (a === 'del') {
      const n = notes().find(x => x.id === ni);
      await change(() => api.deleteMaterial(n.id));
      removed(n, '已刪除筆記');
    }
    return;
  }
  if (T('[data-mnew]')) return matDlg();
  if ((b = T('[data-med]'))) return matDlg(list.find(m => m.id === b.dataset.med));
  if ((b = T('[data-mdel]'))) {
    const m = list.find(x => x.id === b.dataset.mdel);
    await change(() => api.deleteMaterial(m.id));
    return removed(m, `已刪除「${m.title}」`);
  }
  if (T('[data-mta]')) {
    const old = R.tas.filter(t => t.on).map(t => t.id),
      set = ids => change(() => api.setTas(cls, ids));
    formDlg(
      '修改助教',
      [
        [
          'n',
          '助教姓名，用頓號分開',
          R.tas
            .filter(t => t.on)
            .map(t => t.name)
            .join('、'),
        ],
      ],
      '儲存',
      async v => {
        const ns = v.n
            .split(/[、,，]/)
            .map(x => x.trim())
            .filter(Boolean),
          f = ns.map(n => R.tas.find(t => t.name === n || t.id === n)),
          miss = ns.filter((_, i) => !f[i]);
        if (miss.length) {
          toast(`找不到助教帳號：${miss.join('、')}。請先請系統管理建立帳號`);
          return false;
        }
        await set(f.map(t => t.id));
        toast('已更新助教', () => set(old));
      },
      `助教可以在這個班放教材、通知學生。不會看到成績，也不能改課程資料。${R.tas.length ? `可以加入的助教：${esc(R.tas.map(t => t.name).join('、'))}。` : ''}`,
    );
  }
});
