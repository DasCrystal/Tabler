// 北護 NOW 前端：Alpine.js 負責狀態與畫面綁定，Web Components 畫重複的區塊，api.js 是唯一的資料通道。
// 推薦排序、查課、衝堂、行程合併這些計算都在瀏覽器做，後端只提供資料與驗證。
import { api } from './api.js';
import {
  esc,
  ic,
  md,
  rel,
  dayName,
  hm,
  left,
  clock,
  size,
  greet,
  plain,
  headline,
  unitIcon,
  nf,
  today,
  ymd,
  DAY,
  weekStart,
  schoolOf,
  styl,
} from './util.js';
import { openPage, leavePage, askUnit, myCourses, reloadCourses, plansChanged } from './course.js';
import { preload } from './preload.js';
import { toast, wireDialogs, ask } from './dlg.js';
import { openUnits } from './units.js';
import { openAgenda } from './agenda.js';
import { openRoot } from './root.js';
import { openMats, matsBusy } from './mats.js';
import { openApply } from './apply.js';
import { openAdmin } from './courseadmin.js';
import { openForms, leaveForms, fSt, dt } from './forms.js';
import { hold, quads, failed } from './wait.js';
import './components.js';
import './rich.js';

const KINDNAME = { 校內: '校內單位', 社團: '社團', 合作單位: '合作單位' };
const ago = t => {
  const d = new Date(t);
  return (ymd(d) === today() ? '' : `${d.getMonth() + 1}/${d.getDate()} `) + `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const ROLENAME = {
  student: '學生',
  teacher: '老師',
  ta: '助教',
  staff: '職員',
  unit: '業務單位',
  club: '社團',
  coop: '合作單位',
  root: 'root',
};
// 任何地方插進畫面的 HTML，data-s 都在畫出來之前換成樣式
new MutationObserver(l => {
  for (const r of l) for (const n of r.addedNodes) styl(n);
}).observe(document.documentElement, { childList: true, subtree: true });
window.NOW = { esc, ic, md, rel, dayName, hm, left, clock, size, plain, headline, unitIcon, DAY, ROLENAME, fSt, dt };

document.addEventListener('alpine:init', () => {
  const A = window.Alpine;

  // ---------- 給 CSP 版本的 Alpine 用 ----------
  // 網站的 CSP 不允許 eval，Alpine 用 CSP 版本：HTML 裡的運算式不能碰全域變數、不能改元素的屬性、不能用 x-html。
  // 需要的函式放在 $now，元素屬性用 x-prop:名稱，圖示用 x-ic（修飾字是大小），HTML 用 x-md（Markdown）和 x-render。
  const H = {
    ...window.NOW,
    enc: s => encodeURIComponent(s), // 直接放全域函式會被 CSP 版本擋下
    // 表單卡片的說明列：發布者、截止、名額
    formLine: (name, f) =>
      [name, f.close ? `${dt(f.close)} 截止，${left(f.close)}` : '沒有截止日', f.quota ? `名額 ${f.quota}，已有 ${f.n} 人` : '']
        .filter(Boolean)
        .join('　'),
  };
  A.magic('now', () => H);
  const bind =
    (set, fmt = v => v) =>
    (el, { value, expression, modifiers }, { effect, evaluateLater }) => {
      const get = evaluateLater(expression);
      effect(() => get(v => set(el, fmt(v, modifiers), value)));
    };
  A.directive(
    'prop',
    bind((el, v, name) => {
      el[name.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = v;
    }),
  );
  A.directive(
    'ic',
    bind(
      (el, v) => {
        el.innerHTML = v;
      },
      (n, m) => ic(n, +m[0] || undefined),
    ),
  );
  A.directive(
    'md',
    bind(
      (el, v) => {
        el.innerHTML = v;
      },
      v => md(v || ''),
    ),
  );
  // 只放 NOW 自己的程式用 esc() 組好的 HTML（首頁的四格、畢業學分）
  A.directive(
    'render',
    bind((el, v) => {
      el.innerHTML = v || '';
    }),
  );

  // ---------- 全站狀態 ----------
  A.store('s', {
    ready: false,
    off: 0,
    cold: false,
    me: null,
    perms: {},
    sources: {},
    roles: [],
    follows: [],
    unread: 0,
    school: null,
    official: null,
    signup: false,
    org0: [],
    org: [],
    acts: [],
    find: '',
    route: { page: 'home', arg: '', sub: '' },
    dayNote: '',
    hint: JSON.parse(localStorage.getItem('now-hint') || '{}'),
    bad: '',
    draft: '',
    busy: false,
    back: { h: '#feed', y: 0, page: 'feed' },
    hash: '',
    kept: false,
    svForms: [],
    gen: 0,
    get role() {
      return this.me?.role || 'visitor';
    },
    get isSource() {
      return ['unit', 'club', 'coop'].includes(this.role);
    },
    get deptList() {
      return Object.entries(this.school?.depts || {});
    },
    get otherActs() {
      return this.acts.filter(a => a.id !== this.me?.id);
    },
    findIn(q) {
      this.find = q;
      this.go('#service');
    },
    can(p) {
      return !!this.perms[p];
    },
    src(id) {
      const s = this.sources[id];
      if (s) return { ...s, kindName: KINDNAME[s.kind] || '' };
      if (this.me?.id === id) return { ...this.me, kindName: KINDNAME[this.me.kind] || '' };
      return { id, name: id, ini: '?', color: '--d4', kindName: '' };
    },
    // 開站：讀不到就把原因寫在畫面上，可以再試一次
    start() {
      this.bad = '';
      prep(this.route);
      return this.load().catch(e => {
        this.bad = e.message;
        this.err(e);
      });
    },
    // 還不知道是誰的時候，照上次的身分留位置
    get guess() {
      return this.ready ? this.role : this.hint.role || 'visitor';
    },
    get loading() {
      return !this.ready && !this.bad;
    },
    async load() {
      const [b, org] = await Promise.all([api.bootstrap(), this.org0.length ? null : api.staticData('org')]);
      if (org) this.org0 = org;
      this.cold = !!this.off; // 用上次存的資料開站，連上後要重新確認是誰
      this.use(b);
    },
    // 換成這個帳號的資料：開站、登入、登出都走這裡，畫面一次換完
    use(b) {
      // 維護中而且不是 root：整個網站只剩維護頁
      const down = !!b.maintenance?.on && b.me?.role !== 'root' && b.me?.real?.id !== 'root';
      document.body.toggleAttribute('data-down', down);
      document.getElementById('down').hidden = !down;
      if (down) {
        document.querySelectorAll('dialog[open]').forEach(d => d.close());
        document.title = '系統維護中｜北護 NOW';
        this.me = null;
        this.ready = false;
        this.gen++;
        return;
      }
      this.info(b);
      this.bad = '';
      this.ready = true;
      this.gen++; // 換帳號前送出的請求，回來時看到號碼不同就不再使用
      window.dispatchEvent(new Event('now:reload'));
      this.count();
    },
    // 只更新身分、單位、學期這些資料，不重畫正在用的頁面
    info(b) {
      document.title = '北護 NOW';
      this.maint = b.maintenance || null;
      this.raw = b.school || {};
      this.official = b.official || null;
      Object.assign(this, {
        me: b.me,
        perms: b.perms,
        roles: b.roles,
        follows: b.follows,
        unread: b.unread,
        svForms: b.svForms,
        signup: !!b.signup,
        acts: b.acts || [],
      });
      this.org = this.org0.map(u => ({ ...u, ...b.units[u.id] })); // 單位自己改過的介紹蓋在校方資料上
      this.sources = Object.fromEntries(b.sources.map(s => [s.id, s]));
      this.school = schoolOf(b.school);
      this.applyPrefs();
      this.hint = { role: this.role, adm: this.can('root') || this.can('course') };
      localStorage.setItem('now-hint', JSON.stringify(this.hint));
    },
    // 未讀數照手上的對話算
    async count() {
      const g = this.gen;
      if (!this.me) return;
      try {
        const n = (await api.threads()).threads.filter(t => t.unread).length;
        if (g === this.gen) this.unread = n;
      } catch {}
    },
    applyPrefs() {
      const p = this.me?.prefs || JSON.parse(localStorage.getItem('now-prefs') || '{}');
      const t = p.theme || 'system',
        r = document.documentElement;
      for (const x of [r, document.body]) {
        if (t === 'system') delete x.dataset.eff;
        else x.dataset.eff = t;
      }
      if (p.size) r.dataset.size = 'lg';
      else delete r.dataset.size;
    },
    // 先換畫面，再存回伺服器；存不起來就換回原本的
    async setPrefs(p) {
      const me = this.me,
        was = me ? me.prefs : JSON.parse(localStorage.getItem('now-prefs') || '{}'),
        cur = { ...was, ...p };
      if (me) me.prefs = cur;
      else localStorage.setItem('now-prefs', JSON.stringify(cur));
      this.applyPrefs();
      if (!me) return;
      try {
        await api.savePrefs(p);
      } catch (e) {
        if (this.me === me && me.prefs === cur) {
          me.prefs = was;
          this.applyPrefs();
        }
        this.err(e);
      }
    },
    toast,
    err(e) {
      const m = e?.message || '發生錯誤，請再試一次';
      this.toast(m);
      failed(m);
    },
    go(h) {
      location.hash = h;
    },
    needLogin() {
      if (this.me) return true;
      document.getElementById('dLogin').showModal();
      return false;
    },
    // 週次照行事曆的開學日與結束日算：開學那一週是第 1 週。還沒設定或還沒開學是 0
    weeks() {
      const s = this.school;
      return s?.termStart && s.termEnd
        ? Math.min(30, Math.max(1, Math.ceil((new Date(s.termEnd + 'T00:00') - weekStart(s.termStart) + 864e5) / 6048e5)))
        : 18;
    },
    week() {
      const s = this.school;
      if (!s?.termStart || today() < s.termStart) return 0;
      return Math.max(1, Math.min(this.weeks(), Math.floor((Date.now() - weekStart(s.termStart)) / 6048e5) + 1));
    },
    termOff() {
      return !!this.school?.termEnd && today() > this.school.termEnd;
    },
    inTerm(d) {
      const s = this.school;
      return !(s.termStart && d < s.termStart) && !(s.termEnd && d > s.termEnd);
    },
  });

  // 進到一頁時先放佔位，資料到了再換成內容
  const HOLD = {
    forms: () => hold($id('fms'), 'two'),
    newform: () => hold($id('fms'), 'two'),
    mats: () => hold($id('matB'), 'mats'),
    apply: () => hold($id('apl'), 'side'),
    form: r =>
      ['edit', 'responses', 'set'].includes(r.sub) ? hold($id('fed'), 'form', r.arg) : hold($id('fill'), 'form', r.arg + '/' + r.sub),
    courses: () => hold($id('res'), 'list'),
    timetable: () => hold($id('tpg'), 'board'),
    shared: () => hold($id('tpg'), 'board'),
    agenda: () => hold($id('agL'), 'days'),
    func: () => hold($id('fnR'), 'list'),
    service: () => {
      hold($id('svR'), 'list');
      hold($id('org'), 'list');
    },
    unit: r => hold($id('unit'), 'unit', r.arg),
    admin: () => hold($id('acc'), 'list', '', '<div class="phd"><h1>帳號與身分</h1></div>'),
    courseadmin: () => hold($id('cad'), 'list'),
  };
  const $id = x => document.getElementById(x),
    prep = r => Object.hasOwn(HOLD, r.page) && HOLD[r.page](r);

  // 網址的 # 決定顯示哪一頁：#feed、#post/p1、#messages/t1、#form/f1/edit……
  const route = () => {
    const [page = 'home', arg = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const s = A.store('s'),
      was = s.route,
      y = scrollY;
    // 從哪裡點進公告，返回就回到哪裡、原本捲到的位置
    if (page === 'post' && was.page !== 'post') s.back = { h: s.hash || '#home', y, page: was.page, arg: was.arg };
    s.kept = was.page === 'post' && page !== 'post' && location.hash === s.back.h;
    s.hash = location.hash;
    s.route = { page: page || 'home', arg, sub };
    prep(s.route);
    document.body.dataset.p = page || 'home'; // 樣式表依這個決定手機版哪一頁要顯示跑馬燈
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    window.scrollTo(0, 0);
    if (s.kept) {
      const to = s.back.y;
      setTimeout(() => window.scrollTo(0, to), 80);
    }
  };
  // 各頁是獨立的模組，進到那一頁才讀資料
  const course = () => {
    const s = A.store('s'),
      p = s.route.page;
    prep(s.route);
    if (p !== 'timetable') leavePage();
    if (s.ready && ['courses', 'timetable', 'shared'].includes(p)) openPage(s.route);
    leaveForms(s.route);
    const open = {
      mats: openMats,
      courseadmin: openAdmin,
      admin: openRoot,
      apply: openApply,
      agenda: openAgenda,
      func: openUnits,
      service: openUnits,
      unit: openUnits,
    }[p];
    if (s.ready && open) open(s.route);
    if (s.ready && ['forms', 'form', 'newform'].includes(p)) openForms(s.route);
  };
  addEventListener('hashchange', () => {
    route();
    course();
  });
  addEventListener('now:reload', course);
  route();
  document.addEventListener('alpine:initialized', () => {
    delete document.body.dataset.boot;
  });
  // 連不上時改用存下來的資料，在招呼語下面標明時間；伺服器通知有新訊息時，更新未讀數
  addEventListener('now:net', e => {
    const s = A.store('s'),
      was = s.off;
    s.off = e.detail;
    if (!was && s.off) toast('連不上伺服器，先顯示上次存下來的資料');
    else if (was && !s.off) {
      toast('已經恢復連線');
      if (s.cold) s.start();
    }
  });
  // 資料有變：讀回來之後，把正在看的這一頁換成新的。正在填寫、編輯的頁面不動，下次進去才是新的
  addEventListener('now:notice', e => {
    const s = A.store('s'),
      r = s.route,
      p = r.page,
      has = (...l) => ['all', ...l].some(t => e.detail.has(t));
    if (!s.ready) return;
    if (has('threads') && p !== 'messages') s.count();
    if (has('course-edits')) reloadCourses().catch(() => {});
    else if (has('timetables')) plansChanged().catch(() => {});
    if (document.querySelector('dialog[open]')) return;
    if (p === 'agenda' && has('events', 'posts')) openAgenda(r);
    if (p === 'mats' && has('materials') && !matsBusy()) openMats(r);
    if (p === 'forms' && has('forms')) openForms(r);
  });
  addEventListener('now:boot', e => {
    const s = A.store('s'),
      { b, hard } = e.detail;
    if (!s.org0.length) return;
    if (hard || b.maintenance?.on || !s.ready) {
      s.use(b);
      if (hard) toast(b.me ? `現在是${b.me.name}` : '登入已經過期，請重新登入');
    } else s.info(b);
  });
  // 進站後全部載完；之後每五分鐘看一次，超過一小時的重新讀
  addEventListener('now:reload', () => setTimeout(() => preload().catch(() => {}), 300));
  setInterval(() => preload().catch(() => {}), 300e3);
  A.store('s').start();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
  document.getElementById('downF').addEventListener('submit', async e => {
    e.preventDefault();
    const F = e.target,
      m = F.querySelector('[role=alert]');
    m.textContent = '';
    try {
      await api.login(F.id_.value.trim(), F.pw.value);
      location.hash = '#admin';
      location.reload();
    } catch (err) {
      m.textContent = err.message === '系統維護中' ? '維護期間只有系統管理員可以登入。' : err.message;
    }
  });

  // ---------- 標題列：招呼語、跑馬燈 ----------
  A.data('shell', () => ({
    pins: [],
    pst: localStorage.getItem('now-pins') === '0' ? '' : '公告載入中…',
    still: matchMedia('(prefers-reduced-motion: reduce)').matches,
    get hello() {
      const s = this.$store.s;
      return s.me ? `${greet()}，${s.me.name}！` : s.loading ? '載入中…' : s.bad ? '沒有載入成功' : '您尚未登入';
    },
    get sub() {
      const s = this.$store.s;
      if (s.off) return `離線，資料存於 ${ago(s.off)}`;
      if (!s.me) return s.loading ? '正在確認登入狀態' : s.bad ? '點此再試一次' : '點此登入';
      if (s.maint?.on) return '維護模式中';
      const d = new Date(),
        h = s.school?.holidays?.[today()];
      return `${d.getMonth() + 1}/${d.getDate()}（${DAY[d.getDay() || 7]}）${h ? h + '放假' : s.dayNote}`;
    },
    async init() {
      const load = async () => {
        const g = this.$store.s.gen;
        try {
          const r = await api.posts({ filter: 'pinned', limit: 12 });
          if (g !== this.$store.s.gen) return;
          this.pins = r.posts;
          this.pst = '';
          localStorage.setItem('now-pins', r.posts.length);
        } catch {
          if (g === this.$store.s.gen) this.pst = '公告沒有載入成功';
        }
      };
      window.addEventListener('now:reload', load);
      window.addEventListener('now:posted', load);
      window.addEventListener('now:notice', e => e.detail.has('posts') && load());
      if (this.$store.s.ready) load();
      // 副標「今天有 N 門課」：學生和老師才有，算好放在全站狀態
      const note = async () => {
        const s = this.$store.s,
          g = s.gen;
        s.dayNote = '';
        if (!['student', 'teacher', 'ta'].includes(s.role)) return;
        s.dayNote = '課表載入中…';
        try {
          const cs = await myCourses(),
            wd = new Date().getDay() || 7,
            n = !s.inTerm(today()) ? 0 : cs.filter(c => c.seg.some(x => x.d === wd)).length;
          if (g === s.gen) s.dayNote = n ? `今天有 ${n} 門課` : '今天沒有課';
        } catch {
          if (g === s.gen) s.dayNote = '課表沒有載入成功';
        }
      };
      window.addEventListener('now:reload', note);
      if (this.$store.s.ready) note();
    },
    // 選單開在招呼語正下方、靠右對齊
    meClick(btn) {
      const s = this.$store.s;
      if (s.loading) return;
      if (!s.ready) return s.start();
      if (!s.me) {
        document.getElementById('dLogin').showModal();
        return;
      }
      const p = document.getElementById('meP'),
        r = btn.getBoundingClientRect();
      p.style.top = `${r.bottom + 8}px`;
      p.style.right = `${Math.max(12, document.documentElement.clientWidth - r.right)}px`;
      p.style.maxHeight = `calc(100dvh - ${Math.round(r.bottom + 20)}px)`;
      // 開和關交給按鈕的 popovertarget，這裡只決定位置
    },
  }));

  // ---------- 登入 ----------
  // 同一個視窗有三種畫面：in 登入、reg 註冊、fg 忘記密碼；後兩種先寄驗證碼（step 1）再設定（step 2）
  A.data('loginDlg', () => ({
    mode: 'in',
    step: 1,
    id: '',
    pw: '',
    pw2: '',
    code: '',
    name: '',
    dept: '',
    grade: '',
    msg: '',
    mail: true,
    wait: 0,
    busy: false,
    get title() {
      return { in: '登入北護 NOW', reg: '用學校信箱註冊', fg: '重設密碼' }[this.mode];
    },
    get okText() {
      return this.busy
        ? '請稍候…'
        : this.mode === 'in'
          ? '登入'
          : this.step === 1
            ? '寄驗證碼'
            : this.mode === 'reg'
              ? '完成註冊'
              : '重設並登入';
    },
    get sid() {
      return this.id
        .trim()
        .toLowerCase()
        .replace(/@ntunhs\.edu\.tw$/, '');
    },
    show(m) {
      this.mode = m;
      this.step = 1;
      this.msg = this.pw = this.pw2 = this.code = '';
      this.$nextTick(() => this.$refs.id.focus());
    },
    have() {
      if (this.mode === 'reg' ? !/^\d{8,10}$/.test(this.sid) : !this.sid) {
        this.msg = this.mode === 'reg' ? '請先填學號' : '請先填帳號';
        this.$refs.id.focus();
        return;
      }
      this.msg = '';
      this.mail = true;
      this.step = 2;
      this.$nextTick(() => this.$refs.code?.focus());
    },
    // 一分鐘內不能重寄，按鈕上倒數
    count() {
      this.wait = 60;
      const t = setInterval(() => {
        if (--this.wait <= 0) clearInterval(t);
      }, 1000);
    },
    async send() {
      const r = await (this.mode === 'reg' ? api.registerCode(this.sid) : api.forgot(this.sid));
      this.mail = r.mail !== false;
      this.step = 2;
      this.code = '';
      this.count();
      this.$nextTick(() => this.$refs.code?.focus());
    },
    async again() {
      if (this.busy || this.wait > 0) return;
      this.busy = true;
      this.msg = '';
      try {
        await this.send();
        this.$store.s.toast('驗證碼已經重新寄出');
      } catch (e) {
        this.msg = e.message;
      }
      this.busy = false;
    },
    async submit() {
      if (this.busy) return;
      this.msg = '';
      if (this.mode !== 'in' && this.step === 2 && this.pw !== this.pw2) {
        this.msg = '兩次輸入的密碼不一樣';
        return;
      }
      this.busy = true;
      try {
        if (this.mode !== 'in' && this.step === 1) await this.send();
        else {
          const m = this.mode,
            b =
              m === 'in'
                ? await api.login(this.id.trim(), this.pw)
                : m === 'reg'
                  ? await api.register({
                      id: this.sid,
                      code: this.code.trim(),
                      password: this.pw,
                      name: this.name.trim(),
                      dept: this.dept,
                      grade: this.grade,
                    })
                  : await api.reset(this.sid, this.code.trim(), this.pw);
          this.$store.s.use(b);
          this.pw = this.pw2 = this.code = '';
          this.mode = 'in';
          this.step = 1;
          this.$root.close();
          this.$store.s.toast({ in: '登入成功', reg: '註冊完成，歡迎使用北護 NOW', fg: '密碼已經改好，其他裝置都登出了' }[m]);
        }
      } catch (e) {
        this.msg = e.message;
      }
      this.busy = false;
    },
  }));

  // ---------- 帳戶選單（名片、外觀、變更密碼、登出） ----------
  A.data('meMenu', () => ({
    pwOpen: false,
    old: '',
    pw: '',
    pw2: '',
    msg: '',
    async logout() {
      try {
        const b = await api.logout();
        for (const k of Object.keys(localStorage)) if (k.startsWith('now-draft-')) localStorage.removeItem(k);
        document.getElementById('meP').hidePopover();
        location.hash = '#home';
        this.$store.s.use(b);
        this.$store.s.toast('已登出');
      } catch (e) {
        this.$store.s.err(e);
      }
    },
    hide() {
      document.getElementById('meP').hidePopover();
    },
    get unitOf() {
      return this.$store.s.org.some(u => u.id === this.$store.s.me?.id);
    },
    async as(id) {
      try {
        const b = await api.as(id);
        this.hide();
        this.pwOpen = false;
        location.hash = '#home';
        this.$store.s.use(b);
        this.$store.s.toast(`現在是${b.me.name}`);
      } catch (e) {
        this.$store.s.err(e);
      }
    },
    async changePw() {
      this.msg = '';
      if (this.pw !== this.pw2) {
        this.msg = '兩次輸入的新密碼不一樣';
        return;
      }
      try {
        await api.changePassword(this.old, this.pw);
        this.old = this.pw = this.pw2 = '';
        this.pwOpen = false;
        this.$store.s.toast('密碼已變更，其他裝置已經登出');
      } catch (e) {
        this.msg = e.message;
      }
    },
  }));

  // ---------- 校園動態 ----------
  const feedPage = () => ({
    tab: 'all',
    posts: [],
    next: '',
    loading: false,
    bad: '',
    forms: [],
    seq: 0,
    cut: false, // cut：離線，存下來的只到這裡
    async init() {
      const go = () => {
        const r = this.$store.s.route;
        if (r.page !== 'feed') return;
        if (this.$store.s.kept && this.posts.length) return;
        if (r.arg === 'forms') this.tab = 'forms';
        else if (this.tab === 'forms') this.tab = 'all';
        this.reset();
      };
      this.$watch('$store.s.route', go);
      window.addEventListener('now:reload', () => {
        if (!this.$store.s.me && this.tab !== 'forms') this.tab = 'all';
        this.posts = [];
        if (this.$store.s.route.page === 'feed') this.reset();
      });
      go();
      window.addEventListener('now:posted', () => this.reset());
      // 別人發了公告：停在最上面時直接換新；往下看到一半就不動，免得跳走
      window.addEventListener('now:notice', e => {
        if (e.detail.has('posts') && this.$store.s.route.page === 'feed' && this.tab !== 'forms' && scrollY < 80) this.reset();
      });
      const io = new IntersectionObserver(es => es[0].isIntersecting && this.more(), { rootMargin: '600px' });
      io.observe(this.$refs.end);
    },
    setTab(t) {
      this.tab = t;
      history.replaceState(history.state, '', t === 'forms' ? '#feed/forms' : '#feed');
      this.reset();
    },
    async reset() {
      const q = ++this.seq;
      this.loading = false;
      this.bad = '';
      this.posts = [];
      this.next = '';
      if (this.tab !== 'forms') return this.more();
      if (!this.$store.s.ready) return;
      this.forms = [];
      this.loading = true;
      try {
        const l = (await api.forms()).open.filter(f => fSt(f) === '開放中');
        if (q === this.seq) this.forms = l;
      } catch (e) {
        if (q === this.seq) this.bad = e.message;
        this.$store.s.err(e);
      }
      if (q === this.seq) this.loading = false;
    },
    // 第一批還沒到：畫佔位；還沒確認身分時也算
    first() {
      return !this.bad && (this.$store.s.loading || (this.loading && !(this.tab === 'forms' ? this.forms : this.posts).length));
    },
    endText() {
      if (this.first() || this.$store.s.bad) return '';
      if (this.loading) return '載入中…';
      if (this.bad) return '';
      if (this.cut && this.$store.s.off) return '離線時只看得到這些，連線後可以繼續往下看';
      if (this.tab === 'forms') return this.forms.length ? '' : '目前沒有開放給你的表單。';
      return this.next !== null
        ? ''
        : this.posts.length
          ? '已經到底了'
          : { saved: '還沒有儲存的公告。', own: '還沒有發布公告，按「發布公告」開始。', follow: '追蹤單位後，公告會出現在這裡。' }[
              this.tab
            ] || '這裡還沒有公告。';
    },
    async more() {
      const s = this.$store.s;
      if (!s.ready || this.loading || this.next === null || this.tab === 'forms' || s.route.page !== 'feed' || (this.cut && s.off)) return;
      this.cut = false;
      this.loading = true;
      this.bad = '';
      const q = this.seq;
      try {
        const o = { limit: 15, before: this.next || undefined };
        if (this.tab === 'saved') o.filter = 'saved';
        if (this.tab === 'own') o.filter = 'mine';
        if (this.tab === 'follow') o.source = s.follows.join(',');
        const r = this.tab === 'follow' && !o.source ? { posts: [], next: null } : await api.posts(o);
        if (q !== this.seq) return;
        let l = r.posts;
        if (this.tab === 'all') l = rank(l, s);
        this.posts.push(...l);
        this.next = r.next;
      } catch (e) {
        if (e.off && this.posts.length) {
          if (q === this.seq) {
            this.loading = false;
            this.cut = true;
          }
          return;
        }
        s.err(e);
        if (q === this.seq) {
          this.loading = false;
          this.bad = e.message;
        }
        return;
      }
      this.loading = false;
      // 這一頁太短、頁尾還在畫面裡時，捲動不會再觸發，要自己接著載入
      this.$nextTick(() => q === this.seq && this.next !== null && this.$refs.end.getBoundingClientRect().top < innerHeight && this.more());
    },
  });

  // 讚、儲存、加入行程、追蹤：畫面先改，伺服器沒收到才改回來
  async function flip(s, a, p, list) {
    const id = p.id,
      show = () => {
        if (!list) return;
        const i = list.findIndex(x => x.id === id);
        if (i >= 0) list.splice(i, 1, { ...list[i] });
      };
    const set = on => {
      if (a === 'follow') {
        s.follows = on ? [...new Set([...s.follows, p.author])] : s.follows.filter(x => x !== p.author);
      } else {
        const key = { like: 'liked', save: 'saved', mark: 'marked' }[a],
          x = list?.find(y => y.id === id) || p;
        if (a === 'like' && x[key] !== on) x.likes += on ? 1 : -1;
        x[key] = on;
      }
      show();
    };
    const on = a === 'follow' ? !s.follows.includes(p.author) : !p[{ like: 'liked', save: 'saved', mark: 'marked' }[a]];
    set(on);
    if (a === 'save') s.toast(on ? '已儲存' : '已取消儲存');
    if (a === 'mark') s.toast(on ? '已加入行程' : '已從行程移除');
    try {
      await api[a](a === 'follow' ? p.author : id, on);
    } catch (e) {
      set(!on);
      s.err(e);
    }
  }

  // 公告上的按鈕（讚、儲存、加入行程、追蹤、分享、私訊、編輯、撤下）
  const postActs = () => ({
    async act(e, list) {
      const s = this.$store.s,
        { a, post: p } = e.detail;
      if (a === 'share') {
        const u = `${location.origin}/#post/${p.id}`;
        try {
          if (navigator.share) await navigator.share({ title: headline(p.md).slice(0, 40), url: u });
          else {
            await navigator.clipboard.writeText(u);
            s.toast('已複製連結');
          }
        } catch {}
        return;
      }
      if (!s.needLogin()) return;
      try {
        if (['like', 'save', 'mark', 'follow'].includes(a)) return await flip(s, a, p, list);
        if (a === 'dm') {
          const t = await api.openThread(p.author, p.id);
          location.hash = `#messages/${t.id}`;
          return;
        } else if (a === 'edit') {
          window.dispatchEvent(new CustomEvent('now:compose', { detail: p }));
          return;
        } else if (a === 'pull') {
          const t = headline(p.md),
            again = () => {
              window.dispatchEvent(new Event('now:posted'));
            };
          return ask(
            '撤下這則公告？',
            [`「${t}」會從動態、跑馬燈和行程消失。`, p.joins ? `會通知 ${p.joins} 位加入行程的人。` : '還沒有人加入行程。'],
            '撤下',
            async () => {
              await api.pullPost(p.id, true, `「${t}」已經撤下。`);
              if (s.route.page === 'post') location.hash = s.back.h;
              again();
              s.toast('已撤下', async () => {
                try {
                  await api.pullPost(p.id, false, `「${t}」重新公布了。`);
                  again();
                  s.toast('已復原');
                } catch (x) {
                  s.err(x);
                }
              });
            },
          );
        }
        if (list) list.splice(list.indexOf(p), 1, { ...p });
      } catch (err) {
        s.err(err);
      }
    },
  });
  A.data('feedPage', () => ({ ...feedPage(), ...postActs() }));

  // ---------- 單則公告與留言 ----------
  A.data('postPage', () => ({
    ...postActs(),
    p: null,
    cm: '',
    gone: '',
    side: false,
    more: [],
    other: [],
    get from() {
      const s = this.$store.s,
        b = s.back;
      return b.page === 'unit'
        ? s.org.find(u => u.id === b.arg)?.name || '單位'
        : {
            home: '首頁',
            feed: '動態',
            agenda: '行程',
            messages: '訊息',
            func: '功能',
            service: '服務與單位',
            form: '表單',
            forms: '表單',
          }[b.page] || '動態';
    },
    head(x) {
      return x.pin || headline(x.md);
    },
    get lists() {
      return [
        [this.$store.s.src(this.p.author).name + '的其他公告', this.more],
        ['跑馬燈上的公告', this.other],
      ].filter(x => x[1].length);
    },
    init() {
      this.$watch('$store.s.route', r => r.page === 'post' && this.load());
      window.addEventListener('now:reload', () => this.$store.s.route.page === 'post' && this.load(true));
      window.addEventListener('now:notice', e => {
        const r = this.$store.s.route;
        if (r.page === 'post' && e.detail.has('posts:' + r.arg)) this.load(true);
      });
      if (this.$store.s.ready && this.$store.s.route.page === 'post') this.load();
    },
    async load(keep) {
      if (!keep) this.p = null;
      this.gone = '';
      this.more = this.other = [];
      this.side = true;
      const id = this.$store.s.route.arg;
      try {
        this.p = await api.post(id);
      } catch (e) {
        if (id === this.$store.s.route.arg) this.gone = e.message;
        return;
      }
      try {
        // 旁邊列出同一個單位的其他公告，和跑馬燈上的公告
        const [a, b] = await Promise.all([api.posts({ source: this.p.author, limit: 5 }), api.posts({ filter: 'pinned', limit: 8 })]);
        if (id !== this.$store.s.route.arg) return;
        this.side = false;
        this.more = a.posts.filter(x => x.id !== id).slice(0, 4);
        this.other = b.posts.filter(x => x.id !== id && x.author !== this.p.author).slice(0, 5);
      } catch {
        if (id === this.$store.s.route.arg) this.side = false;
      }
    },
    async send() {
      if (!this.$store.s.needLogin() || !this.cm.trim()) return;
      try {
        const c = await api.comment(this.p.id, this.cm);
        this.p.commentList.push(c);
        this.p.comments++;
        this.cm = '';
      } catch (e) {
        this.$store.s.err(e);
      }
    },
    async rm(c) {
      const st = this.$store.s,
        p = this.p;
      try {
        await api.deleteComment(c.id);
        p.commentList = p.commentList.filter(x => x.id !== c.id);
        p.comments--;
        // 只有自己的留言能復原，別人的不能用自己的名義補回去
        st.toast(
          '已刪除留言',
          c.author !== st.me?.id
            ? null
            : async () => {
                try {
                  p.commentList.push(await api.comment(p.id, c.body));
                  p.comments++;
                } catch (e) {
                  st.err(e);
                }
              },
        );
      } catch (e) {
        st.err(e);
      }
    },
  }));

  // ---------- 公告範本 ----------
  const TPLS = [
    ['活動', '（活動名稱）', '- 時間：\n- 地點：\n- 對象：\n- 費用：\n- 報名方式：'],
    ['截止提醒', '（事項）○/○ 截止', '**○/○（○）○○:○○** 截止。\n\n- 要準備什麼：\n- 交到哪裡：\n- 逾期怎麼辦：'],
    ['停課或異動', '（課程或服務）異動通知', '- 原本：\n- 改成：\n- 影響對象：\n- 聯絡方式：'],
    ['招募', '招募（職務或角色）', '- 工作內容：\n- 時間：\n- 條件：\n- 名額：\n- 怎麼報名：'],
    ['服務時間調整', '（單位）服務時間調整', '○/○ 到 ○/○ 的服務時間改為 ○○:○○ 到 ○○:○○。\n\n急事請聯絡：'],
  ];

  // ---------- 發布、編輯公告 ----------
  // 沒發布就關掉的草稿留在這個瀏覽器，登出時清掉
  const DK = () => 'now-draft-' + A.store('s').me?.id;
  A.data('composeDlg', () => ({
    edit: null,
    f: {},
    att: [],
    up: 0,
    msg: '',
    forms: [],
    was: '',
    sent: false,
    tpls: TPLS.map(t => t[0]),
    useTplFrom(el) {
      this.useTpl(el.value);
      el.value = '';
    },
    drop(id) {
      this.att = this.att.filter(a => a.id !== id);
    },
    // 套用範本：已經寫好的字留著，範本接在後面
    useTpl(i) {
      const t = TPLS[i];
      if (!t) return;
      const old = { h: this.f.h, b: this.f.b };
      if (!this.f.h.trim()) this.f.h = t[1];
      this.f.b = this.f.b.trim() ? `${this.f.b.trim()}\n\n${t[2]}` : t[2];
      this.$store.s.toast(`已套用「${t[0]}」範本`, () => Object.assign(this.f, old));
    },
    blank() {
      const s = this.$store.s,
        w =
          s.org
            .find(u => u.id === s.me?.id)
            ?.sv?.map(x => x.who)
            .join('') || '生';
      return {
        h: '',
        b: '',
        g: [...'生職外'].filter(x => w.includes(x) && (x !== '外' || s.can('ext'))),
        dept: '',
        grade: '',
        tr: '',
        date: '',
        start: '',
        end: '',
        t: '',
        dl: '',
        pin: false,
        pinText: '',
        pinEnd: '',
        link: '',
        formId: '',
      };
    },
    init() {
      window.addEventListener('now:compose', e => this.open(e.detail));
      this.f = this.blank();
    },
    async open(p) {
      const fo = p?.form,
        s = this.$store.s;
      if (!s.can('post')) return;
      p = p?.id ? p : null; // 從表單頁過來會帶表單
      document.querySelectorAll('[popover]:popover-open').forEach(x => x.hidePopover());
      this.edit = p;
      this.msg = '';
      this.sent = false;
      this.att = p ? p.att.filter(a => a.id) : [];
      this.$root.querySelector('now-tb')?.view(false);
      const h = p && p.md.match(/^#{1,6} (.*)\n?/),
        at = p?.ev?.at || '';
      this.f = p
        ? {
            h: h ? h[1] : '',
            b: h ? p.md.slice(h[0].length) : p.md,
            g: p.aud ? [...p.aud.g] : ['生', '職', '外'],
            dept: p.aud?.dept || '',
            grade: p.aud?.grade || '',
            tr: p.aud?.tr || '',
            date: at.slice(0, 10),
            start: hm(at),
            end: p.ev?.end || '',
            t: p.ev?.t || '',
            dl: p.dl || '',
            pin: !!p.pin,
            pinText: p.pin && p.pin !== headline(p.md) ? p.pin : '',
            pinEnd: p.pinEnd || '',
            link: p.link || '',
            formId: p.formId || '',
          }
        : this.blank();
      try {
        this.forms = (await api.forms()).mine.filter(f => fSt(f) !== '草稿' || f.id === this.f.formId);
      } catch {
        this.forms = [];
      }
      if (fo)
        Object.assign(this.f, {
          formId: fo.id,
          h: fo.title,
          dl: (fo.close || '').slice(0, 10),
          g: fo.aud ? [...fo.aud.g] : ['生', '職', '外'],
          dept: fo.aud?.dept || '',
          grade: fo.aud?.grade || '',
          tr: fo.aud?.tr || '',
        });
      this.$root.showModal();
      this.$nextTick(() => {
        this.$root.querySelector('.dlgs').scrollTop = 0;
        this.$refs.h.focus();
      });
      const d = !p && !fo && localStorage.getItem(DK());
      if (d) {
        try {
          Object.assign(this.f, JSON.parse(d));
          s.toast(
            '已接回上次沒發布的草稿',
            () => {
              localStorage.removeItem(DK());
              this.f = this.blank();
            },
            null,
            '清空重寫',
          );
        } catch {}
      }
      this.was = this.raw();
    },
    raw() {
      return JSON.stringify([this.f, this.att.map(a => a.id)]);
    },
    closed() {
      if (this.sent || this.edit || (!this.f.h.trim() && !this.f.b.trim())) return;
      localStorage.setItem(DK(), JSON.stringify(this.f));
      this.$store.s.toast('草稿已留著，下次按「發布公告」會接著寫');
    },
    async files(e) {
      for (const file of e.target.files) {
        if (!/^(image|video)\//.test(file.type)) {
          this.$store.s.toast('這裡只收圖片或影片，文件請貼連結');
          continue;
        }
        if (this.att.length >= 4) {
          this.$store.s.toast('最多四個附件');
          break;
        }
        this.up++;
        try {
          this.att.push(await api.upload(file));
        } catch (err) {
          this.$store.s.err(err);
        }
        this.up--;
      }
      e.target.value = '';
    },
    // 送出去的內容。只填截止日時，截止日就是行程上的日期
    get body() {
      const f = this.f,
        t = f.h.trim(),
        st = f.g.includes('生'),
        l = f.link.trim();
      return {
        md: (t ? `### ${t}\n` : '') + f.b.trim(),
        aud: { g: f.g, dept: (st && f.dept) || undefined, grade: (st && f.grade) || undefined, tr: (st && f.tr) || undefined },
        ev: f.date
          ? { date: f.date, start: f.start, end: f.start ? f.end : '', t: f.t.trim() || t.slice(0, 30) || '活動' }
          : f.dl
            ? { date: f.dl, start: '', end: '', t: (f.t.trim() || (t || '報名').slice(0, 26)) + (f.t.trim() ? '' : '截止') }
            : null,
        dl: f.dl,
        pin: f.pin ? (f.pinText.trim() || t || headline(f.b)).slice(0, 40) : null,
        pinEnd: f.pin ? f.pinEnd || f.dl || f.date || ymd(new Date(Date.now() + 6048e5)) : '',
        link: l && !/^https?:/.test(l) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(l) ? 'https://' + l : l,
        formId: f.formId || null,
        att: this.att.map(a => a.id),
      };
    },
    get preview() {
      const b = this.body;
      return {
        id: 'preview',
        author: this.$store.s.me?.id,
        at: new Date().toISOString(),
        md: b.md || '填寫後，這裡會顯示公告的樣子。',
        aud: b.aud,
        ev: b.ev ? { at: b.ev.date + (b.ev.start ? 'T' + b.ev.start : ''), end: b.ev.end, t: b.ev.t } : null,
        dl: b.dl,
        formTitle: this.forms.find(x => x.id === b.formId)?.title,
        formId: b.formId,
        link: b.link,
        att: this.att,
        likes: 0,
        comments: 0,
        mine: false,
      };
    },
    get who() {
      const f = this.f,
        G = { 生: '學生', 職: '教職員', 外: '校外人士' },
        st = f.g.includes('生') && [f.tr, this.$store.s.school?.depts[f.dept], f.grade && `${f.grade} 年級`].filter(Boolean).join(' ');
      return !f.g.length
        ? '還沒有選誰看得到。'
        : `${f.g.length === 3 && !st ? '所有人' : f.g.map(x => (x === '生' && st ? st : G[x])).join('、')}看得到${f.g.includes('職') ? '' : '，教職員也查得到'}。`;
    },
    get pinNote() {
      const b = this.body;
      return b.pin
        ? `會在跑馬燈顯示到 ${dayName(b.pinEnd)}，之後自動下架，貼文保留。${this.f.pinEnd ? '' : '日期改了，下架日會跟著改。'}`
        : '';
    },
    // 內文寫的日期和欄位對不上時提醒
    get dateWarn() {
      const f = this.f,
        ds = [...`${f.h} ${f.b}`.matchAll(/(?<![\d/])(\d{1,2})[/月](\d{1,2})(?![\d/])/g)].map(m => `${+m[1]}/${+m[2]}`),
        l = [f.date, f.dl].filter(Boolean).map(x => `${+x.slice(5, 7)}/${+x.slice(8, 10)}`);
      if (f.date && f.dl && f.dl > f.date) return '截止日比活動日晚，請再確認。';
      if (f.end && (!f.start || f.end <= f.start)) return f.start ? '結束時間要比開始時間晚。' : '填了結束時間，也要填開始時間。';
      if (!ds.length || !l.length) return ds.length && !l.length ? '內文有日期，填進下面的欄位後，大家才能加入行程。' : '';
      const no = l.filter(x => !ds.includes(x));
      return no.length ? `內文寫的是 ${[...new Set(ds)].slice(0, 3).join('、')}，欄位是 ${no.join('、')}，請確認哪個才對。` : '';
    },
    async submit() {
      const f = this.f,
        s = this.$store.s,
        p = this.edit,
        b = this.body,
        bad = m => {
          this.msg = m;
          s.toast(m);
        };
      this.msg = '';
      if (!f.h.trim() && !(p && f.b.trim())) return bad('請寫標題');
      if (!f.g.length) return bad('請選誰看得到');
      if (this.up) return bad('檔案還在上傳，請等一下');
      if (b.link && !/^https?:\/\/\S+\.\S+/.test(b.link)) return bad('連結看起來不完整，請貼上完整網址');
      if (f.end && (!f.start || f.end <= f.start)) return bad('結束時間要比開始時間晚');
      if (!p && b.ev && b.ev.date < today()) return bad('日期已經過了，請再確認');
      if (p && this.raw() === this.was) return bad('內容沒有改動');
      const again = () => {
        window.dispatchEvent(new Event('now:posted'));
        if (s.route.page === 'post') window.dispatchEvent(new Event('now:reload'));
      };
      try {
        if (p) {
          const e = p.ev,
            old = {
              md: p.md,
              aud: p.aud || { g: ['生', '職', '外'] },
              ev: e ? { date: e.at.slice(0, 10), start: hm(e.at), end: e.end || '', t: e.t } : null,
              dl: p.dl,
              pin: p.pin,
              pinEnd: p.pinEnd,
              link: p.link,
              formId: p.formId,
              att: p.att.filter(a => a.id).map(a => a.id),
            };
          const r = await api.updatePost(p.id, {
            ...b,
            tell: `公告更正：${headline(b.md)}${b.ev ? `，${dayName(b.ev.date)}${b.ev.start ? ` ${b.ev.start}` : ''}` : ''}`,
          });
          this.sent = true;
          this.$root.close();
          again();
          s.toast(`已更正${r.told ? `，並通知 ${r.told} 位加入行程的人` : ''}`, async () => {
            try {
              await api.updatePost(p.id, old);
              again();
              s.toast('已復原');
            } catch (x) {
              s.err(x);
            }
          });
        } else {
          const r = await api.createPost(b);
          this.sent = true;
          localStorage.removeItem(DK());
          this.$root.close();
          again();
          s.toast('已發布', null, ['看這則', '#post/' + r.id]);
        }
      } catch (e) {
        bad(e.message);
      }
    },
  }));

  registerMsgs(A);
  registerHome(A);
  wireDialogs();
});

