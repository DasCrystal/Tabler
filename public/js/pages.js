// 訊息、表單、課程（找課、課表、教材）、行程、root 管理
import { api } from './api.js';
import { plain, nf, today, ymd, dayName, DAY } from './util.js';
import { catalog, courseOf, clash, agendaItems } from './app.js';

const onPage = (ctx, pages, fn) => {
  const go = () => { const s = ctx.$store.s; if (s.ready && pages.includes(s.route.page)) fn(); };
  ctx.$watch('$store.s.route', go); ctx.$watch('$store.s.ready', go); window.addEventListener('now:reload', go); go();
};

export function registerMore(A) {
  // ---------- 訊息 ----------
  A.data('msgPage', () => ({
    threads: [], cur: null, msgs: [], text: '', att: [], up: 0, q: '', styles: false, tab: 'msg',
    init() { onPage(this, ['messages'], () => this.load()); },
    get list() { const t = this.q.trim(); return this.threads.filter(x => !t || (x.with.name + x.last).includes(t)); },
    async load() {
      const s = this.$store.s; if (!s.me) { this.threads = []; this.cur = null; return; }
      try {
        this.threads = (await api.threads()).threads;
        const id = s.route.arg || (matchMedia('(min-width: 760px)').matches ? this.threads[0]?.id : '');
        this.cur = this.threads.find(t => t.id === id) || null;
        if (this.cur) { this.msgs = (await api.messages(this.cur.id)).messages; this.cur.unread = 0; s.unread = this.threads.filter(t => t.unread).length; this.$nextTick(() => { const m = this.$refs.msgs; if (m) m.scrollTop = m.scrollHeight; }); }
      } catch (e) { s.err(e); }
    },
    open(t) { location.hash = `#messages/${t.id}`; },
    async files(e) { for (const f of e.target.files) { this.up++; try { this.att.push(await api.upload(f)); } catch (err) { this.$store.s.err(err); } this.up--; } e.target.value = ''; },
    // 文字樣式：在游標位置包上記號（粗體、斜體、刪除線、程式碼、連結、清單、待辦、引言）
    wrap(k) {
      const ta = this.$refs.ta, a = ta.selectionStart, z = ta.selectionEnd, v = this.text, sel = v.slice(a, z) || '文字';
      const W = { b: ['**', '**'], i: ['*', '*'], s: ['~~', '~~'], c: ['`', '`'], l: ['[', '](https://)'] }[k];
      if (W) this.text = v.slice(0, a) + W[0] + sel + W[1] + v.slice(z);
      else { const P = { ul: '- ', ol: '1. ', task: '- [ ] ', quote: '> ', h: '### ' }[k], s = v.lastIndexOf('\n', a - 1) + 1; this.text = v.slice(0, s) + P + v.slice(s); }
      this.$nextTick(() => ta.focus());
    },
    key(e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        // 清單換行時接著寫，空的那行再按一次就結束
        const ta = e.target, a = ta.selectionStart, line = this.text.slice(this.text.lastIndexOf('\n', a - 1) + 1, a), m = line.match(/^(\s*(?:[-*] \[[ x]\] |[-*] |\d+\. |> ))/i);
        if (m) { e.preventDefault(); if (line.trim() === m[1].trim()) { this.text = this.text.slice(0, a - line.length) + this.text.slice(a); } else { const n = m[1].replace(/\d+/, d => +d + 1).replace(/\[x\]/i, '[ ]'); this.text = this.text.slice(0, a) + '\n' + n + this.text.slice(a); this.$nextTick(() => { ta.selectionStart = ta.selectionEnd = a + 1 + n.length; }); } return; }
        if (matchMedia('(pointer: fine)').matches) { e.preventDefault(); this.send(); }
      }
    },
    async send() {
      if (!this.cur || (!this.text.trim() && !this.att.length)) return;
      try { const m = await api.send(this.cur.id, { body: this.text, att: this.att.map(a => a.id) }); this.msgs.push(m); this.text = ''; this.att = []; this.cur.last = plain(m.body) || '傳送了附件'; this.$nextTick(() => { const el = this.$refs.msgs; el.scrollTop = el.scrollHeight; }); }
      catch (e) { this.$store.s.err(e); }
    },
  }));

  // ---------- 表單：清單（訊息裡的子頁籤） ----------
  A.data('formsPage', () => ({
    d: { mine: [], filled: [], open: [], canCreate: false }, tab: 'mine',
    init() { onPage(this, ['forms'], () => this.load()); },
    async load() { if (!this.$store.s.me) return; try { this.d = await api.forms(); } catch (e) { this.$store.s.err(e); } },
  }));

  // ---------- 表單：填寫 ----------
  A.data('formFill', () => ({
    f: null, data: {}, sec: 0, path: [0], msg: '', done: false, gone: '',
    init() { onPage(this, ['form'], () => this.$store.s.route.sub || this.load()); },
    async load() {
      this.f = null; this.gone = ''; this.done = false; this.msg = '';
      try {
        this.f = await api.form(this.$store.s.route.arg);
        this.data = JSON.parse(JSON.stringify(this.f.myResponse?.data || {}));
        for (const q of this.f.spec.secs.flatMap(s => s.qs)) if (q.k === 'check' && !Array.isArray(this.data[q.id])) this.data[q.id] = [];
        this.sec = 0; this.path = [0];
      } catch (e) { this.gone = e.message; }
    },
    get page() { return this.f?.spec.secs[this.sec]; },
    left(q, o) { const c = this.f.counts?.[q.id]?.[o.t] || 0; return o.cap ? o.cap - c : null; },
    nextOf() {
      const s = this.page; let n = s.next ?? this.sec + 1;
      for (const q of s.qs) if (['radio', 'select'].includes(q.k)) { const o = q.opts.find(o => o.t === this.data[q.id]); if (o?.go != null) n = o.go; }
      return n === 'end' || n >= this.f.spec.secs.length ? null : n;
    },
    check() {
      for (const q of this.page.qs) { const v = this.data[q.id]; if (q.req && (v == null || v === '' || (Array.isArray(v) && !v.length))) { this.msg = `「${q.t}」必填`; return false; } }
      this.msg = ''; return true;
    },
    next() { if (!this.check()) return; const n = this.nextOf(); if (n == null) return this.submit(); this.sec = n; this.path.push(n); window.scrollTo(0, 0); },
    back() { this.path.pop(); this.sec = this.path[this.path.length - 1] || 0; },
    get last() { return this.f && this.nextOf() == null; },
    async submit() {
      if (!this.$store.s.needLogin() || !this.check()) return;
      try { const r = await api.respond(this.f.id, this.data); this.done = true; this.$store.s.toast(r.updated ? '已更新你的回覆' : '已送出'); }
      catch (e) { this.msg = e.message; }
    },
  }));

  // ---------- 表單：建立與修改 ----------
  const QK = [['short', '簡答'], ['para', '段落'], ['radio', '單選'], ['check', '複選'], ['select', '下拉選單'], ['scale', '量表'], ['date', '日期'], ['time', '時間'], ['slot', '場次（有名額）']];
  A.data('formEdit', () => ({
    f: null, msg: '', QK, renames: {}, n: 0,
    QI: { short: 'text', para: 'list', radio: 'radio', check: 'box', select: 'down', scale: 'scale', date: 'cal', time: 'clock', slot: 'people' },
    init() { onPage(this, ['form', 'newform'], () => this.load()); },
    async load() {
      const r = this.$store.s.route;
      if (r.page === 'form' && r.sub !== 'edit') return;
      this.msg = ''; this.renames = {};
      if (r.page === 'newform') this.f = { id: null, title: '', status: 'open', limitOne: true, openFrom: '', openTo: '', aud: { g: ['生', '職'] }, spec: { desc: '', secs: [{ t: '', qs: [this.q('short')] }] } };
      else { try { const f = await api.form(r.arg); f.aud ||= { g: ['生', '職', '外'] }; f.spec.secs.forEach(s => s.qs.forEach(q => { if (q.opts) q.opts.forEach(o => { o._old = o.t; }); })); this.f = f; } catch (e) { this.msg = e.message; } }
    },
    q(k) { return { id: 'q' + Date.now().toString(36) + (this.n++), k, t: '', req: false, help: '', opts: ['radio', 'check', 'select', 'slot'].includes(k) ? [{ t: '選項 1' }, { t: '選項 2' }] : undefined, min: 1, max: 5 }; },
    addQ(s, k = 'short') { s.qs.push(this.q(k)); },
    setK(q, k) { q.k = k; if (['radio', 'check', 'select', 'slot'].includes(k) && !q.opts) q.opts = [{ t: '選項 1' }]; },
    move(l, i, d) { const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; },
    async save() {
      const f = this.f; this.msg = '';
      for (const s of f.spec.secs) for (const q of s.qs) for (const o of q.opts || []) if (o._old && o._old !== o.t) { (this.renames[q.id] ||= {})[o._old] = o.t; }
      const spec = { desc: f.spec.desc, secs: f.spec.secs.map(s => ({ t: s.t, next: s.next === '' ? null : s.next, qs: s.qs.map(q => ({ id: q.id, k: q.k, t: q.t, req: q.req, help: q.help, opts: q.opts?.map(o => ({ t: o.t, cap: o.cap || undefined, go: o.go === '' || o.go == null ? undefined : o.go })), min: q.min, max: q.max })) })) };
      const body = { title: f.title, spec, aud: f.aud, openFrom: f.openFrom, openTo: f.openTo, status: f.status, limitOne: f.limitOne, renames: this.renames };
      try { const r = f.id ? await api.updateForm(f.id, body) : await api.createForm(body); this.$store.s.toast(f.id ? '已儲存，收到的回覆也一起更新了' : '已建立表單'); location.hash = `#form/${r.id}/responses`; }
      catch (e) { this.msg = e.message; }
    },
    async remove() { if (!confirm('刪除表單會一起刪掉收到的回覆，確定嗎？')) return; try { await api.deleteForm(this.f.id); location.hash = '#forms'; } catch (e) { this.$store.s.err(e); } },
  }));

  // ---------- 表單：收到的回覆（試算表檢視、CSV 匯出） ----------
  A.data('formRes', () => ({
    f: null, rows: [], view: 'grid', msg: '',
    init() { onPage(this, ['form'], () => this.$store.s.route.sub === 'responses' && this.load()); },
    async load() { this.msg = ''; try { this.f = await api.form(this.$store.s.route.arg); this.rows = (await api.responses(this.f.id)).responses; } catch (e) { this.msg = e.message; } },
    get qs() { return this.f ? this.f.spec.secs.flatMap(s => s.qs) : []; },
    cell(r, q) { const v = r.data[q.id]; return Array.isArray(v) ? v.join('、') : v ?? ''; },
    summary(q) { const c = {}; for (const r of this.rows) for (const x of [].concat(r.data[q.id] ?? [])) c[x] = (c[x] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]); },
    csv() {
      // 逗號、換行與引號照 CSV 規則包起來；開頭是公式符號的加單引號，避免在 Excel 被當成公式
      const cel = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const head = ['送出時間', '姓名', '帳號', ...this.qs.map(q => q.t)];
      const body = this.rows.map(r => [new Date(r.at).toLocaleString('zh-TW'), r.name, r.account, ...this.qs.map(q => this.cell(r, q))]);
      const blob = new Blob(['\ufeff' + [head, ...body].map(l => l.map(cel).join(',')).join('\r\n')], { type: 'text/csv' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${this.f.title}.csv`; a.click(); URL.revokeObjectURL(a.href);
    },
  }));

  // ---------- 找課 ----------
  A.data('coursesPage', () => ({
    cat: [], q: { kw: '', dept: '', grade: '', type: '', sys: '', day: '', per: '', free: false }, page: 1, PG: 10, tts: [], target: '', favOnly: false,
    async init() { onPage(this, ['courses'], () => this.load()); },
    async load() {
      const s = this.$store.s;
      try { this.cat = await catalog(s.school); if (s.me) { this.tts = (await api.timetables()).timetables; this.target ||= this.tts.find(t => t.main)?.id || ''; } } catch (e) { s.err(e); }
      const slot = s.route.arg; if (slot && /^\d-\d+$/.test(slot)) { const [d, p] = slot.split('-'); this.q.day = d; this.q.per = p; }
    },
    get opts() {
      const s = this.$store.s; if (!this.cat.length) return { dept: [], type: [], sys: [] };
      return { dept: Object.entries(s.school.depts), type: [...new Set(this.cat.map(c => c.type))].sort(), sys: [...new Set(this.cat.map(c => c.sys))] };
    },
    get mine() { const t = this.tts.find(t => t.id === this.target); return t ? t.ids.map(courseOf).filter(Boolean) : []; },
    get hits() {
      const q = this.q, ws = nf(q.kw).split(/\s+/).filter(Boolean), mine = this.mine, used = new Set(mine.flatMap(c => [...c.slots]));
      return this.cat.filter(c => (!q.dept || c.dept.startsWith(q.dept)) && (!q.grade || String(c.grade) === q.grade) && (!q.type || c.type === q.type) && (!q.sys || c.sys === q.sys)
        && (!q.day || c.seg.some(s => String(s.d) === q.day && (!q.per || (s.a <= +q.per && +q.per <= s.b))))
        && (!q.free || [...c.slots].every(k => !used.has(k))) && ws.every(w => c.text.includes(w)));
    },
    get shown() { this.page = Math.min(this.page, Math.max(1, Math.ceil(this.hits.length / this.PG))); return this.hits.slice((this.page - 1) * this.PG, this.page * this.PG); },
    // 頁碼：頁數多的時候只列頭尾和目前附近，中間用 0 代表省略
    get nums() {
      const n = this.page, t = this.pages; if (t <= 7) return Array.from({ length: t }, (_, i) => i + 1);
      const s = [...new Set([1, t, n - 1, n, n + 1, ...(n < 4 ? [2, 3, 4] : []), ...(n > t - 3 ? [t - 1, t - 2, t - 3] : [])])].filter(x => x > 0 && x <= t).sort((a, b) => a - b);
      return s.flatMap((x, i) => (i && x - s[i - 1] > 1 ? [0, x] : [x]));
    },
    short(t) { const a = (t || '').split(/[、,，]/).filter(Boolean); return a.length > 2 ? `${a.slice(0, 2).join('、')} 等 ${a.length} 位` : a.join('、') || '教師未定'; },
    range(s) { const P = this.$store.s.school.periods; return `${P[s.a]?.[0] || ''}–${P[s.b]?.[1] || ''}`; },
    get pages() { return Math.max(1, Math.ceil(this.hits.length / this.PG)); },
    clear() { this.q = { kw: '', dept: '', grade: '', type: '', sys: '', day: '', per: '', free: false }; this.page = 1; },
    inPlan(c) { return this.mine.some(x => x.id === c.id); },
    clashes(c) { return this.mine.filter(x => x.id !== c.id && clash(x, c)).map(x => x.name); },
    async toggle(c) {
      const s = this.$store.s; if (!s.needLogin()) return;
      try {
        let t = this.tts.find(t => t.id === this.target);
        if (!t) { t = await api.createTimetable({ name: `${s.school.term} 課表`, ids: [] }); this.tts.push(t); this.target = t.id; }
        const ids = this.inPlan(c) ? t.ids.filter(i => i !== c.id) : [...t.ids, c.id];
        Object.assign(t, await api.updateTimetable(t.id, { ids }));
        const cl = this.clashes(c);
        s.toast(this.inPlan(c) ? `已加入「${t.name}」${cl.length ? `，和${cl.join('、')}衝堂` : ''}` : `已從「${t.name}」移除`);
      } catch (e) { s.err(e); }
    },
    detail: null,
    show(c) { this.detail = c; this.$refs.dc.showModal(); },
  }));

  // ---------- 課表（可以有很多張，可以分享） ----------
  A.data('ttPage', () => ({
    tts: [], cur: '', shared: null, cat: [],
    init() { onPage(this, ['timetable', 'shared'], () => this.load()); },
    async load() {
      const s = this.$store.s;
      try {
        this.cat = await catalog(s.school);
        if (s.route.page === 'shared') { this.shared = await api.shared(s.route.arg); return; }
        this.shared = null;
        if (s.me) { this.tts = (await api.timetables()).timetables; if (!this.tts.find(t => t.id === this.cur)) this.cur = this.tts.find(t => t.main)?.id || this.tts[0]?.id || ''; }
      } catch (e) { s.err(e); }
    },
    get t() { return this.tts.find(t => t.id === this.cur); },
    courses(ids) { return (ids || []).map(courseOf).filter(Boolean); },
    credits(ids) { return this.courses(ids).reduce((n, c) => n + (+c.credits || 0), 0); },
    board(ids, mini = false) { return { courses: this.courses(ids), periods: this.$store.s.school?.periods || [], mini }; },
    async add() { const n = prompt('新課表的名稱', `方案 ${String.fromCharCode(65 + this.tts.length)}`); if (!n) return; try { const t = await api.createTimetable({ name: n, ids: this.t?.ids || [] }); this.tts.push(t); this.cur = t.id; } catch (e) { this.$store.s.err(e); } },
    async rename() { const n = prompt('課表名稱', this.t.name); if (!n) return; try { Object.assign(this.t, await api.updateTimetable(this.t.id, { name: n })); } catch (e) { this.$store.s.err(e); } },
    async setMain() { try { await api.updateTimetable(this.t.id, { main: true }); this.tts.forEach(t => { t.main = t.id === this.cur; }); this.$store.s.toast('首頁會顯示這張課表'); } catch (e) { this.$store.s.err(e); } },
    async remove() { if (!confirm(`刪除「${this.t.name}」？`)) return; try { await api.deleteTimetable(this.t.id); await this.load(); } catch (e) { this.$store.s.err(e); } },
    async share(on) {
      try {
        Object.assign(this.t, await api.updateTimetable(this.t.id, { shared: on }));
        if (on) { const u = `${location.origin}/#shared/${this.t.token}`; try { await navigator.clipboard.writeText(u); this.$store.s.toast('已複製分享連結'); } catch { prompt('分享連結', u); } }
        else this.$store.s.toast('已關閉分享，舊的連結打不開了');
      } catch (e) { this.$store.s.err(e); }
    },
    async drop(id) { try { Object.assign(this.t, await api.updateTimetable(this.t.id, { ids: this.t.ids.filter(i => i !== id) })); } catch (e) { this.$store.s.err(e); } },
    async copyShared() { if (!this.$store.s.needLogin()) return; try { const t = await api.createTimetable({ name: `${this.shared.owner}的${this.shared.name}`, ids: this.shared.ids }); location.hash = '#timetable'; this.cur = t.id; } catch (e) { this.$store.s.err(e); } },
    act(e) { if (e.detail.a === 'slot') location.hash = `#courses/${e.detail.slot}`; if (e.detail.a === 'course') this.pick = courseOf(e.detail.id); },
    pick: null,
  }));

  // ---------- 教材與我的筆記 ----------
  A.data('matsPage', () => ({
    classes: [], cls: '', list: [], canPost: false, ed: null, att: [], up: 0,
    init() { onPage(this, ['mats'], () => this.load()); },
    async load() {
      const s = this.$store.s; if (!s.me) return;
      try {
        await catalog(s.school);
        const mine = s.me.classes.length ? s.me.classes : ((await api.timetables()).timetables.find(t => t.main)?.ids || []);
        this.classes = mine.map(courseOf).filter(Boolean);
        if (!this.classes.find(c => c.id === this.cls)) this.cls = this.classes[0]?.id || '';
        await this.loadList();
      } catch (e) { s.err(e); }
    },
    async loadList() { if (!this.cls) { this.list = []; return; } const r = await api.materials(this.cls); this.list = r.materials; this.canPost = r.canPost; },
    get pub() { return this.list.filter(m => !m.private); },
    get notes() { return this.list.filter(m => m.private); },
    newOne(priv) { this.ed = { id: null, title: '', md: '', private: priv, att: [] }; this.att = []; this.$nextTick(() => this.$refs.ed.showModal()); },
    edit(m) { this.ed = { ...m, keep: m.att.filter(a => a.id).map(a => a.id) }; this.att = []; this.$refs.ed.showModal(); },
    async files(e) { for (const f of e.target.files) { this.up++; try { this.att.push(await api.upload(f)); } catch (err) { this.$store.s.err(err); } this.up--; } e.target.value = ''; },
    async save() {
      const m = this.ed;
      try {
        if (m.id) await api.updateMaterial(m.id, { title: m.title, md: m.md, att: this.att.map(a => a.id), keep: m.keep });
        else await api.createMaterial({ cls: this.cls, private: m.private, title: m.title, md: m.md, att: this.att.map(a => a.id) });
        this.$refs.ed.close(); await this.loadList(); this.$store.s.toast('已儲存');
      } catch (e) { this.$store.s.err(e); }
    },
    async remove(m) { if (!confirm(`刪除「${m.title}」？`)) return; try { await api.deleteMaterial(m.id); await this.loadList(); } catch (e) { this.$store.s.err(e); } },
  }));

  // ---------- 行程（有開始與結束時間，空檔可以插入事件） ----------
  A.data('agendaPage', () => ({
    items: [], noClass: false, ev: null, msg: '', cat: [], tt: null,
    init() { onPage(this, ['agenda'], () => this.load()); },
    async load() {
      const s = this.$store.s; if (!s.me) { this.items = (s.school?.calendar || []).filter(c => c[0] >= today()).map(([d, t, h]) => ({ kind: 'cal', id: d + t, at: d + (h ? 'T' + h : ''), t, sub: '學校行事曆', all: !h })); return; }
      try {
        const [ag] = await Promise.all([agendaItems(s, 60), catalog(s.school)]);
        this.tt = (await api.timetables()).timetables.find(t => t.main);
        this.items = ag;
      } catch (e) { s.err(e); }
    },
    // 每天的課也排進來（兩週內），除非選「不含上課」
    get days() {
      const s = this.$store.s, P = s.school?.periods || [], cls = [];
      if (!this.noClass && this.tt) {
        const cs = this.tt.ids.map(courseOf).filter(Boolean);
        for (let i = 0; i < 14; i++) {
          const d = new Date(Date.now() + i * 864e5), k = ymd(d), wd = d.getDay() || 7;
          if (k > s.school.termEnd || s.school.holidays[k]) continue;
          for (const c of cs) for (const g of c.seg) if (g.d === wd && P[g.a]) cls.push({ kind: 'class', id: c.id, at: `${k}T${P[g.a][0]}`, e: P[g.b][1], t: c.name, sub: g.room || '' });
        }
      }
      const g = new Map();
      for (const x of [...this.items, ...cls].sort((a, b) => (a.at.length === 10 ? a.at + 'T00:00' : a.at).localeCompare(b.at.length === 10 ? b.at + 'T00:00' : b.at))) { const k = x.at.slice(0, 10); g.has(k) || g.set(k, []); g.get(k).push(x); }
      return [...g].map(([k, l]) => ({ k, l, gaps: this.gaps(l) }));
    },
    span(x) { if (x.all || x.at.length === 10) return null; const m = t => +t.slice(0, 2) * 60 + +t.slice(3, 5); const a = m(x.at.slice(11, 16)); return [a, x.e ? m(x.e) : a]; }, // 沒寫結束時間的只算一個時間點
    // 兩件事之間空出 30 分鐘以上，就可以在中間插入事件
    gaps(l) {
      const out = []; let end = 0;
      for (const x of l) { const s = this.span(x); if (!s) continue; if (end && s[0] - end >= 30) out.push({ before: x.id + x.at, from: end, to: s[0] }); end = Math.max(end, s[1]); }
      return out;
    },
    hhmm(m) { return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; },
    overlap(x, l) { const s = this.span(x); if (!s || s[0] === s[1]) return []; return l.filter(y => y !== x && (() => { const z = this.span(y); return z && z[0] < z[1] && z[0] < s[1] && z[1] > s[0]; })()).map(y => y.t); },
    newEv(date, start = '', end = '') { if (!this.$store.s.needLogin()) return; this.ev = { id: null, title: '', date: date || today(), start, end, note: '' }; this.msg = ''; this.$refs.ef.showModal(); },
    editEv(x) { this.ev = { ...x.raw }; this.msg = ''; this.$refs.ef.showModal(); },
    async saveEv() {
      const e = this.ev; this.msg = '';
      try { if (e.id) await api.updateEvent(e.id, e); else await api.createEvent(e); this.$refs.ef.close(); await this.load(); } catch (err) { this.msg = err.message; }
    },
    async rm(x) {
      try { if (x.kind === 'own') await api.deleteEvent(x.id); else await api.mark(x.id, false); await this.load(); } catch (e) { this.$store.s.err(e); }
    },
  }));

  // ---------- root：帳號、身分組、申請、紀錄 ----------
  A.data('rootPage', () => ({
    tab: 'acc', accs: [], reqs: [], logs: [], q: '', role: '', ed: null, msg: '', perms: [], scopes: {},
    init() { onPage(this, ['admin'], () => this.load()); },
    async load() {
      const s = this.$store.s; if (!s.can('root')) return;
      this.perms = s.school.perms; this.scopes = s.school.scopes;
      try { const [a, r, l] = await Promise.all([api.accounts(), api.requests(), api.audit()]); this.accs = a.accounts; this.reqs = r.requests; this.logs = l.audit; } catch (e) { s.err(e); }
    },
    get shown() { const t = nf(this.q); return this.accs.filter(a => (!this.role || a.role === this.role) && (!t || nf(a.id + a.name).includes(t))).slice(0, 200); },
    get units() { return this.accs.filter(a => ['unit', 'club', 'coop'].includes(a.role)); },
    count(k) { return this.accs.filter(a => a.role === k).length; },
    open(a) { this.msg = ''; this.ed = a ? { ...a, perms: { ...a.perms }, classes: a.classes.join(' '), password: '', isNew: false } : { isNew: true, id: '', name: '', role: 'student', unit: '', perms: {}, classes: '', active: true, password: '' }; this.$refs.ad.showModal(); },
    // 帳號自己的授權：空白代表跟著身分組
    eff(p) { const r = this.$store.s.roles.find(r => r.k === this.ed.role); return r?.perms?.[p] ?? ''; },
    async save() {
      const e = this.ed; this.msg = '';
      const perms = Object.fromEntries(Object.entries(e.perms).filter(([, v]) => v !== '__'));
      const body = { name: e.name, role: e.role, unit: e.unit || null, perms, classes: e.classes.split(/[\s,，、]+/).filter(Boolean), active: e.active };
      if (e.password) body.password = e.password;
      try {
        if (e.isNew) await api.createAccount({ ...body, id: e.id }); else await api.updateAccount(e.id, body);
        this.$refs.ad.close(); await this.load(); this.$store.s.toast('已儲存');
      } catch (err) { this.msg = err.message; }
    },
    async setRole(r, p, v) { try { await api.updateRole(r.k, { perms: { [p]: v } }); r.perms[p] = v; this.$store.s.toast(`已更新「${r.name}」的授權`); this.logs = (await api.audit()).audit; } catch (e) { this.$store.s.err(e); } },
    async decide(r, ok) {
      let pw; if (ok && r.kind === 'account') { pw = prompt('這個新帳號的初始密碼（至少 10 個字）'); if (!pw) return; }
      try { await api.decide(r.id, ok, pw); await this.load(); this.$store.s.toast(ok ? '已核准' : '已退回'); } catch (e) { this.$store.s.err(e); }
    },
  }));
}
