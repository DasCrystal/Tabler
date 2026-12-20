import { errorText } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { createSheets } from '../ui/sheet.js';
import { createToast } from '../ui/toast.js';
import { createTheme } from '../ui/theme.js';
import { installAccount } from './account.js';
import { installCourses } from './courses.js';
import { installFeed } from './feed.js';
import { installHome } from './home.js';
import { installPlan } from './plan.js';
import { installQuery } from './query.js';
import { installStudent } from './student.js';

/**
 * 學生與教職員用的 App（排版 C：今天首頁）。
 *
 * View 只透過 call(操作, 輸入) 和 Controller 溝通，不知道資料存在哪裡、由哪個 Model 回答。
 * 畫面狀態（篩選條件、選到哪一格）留在 View；資料每次都向 Controller 要。
 *
 * @param {object} deps
 * @param {(op: string, input?: object) => Promise<any>} deps.call Controller
 * @param {{app: HTMLElement, overlay: HTMLElement, toast: HTMLElement}} deps.el
 */
export function startApp({ call, el }) {
  const app = {
    call,
    el,
    sheets: createSheets(el.overlay),
    toast: createToast(el.toast),
    theme: createTheme(),
    /** data-act 的處理函式：(按鈕, 事件) => void */
    actions: {},
    /** 首頁最近一次的資料 */
    home: null,
    online: true,

    /** 打開全頁或彈出頁：def = {title, sub, tone, icon, cols, full, load(), build(data) → {act, body, sub}, drawn()} */
    open(def) {
      const layer = {
        full: def.full !== false,
        def,
        data: null,
        error: null,
        stale: true,
        render() {
          const head = { title: def.title, sub: typeof def.sub === 'function' ? def.sub(layer.data) : def.sub, tone: def.tone, icon: def.icon, cols: def.cols, wide: def.wide };
          if (layer.error) return { ...head, body: errorBlock(layer.error) };
          if (!layer.data) return { ...head, body: '<p class="s13 pad">載入中…</p>' };
          return { ...head, ...def.build(layer.data, layer) };
        },
        drawn: ov => layer.data && def.drawn?.(ov, layer),
        reveal: () => layer.stale && app.load(layer),
      };
      app.sheets.open(layer);
      app.load(layer);
      return layer;
    },

    /** 重新讀取一層的資料 */
    async load(layer) {
      layer.stale = false;
      layer.seq = (layer.seq || 0) + 1;
      const seq = layer.seq;
      try {
        const data = await layer.def.load(layer);
        if (seq !== layer.seq) return;
        layer.data = data;
        layer.error = null;
      } catch (e) {
        if (seq !== layer.seq) return;
        layer.error = e;
      }
      if (app.sheets.top() === layer) app.sheets.redraw();
    },

    /** 資料變了：首頁與最上層重新讀取，下面的層等回到它時再讀 */
    changed() {
      app.refreshHome();
      const layers = app.sheets.layers();
      layers.forEach(l => (l.stale = true));
      const top = layers.at(-1);
      if (top) app.load(top);
    },

    /** 呼叫 Controller；失敗時跳提示並回傳 undefined */
    async run(op, input) {
      try {
        return await call(op, input);
      } catch (e) {
        app.toast(e.message || '發生錯誤，請稍後再試');
        return undefined;
      }
    },

    async refreshHome() {
      try {
        app.home = await call('getHome');
        app.homeError = null;
      } catch (e) {
        app.homeError = e;
      }
      app.renderHome();
    },
  };

  app.actions.retry = () => {
    const top = app.sheets.top();
    if (top) app.load(top);
    else app.refreshHome();
  };

  installHome(app);
  installCourses(app);
  installQuery(app);
  installPlan(app);
  installFeed(app);
  installStudent(app);
  installAccount(app);

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.closest('#toast')) return;
    const fn = app.actions[b.dataset.act];
    if (fn) {
      e.preventDefault();
      fn(b, e);
    }
  });

  app.setOnline = online => {
    app.online = online;
    document.documentElement.toggleAttribute('data-offline', !online);
    if (online) app.changed();
  };

  call('getSettings').then(s => app.theme.set(s.theme)).catch(() => app.theme.set('system'));
  call('getMeta').then(m => (app.meta = m)).catch(() => {});
  app.renderHome();
  app.refreshHome();

  // 主畫面捷徑（manifest 的 shortcuts）：./#query、./#plan、./#feed
  const page = location.hash.slice(1);
  if (page) {
    history.replaceState(null, '', location.pathname + location.search);
    app.pages[page]?.();
  }
  return app;
}

function errorBlock(e) {
  return `<section class="blk"><h2>沒辦法載入</h2><p class="s13">${errorText(e)}</p><div class="acts"><button class="btn" data-act="retry">${ic('refresh', 16)}再試一次</button></div></section>`;
}
