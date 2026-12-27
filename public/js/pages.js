// 訊息、表單、課程（找課、課表、教材）、行程、root 管理
import { api } from './api.js';
import { plain, nf, today, ymd, dayName, DAY } from './util.js';
import { myCourses, settled } from './course.js';
import { agendaItems } from './app.js';

const onPage = (ctx, pages, fn) => {
  const go = () => { const s = ctx.$store.s; if (s.ready && pages.includes(s.route.page)) fn(); };
  ctx.$watch('$store.s.route', go); window.addEventListener('now:reload', go); go();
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

  // ---------- 教材與我的筆記 ----------
  A.data('matsPage', () => ({
    classes: [], cls: '', list: [], canPost: false, ed: null, att: [], up: 0,
    init() { onPage(this, ['mats'], () => this.load()); },
    async load() {
      const s = this.$store.s; if (!s.me) return;
      try {
        this.classes = await myCourses();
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
    items: [], noClass: false, ev: null, msg: '', cs: [],
    init() { onPage(this, ['agenda'], () => this.load()); },
    async load() {
      const s = this.$store.s; if (!s.me) { this.items = (s.school?.calendar || []).filter(c => c[0] >= today()).map(([d, t, h]) => ({ kind: 'cal', id: d + t, at: d + (h ? 'T' + h : ''), t, sub: '學校行事曆', all: !h })); return; }
      try {
        await settled();
        const [ag, cs] = await Promise.all([agendaItems(s, 60), ['student', 'teacher', 'ta'].includes(s.role) ? myCourses() : []]);
        this.cs = cs;
        this.items = ag;
      } catch (e) { s.err(e); }
    },
    // 每天的課也排進來（兩週內），除非選「不含上課」
    get days() {
      const s = this.$store.s, P = s.school?.periods || [], cls = [];
      if (!this.noClass && this.cs.length) {
        const cs = this.cs;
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