// ---------- 推薦排序（在瀏覽器裡算） ----------
// 越新越前面；互動多的、追蹤的、和自己身分或系年級有關的加分。同時算出推薦理由，讓人知道為什麼看到這則。
function score(p, s) {
  const kind = s.src(p.author).kind,
    g = p.aud?.g,
    staff = s.isSource || ['teacher', 'ta', 'staff', 'root'].includes(s.role);
  let x = 60 - ((Date.now() - new Date(p.at)) / 36e5) * 0.35 + Math.log2(p.likes + p.comments * 3 + 1) * 2,
    why = '校園熱門';
  if (p.mine) return { x: x + 40, why: '' };
  if (s.follows.includes(p.author)) {
    x += 14;
    why = '你追蹤的單位';
  }
  if (staff) {
    if (g?.includes('職') && !g.includes('生')) {
      x += 26;
      why = '給教職員';
    } else if (['社團', '合作單位'].includes(kind) || p.aud?.dept) x -= 30;
  } else if (!s.me) {
    if (g?.includes('外')) {
      x += 60;
      why = '校外也能參加';
    }
  } else if (p.aud?.grade) {
    x += 20;
    why = `因為你是${s.school.depts[s.me.dept] || ''}${DAY[s.me.grade] || ''}年級`;
  } else if (p.aud?.dept) {
    x += 10;
    why = `和${s.school.depts[p.aud.dept] || '你的系所'}相關`;
  }
  if (p.ev && p.ev.at.slice(0, 10) < today()) x -= 25; // 已經辦完的往後排
  return { x, why };
}
function rank(posts, s) {
  return posts
    .map(p => {
      const r = score(p, s);
      p.why = r.why;
      return [r.x, p];
    })
    .sort((a, b) => b[0] - a[0])
    .map(r => r[1]);
}
// 單位要回的訊息：最後一則是對方傳的，而且沒有轉給別的單位
const toDo = t => !t.movedTo && t.lastMine === false;

