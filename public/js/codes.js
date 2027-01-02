// 系所與學制的代碼對應。public/data/codes.json 是預存的代碼與名稱，只當建議：管理者確認並儲存後才會用在網站上。
import { api } from './api.js';
import { esc } from './util.js';
import { CAT } from './catalog.js';

let KV = { depts: {}, systems: {}, moreDepts: [], moreSystems: [] },
  loading = null;
export const loadCodes = () =>
  (loading ||= api
    .staticData('codes')
    .then(d => {
      KV = d;
    })
    .catch(e => {
      loading = null;
      throw e;
    }));

const KIND = {
  depts: { name: '系所', len: 2, more: 'moreDepts', of: c => c.dept.slice(0, 2), help: '系所代碼的前兩碼，例如 11140 的 11。' },
  systems: { name: '學制', len: 1, more: 'moreSystems', of: c => c.dept[3] || '', help: '系所代碼的第四碼，例如 11140 的 4。' },
};
const row = (kind, k, v, hint) =>
  `<div class="cdr"><b class="num">${esc(k)}</b><input class="tin" name="${kind}:${esc(k)}" data-code="${esc(k)}" list="cd-${kind}" maxlength="40" value="${esc(v)}" aria-label="${KIND[kind].name}代碼 ${esc(k)} 的名稱" placeholder="選一個名稱或自己輸入"><span class="s13">${hint}</span></div>`;

// 要對應的代碼：已經存的，加上課表裡出現的；還沒匯入課表時列出預存的全部
export function codesHTML(kind, saved) {
  const K = KIND[kind],
    use = new Map();
  for (const c of CAT) {
    const k = K.of(c);
    if (k) use.set(k, [...(use.get(k) || []), c]);
  }
  const keys = [...new Set([...Object.keys(saved), ...(use.size ? use.keys() : Object.keys(KV[kind]))])].sort();
  const hint = k => {
    const l = use.get(k),
      names = l ? [...new Set(l.map(c => c.name))].slice(0, 3).map(esc).join('、') : '';
    const from = saved[k] ? '' : KV[kind][k] ? '預存的名稱，儲存後生效。' : '預存列表裡沒有這個代碼。';
    return from + (l ? `${l.length} 門課，例如${names}` : use.size ? '目前的課表沒有用到' : '');
  };
  return `<fieldset class="cds" data-kind="${kind}"><legend>${K.name}</legend><p class="s13">${K.help}名稱可以從列表選，也可以自己輸入，清空就不使用。</p>
  <datalist id="cd-${kind}">${[...new Set([...Object.values(KV[kind]), ...KV[K.more]])].map(x => `<option value="${esc(x)}">`).join('')}</datalist>
  ${keys.map(k => row(kind, k, saved[k] || KV[kind][k] || '', hint(k))).join('')}
  <div class="cdr"><input class="tin" data-newk maxlength="${K.len}" aria-label="新增${K.name}代碼" placeholder="代碼"><input class="tin" data-newv list="cd-${kind}" maxlength="40" aria-label="新增${K.name}名稱" placeholder="其他代碼的名稱"><span></span></div></fieldset>`;
}
export function readCodes(form, kind) {
  const K = KIND[kind],
    box = form.querySelector(`[data-kind="${kind}"]`),
    out = {};
  for (const i of box.querySelectorAll('[data-code]')) if (i.value.trim()) out[i.dataset.code] = i.value.trim();
  const k = box.querySelector('[data-newk]').value.trim().toUpperCase(),
    v = box.querySelector('[data-newv]').value.trim();
  if (!k && !v) return out;
  if (!new RegExp(`^[0-9A-Z]{${K.len}}$`).test(k) || !v) throw new Error(`新增${K.name}要填 ${K.len} 碼的代碼和名稱`);
  if (out[k]) throw new Error(`${K.name}代碼 ${k} 已經在列表裡`);
  return { ...out, [k]: v };
}
