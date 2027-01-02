// 申請：要系統管理者核准的事，例如代表單位、跑馬燈、新社團。左邊是送出過的申請，右邊是新的申請
import { api } from './api.js';
import { esc, ic, rel } from './util.js';
import { $, toast, ask } from './dlg.js';

const store = () => window.Alpine.store('s'),
  ST = { pending: '等待核准', approved: '已核准', rejected: '沒有通過' };
let list = [],
  kind = '';

const sources = (s, roles) => Object.values(s.sources).filter(x => roles.includes(x.role));
// 這個帳號可以送哪些申請
function kinds(s) {
  const src = s.isSource,
    me = s.me,
    mine = src ? [me.id] : s.acts.map(a => a.id),
    led = sources(s, ['club', 'coop']).filter(x => mine.includes(x.id));
  return [
    !src && {
      k: 'act',
      t: '代表單位或社團',
      d: '核准後，可以用這個單位或社團的身分發公告、回訊息和管理表單。',
      f: [
        [
          'unit',
          '單位或社團',
          'sel',
          sources(s, ['unit', 'club', 'coop'])
            .filter(x => !mine.includes(x.id))
            .map(x => [x.id, x.name]),
        ],
      ],
    },
    led.length && {
      k: 'swap',
      t: '更換負責人',
      d: '核准後，你就不能再代表這個社團或合作單位，改由新的負責人代表。',
      f: [
        ['unit', '社團或合作單位', 'sel', led.map(x => [x.id, x.name])],
        ['to', '新負責人的帳號（例如學號）', 'text'],
      ],
    },
    {
      k: 'account',
      t: '新增社團或合作單位',
      d: '核准後會建立一個帳號，負責人在帳戶選單切換過去使用，不需要另外的密碼。',
      f: [
        [
          'role',
          '種類',
          'sel',
          [
            ['club', '社團'],
            ['coop', '合作單位'],
          ],
        ],
        ['name', '名稱', 'text'],
        ['id', '帳號（英文小寫、數字和 . _ -）', 'text'],
        ['lead', '負責人的帳號', 'text', me.real?.id || (src ? '' : me.id)],
      ],
    },
    s.can('post') && !s.can('pin') && { k: 'pin', t: '使用公告跑馬燈', d: '核准後，發布公告時可以同時放進頁首的跑馬燈。', f: [] },
    (s.can('post') || s.can('form')) &&
      !s.can('ext') && { k: 'ext', t: '開放給校外人士', d: '核准後，公告和表單可以讓沒有登入的人看到。', f: [] },
  ].filter(Boolean);
}
const field = ([n, l, t, o]) =>
  `<label class="fl"><span class="s13">${l}</span>${t === 'sel' ? `<span class="sel"><select name="${n}">${o.map(([v, x]) => `<option value="${esc(v)}">${esc(x)}</option>`).join('')}</select>${ic('down', 16)}</span>` : `<input class="tin" name="${n}" maxlength="40" autocomplete="off" autocapitalize="none" value="${esc(o || '')}" required>`}</label>`;
const row = r =>
  `<div class="blk apr"><div class="fbar"><h3>${esc(r.title)}</h3><b class="${r.status === 'rejected' ? 'cl2' : ''}">${ST[r.status]}</b></div><p>${esc(r.data.note || '')}</p>${r.reply ? `<p>退回原因：${esc(r.reply)}</p>` : ''}<div class="fbar"><span class="s13">${rel(r.at)}送出${r.doneAt ? `，${rel(r.doneAt)}處理` : ''}</span>${r.status === 'pending' ? `<button type="button" class="btn" data-apx="${esc(r.id)}">取消申請</button>` : ''}</div></div>`;

export async function openApply(r) {
  const s = store(),
    g = s.gen,
    E = $('#apl');
  if (!s.me) {
    E.innerHTML = '<div class="nada"><h2>登入後可以送出申請</h2><button class="btn dk" type="button" data-aplin>登入</button></div>';
    return;
  }
  if (s.role === 'root') {
    E.innerHTML = '<p>root 可以直接修改，不用送申請。別人的申請在「帳號與身分」。</p><p><a class="btn dk" href="#admin/req">看申請</a></p>';
    return;
  }
  const K = kinds(s);
  kind = K.some(x => x.k === r.arg) ? r.arg : K[0].k;
  try {
    list = (await api.myRequests()).requests;
    if (g === s.gen) draw();
  } catch (e) {
    s.err(e);
  }
}
function draw() {
  const s = store(),
    K = kinds(s),
    c = K.find(x => x.k === kind) || K[0];
  $('#apl').innerHTML =
    `<div class="agp"><section class="stack" aria-label="送出過的申請">${list.map(row).join('') || '<p>還沒有送出過申請。</p>'}</section>
  <form class="blk stack" id="aplF"><h2>新的申請</h2><label class="fl"><span class="s13">想申請什麼</span><span class="sel"><select id="aplK">${K.map(x => `<option value="${x.k}" ${x === c ? 'selected' : ''}>${x.t}</option>`).join('')}</select>${ic('down', 16)}</span></label>
  <p class="s13">${c.d}</p>${c.f.map(field).join('')}<label class="fl"><span class="s13">申請原因</span><textarea class="tin" name="note" rows="4" minlength="5" maxlength="300" required></textarea></label><button class="btn dk" type="submit">送出申請</button></form></div>`;
}
document.addEventListener('change', e => {
  if (e.target.id !== 'aplK') return;
  kind = e.target.value;
  history.replaceState(history.state, '', '#apply/' + kind);
  draw();
  $('#aplK').focus();
});
document.addEventListener('submit', async e => {
  if (!e.target.matches('#aplF')) return;
  e.preventDefault();
  const b = e.target.querySelector('[type=submit]');
  if (b.disabled) return;
  b.disabled = true;
  try {
    await api.createRequest({ ...Object.fromEntries(new FormData(e.target)), kind });
    list = (await api.myRequests()).requests;
    draw();
    toast('申請已送出，處理好會用訊息通知你');
  } catch (err) {
    toast(err.message);
    b.disabled = false;
  }
});
document.addEventListener('click', e => {
  if (e.target.closest?.('[data-aplin]')) return store().needLogin();
  const b = e.target.closest?.('[data-apx]');
  if (!b) return;
  const r = list.find(x => x.id === b.dataset.apx);
  ask('取消這件申請？', [r.title], '取消申請', async () => {
    await api.cancelRequest(r.id);
    list = list.filter(x => x !== r);
    draw();
    toast('申請已取消');
  });
});
