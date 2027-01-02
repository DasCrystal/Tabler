// 首頁：依身分排四塊內容，由上往下是「現在、接下來、新消息、對話」；學生另外有畢業學分。
import { pend, formHref } from './forms.js';
import { api } from './api.js';
import { esc, ic, plain, headline, rel, dayName, left, today, ymd, DAY } from './util.js';
import { myCourses, gradNow, settled } from './course.js';
import { quads, failHTML } from './wait.js';
import { rank, agendaItems, toDo } from './app.js';

const li = (l, m, h) => `<a class="li" href="${h}"><span class="s13 num">${l}</span><span>${m}</span></a>`;
const qh = (t, h, x = '') =>
  `<div class="bh"><h2>${h ? `<a href="${h}">${t}</a>` : t}</h2>${h && x ? `<a class="s13 go" href="${h}">${x}</a>` : `<span class="s13">${x}</span>`}</div>`;
const qb = (l, none = '') => `<div class="qb">${l.join('') || (none && `<p>${none}</p>`)}</div>`;

// 接下來的課（今天還沒上完的，或下一個有課的日子；放假和學期結束後不算）
export function nextClasses(cs, school) {
  const now = new Date(),
    hhmm = now.toTimeString().slice(0, 5);
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i),
      k = ymd(d),
      wd = d.getDay() || 7;
    if (school.termEnd && k > school.termEnd) break;
    if (school.termStart && k < school.termStart) continue;
    if (school.holidays[k]) continue;
    const l = cs
      .flatMap(c => c.seg.filter(s => s.d === wd && (i || (school.periods[s.b]?.[1] || '99') > hhmm)).map(s => ({ c, s })))
      .sort((a, b) => a.s.a - b.s.a);
    if (l.length) return { i, wd, l };
  }
  return null;
}

const agenda = async (s, t = '行程') =>
  qh(t, '#agenda', '全部行程') +
  qb(
    (await agendaItems(s, 90))
      .slice(0, 4)
      .map(x => li(dayName(x.at), `<b>${esc(x.t)}</b>，${left(x.at)}`, ['post', 'dl'].includes(x.kind) ? '#post/' + esc(x.id) : '#agenda')),
    '接下來沒有行程。看到有日期的公告，可以加進來。',
  );
const news = (s, posts, t = '公告') =>
  qh(t, '#feed', '全部動態') +
  qb(
    rank(posts, s)
      .filter(p => (s.src(p.author).kind === '校內' || p.author === 'root') && !p.mine && !p.marked)
      .slice(0, 4)
      .map(p => li(esc(s.src(p.author).name), `<b>${esc(headline(p.md))}</b>`, '#post/' + esc(p.id))),
    '目前沒有新的公告。',
  );
const talk = t =>
  `<a class="it" href="#messages/${esc(t.id)}"><i aria-hidden="true">${esc(t.with.ini)}</i><span><span class="b">${esc(t.with.name)}</span><span class="s13">${esc((t.byMe ? '你：' : '') + (plain(t.last) || '傳了附件'))}</span></span></a>`;

// 訊息不存在裝置上：離線時只有這一塊看不到，其他照常
const talks = () =>
    api.threads().catch(e => {
      if (e.off) return null;
      throw e;
    }),
  OFF = '訊息要連線後才看得到。';

async function member(s) {
  // 學生、老師、助教、職員
  const teach = ['teacher', 'ta'].includes(s.role),
    cls = teach || s.role === 'student';
  const [cs, p, th, ag] = await Promise.all([cls ? settled().then(myCourses) : [], api.posts({ limit: 40 }), talks(), agenda(s)]);
  const P = s.school.periods,
    h = nextClasses(cs, s.school);
  const course = !cls
    ? services(s)
    : h
      ? qh(`${h.i === 0 ? '今天' : h.i === 1 ? '明天' : `週${DAY[h.wd]}`}的課`, '#timetable', '看課表') +
        qb(
          h.l
            .slice(0, 3)
            .map(
              x =>
                `<button type="button" class="cl" data-course="${esc(x.c.id)}"><span class="tm num">${P[x.s.a][0]}</span><span><b>${esc(x.c.name)}</b><span class="s13">${esc(x.s.room.replace(/,/g, ', ') || '教室另行公布')}${teach ? `　${esc(x.c.cls)}` : ''}</span></span></button>`,
            ),
        )
      : qh(cs.length ? '接下來沒有課' : teach ? '沒有授課班級' : '還沒有排課', '#timetable', '看課表') +
        `<div class="qb"><p>${cs.length ? '本學期的課程已經結束。' : teach ? '教學業務組指定授課班級後，會出現在這裡。' : '找到想修的課，加進課表後就會出現在這裡。'}</p><a class="btn qcta" href="#courses">${ic('search')}去找課</a></div>`;
  const un = th?.threads.filter(t => t.unread).length;
  return [
    course,
    ag,
    news(s, p.posts),
    qh('訊息', '#messages', un ? `${un} 則未讀` : '全部對話') + qb((th?.threads || []).slice(0, 3).map(talk), th ? '還沒有訊息。' : OFF),
  ];
}
const services = s =>
  qh('可以辦的事', '#service', '服務與單位') +
  qb(
    s.org
      .flatMap(u =>
        (u.sv || [])
          .filter(v => (v.who || '').includes('職'))
          .slice(0, 1)
          .map(v => li(esc(u.name), `<b>${esc(v.t)}</b>`, '#unit/' + esc(u.id))),
      )
      .slice(0, 4),
  );

