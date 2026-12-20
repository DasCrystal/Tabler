import { esc } from './dom.js';
import { ic } from './icons.js';

/**
 * 彈出頁與全頁的堆疊。每一層是一個物件，render() 回傳 {title, sub, tone, icon, act, body, cols, wide, full}。
 * 打開時在瀏覽器歷史加一筆，手機的「返回」也會關掉最上層。
 *
 * @param {HTMLElement} ov
 */
export function createSheets(ov) {
  const stack = [];
  let opener = null;

  const draw = () => {
    const top = stack.at(-1);
    if (!top) {
      ov.className = '';
      ov.innerHTML = '';
      return;
    }
    const o = top.render();
    const full = top.full;
    const keep = ov.querySelector('.sb')?.scrollTop || 0;
    ov.className = 'on' + (full ? ' full' : '');
    ov.innerHTML = `<div class="sheet${o.wide ? ' wide' : ''}${o.tone ? ' toned' : ''}${o.cols ? ' cols' : ''}"${o.tone ? ` style="--tone:${o.tone}"` : ''} role="dialog" aria-modal="true" aria-label="${esc(o.title)}">
<div class="sh">${full ? `<button class="ib" data-sheet="close" aria-label="返回">${ic('back')}</button>` : `<span>${ic(o.icon || 'doc')}</span>`}<div class="t"><h2>${esc(o.title)}</h2>${o.sub ? `<span class="s12">${esc(o.sub)}</span>` : ''}</div>${o.act || ''}${full ? '' : `<button class="ib" data-sheet="close" aria-label="關閉">${ic('x')}</button>`}</div>
<div class="sb">${o.cols ? `<div class="cw">${o.body}</div>` : o.body}</div></div>`;
    const sb = ov.querySelector('.sb');
    sb.scrollTop = top.restore ?? keep;
    top.restore = undefined;
    top.drawn?.(ov);
  };

  const pop = () => {
    stack.pop()?.closed?.();
    const top = stack.at(-1);
    if (top) {
      draw();
      top.reveal?.();
      ov.querySelector('[data-sheet=close]')?.focus({ preventScroll: true });
    } else {
      draw();
      opener?.focus?.({ preventScroll: true });
      opener = null;
    }
  };

  addEventListener('popstate', e => {
    const depth = e.state?.dbgSheet || 0;
    while (stack.length > depth) pop();
  });
  ov.addEventListener('click', e => {
    if (e.target === ov || e.target.closest('[data-sheet=close]')) history.back();
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && stack.length) history.back();
  });

  return {
    /** @param {{render: () => object, full?: boolean, drawn?: (ov: HTMLElement) => void, reveal?: () => void, closed?: () => void}} layer */
    open(layer) {
      if (!stack.length) opener = document.activeElement;
      else {
        stack.at(-1).restore = ov.querySelector('.sb')?.scrollTop || 0;
        if (stack.at(-1).full) layer.full = true; // 全頁上面開的也是全頁
      }
      stack.push(layer);
      history.pushState({ dbgSheet: stack.length }, '');
      draw();
      ov.querySelector('.sb').scrollTop = 0;
      ov.querySelector('[data-sheet=close]')?.focus({ preventScroll: true });
    },
    /** 關掉全部（回首頁） */
    closeAll() {
      if (stack.length) history.go(-stack.length);
    },
    redraw: draw,
    top: () => stack.at(-1) || null,
    depth: () => stack.length,
    layers: () => [...stack],
  };
}
