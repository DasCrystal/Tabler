// 訊息：對話清單、附件、表單與課表的卡片、常用回覆、轉給其他單位
import { api } from './api.js';
import { esc, ic, plain, headline, dayName, unitIcon } from './util.js';
import { $, formDlg, toast } from './dlg.js';
import { fSt } from './forms.js';
import { openPM, miniOf } from './course.js';

const TPL = u =>
  u?.sv?.length
    ? [
        '您好，已經收到，我們查詢後回覆您。',
        ...(u.at && u.h ? [`請帶${(u.sv[0].need || '證件').split('、')[0]}到${u.at}，服務時間是${u.h}。`] : []),
        `詳細說明在服務頁的「${u.sv[0].t}」，有問題再傳訊息給我們。`,
      ]
    : ['您好，已經收到，我們確認後回覆您。', '謝謝來訊，詳細時間地點請看我們的公告。'];

// 進到訊息頁、或資料重新載入時執行
const onPage = (ctx, pages, fn) => {
  const go = () => {
    const s = ctx.$store.s;
    if (s.ready && pages.includes(s.route.page)) fn();
  };
  ctx.$watch('$store.s.route', go);
  window.addEventListener('now:reload', go);
  go();
};

export function registerMsgs(A) {
  A.data('msgPage', () => ({
    threads: [],
    ld: true,
    ml: false,
    bad: '',
    cur: null,
    msgs: [],
    post: null,
    text: '',
    att: [],
    up: 0,
    q: '',
    styles: false,
    drafts: {},
    seq: 0,
    over: 0,
    init() {
      onPage(this, ['messages'], () => this.load());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && this.$store.s.me && this.$store.s.route.page === 'messages') this.load();
      });
      window.addEventListener('now:notice', e => {
        if (
          (e.detail.has('threads') || e.detail.has('all')) &&
          !document.hidden &&
          this.$store.s.me &&
          this.$store.s.route.page === 'messages'
        )
          this.load();
      });
      window.addEventListener('now:reload', () => {
        this.drafts = {};
        this.threads = [];
        this.reset();
      });
    },
    get list() {
      const t = this.q.trim();
      return this.threads.filter(x => !t || (x.with.name + x.last).includes(t));
    },
    get unit() {
      return this.$store.s.org.find(u => u.id === this.cur?.with.id);
    },
    get sub() {
      const u = this.unit,
        w = this.cur?.with;
      return u?.ext || u?.h ? [u.ext && `分機 ${u.ext}`, u.h].filter(Boolean).join('，') : window.NOW.ROLENAME[w?.role] || w?.kind || '';
    },
    get gone() {
      return this.$store.s.isSource && !!this.cur?.movedTo;
    }, // 已經轉給別的單位，這邊只能看
    get tpl() {
      const s = this.$store.s;
      return s.isSource ? s.me.tpl || TPL(s.org.find(u => u.id === s.me.id)) : [];
    },
    lastT(t) {
      return (t.byMe ? '你：' : '') + (plain(t.last) || '傳了附件');
    },
    drop(id) {
      this.att = this.att.filter(a => a.id !== id);
    },
    toggleStyles() {
      this.styles = !this.styles;
      if (!this.styles) document.querySelector('now-tb[for=msgIn]')?.view(false);
    },
    reset() {
      this.cur = null;
      this.msgs = [];
      this.text = '';
      this.att = [];
      document.querySelector('now-tb[for=msgIn]')?.view?.(false);
    },
    async load() {
      const s = this.$store.s,
        n = ++this.seq;
      if (!s.me) {
        this.threads = [];
        this.cur = null;
        return;
      }
      this.bad = '';
      this.ld = !this.threads.length;
      try {
        const threads = (await api.threads()).threads;
        if (n !== this.seq) return;
        this.threads = threads;
        this.ld = false;
        const id = s.route.arg || (matchMedia('(min-width: 760px)').matches ? threads[0]?.id : ''),
          t = threads.find(x => x.id === id) || null;
        if (t?.id !== this.cur?.id) {
          if (this.cur) this.drafts[this.cur.id] = this.text;
          this.reset();
          this.text = this.drafts[id] || '';
          this.ml = !!t;
        }
        this.cur = t;
        if (!t) {
          s.unread = threads.filter(x => x.unread).length;
          return;
        }
        const r = await api.messages(t.id);
        if (n !== this.seq) return;
        const same = this.msgs.length && this.msgs.at(-1).id === r.messages.at(-1)?.id;
        this.ml = false;
        this.msgs = r.messages;
        this.post = r.post;
        t.unread = 0;
        s.unread = threads.filter(x => x.unread).length;
        if (s.draft) {
          this.text = s.draft;
          s.draft = '';
          this.$nextTick(() => this.$refs.ta?.focus());
        }
        if (!same) this.bottom(); // 沒有新訊息就留在正在看的地方
      } catch (e) {
        if (n === this.seq) {
          this.ld = this.ml = false;
          this.bad = e.message;
        }
        s.err(e);
      }
    },
    bottom() {
      this.$nextTick(() => {
        const m = this.$refs.msgs;
        if (m) m.scrollTop = m.scrollHeight;
      });
    },
    open(t) {
      location.hash = `#messages/${t.id}`;
    },
    head(p) {
      return headline(p.md).slice(0, 28);
    },

    // 附件：從選單、貼上或拖進來
    async add(files) {
      for (const f of files) {
        if (this.att.length + this.up >= 8) {
          toast('一次最多 8 個附件');
          break;
        }
        this.up++;
        try {
          this.att.push(await api.upload(f));
        } catch (e) {
          this.$store.s.err(e);
        }
        this.up--;
      }
      this.$refs.ta?.focus();
    },
    pick(e) {
      this.add([...e.target.files]);
      e.target.value = '';
    },
    paste(e) {
      const f = [...e.clipboardData.files];
      if (f.length) {
        e.preventDefault();
        this.add(f);
      }
    },
    drag(e, d) {
      if (![...(e.dataTransfer?.types || [])].includes('Files') || this.gone) return;
      e.preventDefault();
      this.over = Math.max(0, this.over + d);
    },
    drop(e) {
      this.over = 0;
      if (e.dataTransfer?.files.length && !this.gone) {
        e.preventDefault();
        this.add([...e.dataTransfer.files]);
      }
    },
    async menu(btn) {
      const s = this.$store.s,
        i = (k, c, t) => `<button type="button" class="alt row2" data-k="${k}">${ic(c)}<b>${t}</b></button>`;
      let forms = [];
      if (s.can('form'))
        try {
          forms = (await api.forms()).mine.filter(f => fSt(f) === '開放中');
        } catch {}
      openPM(
        btn,
        `<div class="alts">${i('file', 'clip', '照片或檔案')}${forms.length ? i('form', 'form', '附上表單') : ''}${s.role === 'student' ? i('plan', 'grid', '分享課表') : ''}</div>`,
        '加入附件',
      );
      $('#pm .alts').onclick = e => {
        const k = e.target.closest('[data-k]')?.dataset.k;
        if (!k) return;
        $('#pm').hidePopover();
        if (k === 'file') this.$refs.file.click();
        if (k === 'form')
          formDlg('附上表單', [['f', '表單', '', 'sel', forms.map(f => [f.id, f.title])]], '傳送', v => this.post1({ formId: v.f }));
        if (k === 'plan') this.sharePlan();
      };
    },
    async sharePlan() {
      try {
        const own = (await api.timetables()).timetables;
        if (!own.length) return toast('還沒有課表可以分享');
        formDlg(
          '分享課表',
          [['p', '課表', (own.find(p => p.main) || own[0]).id, 'sel', own.map(p => [p.id, p.name])]],
          '傳送',
          async v => {
            const p = own.find(x => x.id === v.p);
            await this.post1({ plan: p.token || (await api.updateTimetable(p.id, { shared: true })).token });
          },
          '對方只能預覽，想要的話會存成他自己的一份。',
        );
      } catch (e) {
        this.$store.s.err(e);
      }
    },
    async post1(m) {
      await api.send(this.cur.id, m);
      await this.load();
    },
    async send() {
      if (!this.cur || this.up || (!this.text.trim() && !this.att.length)) return;
      const m = { body: this.text, att: this.att.map(a => a.id) },
        old = [this.text, this.att];
      this.text = '';
      this.att = [];
      document.querySelector('now-tb[for=msgIn]')?.view(false);
      try {
        await this.post1(m);
      } catch (e) {
        [this.text, this.att] = old;
        this.$store.s.err(e);
      }
    },
    key(e) {
      // Enter 送出；程式碼區塊還沒寫完時照常換行
      if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        !e.isComposing &&
        matchMedia('(pointer: fine)').matches &&
        (this.text.match(/```/g) || []).length % 2 === 0
      ) {
        e.preventDefault();
        this.send();
      }
    },
    use(t) {
      this.text = t;
      this.$refs.ta.focus();
    },
    editTpl() {
      const o = this.tpl;
      formDlg(
        '常用回覆',
        [...o.map((x, i) => ['r' + i, `第 ${i + 1} 則`, x, 'area']), ['r' + o.length, '再加一則（可不填）', '', 'area']],
        '儲存',
        async v => {
          const tpl = Object.values(v)
            .map(x => x.trim())
            .filter(Boolean);
          await api.saveUnit({ tpl });
          this.$store.s.me.tpl = tpl.length ? tpl : null;
          toast('已更新常用回覆');
        },
      );
    },
    forward() {
      const s = this.$store.s,
        t = this.cur,
        name = u => {
          const p = u.up && s.org.find(x => x.k === u.up);
          return (p ? p.name + '　' : '') + u.name;
        };
      formDlg(
        `把${t.with.name}的對話轉給其他單位`,
        [
          ['to', '轉給', '', 'sel', [['', '選擇單位'], ...s.org.filter(u => u.id !== s.me.id).map(u => [u.id, name(u)])]],
          ['note', '給承辦人的說明（對方看不到）', ''],
        ],
        '轉過去',
        async v => {
          if (!v.to) {
            toast('先選要轉給哪個單位');
            return false;
          }
          const r = await api.forward(t.id, v);
          await this.load();
          toast(`已轉給${r.name}，對方也看得到是誰接手`);
        },
      );
    },
    formNote(m) {
      const f = m.form,
        me = this.$store.s.me.id;
      return f.gone
        ? ''
        : f.my
          ? '你已經送出，可以打開來看或修改。'
          : f.mine
            ? m.sender === me
              ? '已傳給對方填寫。'
              : ''
            : f.close
              ? `${dayName(f.close)} 截止`
              : '填寫約 1 分鐘';
    },
    async mini(el, p) {
      el.innerHTML = await miniOf(p.ids);
    },
  }));
}
