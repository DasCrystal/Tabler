import { esc } from '../ui/dom.js';
import { errorText } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { createSheets } from '../ui/sheet.js';
import { createTheme } from '../ui/theme.js';
import { createToast } from '../ui/toast.js';
import { installAccounts } from './accounts.js';
import { installAnnouncements } from './announcements.js';
import { installAudit } from './audit.js';
import { installCourseData } from './coursedata.js';
import { ROLE_NAME } from './labels.js';

/**
 * 管理頁：校方的 poster 發公告；yggdrasil 管帳號、課程資料、看異動紀錄。
 *
 * 和學生用的 App 一樣只透過 call(操作, 輸入) 和後端 Model 溝通（這一頁沒有前端 Model）。
 * 登入狀態在瀏覽器的 HttpOnly Cookie，程式碰不到；權限一律由後端 Model 判斷，
 * 這裡只是照後端給的資料決定要顯示哪些按鈕。
 *
 * @param {object} deps
 * @param {(op: string, input?: object) => Promise<any>} deps.call Controller
 * @param {{app: HTMLElement, overlay: HTMLElement, toast: HTMLElement}} deps.el
 */
export function startConsole({ call, el }) {
  const c = {
    call,
    el,
    sheets: createSheets(el.overlay),
    toast: createToast(el.toast),
    theme: createTheme(),
    /** data-act 的處理函式 */
    actions: {},
    /** <form data-form> 送出時的處理函式：(FormData, form) => Promise<void> */
    forms: {},
    /** data-change 的處理函式（select、file） */
    changes: {},
    /** 各區塊：{id, title, roles, load(), render(data)} */
    sections: [],
    me: null,
    meta: null,
    view: 'loading',
    section: null,
    data: null,
    error: null,
    seq: 0,

    /** 畫出整頁 */
    render() {
      el.app.innerHTML = c.view === 'main' ? mainView() : c.view === 'login' ? loginView() : c.view === 'setup' ? setupView() : c.view === 'password' ? passwordView() : statusView();
      el.app.querySelector('[autofocus]')?.focus();
    },

    /** 重新讀取目前區塊的資料 */
    async reload() {
      const sec = c.current();
      if (!sec) return c.render();
      const seq = ++c.seq;
      c.error = null;
      try {
        const data = await sec.load(c.data);
        if (seq !== c.seq) return;
        c.data = data;
      } catch (e) {
        if (seq !== c.seq) return;
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.error = e;
      }
      c.render();
    },

    current: () => c.sections.find(s => s.id === c.section) || null,
    /** 目前帳號能用的區塊 */
    available: () => c.sections.filter(s => s.roles.includes(c.me?.role)),

    go(id) {
      c.section = id;
      c.data = null;
      c.render();
      c.reload();
    },

    /** 呼叫 Controller；失敗時跳提示並回傳 undefined */
    async run(op, input) {
      try {
        return await call(op, input);
      } catch (e) {
        if (e.status === 401) c.signedOut('登入已過期，請重新登入');
        else c.toast(e.message || '發生錯誤，請稍後再試');
        return undefined;
      }
    },

    signedIn(account) {
      c.me = account;
      if (account.mustChangePassword) {
        c.view = 'password';
        return c.render();
      }
      c.view = 'main';
      const ok = c.available();
      if (!ok.some(s => s.id === c.section)) c.section = ok[0]?.id || null;
      c.data = null;
      c.render();
      c.reload();
    },

    signedOut(message = '') {
      c.sheets.closeAll();
      c.me = null;
      c.view = 'login';
      c.notice = message;
      c.render();
    },

    /**
     * 彈出視窗：title、body（HTML，可以放 <form data-form>）、按鈕由 body 自己放。
     * 回傳 {close(value)}；視窗關掉時 resolve(value)（按返回或 Esc 是 null）。
     */
    dialog({ title, sub = '', icon = 'doc', body, wide = false }) {
      let done;
      const result = new Promise(r => (done = r));
      let value = null;
      const layer = {
        full: false,
        render: () => ({ title, sub, icon, wide, body: typeof body === 'function' ? body() : body }),
        closed: () => done(value),
      };
      c.sheets.open(layer);
      el.overlay.querySelector('[autofocus]')?.focus();
      return {
        result,
        close(v = null) {
          value = v;
          if (c.sheets.top() === layer) history.back();
        },
        redraw: () => c.sheets.top() === layer && c.sheets.redraw(),
      };
    },

    /** 確認視窗：回傳 true／false */
    async confirm({ title, text, ok = '確定', danger = false }) {
      const d = c.dialog({
        title,
        icon: 'doc',
        body: `<form class="cf" data-form="confirm"><p>${esc(text)}</p><div class="acts"><button type="submit" class="btn ${danger ? 'danger' : 'acc'}" autofocus>${esc(ok)}</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
      });
      c.forms.confirm = async () => d.close(true);
      return (await d.result) === true;
    },
  };

  // ---------- 登入、初始設定、改密碼 ----------

  function loginView() {
    return `<main class="wrap narrow"><div class="top"><div><h1>大表哥管理頁</h1><p class="s13">給校方各單位發公告、系統管理者維護資料。學生和教職員不用登入，請直接用 <a class="lk" href="./">大表哥</a>。</p></div></div>
<form class="blk" data-form="login" autocomplete="on"><h2>登入</h2>
${c.notice ? `<p class="s13 b" role="status">${esc(c.notice)}</p>` : ''}
<label class="field"><span class="s13 nw">帳號</span><input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required autofocus></label>
<label class="field"><span class="s13 nw">密碼</span><input name="password" type="password" autocomplete="current-password" maxlength="128" required></label>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">${ic('login', 18)}登入</button></div>
<p class="s12">連續輸錯 5 次會鎖定 15 分鐘。閒置 30 分鐘或登入超過 12 小時會自動登出。</p></form>
<p class="s13 pad">第一次架設、還沒有任何系統管理者？<button class="lk" data-act="setup">用設定權杖建立第一個帳號</button></p></main>`;
  }

  function setupView() {
    return `<main class="wrap narrow"><div class="top"><div><h1>建立第一個系統管理者</h1><p class="s13">只有系統還沒有任何 yggdrasil 帳號時能用。設定權杖是部署時設定的 SETUP_TOKEN。</p></div></div>
<form class="blk" data-form="setup"><label class="field"><span class="s13 nw">設定權杖</span><input name="token" type="password" autocomplete="off" required autofocus></label>
<label class="field"><span class="s13 nw">帳號</span><input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required></label>
<p class="s12" data-err="username">3–32 個字元：英文小寫、數字、點、底線或連字號，以英文或數字開頭。</p>
<label class="field"><span class="s13 nw">名稱</span><input name="displayName" maxlength="40" required placeholder="例如 電算中心"></label>
<label class="field"><span class="s13 nw">密碼</span><input name="password" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
<label class="field"><span class="s13 nw">再輸入一次</span><input name="again" type="password" autocomplete="new-password" maxlength="128" required></label>
<p class="s12" data-err="password">10–128 個字元，要有英文字母和數字，不能包含帳號。</p>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">建立</button><button type="button" class="btn" data-act="tologin">回到登入</button></div></form></main>`;
  }

  function passwordView() {
    const forced = c.me?.mustChangePassword;
    return `<main class="wrap narrow"><div class="top"><div><h1>${forced ? '先設定自己的密碼' : '修改密碼'}</h1><p class="s13">${forced ? '這個帳號用的是臨時密碼，改成只有你知道的密碼後才能繼續。' : '改好後，其他裝置上的登入都會被登出。'}</p></div></div>
<form class="blk" data-form="password"><input type="text" name="username" autocomplete="username" value="${esc(c.me?.username)}" hidden>
<label class="field"><span class="s13 nw">${forced ? '臨時密碼' : '目前的密碼'}</span><input name="current" type="password" autocomplete="current-password" maxlength="128" required autofocus></label>
<p class="s12 bad" data-err="current"></p>
<label class="field"><span class="s13 nw">新密碼</span><input name="next" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
<label class="field"><span class="s13 nw">再輸入一次</span><input name="again" type="password" autocomplete="new-password" maxlength="128" required></label>
<p class="s12" data-err="next">10–128 個字元，要有英文字母和數字，不能包含帳號。</p>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">儲存新密碼</button>${forced ? '<button type="button" class="btn" data-act="logout">登出</button>' : '<button type="button" class="btn" data-act="cancelpw">取消</button>'}</div></form></main>`;
  }

  function statusView() {
    if (!c.error) return '<main class="wrap narrow"><p class="s13 pad">載入中…</p></main>';
    return `<main class="wrap narrow"><div class="top"><div><h1>大表哥管理頁</h1><p class="s13 bad">${esc(errorText(c.error))}</p></div></div><div class="acts"><button class="btn" data-act="boot">${ic('refresh', 16)}再試一次</button></div></main>`;
  }

  function mainView() {
    const sec = c.current();
    const me = c.me;
    const tabs = c.available().map(s => `<button data-act="go" data-v="${s.id}" aria-pressed="${s.id === c.section}">${esc(s.title)}</button>`).join('');
    let body;
    if (c.error) body = `<section class="blk"><h2>沒辦法載入</h2><p class="s13">${esc(errorText(c.error))}</p><div class="acts"><button class="btn" data-act="reload">${ic('refresh', 16)}再試一次</button></div></section>`;
    else if (!c.data) body = '<p class="s13 pad">載入中…</p>';
    else body = sec.render(c.data);
    return `<main class="wrap"><div class="top"><div><h1>管理頁</h1><p class="s13">${esc(me.displayName)}（${esc(me.username)}）　${esc(ROLE_NAME[me.role] || me.role)}${me.dept ? `　單位代碼 ${esc(me.dept)}` : ''}</p></div>
<div class="acts"><a class="btn" href="./">回大表哥</a><button class="btn" data-act="changepw">${ic('key', 16)}修改密碼</button><button class="btn" data-act="logout">${ic('logout', 16)}登出</button></div></div>
${c.available().length > 1 ? `<nav class="seg tabs" aria-label="管理項目">${tabs}</nav>` : ''}
<div class="secs">${body}</div></main>`;
  }

  // ---------- 表單、按鈕 ----------

  /** 把後端的錯誤（含欄位錯誤）顯示在表單上 */
  c.showError = (form, e) => {
    const msg = form.querySelector('.msg');
    const fields = e?.fields || {};
    for (const span of form.querySelectorAll('[data-err]')) {
      const m = fields[span.dataset.err];
      if (m) {
        span.textContent = m;
        span.classList.add('bad');
      }
    }
    const named = Object.keys(fields).filter(k => form.querySelector(`[data-err="${k}"]`) === null);
    const extra = named.map(k => fields[k]).join('；');
    if (msg) msg.textContent = [e?.message || '發生錯誤，請稍後再試', extra].filter(Boolean).join('：');
    else c.toast(e?.message || '發生錯誤，請稍後再試');
  };

  c.forms.login = async (fd, form) => {
    try {
      const r = await call('login', { username: String(fd.get('username')).trim(), password: String(fd.get('password')) });
      c.notice = '';
      c.signedIn(r.account);
    } catch (e) {
      c.showError(form, e);
      form.querySelector('[name=password]').value = '';
    }
  };
  c.forms.setup = async (fd, form) => {
    if (fd.get('password') !== fd.get('again')) return c.showError(form, { message: '兩次輸入的密碼不一樣' });
    try {
      const r = await call('setup', { token: String(fd.get('token')), username: String(fd.get('username')).trim(), displayName: String(fd.get('displayName')).trim(), password: String(fd.get('password')) });
      c.view = 'login';
      c.notice = `已建立 ${r.account.username}，請用它登入。`;
      c.render();
    } catch (e) {
      c.showError(form, e);
    }
  };
  c.forms.password = async (fd, form) => {
    if (fd.get('next') !== fd.get('again')) return c.showError(form, { message: '兩次輸入的新密碼不一樣' });
    try {
      const r = await call('changePassword', { current: String(fd.get('current')), next: String(fd.get('next')) });
      c.toast('已更新密碼');
      c.signedIn(r.account);
    } catch (e) {
      if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
      c.showError(form, e);
    }
  };

  c.actions.setup = () => {
    c.view = 'setup';
    c.render();
  };
  c.actions.tologin = () => {
    c.view = 'login';
    c.render();
  };
  c.actions.changepw = () => {
    c.view = 'password';
    c.render();
  };
  c.actions.cancelpw = () => {
    c.view = 'main';
    c.render();
  };
  c.actions.logout = async () => {
    try {
      await call('logout');
    } catch {
      /* 已經登出或連不上：畫面一樣回到登入 */
    }
    c.signedOut('已登出');
  };
  c.actions.go = b => c.go(b.dataset.v);
  c.actions.reload = () => c.reload();
  c.actions.boot = () => boot();

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.closest('#toast')) return;
    const fn = c.actions[b.dataset.act];
    if (fn) {
      e.preventDefault();
      fn(b, e);
    }
  });
  document.addEventListener('submit', async e => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const fn = c.forms[form.dataset.form];
    if (!fn) return;
    const buttons = [...form.querySelectorAll('button[type=submit]')];
    buttons.forEach(b => (b.disabled = true));
    form.querySelectorAll('[data-err].bad').forEach(s => s.classList.remove('bad'));
    const msg = form.querySelector('.msg');
    if (msg) msg.textContent = '';
    try {
      await fn(new FormData(form, e.submitter), form, e.submitter);
    } finally {
      buttons.forEach(b => (b.disabled = false));
    }
  });
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-change]');
    if (t) c.changes[t.dataset.change]?.(t, e);
  });

  installAnnouncements(c);
  installAccounts(c);
  installCourseData(c);
  installAudit(c);

  async function boot() {
    c.view = 'loading';
    c.error = null;
    c.render();
    try {
      const [me, meta] = await Promise.all([call('getMe'), call('getMeta').catch(() => null)]);
      c.meta = meta;
      c.signedIn(me.account);
    } catch (e) {
      if (e.status === 401) {
        c.meta = await call('getMeta').catch(() => null);
        return c.signedOut();
      }
      c.error = e;
      c.render();
    }
  }

  c.theme.set('system');
  boot();
  return c;
}
