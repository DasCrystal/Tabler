// 北護 NOW 前端：Alpine.js 負責狀態與畫面綁定，Web Components 畫重複的區塊，api.js 是唯一的資料通道。
// 推薦排序、查課、衝堂、行程合併這些計算都在瀏覽器做，後端只提供資料與驗證。
import { api } from './api.js';
import { esc, ic, md, rel, dayName, hm, left, clock, size, greet, plain, headline, unitIcon, nf, today, ymd, DAY } from './util.js';
import './components.js';

const KINDNAME = { 校內: '校內單位', 社團: '社團', 合作單位: '合作單位' };
const ROLENAME = { student: '學生', teacher: '老師', ta: '助教', staff: '職員', unit: '業務單位', club: '社團', coop: '合作單位', root: 'root' };
window.NOW = { esc, ic, md, rel, dayName, hm, left, clock, size, plain, headline, unitIcon, DAY, ROLENAME };

// ---------- 課程目錄（靜態檔，第一次用到才下載） ----------
let CAT = null, BY = null;
const runs = a => { const o = []; for (const p of [...new Set(a)].sort((x, y) => x - y)) { const l = o[o.length - 1]; l && p === l[1] + 1 ? l[1] = p : o.push([p, p]); } return o; };
async function catalog(school) {
  if (CAT) return CAT;
  const rows = await api.staticData('courses');
  CAT = rows.map((r, i) => {
    const [id, group, cls, name, en, dept, grade, type, credits, people, weeks, hours, teacher, mt, note, abs] = r;
    const seg = mt.flatMap(([d, ps, room]) => runs(ps).map(([a, b]) => ({ d, a, b, room })));
    const c = { i, id, group, cls, name, en, dept, grade, type, credits, people, weeks, hours, teacher, note, abs, seg,
      slots: new Set(seg.flatMap(s => Array.from({ length: s.b - s.a + 1 }, (_, k) => `${s.d}-${s.a + k}`))),
      time: seg.map(s => `週${DAY[s.d]} ${s.a === s.b ? s.a : `${s.a}–${s.b}`} 節`).join('、') || '未排時間',
      room: [...new Set(seg.map(s => s.room).filter(Boolean))].join('、') || '另行公布',
      deptName: school.depts[dept.slice(0, 2)] || '其他', sys: school.systems[dept[3]] || '其他' };
    c.text = nf([name, en, teacher, cls, c.room, id].join(' '));
    return c;
  });
  BY = new Map(CAT.map(c => [c.id, c]));
  return CAT;
}
const courseOf = id => BY?.get(id);
const clash = (a, b) => [...a.slots].some(k => b.slots.has(k));

