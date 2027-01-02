// 提示、對話框與小表單：課表、找課、單位與管理頁共用
import { esc, ic } from './util.js';

export const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)];
export const copyOf = o => JSON.parse(JSON.stringify(o));

// 底下的提示，可以附「復原」和一個連結
let toastT;
export function toast(text, undo, go, label = '復原') {
  const el = $('#toast');
  clearTimeout(toastT);
  el.innerHTML = `<span>${esc(text)}</span>`;
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => {
      undo();
      el.hidePopover();
    };
    el.append(b);
  }
  if (go) {
    const a = document.createElement('a');
    a.href = go[1];
    a.textContent = go[0];
    el.append(a);
  }
  // 對話框開著的時候重新打開一次，提示才會蓋在對話框上面
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
  toastT = setTimeout(() => el.matches(':popover-open') && el.hidePopover(), undo || go ? 6000 : 3200);
}
export async function copy(text, ok) {
  try {
    await navigator.clipboard.writeText(text);
    toast(ok);
  } catch {
    const t = document.createElement('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t);
    t.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {}
    t.remove();
    toast(done ? ok : '瀏覽器不允許複製，請手動選取文字');
  }
}
export const showDlg = d => {
  if (!d.open) d.showModal();
};
document.addEventListener('click', e => {
  const d = e.target.closest?.('dialog');
  if (d && (e.target === d || e.target.closest('[data-close]'))) d.close();
});

// 小表單。欄位是 [名稱, 標籤, 目前值, 種類, 選項]；ok 回傳 false 表示先不要關
let formOk;
export function formDlg(title, fields, okText, ok, note = '') {
  formOk = ok;
  $('#fmT').textContent = title;
  $('#fmB').innerHTML =
    (note ? `<p class="s13">${note}</p>` : '') +
    fields
      .map(
        ([k, l, v, t, o]) =>
          `<label class="fl"><span class="s13">${l}</span>${t === 'area' ? `<textarea name="${k}">${esc(v)}</textarea>` : t === 'sel' ? `<span class="sel"><select name="${k}">${o.map(([a, b]) => `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>${ic('down', 16)}</span>` : `<input class="tin" name="${k}" type="${t || 'text'}" value="${esc(v)}">`}</label>`,
      )
      .join('');
  $('#fmOk').textContent = okText;
  showDlg($('#dForm'));
}
let askOk;
// 不能復原或影響別人的動作，先說清楚會發生什麼事
export function ask(t, lines, ok, fn) {
  askOk = fn;
  $('#akT').textContent = t;
  $('#akB').innerHTML = lines.map(x => `<p>${esc(x)}</p>`).join('');
  $('#akO').textContent = ok;
  showDlg($('#dAsk'));
}
let wired = false;
export function wireDialogs() {
  if (wired) return;
  wired = true;
  $('#fm').addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('#fmOk');
    if (b.disabled) return;
    b.disabled = true;
    try {
      const r = await formOk(Object.fromEntries(new FormData(e.target)));
      if (r === false) return;
      $('#dForm').close();
      if (typeof r === 'function') r();
    } catch (err) {
      toast(err.message || '發生錯誤，請再試一次');
    } finally {
      b.disabled = false;
    }
  });
  $('#akO').onclick = async () => {
    $('#dAsk').close();
    try {
      await askOk();
    } catch (err) {
      toast(err.message || '發生錯誤，請再試一次');
    }
  };
}
