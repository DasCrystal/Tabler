// 前端共用的小工具：跳脫、Markdown（GitHub 風格的常用語法）、圖示、日期。
export const esc = t =>
  String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const ic = (n, s = 20) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const DAY = '日一二三四五六日';
export const nf = t =>
  String(t || '')
    .normalize('NFKC')
    .toLowerCase();
const at = t => new Date(/Z|[+-]\d\d:\d\d$/.test(t) ? t : t + (t.length > 10 ? '' : 'T00:00'));
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd(new Date());
export const rel = t => {
  const d = at(t),
    m = (Date.now() - d) / 6e4;
  return m < 0 || m >= 10080
    ? `${d.getMonth() + 1}/${d.getDate()}`
    : m < 1
      ? '剛剛'
      : m < 60
        ? `${Math.floor(m)} 分鐘前`
        : m < 1440
          ? `${Math.floor(m / 60)} 小時前`
          : `${Math.floor(m / 1440)} 天前`;
};
export const dayName = k => {
  const x = new Date(k.slice(0, 10) + 'T00:00');
  return `${x.getMonth() + 1}/${x.getDate()}（${DAY[x.getDay() || 7]}）`;
};
export const hm = t => (t && t.length > 10 ? t.slice(11, 16) : '');
export const clock = t => {
  if (!t) return '';
  const d = at(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
export const left = k => {
  const n = Math.round((new Date(k.slice(0, 10) + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
  return n === 0 ? '今天' : n === 1 ? '明天' : n > 0 ? `還有 ${n} 天` : `${-n} 天前`;
};
export const size = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
export const greet = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 11 ? '早安' : h >= 11 && h < 18 ? '午安' : '晚安';
};
// 業務單位的圖示（單位代號 → 圖示名稱）；沒列到的跟著上層單位
const UNIT_ICON = {
  registrar: 'doc',
  reg: 'id',
  curri: 'book',
  acad: 'cap',
  teachdev: 'people',
  affairs: 'talk',
  life: 'edit',
  club: 'star',
  career: 'bag',
  evening: 'clock',
  dorm: 'bed',
  health: 'med',
  counsel: 'cmt',
  general: 'fix',
  docs: 'file',
  affairsv: 'bld',
  cashier: 'money',
  build: 'fix',
  asset: 'bld',
  rnd: 'flask',
  plan: 'flask',
  coop: 'people',
  intl: 'globe',
  ifp: 'globe',
  hcare: 'med',
  incub: 'bag',
  cc: 'wifi',
  itteach: 'grid',
  itsys: 'gear',
  itnet: 'wifi',
  library: 'book',
  libacq: 'book',
  libcirc: 'book',
  libinfo: 'search',
  sec: 'doc',
  alumni: 'people',
  hr: 'user2',
  acct: 'money',
  pe: 'run',
  peact: 'run',
  pevenue: 'run',
  military: 'shield',
  esho: 'flask',
  ext: 'cap',
  extcont: 'cap',
  extserv: 'people',
  pec: 'box',
  pecexam: 'box',
  pecadm: 'id',
  ir: 'table',
  president: 'send',
  vp: 'people',
};
export const unitIcon = u => UNIT_ICON[u?.k] || UNIT_ICON[u?.up] || 'bld';
// 列表上只顯示文字，不帶樣式記號。行首只拿掉真的清單、標題、引言記號，日期和數字要留著
export const plain = t =>
  String(t || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^\s*(?:\|?[\s:|-]*-{3,}[\s:|-]*|\*{3,})\s*$/gm, '')
    .replace(/^\s*(?:(?:#{1,6}|>|\d+\.|[-*](?:\s+\[[ x]\])?)\s+)+/gim, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*|~~|`/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// 一則公告的標題：有寫標題就用標題，沒有就用第一行
export const headline = t =>
  plain(
    String(t || '').match(/^#{1,6}\s+.*$/m)?.[0] ||
      String(t || '')
        .split('\n')
        .find(l => l.trim()),
  );

// Markdown：和原型同一套規則（標題、粗體、斜體、刪除線、程式碼、連結、清單、待辦、引言、表格、分隔線）
export function md(src) {
  const inl = t => {
    const k = [],
      hold = h => `\u0001${k.push(h) - 1}\u0001`,
      A = (u, x) => hold(`<a href="${u}" target="_blank" rel="noopener">${x}</a>`);
    return esc(t)
      .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${c}</code>`))
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, x, u) => A(u, x))
      .replace(/https?:\/\/[^\s<，。、）]+/g, u => A(u, u))
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      .replace(/\u0001(\d+)\u0001/g, (_, i) => k[i]);
  };
  const sub = () => {
    const s = [];
    while (/^\s{2,}\S/.test(L[i] || '')) s.push(L[i++].replace(/^ {2,4}/, ''));
    return s.length ? md(s.join('\n')) : '';
  };
  const L = src.split('\n');
  let out = '',
    i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    let m;
    if (/^```/.test(l)) {
      const c = [];
      i++;
      while (i < L.length && !/^```/.test(L[i])) c.push(L[i++]);
      i++;
      out += `<pre><code>${esc(c.join('\n'))}</code></pre>`;
      continue;
    }
    if (/^> ?/.test(l)) {
      const c = [];
      while (/^> ?/.test(L[i] || '')) c.push(L[i++].replace(/^> ?/, ''));
      out += `<blockquote>${md(c.join('\n'))}</blockquote>`;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(l.trim())) {
      out += '<div class="brk"></div>';
      i++;
      continue;
    }
    if ((m = l.match(/^#{1,6}\s+(.*)/))) {
      out += `<h3>${inl(m[1])}</h3>`;
      i++;
      continue;
    }
    if (/^\|/.test(l) && /^\|[\s:|-]+$/.test(L[i + 1] || '')) {
      const row = r =>
        r
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map(x => inl(x.trim()));
      out += `<div class="tw"><table><tr>${row(l)
        .map(x => `<th>${x}</th>`)
        .join('')}</tr>`;
      i += 2;
      while (/^\|/.test(L[i] || ''))
        out += `<tr>${row(L[i++])
          .map(x => `<td>${x}</td>`)
          .join('')}</tr>`;
      out += '</table></div>';
      continue;
    }
    if (/^[-*] \[[ x]\] /i.test(l)) {
      out += '<ul class="task">';
      while ((m = (L[i] || '').match(/^[-*] \[([ x])\] (.*)/i))) {
        out += `<li><i class="${m[1] === ' ' ? '' : 'on'}">${m[1] === ' ' ? '' : ic('check', 12)}</i><span>${m[1] === ' ' ? '' : '<span class="vh">已完成：</span>'}${inl(m[2])}</span></li>`;
        i++;
      }
      out += '</ul>';
      continue;
    }
    if (/^[-*] /.test(l)) {
      out += '<ul>';
      while (/^[-*] (?!\[[ x]\])/i.test(L[i] || '')) out += `<li>${inl(L[i++].slice(2))}${sub()}</li>`;
      out += '</ul>';
      continue;
    }
    if (/^\d+\. /.test(l)) {
      out += '<ol>';
      while (/^\d+\. /.test(L[i] || '')) out += `<li>${inl(L[i++].replace(/^\d+\. /, ''))}${sub()}</li>`;
      out += '</ol>';
      continue;
    }
    const p = [];
    while (L[i]?.trim() && (!p.length || !/^(#{1,6}\s|[-*] |\d+\. |\||```|> ?)/.test(L[i]))) p.push(inl(L[i++]));
    out += `<p>${p.join('<br>')}</p>`;
  }
  return out;
}

export const weekStart = d => {
  const x = new Date(d + 'T00:00');
  x.setDate(x.getDate() - x.getDay());
  return x;
}; // 學校的週次從週日算到週六
// 學校設定：伺服器給什麼就是什麼，沒設定的留空
export function schoolOf(s = {}) {
  const periods = [null, ...Array.from({ length: 14 }, (_, i) => s.periods?.[i] || ['', ''])];
  return {
    term: '',
    termStart: '',
    termEnd: '',
    creditCap: 0,
    depts: {},
    systems: {},
    holidays: {},
    calendar: [],
    grad: [],
    ...s,
    periods,
    perms: PERMS_UI,
    scopes: SCOPES_UI,
  };
}
// 授權項目與範圍的中文名稱
const PERMS_UI = [
  ['post', '發布公告', ['', 'unit', 'all']],
  ['pin', '放上公告跑馬燈', ['', 'all']],
  ['ext', '開放給校外人士', ['', 'all']],
  ['form', '建立表單', ['', 'own', 'cls', 'unit', 'all']],
  ['res', '看回覆裡的個人資料', ['', 'own', 'unit', 'all']],
  ['notify', '通知修課學生', ['', 'cls', 'all']],
  ['mat', '放教材', ['', 'cls', 'all']],
  ['course', '管理課程資料', ['', 'unit', 'all']],
  ['root', '管理帳號與授權', ['', 'all']],
];
const SCOPES_UI = { '': '不允許', own: '自己的', cls: '授課班級', unit: '所屬單位', all: '全校' };

// CSP 不允許 HTML 裡的 style 屬性。程式組的 HTML 改寫成 data-s="…"，插進畫面後換成元素的樣式（CSSOM 不受 CSP 限制）
export const styl = root => {
  if (root.nodeType !== 1) return;
  for (const el of [root, ...root.querySelectorAll('[data-s]')])
    if (el.hasAttribute('data-s')) {
      el.style.cssText += ';' + el.getAttribute('data-s');
      el.removeAttribute('data-s');
    }
};