document.addEventListener('alpine:init', () => {
  const A = window.Alpine;

  // ---------- 全站狀態 ----------
  A.store('s', {
    ready: false, me: null, perms: {}, sources: {}, roles: [], follows: [], unread: 0,
    school: null, org: [], route: { page: 'home', arg: '', sub: '' }, toastMsg: '', busy: false, gen: 0,
    get role() { return this.me?.role || 'visitor'; },
    get isSource() { return ['unit', 'club', 'coop'].includes(this.role); },
    can(p) { return !!this.perms[p]; },
    src(id) {
      const s = this.sources[id];
      if (s) return { ...s, kindName: KINDNAME[s.kind] || '' };
      if (this.me?.id === id) return { ...this.me, kindName: KINDNAME[this.me.kind] || '' };
      return { id, name: id, ini: '?', color: '--d4', kindName: '' };
    },
    async load() {
      const [b, school, org] = await Promise.all([api.bootstrap(), this.school ? null : api.staticData('school'), this.org.length ? null : api.staticData('org')]);
      if (school) this.school = school;
      if (org) this.org = org;
      this.use(b);
    },
    // 換成這個帳號的資料：開站、登入、登出都走這裡，畫面一次換完
    use(b) {
      Object.assign(this, { me: b.me, perms: b.perms, roles: b.roles, follows: b.follows, unread: b.unread });
      this.sources = Object.fromEntries(b.sources.map(s => [s.id, s]));
      this.applyPrefs();
      this.ready = true;
      this.gen++; // 換帳號前送出的請求，回來時看到號碼不同就不再使用
      window.dispatchEvent(new Event('now:reload'));
    },
    applyPrefs() {
      const p = this.me?.prefs || JSON.parse(localStorage.getItem('now-prefs') || '{}');
      const t = p.theme || 'system', r = document.documentElement;
      for (const x of [r, document.body]) { if (t === 'system') delete x.dataset.eff; else x.dataset.eff = t; }
      if (p.size) r.dataset.size = 'lg'; else delete r.dataset.size;
    },
    async setPrefs(p) {
      const cur = { ...(this.me?.prefs || JSON.parse(localStorage.getItem('now-prefs') || '{}')), ...p };
      if (this.me) { this.me.prefs = (await api.savePrefs(p)).prefs; } else localStorage.setItem('now-prefs', JSON.stringify(cur));
      this.applyPrefs();
    },
    toast(m) { this.toastMsg = m; const t = document.getElementById('toast'); try { t.showPopover(); } catch { } clearTimeout(this._tt); this._tt = setTimeout(() => { try { t.hidePopover(); } catch { } }, 3200); },
    err(e) { this.toast(e?.message || '發生錯誤，請再試一次'); },
    go(h) { location.hash = h; },
    needLogin() { if (this.me) return true; document.getElementById('dLogin').showModal(); return false; },
    week() { const s = this.school; if (!s) return 1; return Math.max(1, Math.min(18, Math.floor((Date.now() - new Date(s.termStart + 'T00:00')) / 6048e5) + 1)); },
    termOff() { return this.school && today() > this.school.termEnd; },
  });

  // 網址的 # 決定顯示哪一頁：#feed、#post/p1、#messages/t1、#form/f1/edit……
  const route = () => {
    const [page = 'home', arg = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    A.store('s').route = { page: page || 'home', arg, sub };
    document.body.dataset.p = page || 'home'; // 樣式表依這個決定手機版哪一頁要顯示跑馬燈
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    window.scrollTo(0, 0);
  };
  addEventListener('hashchange', route); route();
  A.store('s').load().catch(e => A.store('s').err(e));

  // ---------- 標題列：招呼語、跑馬燈 ----------
  A.data('shell', () => ({
    pins: [], still: matchMedia('(prefers-reduced-motion: reduce)').matches,
    get hello() { const s = this.$store.s; return s.me ? `${greet()}，${s.me.name}！` : '您尚未登入'; },
    get sub() {
      const s = this.$store.s; if (!s.me) return '點此登入';
      const d = new Date(), h = s.school?.holidays?.[today()];
      return `${d.getMonth() + 1}/${d.getDate()}（${DAY[d.getDay() || 7]}）${h ? h + '放假' : ''}`;
    },
    async init() {
      const load = async () => { const g = this.$store.s.gen; try { const r = await api.posts({ filter: 'pinned', limit: 12 }); if (g === this.$store.s.gen) this.pins = r.posts; } catch { } };
      window.addEventListener('now:reload', load); window.addEventListener('now:posted', load);
      if (this.$store.s.ready) load();
    },
    // 選單開在招呼語正下方、靠右對齊
    meClick(btn) {
      if (!this.$store.s.me) { document.getElementById('dLogin').showModal(); return; }
      const p = document.getElementById('meP'), r = btn.getBoundingClientRect();
      p.style.top = `${r.bottom + 8}px`; p.style.right = `${Math.max(12, document.documentElement.clientWidth - r.right)}px`; p.style.maxHeight = `calc(100dvh - ${Math.round(r.bottom + 20)}px)`;
      p.togglePopover();
    },
  }));

  // ---------- 登入 ----------
  A.data('loginDlg', () => ({
    id: '', pw: '', msg: '', demo: [['an.lin', '林小安', '學生，護理系二年級'], ['fang', '方老師', '老師，教病理學'], ['wu.t', '吳助教', '助教，協助病理學'], ['ntunhs.dance', '熱舞社', '社團，可以發公告'], ['reg', '註冊組', '業務單位'], ['root', 'root', '管理帳號、身分與授權']],
    pick(i) { this.id = i; this.$nextTick(() => this.$refs.pw.focus()); },
    busy: false,
    async submit() {
      if (this.busy) return;
      this.msg = ''; this.busy = true;
      try { this.$store.s.use(await api.login(this.id.trim(), this.pw)); this.pw = ''; this.$root.close(); this.$store.s.toast('登入成功'); }
      catch (e) { this.msg = e.message; }
      this.busy = false;
    },
  }));

  // ---------- 帳戶選單（名片、外觀、變更密碼、登出） ----------
  A.data('meMenu', () => ({
    pwOpen: false, old: '', pw: '', pw2: '', msg: '',
    async logout() { try { const b = await api.logout(); document.getElementById('meP').hidePopover(); location.hash = '#home'; this.$store.s.use(b); this.$store.s.toast('已登出'); } catch (e) { this.$store.s.err(e); } },
    async changePw() {
      this.msg = '';
      if (this.pw !== this.pw2) { this.msg = '兩次輸入的新密碼不一樣'; return; }
      try { await api.changePassword(this.old, this.pw); this.old = this.pw = this.pw2 = ''; this.pwOpen = false; this.$store.s.toast('密碼已變更，其他裝置已經登出'); }
      catch (e) { this.msg = e.message; }
    },
  }));

  // ---------- 首頁 ----------
  A.data('homePage', () => ({
    news: [], agenda: [], threads: [], classes: null, loaded: false,
    // 四格的位置依身分：師生先看課，單位先看訊息，訪客先看公告
    at(k) {
      const s = this.$store.s, o = !s.me ? ['news', 'agenda', 'cls', 'msg'] : ['student', 'teacher', 'ta'].includes(s.role) ? ['cls', 'agenda', 'news', 'msg'] : ['msg', 'news', 'agenda', 'cls'];
      return 'q' + (o.indexOf(k) + 1);
    },
    init() { this.$watch('$store.s.route.page', p => p === 'home' && this.load()); window.addEventListener('now:reload', () => { this.loaded = false; this.news = []; this.agenda = []; this.threads = []; this.classes = null; this.load(); }); this.load(); },
    async load() {
      const s = this.$store.s; if (!s.ready || s.route.page !== 'home') return;
      try {
        const g = s.gen, [p, ag, th, tt] = await Promise.all([api.posts({ limit: 30 }), s.me ? agendaItems(s, 30) : [], s.me ? api.threads() : null, s.me ? api.timetables() : null, s.me ? catalog(s.school) : null]);
        if (g !== s.gen) return;
        this.news = rank(p.posts, s).filter(x => !x.mine).slice(0, 4);
        this.agenda = ag.slice(0, 4);
        this.threads = th ? th.threads.slice(0, 3) : [];
        this.classes = tt ? nextClasses((tt.timetables.find(t => t.main)?.ids || []).map(courseOf).filter(Boolean), s.school) : null;
        this.loaded = true;
      } catch (e) { s.err(e); }
    },
  }));

  // ---------- 校園動態 ----------
  const feedPage = () => ({
    tab: 'all', posts: [], next: '', loading: false, forms: [], seq: 0,
    async init() {
      this.$watch('$store.s.route.page', p => p === 'feed' && this.reset());
      window.addEventListener('now:reload', () => { if (!this.$store.s.me && this.tab !== 'forms') this.tab = 'all'; this.posts = []; if (this.$store.s.route.page === 'feed') this.reset(); });
      if (this.$store.s.route.page === 'feed') this.reset();
      window.addEventListener('now:posted', () => this.reset());
      const io = new IntersectionObserver(es => es[0].isIntersecting && this.more(), { rootMargin: '600px' });
      io.observe(this.$refs.end);
    },
    setTab(t) { this.tab = t; this.reset(); },
    async reset() { this.seq++; this.loading = false; this.posts = []; this.next = ''; if (this.tab === 'forms') { this.forms = (await api.forms()).open; return; } await this.more(); },
    async more() {
      const s = this.$store.s;
      if (!s.ready || this.loading || this.next === null || this.tab === 'forms' || s.route.page !== 'feed') return;
      this.loading = true; const q = this.seq;
      try {
        const o = { limit: 15, before: this.next || undefined };
        if (this.tab === 'saved') o.filter = 'saved';
        const r = await api.posts(o); if (q !== this.seq) return;
        let l = r.posts;
        if (this.tab === 'follow') l = l.filter(p => s.follows.includes(p.author));
        if (this.tab === 'all') l = rank(l, s);
        this.posts.push(...l); this.next = r.next;
      } catch (e) { s.err(e); if (q !== this.seq) return; }
      this.loading = false;
    },
  });

  // 公告上的按鈕（讚、儲存、加入行程、追蹤、分享、私訊、編輯、撤下）
  const postActs = () => ({
    async act(e, list) {
      const s = this.$store.s, { a, post: p } = e.detail;
      if (a === 'share') { const u = `${location.origin}/#post/${p.id}`; try { if (navigator.share) await navigator.share({ title: headline(p.md).slice(0, 40), url: u }); else { await navigator.clipboard.writeText(u); s.toast('已複製連結'); } } catch { } return; }
      if (!s.needLogin()) return;
      try {
        if (a === 'like') { const on = !p.liked; await api.like(p.id, on); p.liked = on; p.likes += on ? 1 : -1; }
        else if (a === 'save') { const on = !p.saved; await api.save(p.id, on); p.saved = on; s.toast(on ? '已儲存' : '已取消儲存'); }
        else if (a === 'mark') { const on = !p.marked; await api.mark(p.id, on); p.marked = on; s.toast(on ? '已加入行程' : '已從行程移除'); }
        else if (a === 'follow') { const on = !s.follows.includes(p.author); await api.follow(p.author, on); s.follows = on ? [...s.follows, p.author] : s.follows.filter(x => x !== p.author); }
        else if (a === 'dm') { const t = await api.openThread(p.author, p.id); location.hash = `#messages/${t.id}`; return; }
        else if (a === 'edit') { window.dispatchEvent(new CustomEvent('now:compose', { detail: p })); return; }
        else if (a === 'pull') { if (!confirm('撤下後大家就看不到這則公告，確定嗎？')) return; await api.pullPost(p.id); if (list) list.splice(list.indexOf(p), 1); s.toast('已撤下'); if (s.route.page === 'post') location.hash = '#feed'; return; }
        if (list) list.splice(list.indexOf(p), 1, { ...p });
      } catch (err) { s.err(err); }
    },
  });
  A.data('feedPage', () => ({ ...feedPage(), ...postActs() }));

  // ---------- 單則公告與留言 ----------
  A.data('postPage', () => ({
    ...postActs(),
    p: null, cm: '', gone: '',
    init() { this.$watch('$store.s.route', r => r.page === 'post' && this.load()); window.addEventListener('now:reload', () => this.$store.s.route.page === 'post' && this.load(true)); if (this.$store.s.ready && this.$store.s.route.page === 'post') this.load(); },
    async load(keep) { if (!keep) this.p = null; this.gone = ''; try { this.p = await api.post(this.$store.s.route.arg); } catch (e) { this.gone = e.message; } },
    async send() {
      if (!this.$store.s.needLogin() || !this.cm.trim()) return;
      try { const c = await api.comment(this.p.id, this.cm); this.p.commentList.push(c); this.p.comments++; this.cm = ''; } catch (e) { this.$store.s.err(e); }
    },
    async rm(c) { try { await api.deleteComment(c.id); this.p.commentList = this.p.commentList.filter(x => x !== c); this.p.comments--; } catch (e) { this.$store.s.err(e); } },
  }));

  // ---------- 發布、編輯公告 ----------
  A.data('composeDlg', () => ({
    edit: null, f: {}, att: [], up: 0, msg: '', forms: [],
    blank() { return { md: '', g: ['生', '職'], dept: '', grade: '', tr: '', date: '', start: '', end: '', t: '', dl: '', pin: false, pinText: '', pinEnd: '', link: '', formId: '' }; },
    init() { window.addEventListener('now:compose', e => this.open(e.detail)); this.f = this.blank(); },
    async open(p) {
      p = p?.id ? p : null; // 發布新公告時沒有帶公告進來
      this.edit = p; this.msg = ''; this.att = p ? p.att.filter(a => a.id) : [];
      this.f = p ? { md: p.md, g: p.aud ? [...p.aud.g] : ['生', '職', '外'], dept: p.aud?.dept || '', grade: p.aud?.grade || '', tr: p.aud?.tr || '', date: p.ev?.at.slice(0, 10) || '', start: hm(p.ev?.at), end: p.ev?.end || '', t: p.ev?.t || '', dl: p.dl || '', pin: !!p.pin, pinText: p.pin || '', pinEnd: p.pinEnd || '', link: p.link || '', formId: p.formId || '' } : this.blank();
      try { this.forms = (await api.forms()).mine; } catch { this.forms = []; }
      this.$root.showModal();
    },
    async files(e) {
      for (const file of e.target.files) {
        if (!/^(image|video)\//.test(file.type)) { this.$store.s.toast('公告只能附上圖片或影片'); continue; }
        this.up++; try { this.att.push(await api.upload(file)); } catch (err) { this.$store.s.err(err); } this.up--;
      }
      e.target.value = '';
    },
    get preview() {
      const f = this.f;
      return { id: 'preview', author: this.$store.s.me?.id, at: new Date().toISOString(), md: f.md || '（內容）', aud: { g: f.g }, ev: f.date ? { at: f.date + (f.start ? 'T' + f.start : ''), end: f.end, t: f.t } : null, dl: f.dl, att: this.att, likes: 0, comments: 0, mine: false };
    },
    get dateWarn() {
      const m = this.f.md.match(/(\d{1,2})\/(\d{1,2})/); if (!m || !this.f.date) return '';
      const d = new Date(this.f.date + 'T00:00');
      return (+m[1] !== d.getMonth() + 1 || +m[2] !== d.getDate()) ? `內文寫 ${m[1]}/${m[2]}，日期欄位是 ${dayName(this.f.date)}，請確認哪個才對。` : '';
    },
    async submit() {
      const f = this.f; this.msg = '';
      if (!f.g.length) { this.msg = '至少要選一種對象'; return; }
      const body = { md: f.md, aud: { g: f.g, dept: f.dept || undefined, grade: f.grade || undefined, tr: f.tr || undefined },
        ev: f.date ? { date: f.date, start: f.start, end: f.end, t: f.t } : null, dl: f.dl, pin: f.pin ? (f.pinText || headline(f.md).slice(0, 40)) : null, pinEnd: f.pinEnd, link: f.link, formId: f.formId || null, att: this.att.map(a => a.id) };
      try {
        if (this.edit) await api.updatePost(this.edit.id, body); else await api.createPost(body);
        this.$root.close(); this.$store.s.toast(this.edit ? '已更正' : '已發布');
        window.dispatchEvent(new Event('now:posted')); if (this.$store.s.route.page === 'post') window.dispatchEvent(new Event('hashchange'));
      } catch (e) { this.msg = e.message; }
    },
  }));

  // ---------- 全部功能（導覽列最右側） ----------
  A.data('funcPage', () => ({
    q: '',
    get groups() {
      const s = this.$store.s, me = !!s.me, t = nf(this.q).trim();
      const G = [
        ['每天會用到', [['feed', '校園動態', '#feed', '公告 貼文 社團 活動'], ['msg', '訊息', '#messages', '聊天 私訊 詢問 問單位'], ['cal', '行程', '#agenda', '行事曆 日曆 校曆 截止 考試'], s.can('post') && ['edit', '發布公告', '@compose', '發文 貼文']]],
        ['課程', [['search', '找課', '#courses', '查課 選課 通識 教室 老師 空堂'], me && ['grid', '課表', '#timetable', '排課 預選 空堂 衝堂 分享'], me && ['folder', '教材', '#mats', '講義 投影片 筆記']]],
        ['辦事', [['form', '表單', '#forms', '填寫 報名 申請 問卷 回覆'], s.can('form') && ['plus', '建立表單', '#newform', '問卷 報名'], ['people', '服務與單位', '#service', '處室 電話 分機 請假 報修 成績單'], s.can('root') && ['shield', '帳號與授權', '#admin', '權限 身分組 root']]],
        ['依單位找', s.org.filter(u => !u.up).map(u => [unitIcon(u), u.name, '#unit/' + u.id, s.org.filter(c => c.up === u.k).map(c => c.name).join(' ')])],
      ];
      return G.map(([n, l]) => [n, l.filter(x => x && (!t || nf(x[1] + x[3]).includes(t)))]).filter(x => x[1].length);
    },
  }));

  // ---------- 服務與單位 ----------
  A.data('servicePage', () => ({
    q: '', who: '生', on: '',
    subs(k) { return this.$store.s.org.filter(c => c.up === k); },
    up(u) { return u.up ? this.$store.s.org.find(x => x.k === u.up) : null; },
    whoT(w) { return [...(w || '生')].map(x => ({ 生: '學生', 職: '教職員', 外: '校外人士' })[x]).join('、'); },
    get hits() {
      const s = this.$store.s, t = nf(this.q).trim();
      const all = s.org.flatMap(u => (u.sv || []).map(v => ({ ...v, unit: u })));
      return all.filter(v => (v.who || '生').includes(this.who) && (!t || nf([v.t, v.how, v.kw, v.need, v.unit.name].join(' ')).includes(t))).slice(0, 30);
    },
    get unit() { return this.$store.s.org.find(u => u.id === this.$store.s.route.arg || u.k === this.$store.s.route.arg); },
    async ask(u) { if (!this.$store.s.needLogin()) return; try { const t = await api.openThread(u.id); location.hash = `#messages/${t.id}`; } catch (e) { this.$store.s.err(e); } },
  }));

  registerMore(A);
});

// ---------- 推薦排序（在瀏覽器裡算） ----------
// 越新越前面；追蹤的來源、快到的活動、自己系年級的公告加分；已經過期的活動扣分。
function rank(posts, s) {
  const now = Date.now();
  const score = p => {
    let x = -(now - new Date(p.at)) / 36e5; // 每舊一小時扣 1 分
    if (s.follows.includes(p.author)) x += 24;
    if (p.ev) { const d = (new Date(p.ev.at.slice(0, 10) + 'T23:59') - now) / 864e5; x += d < 0 ? -72 : d < 7 ? 36 - d * 3 : 0; }
    if (p.aud?.dept && p.aud.dept === s.me?.dept) x += 18;
    if (p.pin) x += 12;
    x += Math.log2(1 + p.likes) * 2;
    return x;
  };
  return [...posts].sort((a, b) => score(b) - score(a));
}

// 接下來的課（今天還沒上完的，或下一個有課的日子；放假和學期結束後不算）
function nextClasses(cs, school) {
  const now = new Date(), hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), k = ymd(d), wd = d.getDay() || 7;
    if (k > school.termEnd) break;
    if (school.holidays[k]) continue;
    const l = cs.flatMap(c => c.seg.filter(s => s.d === wd && (i || school.periods[s.b]?.[1] > hhmm)).map(s => ({ c, s }))).sort((a, b) => a.s.a - b.s.a);
    if (l.length) return { i, wd, l };
  }
  return { i: -1, l: [], any: cs.length > 0 };
}

