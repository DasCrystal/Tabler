// 載入中與載入失敗的畫面。資料還沒到時，先放一塊差不多大小、寫著「載入中…」的佔位，內容到了直接換掉，版面不會跳動
import { esc } from './util.js';

const box = (h, t = '', c = '') => `<div class="ldb${c && ' ' + c}" data-s="height:${h}px"${t ? '' : ' aria-hidden="true"'}>${t}</div>`;
const L = '載入中…',
  many = (n, h, t = L, c) => [...Array(n)].map((_, i) => box(h, i ? '' : t, c)).join('');
const KIND = {
  list: () => many(8, 72),
  posts: () => many(3, 420),
  two: () => `<div class="fmc"><section>${box(44, L)}${many(6, 72, '')}</section><section>${box(44, L)}${many(6, 72, '')}</section></div>`,
  side: () => `<div class="agp"><div class="ld">${many(6, 120)}</div>${box(420, L)}</div>`,
  mats: () => `<div>${many(6, 68)}</div><div>${box(44, L)}${many(4, 180, '')}</div>`,
  board: () => `${box(44, L)}<div class="tt"><div class="ld">${box(760, L)}</div><div class="ld">${box(320, L)}${box(280)}</div></div>`,
  form: () => `${box(120, L)}${many(5, 104, '')}`,
  days: () => many(5, 200),
  unit: () => `${box(160, L)}<div class="ug"><section>${many(5, 72)}</section><section>${many(5, 56)}</section></div>`,
  aside: () => many(6, 56),
};
export const skel = kind => `<div class="ld ld-${kind}" role="status">${KIND[kind]()}</div>`;
const quad = `<div class="bh"><h2>${L}</h2></div><div class="qb" role="status" aria-label="載入中">${'<i class="ldr" aria-hidden="true"></i>'.repeat(4)}</div>`;
export const quads = () => Array(4).fill(quad);

// 在 el 放佔位。同一個帳號、同一份內容（key）已經畫過就不動，回到看過的頁面時先看到舊內容，不會閃一下
export function hold(el, kind, key = '', head = '', force = false) {
  const k = `${window.Alpine?.store('s')?.gen || 0}|${key}`;
  if (!el || (!force && el._hold === k && !el.querySelector('.ldf'))) return;
  el._hold = k;
  el.dataset.hold = '';
  el.innerHTML = head + skel(kind);
}

// 沒有載入成功：把還在等的佔位換成原因和「再試一次」，不要一直停在載入中
export const failHTML = msg =>
  `<div class="ldf" role="alert"><p>沒有載入成功：${esc(msg)}</p><button class="btn" type="button" data-retry>再試一次</button></div>`;
export function failed(msg) {
  let first = true;
  for (const el of document.querySelectorAll('[data-hold]')) {
    if (!el.checkVisibility()) continue;
    for (const x of el.querySelectorAll('.ld'))
      if (x.isConnected && !x.parentElement.closest('.ld')) {
        if (first) x.outerHTML = failHTML(msg);
        else x.remove();
        first = false;
      }
  }
}
document.addEventListener('click', e => {
  if (!e.target.closest?.('[data-retry]')) return;
  const s = window.Alpine.store('s');
  if (s.ready) window.dispatchEvent(new Event('now:reload'));
  else s.start();
});
