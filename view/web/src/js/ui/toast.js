import { esc } from './dom.js';

/** 底部提示，可以帶「復原」。 */
export function createToast(el) {
  let timer;
  let undo = null;
  el.addEventListener('click', e => {
    if (e.target.closest('[data-toast=undo]') && undo) {
      const fn = undo;
      undo = null;
      el.classList.remove('on');
      fn();
    }
  });
  return function toast(msg, onUndo) {
    undo = onUndo || null;
    el.innerHTML = `<span>${esc(msg)}</span>${onUndo ? '<button data-toast="undo">復原</button>' : ''}`;
    el.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('on'), onUndo ? 5000 : 2400);
  };
}