// 行程：加入行程的公告、自己的事件、學校行事曆，合在一起依日期排
async function agendaItems(s, days = 90) {
  const [marked, ev] = await Promise.all([api.posts({ filter: 'marked', limit: 50 }), api.events()]);
  const until = ymd(new Date(Date.now() + days * 864e5)), from = today();
  const l = [
    ...marked.posts.filter(p => p.ev).map(p => ({ kind: 'post', id: p.id, at: p.ev.at, e: p.ev.end, t: p.ev.t || headline(p.md).slice(0, 20), sub: s.src(p.author).name })),
    ...marked.posts.filter(p => p.dl && p.dl !== p.ev?.at.slice(0, 10)).map(p => ({ kind: 'dl', id: p.id, at: p.dl, all: true, t: (p.ev?.t || headline(p.md).slice(0, 16)) + ' 截止', sub: s.src(p.author).name })),
    ...ev.events.map(e => ({ kind: 'own', id: e.id, at: e.date + (e.start ? 'T' + e.start : ''), e: e.end, t: e.title, sub: e.note, raw: e, all: !e.start })),
  ];
  // 同一天、同一件事，公告和學校行事曆都有時只留公告那筆（名稱有連續四個字相同就算同一件，學期代號不算）
  const twin = (d, t) => { const k = t.replace(/\d+-\d\s*/, ''); return l.some(x => x.kind !== 'own' && x.at.startsWith(d) && [...k].some((_, i) => i + 4 <= k.length && x.t.includes(k.slice(i, i + 4)))); };
  l.push(...(s.school?.calendar || []).filter(([d, t]) => !twin(d, t)).map(([d, t, h]) => ({ kind: 'cal', id: d + t, at: d + (h ? 'T' + h : ''), t, sub: '學校行事曆', all: !h })));
  return l.filter(x => x.at.slice(0, 10) >= from && x.at.slice(0, 10) <= until).sort((a, b) => (a.at.length === 10 ? a.at + 'T00:00' : a.at).localeCompare(b.at.length === 10 ? b.at + 'T00:00' : b.at));
}

import { registerMore } from './pages.js';
export { catalog, courseOf, clash, agendaItems, rank };