async function visitor(s) {
  const { posts } = await api.posts({ limit: 50 }),
    out = posts.filter(p => p.aud?.g.includes('外'));
  const find = re => out.find(p => re.test(p.md));
  const row = (l, t, re) => {
    const p = find(re);
    return p ? li(l, `<b>${t}</b>`, '#post/' + esc(p.id)) : '';
  };
  const soon = out
    .filter(p => p.ev && p.ev.at.slice(0, 10) >= today())
    .sort((a, b) => a.ev.at.localeCompare(b.ev.at))
    .slice(0, 4);
  return [
    qh('認識北護', '#service', '服務與單位') +
      `<div class="qb">${row('考生', '招生與參觀日', /招生|參觀日/)}${li('課程', '<b>看各系開了哪些課</b>', '#courses')}${row('進修', '學分班報名', /學分班/)}${row('校友', '校友回娘家', /校友/)}</div>`,
    qh('近期活動', '#feed', '全部動態') +
      qb(
        soon.map(p => li(dayName(p.ev.at), `<b>${esc(p.ev.t || headline(p.md))}</b>，${left(p.ev.at)}`, '#post/' + esc(p.id))),
        '目前沒有開放給校外的活動。',
      ),
    news(s, posts, '學校公告'),
    qh('聯絡學校', '#service', '找單位') +
      '<div class="qb tel"><p><b class="num">02-2822-7101</b><span class="s13">總機，平日 08:00 到 17:00</span></p><p><b>校本部</b><span class="s13">臺北市北投區明德路 365 號</span></p><p><b>城區部</b><span class="s13">臺北市萬華區內江街 89 號</span></p></div>',
  ];
}

async function source(s) {
  // 業務單位、社團、合作單位
  const [th, my, fs, ag] = await Promise.all([talks(), api.posts({ filter: 'mine', limit: 3 }), api.forms(), agenda(s)]);
  const td = (th?.threads || []).filter(toDo),
    fp = fs.mine
      .map(f => ({ ...f, pending: pend(f) }))
      .filter(f => f.pending)
      .slice(0, 2),
    u = s.org.find(x => x.id === s.me.id);
  const W = { 生: '學生', 職: '教職員', 外: '校外' };
  const duty = u
    ? [
        ...(u.sv || []).map(v => li([...(v.who || '')].map(x => W[x]).join(' '), `<b>${esc(v.t)}</b>`, '#unit/' + esc(u.id))),
        ...(u.up ? [] : s.org.filter(c => c.up === u.k).map(c => li('所屬', `<b>${esc(c.name)}</b>`, '#unit/' + esc(c.id)))),
      ].slice(0, 4)
    : null;
  return [
    qh('要處理的事', '#messages', td.length ? `${td.length} 則待回` : '') +
      qb(
        [
          ...td.slice(0, fp.length ? 2 : 3).map(talk),
          ...fp.map(
            f =>
              `<a class="it" href="${formHref(f.id, 'responses')}"><i aria-hidden="true">${ic('form')}</i><span><span class="b">${esc(f.title)}</span><span class="s13">${f.pending} 筆待處理</span></span></a>`,
          ),
        ],
        th ? '訊息都回完了，表單也沒有待處理的回覆。' : OFF,
      ),
    qh('我們的公告', '#feed', '全部動態') +
      `<div class="qb">${
        my.posts
          .slice(0, 3)
          .map(p =>
            li(p.pin ? `${dayName(p.pinEnd).split('（')[0]} 下架` : rel(p.at), `<b>${esc(headline(p.md))}</b>`, '#post/' + esc(p.id)),
          )
          .join('') || '<p>還沒有公告。發布後，這裡會顯示下架日期。</p>'
      }${s.can('post') ? `<button class="btn qcta" type="button" data-act="compose">${ic('plus')}發布公告</button>` : ''}</div>`,
    ag,
    duty
      ? qh('我們負責的事', '#unit/' + esc(u.id), '修改說明') + qb(duty, '還沒有列出服務。')
      : news(s, (await api.posts({ limit: 30 })).posts, '校園動態'),
  ];
}

