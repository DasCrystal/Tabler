// Web Components：會在很多頁重複出現、畫法比較複雜的區塊。
// 資料用屬性（property）傳進來，使用者的操作用 'act' 事件往外送，由 Alpine 的頁面元件處理。
import { toast } from './dlg.js';
import { esc, ic, md, rel, dayName, hm, left, size, DAY } from './util.js';

const fire = (el, a, extra = {}) => el.dispatchEvent(new CustomEvent('act', { bubbles: true, detail: { a, ...extra } }));

// 一則公告
class NowPost extends HTMLElement {
  set data(v) {
    this._d = v;
    this.render();
  }
  get data() {
    return this._d;
  }
  connectedCallback() {
    if (this._on) return;
    this._on = true;
    this.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (!b || !this._d) return;
      e.preventDefault();
      fire(this, b.dataset.a, { post: this._d.post });
    });
  }
  render() {
    const { post: p, src, me, full, following, why } = this._d || {};
    if (!p) {
      this.innerHTML = '';
      return;
    }
    const s = src || { name: p.author, ini: '?', color: '--d4' };
    const e = p.ev,
      vis = !me,
      mine = p.mine;
    const audT = !p.aud
      ? '所有人'
      : p.aud.g.map(g => ({ 生: '學生', 職: '教職員', 外: '校外人士' })[g]).join('、') + (p.aud.grade ? `（${p.aud.grade} 年級）` : '');
    const att = p.att || [];
    this.innerHTML = `<article class="post" data-id="${esc(p.id)}"><div class="ph"><span class="pa" data-s="background:var(${esc(s.color)})" aria-hidden="true">${esc(s.ini)}</span><div class="who"><span class="b">${esc(s.name)}</span><span class="s12">${full ? rel(p.at) : `<a class="tl" href="#post/${esc(p.id)}" aria-label="打開這則公告，${rel(p.at)}">${rel(p.at)}</a>`}<span class="mu">　${esc(s.kindName || '')}${p.fixedAt ? `　${rel(p.fixedAt)} 更正` : why ? `　${esc(why)}` : ''}</span></span></div>${mine ? `<button class="btn sm" type="button" data-a="edit">${ic('edit', 16)}編輯</button><button class="btn sm" type="button" data-a="pull">撤下</button>` : vis ? '' : `<button class="btn sm" type="button" data-a="follow" aria-pressed="${!!following}">${following ? '追蹤中' : '追蹤'}</button>`}</div>
  ${e ? `<div class="ev"><span class="evd num"><b>${dayName(e.at)}</b> ${hm(e.at)}${e.end ? `–${esc(e.end)}` : ''}</span><span class="evt">${esc(e.t || '活動')}，${left(e.at)}<br><span class="s12">${p.dl ? `${dayName(p.dl)} 截止　` : ''}對象：${esc(audT)}</span></span>${mine || vis ? '' : `<button type="button" class="btn sm" data-a="mark" aria-pressed="${p.marked}">${ic(p.marked ? 'check' : 'plus', 16)}${p.marked ? '已在行程' : '加入行程'}</button>`}</div>` : ''}
  <div class="md">${md(p.md)}</div>
  ${
    att.length
      ? `<div class="att ${att.length > 1 ? 'two' : ''}">${att
          .map(a =>
            a.url
              ? `<div class="pic">${/^video\//.test(a.type) ? `<video src="${esc(a.url)}" controls preload="metadata"></video>` : `<img src="${esc(a.url)}" alt="${esc(a.name || '附件圖片')}" loading="lazy">`}</div>`
              : `<div class="pic" data-s="background-color:var(${esc(a.c || '--cT')})" role="group" aria-label="${a.v ? '影片' : '圖片'}附件">${a.art ? `<svg class="part" aria-hidden="true"><use href="#a-${esc(a.art)}"/></svg>` : ''}<b>${esc(a.t)}</b><span>${esc(a.d || '')}</span>${a.v ? `<span class="dur">${esc(a.v)}</span>` : ''}</div>`,
          )
          .join('')}</div>`
      : ''
  }
  ${p.formTitle ? `<a class="btn dk fbt" href="#form/${encodeURIComponent(p.formId)}${mine ? '/responses' : ''}">${ic('form')}${esc(mine ? `看「${p.formTitle}」` : p.formTitle)}</a>` : ''}
  ${p.link ? `<a class="plk" href="${esc(p.link)}" target="_blank" rel="noopener">${ic('doc')}<span>${esc(p.link.replace(/^https?:\/\//, ''))}</span></a>` : ''}
  ${mine && p.seen != null ? `<p class="s13 num own">${p.seen} 人看過，${p.joins} 人加入行程${p.pin ? `，跑馬燈到 ${dayName(p.pinEnd)} 下架` : ''}</p>` : ''}
  <div class="acts"><button type="button" class="lk" data-a="like" aria-pressed="${p.liked}" ${vis ? 'disabled' : ''} aria-label="讚，${p.likes}">${ic('heart')}<span class="num">${p.likes}</span></button><a class="lk" href="#post/${esc(p.id)}" aria-label="留言，${p.comments}">${ic('cmt')}<span class="num">${p.comments}</span></a><button type="button" class="lk" data-a="share" aria-label="分享">${ic('share')}</button>${mine || vis ? '' : `<button type="button" class="lk" data-a="dm" aria-label="傳訊息問${esc(s.name)}">${ic('send')}</button>`}<button type="button" class="lk" data-a="save" aria-pressed="${p.saved}" ${vis ? 'disabled' : ''} aria-label="${p.saved ? '已儲存' : '儲存'}">${ic('save')}</button></div></article>`;
  }
}
customElements.define('now-post', NowPost);

// Markdown 內容
class NowMd extends HTMLElement {
  set text(v) {
    this.innerHTML = `<div class="md">${md(v || '')}</div>`;
  }
}
customElements.define('now-md', NowMd);

// 附件清單（訊息、教材、表單）。加上 edit 屬性時每個附件可以移除，送出 act 事件帶附件的 id
const FI = a =>
  /^audio/.test(a.type)
    ? 'horn1'
    : /sheet|csv|excel/.test(a.type) || /\.(xlsx?|csv)$/i.test(a.name)
      ? 'table'
      : /\.(pptx?|key)$/i.test(a.name)
        ? 'scr'
        : /\.(pdf|docx?)$/i.test(a.name)
          ? 'doc'
          : 'file';
class NowFiles extends HTMLElement {
  connectedCallback() {
    if (this._on) return;
    this._on = true;
    this.addEventListener('click', e => {
      const b = e.target.closest('button'),
        a = b && this._l[+b.dataset.i];
      if (!a) return;
      if (b.classList.contains('arm')) return fire(this, 'rm', { id: a.id });
      if (b.dataset.v) {
        document.getElementById('shB').innerHTML =
          `<div class="dh2"><h2 id="shT">${esc(a.name)}</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><img class="big1" src="${esc(a.url)}" alt="${esc(a.name)}">`;
        return document.getElementById('dShare').showModal();
      }
      if (!a.url) return toast('這個檔案沒有內容可以下載');
      const x = document.createElement('a');
      x.href = a.url;
      x.download = a.name;
      x.click();
    });
  }
  set files(l) {
    this._l = l = l || [];
    const ed = this.hasAttribute('edit'),
      rm = (a, i) =>
        ed ? `<button type="button" class="ib arm" data-i="${i}" aria-label="移除${esc(a.name)}">${ic('x', 18)}</button>` : '';
    const L = l.map((a, i) => [a, i]),
      m = L.filter(([a]) => a.url && /^(image|video)\//.test(a.type)),
      o = L.filter(x => !m.includes(x));
    this.innerHTML =
      (m.length
        ? `<div class="aims">${m.map(([a, i]) => `<div class="aim">${/^video/.test(a.type) ? `<video src="${esc(a.url)}" controls preload="metadata"></video>` : `<button type="button" data-v="1" data-i="${i}" aria-label="放大${esc(a.name)}"><img src="${esc(a.url)}" alt="${esc(a.name)}" loading="lazy"></button>`}${rm(a, i)}</div>`).join('')}</div>`
        : '') +
      (o.length
        ? `<div class="afs">${o.map(([a, i]) => `<div class="af"><button type="button" data-i="${i}" aria-label="下載${esc(a.name)}">${ic(FI(a), 24)}<span><b>${esc(a.name)}</b><span class="s13">${a.size ? size(a.size) : '示範檔案'}</span></span>${ed ? '' : ic('dl', 20)}</button>${rm(a, i)}</div>`).join('')}</div>`
        : '');
  }
}
customElements.define('now-files', NowFiles);

// 桂枝：依學期週數長出葉子（學期第幾週）
class NowWreath extends HTMLElement {
  set data({ week, weeks, off, unset, tall, wait, bad }) {
    const k0 = tall ? 1.42 : 1.14,
      leaf = 'M0 0C9-14 32-17 46 0 32 15 10 13 0 0z',
      left2 = weeks - week;
    const B = (P, t) => {
      const u = 1 - t,
        f = i => u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i],
        g = i => 3 * u * u * (P[1][i] - P[0][i]) + 6 * u * t * (P[2][i] - P[1][i]) + 3 * t * t * (P[3][i] - P[2][i]);
      return [f(0), f(1), (Math.atan2(g(1), g(0)) * 180) / Math.PI];
    };
    const cls = i => (i === week - 1 && !off ? 'nw' : i < week ? 'pa1' : 'fu');
    const P1 = [
      [150, 586],
      [268, 420],
      [48, 250],
      [178, 34],
    ].map(([x, y]) => [x, y * k0]);
    let v = '';
    // 由下往上，一週一片，左右交錯；最後一片長在枝頭
    for (let i = 0; i < weeks; i++) {
      const [x, y, a] = B(P1, 0.05 + i * (0.95 / (weeks - 1))),
        o = i === weeks - 1 ? 0 : i % 2 ? 46 : -46;
      v += `<path class="${cls(i)}" d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + o).toFixed(1)}) scale(${(1.7 - i * 0.025).toFixed(2)})"/>`;
    }
    const P = [
      [4, 64],
      [110, 8],
      [240, 96],
      [356, 30],
    ];
    let hz = '';
    for (let i = 0; i < weeks; i++) {
      const [x, y, a] = B(P, 0.03 + i * 0.0545);
      hz += `<path class="${cls(i)}" d="${leaf}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + (i % 2 ? 42 : -42)).toFixed(1)}) scale(.62)"/>`;
    }
    const c = P => `M${P[0]}C${P.slice(1).join(' ')}`;
    this.innerHTML = `<svg class="wv" viewBox="-36 0 392 ${Math.round(590 * k0)}" aria-hidden="true"><path class="st" d="${c(P1)}"/>${v}</svg><p><b>${bad ? '沒有載入成功' : wait ? '載入中…' : off ? '學期結束' : week ? `第&nbsp;${week}&nbsp;週` : unset ? '學期未設定' : '尚未開學'}</b><span>${wait || off || !week ? '' : left2 > 0 ? `離學期結束 ${left2} 週` : '本學期最後一週'}</span></p><svg class="wh" viewBox="0 0 372 96" aria-hidden="true"><path class="st" d="${c(P)}"/>${hz}</svg>`;
  }
}
customElements.define('now-wreath', NowWreath);