// 行程：加入行程的公告、自己的事件、學校行事曆，合在一起依日期排
async function agendaItems(s, days = 90) {
  const none = { posts: [], events: [] };
  const [marked, own, ev] = await Promise.all([
    s.me ? api.posts({ filter: 'marked', limit: 50 }) : api.posts({ limit: 50 }),
    s.isSource ? api.posts({ filter: 'mine', limit: 50 }) : none,
    s.me ? api.events() : none,
  ]);
  if (!s.me) marked.posts = marked.posts.filter(p => p.aud?.g.includes('外')); // 訪客看開放給校外的活動
  marked.posts = [...new Map([...marked.posts, ...own.posts].map(p => [p.id, p])).values()]; // 單位自己發的公告也在行程裡
  const until = ymd(new Date(Date.now() + days * 864e5)),
    from = today();
  const l = [
    ...marked.posts
      .filter(p => p.ev)
      .map(p => ({
        kind: 'post',
        id: p.id,
        at: p.ev.at,
        e: p.ev.end,
        t: p.ev.t || headline(p.md).slice(0, 20),
        sub: s.src(p.author).name,
        mine: p.mine,
      })),
    ...marked.posts
      .filter(p => p.dl && p.dl !== p.ev?.at.slice(0, 10))
      .map(p => ({
        kind: 'dl',
        id: p.id,
        at: p.dl,
        all: true,
        t: (p.ev?.t || headline(p.md).slice(0, 16)) + ' 截止',
        sub: s.src(p.author).name,
        mine: p.mine,
      })),
    ...ev.events.map(e => ({
      kind: 'own',
      id: e.id,
      at: e.date + (e.start ? 'T' + e.start : ''),
      e: e.end,
      t: e.title,
      sub: e.note,
      raw: e,
      all: !e.start,
    })),
  ];
  // 同一天、同一件事，公告和學校行事曆都有時只留公告那筆（名稱有連續四個字相同就算同一件，學期代號不算）
  const twin = (d, t) => {
    const k = t.replace(/\d+-\d\s*/, '');
    return l.some(
      x => x.kind !== 'own' && x.at.startsWith(d) && [...k].some((_, i) => i + 4 <= k.length && x.t.includes(k.slice(i, i + 4))),
    );
  };
  l.push(
    ...(s.me ? s.school?.calendar || [] : [])
      .filter(([d, t]) => !twin(d, t))
      .map(([d, t, h]) => ({ kind: 'cal', id: d + t, at: d + (h ? 'T' + h : ''), t, sub: '學校行事曆', all: !h })),
  );
  return l
    .filter(x => x.at.slice(0, 10) >= from && x.at.slice(0, 10) <= until)
    .sort((a, b) => (a.at.length === 10 ? a.at + 'T00:00' : a.at).localeCompare(b.at.length === 10 ? b.at + 'T00:00' : b.at));
}

import { registerMsgs } from './msgs.js';
import { registerHome } from './home.js';
export { agendaItems, rank, toDo };
