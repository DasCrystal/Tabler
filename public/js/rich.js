// 文字樣式工具列 <now-tb for="輸入框的 id">：訊息、公告、教材與筆記共用
import { ic, md } from './util.js';

const TB = [
  ['bold', '粗體'],
  ['em', '著重號'],
  ['strike', '刪除線'],
  ['head', '標題'],
  ['list', '清單'],
  ['ol', '編號'],
  ['task', '待辦清單'],
  ['quote', '引用'],
  ['code', '程式碼'],
  ['link', '連結'],
  ['table', '表格'],
];

// 換掉一段文字。用 execCommand 才能按 Ctrl+Z 復原；不支援時直接改
function put(ta, s, e, text, a, b) {
  ta.focus();
  ta.setSelectionRange(s, e);
  let ok = false;
  try {
    ok = document.execCommand('insertText', false, text);
  } catch {}
  if (!ok) {
    ta.setRangeText(text, s, e, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  ta.setSelectionRange(a, b);
}
export function fmt(ta, k) {
  const v = ta.value,
    s = ta.selectionStart,
    e = ta.selectionEnd,
    sel = v.slice(s, e);
  if (k === 'code' && sel.includes('\n')) return put(ta, s, e, '```\n' + sel + '\n```', s + 4, s + 4 + sel.length);
  const W = { bold: ['**', '粗體文字'], em: ['*', '要強調的字'], strike: ['~~', '刪掉的字'], code: ['`', '程式碼'] }[k];
  if (W) {
    const [m, ph] = W,
      n = m.length;
    if (sel && v.slice(s - n, s) === m && v.slice(e, e + n) === m) return put(ta, s - n, e + n, sel, s - n, e - n);
    const t = sel || ph;
    return put(ta, s, e, m + t + m, s + n, s + n + t.length);
  }
  if (k === 'link') {
    const [t, u] = /^https?:\S+$/.test(sel) ? ['連結文字', sel] : [sel || '連結文字', 'https://'],
      r = `[${t}](${u})`,
      onUrl = sel && u === 'https://';
    return put(ta, s, e, r, onUrl ? s + t.length + 3 : s + 1, onUrl ? s + r.length - 1 : s + 1 + t.length);
  }
  if (k === 'table') {
    const nl = s && v[s - 1] !== '\n' ? '\n\n' : '',
      t = nl + '| 項目 | 內容 |\n| --- | --- |\n|  |  |\n';
    return put(ta, s, e, t, s + nl.length + 2, s + nl.length + 4);
  }
  // 整行的樣式：再按一次就拿掉
  const a = v.lastIndexOf('\n', s - 1) + 1,
    i = v.indexOf('\n', e),
    z = i < 0 ? v.length : i,
    L = v.slice(a, z).split('\n');
  const P = { head: /^#{1,6} /, list: /^[-*] (?!\[)/, ol: /^\d+\. /, task: /^[-*] \[[ x]\] /i, quote: /^> / }[k],
    on = L.every(l => P.test(l)),
    any = /^(#{1,6} |[-*] \[[ x]\] |[-*] |\d+\. |> )/i;
  const r = L.map((l, n) =>
    on ? l.replace(P, '') : { head: '### ', list: '- ', ol: `${n + 1}. `, task: '- [ ] ', quote: '> ' }[k] + l.replace(any, ''),
  ).join('\n');
  put(ta, a, z, r, L.length > 1 ? a : a + r.length, a + r.length);
}

class NowTb extends HTMLElement {
  get ta() {
    return document.getElementById(this.getAttribute('for'));
  }
  connectedCallback() {
    if (this._on) return;
    this._on = true;
    this.innerHTML = `<div class="tb" role="toolbar" aria-label="文字樣式">${TB.map(([k, t]) => `<button type="button" data-fm="${k}" aria-label="${t}" title="${t}">${ic(k, 20)}</button>`).join('')}<button type="button" class="tbp" data-fv aria-pressed="false">預覽</button></div><div class="md tbv" hidden></div>`;
    this.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if ('fv' in b.dataset) return this.view(this.lastElementChild.hidden);
      this.view(false);
      fmt(this.ta, b.dataset.fm);
    });
  }
  view(on) {
    const v = this.lastElementChild,
      was = !v.hidden;
    if (on === was) return;
    v.hidden = !on;
    v.innerHTML = on ? md(this.ta.value) || '<p>還沒有內容。</p>' : '';
    this.ta?.classList.toggle('off', on);
    this.querySelector('[data-fv]').setAttribute('aria-pressed', on);
    if (!on) this.ta?.focus();
  }
}
customElements.define('now-tb', NowTb);

// Ctrl+B、Ctrl+K；清單換行時接著寫，空的那行再按一次就結束
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.tagName !== 'TEXTAREA' || e.isComposing || !t.id || !document.querySelector(`now-tb[for="${t.id}"]`)) return;
  if ((e.ctrlKey || e.metaKey) && ['b', 'k'].includes(e.key)) {
    e.preventDefault();
    return fmt(t, e.key === 'b' ? 'bold' : 'link');
  }
  if (e.key !== 'Enter' || e.defaultPrevented || t.selectionStart !== t.selectionEnd) return;
  const s = t.selectionStart,
    a = t.value.lastIndexOf('\n', s - 1) + 1,
    m = t.value.slice(a, s).match(/^(\s*)([-*] \[[ x]\] |[-*] |(\d+)\. |> )(.*)/i);
  if (!m) return;
  e.preventDefault();
  if (!m[4].trim()) return put(t, a, s, '', a, a);
  const n = '\n' + m[1] + (m[3] ? `${+m[3] + 1}. ` : m[2].replace(/\[x\]/i, '[ ]'));
  put(t, s, s, n, s + n.length, s + n.length);
});
