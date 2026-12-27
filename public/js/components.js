// Web Components：會在很多頁重複出現、畫法比較複雜的區塊。
// 資料用屬性（property）傳進來，使用者的操作用 'act' 事件往外送，由 Alpine 的頁面元件處理。
import { esc, ic, md, rel, dayName, hm, left, size, DAY } from './util.js';

const fire = (el, a, extra = {}) => el.dispatchEvent(new CustomEvent('act', { bubbles: true, detail: { a, ...extra } }));

// 一則公告
class NowPost extends HTMLElement {
  set data(v) { this._d = v; this.render(); }
  get data() { return this._d; }
  connectedCallback() {
    if (this._on) return; this._on = true;
    this.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || !this._d) return;
      e.preventDefault(); fire(this, b.dataset.a, { post: this._d.post });
    });
  }
  render() {
    const { post: p, src, me, full, following, why } = this._d || {};
    if (!p) { this.innerHTML = ''; return; }
    const s = src || { name: p.author, ini: '?', color: '--d4' };
    const e = p.ev, vis = !me, mine = p.mine;
    const audT = !p.aud ? '所有人' : p.aud.g.map(g => ({ 生: '學生', 職: '教職員', 外: '校外人士' })[g]).join('、') + (p.aud.grade ? `（${p.aud.grade} 年級）` : '');
    const att = p.att || [];
    this.innerHTML = `<article class="post" data-id="${esc(p.id)}"><div class="ph"><span class="pa" style="background:var(${esc(s.color)})" aria-hidden="true">${esc(s.ini)}</span><div class="who"><span class="b">${esc(s.name)}</span><span class="s12">${full ? rel(p.at) : `<a class="tl" href="#post/${esc(p.id)}" aria-label="打開這則公告，${rel(p.at)}">${rel(p.at)}</a>`}<span class="mu">　${esc(s.kindName || '')}${p.fixedAt ? `　${rel(p.fixedAt)} 更正` : why ? `　${esc(why)}` : ''}</span></span></div>${mine ? `<button class="btn sm" type="button" data-a="edit">${ic('edit', 16)}編輯</button><button class="btn sm" type="button" data-a="pull">撤下</button>` : vis ? '' : `<button class="btn sm" type="button" data-a="follow" aria-pressed="${!!following}">${following ? '追蹤中' : '追蹤'}</button>`}</div>
  ${e ? `<div class="ev"><span class="evd num"><b>${dayName(e.at)}</b> ${hm(e.at)}${e.end ? `–${esc(e.end)}` : ''}</span><span class="evt">${esc(e.t || '活動')}，${left(e.at)}<br><span class="s12">${p.dl ? `${dayName(p.dl)} 截止　` : ''}對象：${esc(audT)}</span></span>${mine || vis ? '' : `<button type="button" class="btn sm" data-a="mark" aria-pressed="${p.marked}">${ic(p.marked ? 'check' : 'plus', 16)}${p.marked ? '已在行程' : '加入行程'}</button>`}</div>` : ''}
  <div class="md">${md(p.md)}</div>
  ${att.length ? `<div class="att ${att.length > 1 ? 'two' : ''}">${att.map(a => a.url
    ? `<div class="pic">${/^video\//.test(a.type) ? `<video src="${esc(a.url)}" controls preload="metadata"></video>` : `<img src="${esc(a.url)}" alt="${esc(a.name || '附件圖片')}" loading="lazy">`}</div>`
    : `<div class="pic" style="background-color:var(${esc(a.c || '--cT')})" role="group" aria-label="${a.v ? '影片' : '圖片'}附件">${a.art ? `<svg class="part" aria-hidden="true"><use href="#a-${esc(a.art)}"/></svg>` : ''}<b>${esc(a.t)}</b><span>${esc(a.d || '')}</span>${a.v ? `<span class="dur">${esc(a.v)}</span>` : ''}</div>`).join('')}</div>` : ''}
  ${p.formTitle ? `<a class="btn dk fbt" href="#form/${encodeURIComponent(p.formId)}${mine ? '/responses' : ''}">${ic('form')}${esc(mine ? `看「${p.formTitle}」` : p.formTitle)}</a>` : ''}
  ${p.link ? `<a class="plk" href="${esc(p.link)}" target="_blank" rel="noopener">${ic('doc')}<span>${esc(p.link.replace(/^https?:\/\//, ''))}</span></a>` : ''}
  ${mine && p.seen != null ? `<p class="s13 num own">${p.seen} 人看過，${p.joins} 人加入行程${p.pin ? `，跑馬燈到 ${dayName(p.pinEnd)} 下架` : ''}</p>` : ''}
  <div class="acts"><button type="button" class="lk" data-a="like" aria-pressed="${p.liked}" ${vis ? 'disabled' : ''} aria-label="讚，${p.likes}">${ic('heart')}<span class="num">${p.likes}</span></button><a class="lk" href="#post/${esc(p.id)}" aria-label="留言，${p.comments}">${ic('cmt')}<span class="num">${p.comments}</span></a><button type="button" class="lk" data-a="share" aria-label="分享">${ic('share')}</button>${mine || vis ? '' : `<button type="button" class="lk" data-a="dm" aria-label="傳訊息問${esc(s.name)}">${ic('send')}</button>`}<button type="button" class="lk" data-a="save" aria-pressed="${p.saved}" ${vis ? 'disabled' : ''} aria-label="${p.saved ? '已儲存' : '儲存'}">${ic('save')}</button></div></article>`;
  }
}
customElements.define('now-post', NowPost);

// Markdown 內容
class NowMd extends HTMLElement {
  set text(v) { this.innerHTML = `<div class="md">${md(v || '')}</div>`; }
}
customElements.define('now-md', NowMd);

// 附件清單（訊息、教材）
class NowFiles extends HTMLElement {
  set files(l) {
    l = l || [];
    this.innerHTML = l.length ? `<div class="att files">${l.map(a => a.url && /^image\//.test(a.type)
      ? `<a class="pic" href="${esc(a.url)}" target="_blank" rel="noopener"><img src="${esc(a.url)}" alt="${esc(a.name)}" loading="lazy"></a>`
      : a.url && /^video\//.test(a.type) ? `<div class="pic"><video src="${esc(a.url)}" controls preload="metadata"></video></div>`
      : `<${a.url ? `a href="${esc(a.url)}" download` : 'span'} class="fic file">${ic('file')}<span><b>${esc(a.name)}</b><span class="s12">${a.size ? size(a.size) : ''}${a.url ? '' : '　示範檔案，不能下載'}</span></span></${a.url ? 'a' : 'span'}>`).join('')}</div>` : '';
  }
}
customElements.define('now-files', NowFiles);

// 課表：週一到週五（有週末課就到週日），點課程會送出 act=course
class NowBoard extends HTMLElement {
  set data(v) { this._d = v; this.render(); }
  connectedCallback() {
    if (this._on) return; this._on = true;
    this.addEventListener('click', e => {
      const c = e.target.closest('[data-course]'); if (c) { fire(this, 'course', { id: c.dataset.course }); return; }
      const s = e.target.closest('[data-slot]'); if (s) fire(this, 'slot', { slot: s.dataset.slot });
    });
  }
  render() {
    const { courses = [], periods = [], mini = false } = this._d || {};
    const D = courses.some(c => c.seg.some(s => s.d > 5)) ? 7 : 5;
    const P = Math.max(8, ...courses.flatMap(c => c.seg.map(s => s.b)));
    const used = new Set(courses.flatMap(c => [...c.slots]));
    const wd = new Date().getDay() || 7;
    let h = '<span></span>';
    for (let d = 1; d <= D; d++) h += `<span class="dh ${d === wd ? 'td' : ''}" style="grid-column:${d + 1};grid-row:1">${DAY[d]}</span>`;
    for (let i = 1; i <= P; i++) h += `<span class="pr num" style="grid-column:1;grid-row:${i + 1}"><b>${i}</b>${mini ? '' : `<span>${periods[i]?.[0] || ''}</span>`}</span>`;
    if (!mini) for (let i = 1; i <= P; i++) for (let d = 1; d <= D; d++) if (!used.has(`${d}-${i}`)) h += `<button type="button" class="slot" data-slot="${d}-${i}" tabindex="-1" style="grid-column:${d + 1};grid-row:${i + 1}" aria-label="週${DAY[d]}第 ${i} 節，空堂，找課">${ic('plus', 16)}</button>`;
    const clash = new Map();
    courses.forEach(c => c.slots.forEach(k => clash.set(k, (clash.get(k) || 0) + 1)));
    const names = [...new Set(courses.map(c => c.name))].sort(); // 同名的課同一個顏色
    courses.forEach(c => c.seg.forEach(s => {
      const bad = [...c.slots].some(k => clash.get(k) > 1);
      h += `<button type="button" class="c c${names.indexOf(c.name) % 9} ${bad ? 'x' : ''}" data-course="${esc(c.id)}" style="grid-column:${s.d + 1};grid-row:${s.a + 1}/${s.b + 2}" aria-label="${esc(c.name)}，週${DAY[s.d]} ${s.a} 到 ${s.b} 節${bad ? '，衝堂' : ''}"><b>${esc(c.name)}</b>${mini ? '' : `<span class="s12">${esc((s.room || '').split(',')[0])}</span>`}</button>`;
    }));
    this.innerHTML = `<div class="board ${mini ? 'mini' : ''}" style="--dn:${D};--pn:${P}">${h}</div>`;
  }
}
customElements.define('now-board', NowBoard);

// 桂枝：依學期週數長出葉子（學期第幾週）
class NowWreath extends HTMLElement {
  set data({ week, weeks, off, tall }) {
    const k0 = tall ? 1.42 : 1.14, leaf = 'M0 0C9-14 32-17 46 0 32 15 10 13 0 0z', left2 = weeks - week;
    const B = (P, t) => { const u = 1 - t, f = i => u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i], g = i => 3 * u * u * (P[1][i] - P[0][i]) + 6 * u * t * (P[2][i] - P[1][i]) + 3 * t * t * (P[3][i] - P[2][i]); return [f(0), f(1), Math.atan2(g(1), g(0)) * 180 / Math.PI]; };
    const cls = i => i === week - 1 && !off ? 'nw' : i < week ? 'pa1' : 'fu';
    const L = [[164, 562], [6, 516], [-40, 236], [104, 66]].map(([x, y]) => [x, y * k0]), R = L.map(([x, y]) => [320 - x, y]);
    let v = '';
    for (let i = 0; i < weeks; i++) { const r = i % 2, k = Math.floor(i / 2), [x, y, a] = B(r ? R : L, .1 + k * .111), o = (k % 2 ? 1 : -1) * (r ? -1 : 1); v += `<path class="${cls(i)}" d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + o * 34).toFixed(1)}) scale(${1.02 * k0 + .12})"/>`; }
    const P = [[4, 64], [110, 8], [240, 96], [356, 30]]; let hz = '';
    for (let i = 0; i < weeks; i++) { const [x, y, a] = B(P, .03 + i * .0545); hz += `<path class="${cls(i)}" d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + (i % 2 ? 42 : -42)).toFixed(1)}) scale(.62)"/>`; }
    const c = P => `M${P[0]}C${P.slice(1).join(' ')}`;
    this.innerHTML = `<svg class="wv" viewBox="-36 0 392 ${Math.round(590 * k0)}" aria-hidden="true"><path class="st" d="${c(L)}"/><path class="st" d="${c(R)}"/>${v}</svg><p><b>${off ? '學期結束' : `第&nbsp;${week}&nbsp;週`}</b><span>${off ? '' : left2 > 0 ? `離學期結束 ${left2} 週` : '本學期最後一週'}</span></p><svg class="wh" viewBox="0 0 372 96" aria-hidden="true"><path class="st" d="${c(P)}"/>${hz}</svg>`;
  }
}
customElements.define('now-wreath', NowWreath);