async function root(s) {
  const [r, a, l] = await Promise.all([api.requests(), api.accounts(), api.audit()]),
    soon = ymd(new Date(Date.now() + 40 * 864e5));
  const bad = a.accounts.filter(x => !x.active && x.login),
    ex = a.accounts.filter(x => x.active && x.until && x.until < soon);
  return [
    qh('等你核准', '#admin/req', '全部申請') +
      qb(
        r.requests
          .filter(x => x.status === 'pending')
          .slice(0, 4)
          .map(x => li(rel(x.at), `<b>${esc(x.title)}</b>`, '#admin/req')),
        '申請都處理完了。',
      ),
    qh('要留意的帳號', '#admin', '全部帳號') +
      qb(
        [
          ...ex.map(x =>
            li(x.until < today() ? '已過期' : '快到期', `<b>${esc(x.name)}</b>，${x.until.slice(5).replace('-', '/')}`, '#admin'),
          ),
          ...bad.map(x => li('已停用', `<b>${esc(x.name)}</b>`, '#admin')),
        ].slice(0, 4),
        '目前沒有。',
      ),
    qh('身分組', '#admin/role', '授權範圍') +
      qb(
        s.roles
          .filter(x => x.k !== 'root')
          .slice(0, 4)
          .map(x => li(esc(x.name), `<b>${a.accounts.filter(y => y.role === x.k).length} 個帳號</b>`, '#admin/role')),
      ),
    qh('最近的修改', '#admin/log', '全部紀錄') +
      qb(
        l.audit.slice(0, 4).map(x => li(rel(x.at), `<b>${esc(x.action)}</b>，${esc(x.detail)}`, '#admin/log')),
        '還沒有紀錄。',
      ),
  ];
}

export function registerHome(A) {
  A.data('homePage', () => ({
    b: quads(),
    grad: '',
    init() {
      this.$watch('$store.s.route.page', p => p === 'home' && this.load());
      window.addEventListener('now:reload', () => {
        this.b = quads();
        this.grad =
          this.$store.s.role === 'student' && this.$store.s.school.grad.length
            ? '<a><span><h2>畢業學分</h2><span class="s13">載入中…</span></span></a><div><i class="ldr"></i></div>'
            : '';
        this.load();
      });
      this.$watch('$store.s.bad', m => (m ? this.lost(m) : this.$store.s.ready || (this.b = quads())));
      window.addEventListener('now:notice', () => this.load());
      if (this.$store.s.ready) this.load();
    },
    lost(m) {
      this.b = [failHTML(m), ...Array(3).fill('<div class="qb"><p>沒有載入成功</p></div>')];
      this.grad = '';
    },
    async load() {
      const s = this.$store.s,
        g = s.gen;
      if (!s.ready || s.route.page !== 'home') return;
      try {
        const b = await (!s.me ? visitor(s) : s.role === 'root' ? root(s) : s.isSource ? source(s) : member(s));
        if (g !== s.gen) return;
        this.b = b;
        if (s.role === 'student' && s.school.grad.length) {
          const { g: l, left: t, bar } = gradNow();
          this.grad = `<a href="#timetable/grad"><span><h2>${t ? `畢業還差 <span class="num">${t}</span> 學分` : '畢業學分已經修滿'}</h2><span class="s13">含這學期修課中</span></span></a><div>${l.map(x => `<div class="gr"><span>${x.k}</span><span class="b num">${x.left ? `還差 ${x.left}${x.u ? ' ' + x.u : ''}` : '已滿'}</span>${bar(x)}</div>`).join('')}</div>`;
        } else this.grad = '';
      } catch (e) {
        if (g !== s.gen) return;
        this.lost(e.message);
        s.err(e);
      }
    },
  }));
  document.addEventListener('click', e => {
    if (e.target.closest('[data-act=compose]')) window.dispatchEvent(new CustomEvent('now:compose'));
  });
}
