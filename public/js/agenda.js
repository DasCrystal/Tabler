// 行程：每筆有開始和結束時間，兩筆之間的空檔可以直接插入事件；加入行程的公告和自己的事件都能移除並復原
import { api } from './api.js';
import { esc, ic, dayName, left, hm, today, ymd } from './util.js';
import { $, toast, showDlg } from './dlg.js';
import { myCourses, settled } from './course.js';
import { agendaItems } from './app.js';

const store = () => window.Alpine.store('s'),
  pad = n => String(n).padStart(2, '0');
let L = [],
  cs = [],
  all = true;
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3, 5),
  tOf = m => {
    m = Math.min(m, 1439);
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  };
const span = x => {
  if (x.all || x.at.length === 10) return null;
  const a = mins(hm(x.at));
  return [a, x.e ? mins(x.e) : a];
}; // 沒寫結束時間的只算一個時間點
const key = x => (x.at.length === 10 ? x.at + (x.kind === 'dl' ? 'T23:59' : 'T00:00') : x.at);
const hasClass = () => ['student', 'teacher', 'ta'].includes(store().role);

export async function openAgenda() {
  const s = store(),
    g = s.gen;
  if (!$('#agF').children.length || $('#agF .ldb')) evNew();
  $('#agSeg').hidden = !hasClass();
  try {
    await settled();
    const [a, c] = await Promise.all([agendaItems(s, 90), hasClass() ? myCourses() : []]);
    if (g !== s.gen) return;
    L = a;
    cs = c;
    draw();
  } catch (e) {
    s.err(e);
  }
}
// 三週內每天的課也排進來，除非選「不含上課」
function classes() {
  const S = store().school,
    P = S.periods,
    out = [];
  if (!all) return out;
  for (let i = 0; i < 22; i++) {
    const n = new Date(),
      d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + i),
      k = ymd(d),
      wd = d.getDay() || 7;
    if (!store().inTerm(k) || S.holidays[k]) continue;
    for (const c of cs)
      for (const g of c.seg)
        if (g.d === wd)
          out.push({
            kind: 'class',
            id: c.id,
            at: `${k}T${P[g.a][0]}`,
            e: P[g.b][1],
            t: c.name,
            sub: g.room.replace(/,/g, ', ') || '教室另行公布',
          });
  }
  return out;
}
const items = () => [...L, ...classes()].sort((a, b) => key(a).localeCompare(key(b)));
const over = (x, l) => {
  const s = span(x);
  return s && s[1] > s[0]
    ? l.filter(y => {
        const z = span(y);
        return z && z[1] > z[0] && z[0] < s[1] && z[1] > s[0];
      })
    : [];
};
function draw() {
  const g = new Map(),
    me = !!store().me,
    far = ymd(new Date(Date.now() + 21 * 864e5));
  for (const x of items()) {
    const k = x.at.slice(0, 10);
    g.has(k) || g.set(k, []);
    g.get(k).push(x);
  }
  for (const b of $('#agSeg').children) b.setAttribute('aria-pressed', (b.dataset.v === 'all') === all);
  const row = (x, a, i) => {
    const c = over(x, a.slice(0, i)),
      post = ['post', 'dl'].includes(x.kind),
      rm = me && (x.kind === 'own' || (post && !x.mine));
    return `<div class="agr ${x.kind === 'dl' ? 'post' : x.kind}"><span class="num">${x.kind === 'dl' ? '截止' : x.all || x.at.length === 10 ? '全天' : hm(x.at) + (x.e ? `–${x.e}` : '')}</span><span class="agm">${x.kind === 'class' ? `<button type="button" class="nm" data-course="${x.id}">${esc(x.t)}</button>` : post ? `<a class="nm" href="#post/${encodeURIComponent(x.id)}">${esc(x.t)}</a>` : `<b>${esc(x.t)}</b>`}<span class="s13">${esc(x.sub || (x.kind === 'own' ? '自己加的' : ''))}</span>${c.length ? `<span class="s13 cl2">和${esc(c.map(y => y.t).join('、'))}重疊</span>` : ''}</span>${rm ? `<span class="df">${x.kind === 'own' ? `<button type="button" class="btn sm" data-age="${esc(x.id)}" aria-label="修改${esc(x.t)}">修改</button>` : ''}<button type="button" class="btn sm" data-agx="${esc(x.id)}" aria-label="移除${esc(x.t)}">移除</button></span>` : ''}</div>`;
  };
  const day = (k, a) => {
    let end = 0,
      h = '';
    a.forEach((x, i) => {
      const s = span(x);
      if (s) {
        if (me && (all || !hasClass()) && k <= far && end && s[0] - end >= 30)
          h += `<button type="button" class="agi" data-agn="${k}" data-h="${tOf(end)}" data-e="${tOf(Math.min(s[0], end + 60))}" aria-label="${dayName(k)} ${tOf(end)} 到 ${tOf(s[0])} 有空，插入事件"><span class="num">${tOf(end)}–${tOf(s[0])}</span><span>${ic('plus', 16)}插入事件</span></button>`;
        end = Math.max(end, s[1]);
      }
      h += row(x, a, i);
    });
    return h;
  };
  $('#agL').innerHTML =
    [...g]
      .map(
        ([k, a]) =>
          `<section class="ag"><h3><b>${dayName(k)}</b><span>${left(k)}</span>${me ? `<button type="button" class="btn sm agn" data-agn="${k}" aria-label="在 ${dayName(k)} 新增事件">${ic('plus', 16)}新增</button>` : ''}</h3><div>${day(k, a)}</div></section>`,
      )
      .join('') || '<p>接下來沒有行程。看到有日期的公告時，按「加入行程」就會出現在這裡。</p>';
}

// 新增與修改共用的欄位；開始時間改了，結束時間跟著移動
const fields = (v, h) =>
  `${h ? `<h2>${h}</h2>` : ''}<label class="fl"><span class="s13">事情</span><input class="tin" name="t" value="${esc(v.title || '')}" maxlength="40" autocomplete="off"></label><label class="fl"><span class="s13">日期</span><input class="tin" name="d" type="date" value="${v.date || ''}"></label><div class="f2 ti2" ${v.all ? 'hidden' : ''}><label class="fl"><span class="s13">開始</span><input class="tin" name="h" type="time" value="${v.start || ''}"></label><label class="fl"><span class="s13">結束</span><input class="tin" name="he" type="time" value="${v.end || ''}"></label></div><label class="chk"><input type="checkbox" name="all" ${v.all ? 'checked' : ''}>全天</label><label class="fl"><span class="s13">地點或備註（可不填）</span><input class="tin" name="n" value="${esc(v.note || '')}" maxlength="500" autocomplete="off"></label><p class="s13 cl2 evw" role="status"></p>`;
function evNew() {
  const f = $('#agF');
  f.dataset.id = '';
  delete f.dataset.len;
  f.innerHTML = fields({}, '新增事件') + '<button class="btn dk" type="submit">加入行程</button><p class="s13">只有自己看得到。</p>';
}
function evDlg(v) {
  $('#dBigB').innerHTML =
    `<form class="evf" id="evE" data-id="${esc(v.id || '')}" ${v.start && v.end ? `data-len="${mins(v.end) - mins(v.start)}"` : ''}><div class="dh2"><h2 id="bigT">${v.id ? '修改事件' : '新增事件'}</h2><button class="ib" type="button" data-close aria-label="關閉">${ic('x', 24)}</button></div><div class="dlgs stack">${fields(v)}</div><div class="df"><button class="btn" type="button" data-close>取消</button><button class="btn dk grow" type="submit">${v.id ? '儲存' : '加入行程'}</button></div></form>`;
  showDlg($('#dBig'));
  $('#evE').t.focus();
  note($('#evE'));
}
function note(f) {
  const k = f.d.value,
    a = f.h.value,
    b = f.he.value,
    w = f.querySelector('.evw');
  w.textContent = '';
  if (f.all.checked || !a || !b) return;
  if (b <= a) {
    w.textContent = '結束要比開始晚。';
    return;
  }
  const l = over(
    { at: `${k}T${a}`, e: b },
    items().filter(x => x.at.slice(0, 10) === k && x.id !== f.dataset.id),
  );
  if (l.length)
    w.textContent = `和${l
      .slice(0, 3)
      .map(x => `「${x.t}」`)
      .join('、')}的時間重疊，還是可以加。`;
}
document.addEventListener('input', e => {
  const f = e.target.closest('.evf');
  if (!f) return;
  const n = e.target.name;
  if (n === 'all') f.querySelector('.ti2').hidden = e.target.checked;
  if (n === 'h' && f.h.value) f.he.value = tOf(mins(f.h.value) + (+f.dataset.len || 60));
  if (n === 'he' && f.h.value && f.he.value > f.h.value) f.dataset.len = mins(f.he.value) - mins(f.h.value);
  note(f);
});
const put = async (fn, text, undo) => {
  try {
    await fn();
    await openAgenda();
    toast(text, undo && (() => put(undo, '已復原')));
    return true;
  } catch (e) {
    toast(e.message);
  }
};
document.addEventListener('submit', async e => {
  const f = e.target.closest('.evf');
  if (!f) return;
  e.preventDefault();
  if (!store().needLogin()) return;
  const t = f.t.value.trim(),
    d = f.d.value,
    a = f.all.checked,
    no = (el, m) => {
      el.focus();
      toast(m);
    },
    id = f.dataset.id;
  if (!t) return no(f.t, '請寫事情');
  if (!d) return no(f.d, '請選日期');
  if (d < today()) return no(f.d, '日期已經過了，請再確認');
  if (!a && (!f.h.value || !f.he.value)) return no(f.h.value ? f.he : f.h, '請填開始和結束時間，或勾選全天');
  if (!a && f.he.value <= f.h.value) return no(f.he, '結束要比開始晚');
  const v = { title: t, date: d, start: a ? '' : f.h.value, end: a ? '' : f.he.value, note: f.n.value.trim() },
    old = id && L.find(x => x.id === id)?.raw;
  let nid = id;
  if (
    await put(
      async () => {
        if (id) await api.updateEvent(id, v);
        else nid = (await api.createEvent(v)).id;
      },
      id ? '已更新' : '已加入行程',
      () => (id ? api.updateEvent(id, old) : api.deleteEvent(nid)),
    )
  ) {
    if (f.id === 'agF') evNew();
    else $('#dBig').close();
  }
});
document.addEventListener('click', e => {
  const T = s => e.target.closest?.(s);
  let b;
  if ((b = T('#agSeg button'))) {
    all = b.dataset.v === 'all';
    return draw();
  }
  if (!T('#agL')) return;
  if ((b = T('[data-agn]'))) return evDlg({ date: b.dataset.agn, start: b.dataset.h, end: b.dataset.e });
  if ((b = T('[data-age]'))) {
    const r = L.find(x => x.id === b.dataset.age).raw;
    return evDlg({ ...r, all: !r.start });
  }
  if ((b = T('[data-agx]'))) {
    const x = L.find(y => y.id === b.dataset.agx);
    if (x.kind === 'own') {
      const { id, ...r } = x.raw;
      return put(
        () => api.deleteEvent(id),
        '已移除',
        () => api.createEvent(r),
      );
    }
    return put(
      () => api.mark(x.id, false),
      '已移除',
      () => api.mark(x.id, true),
    );
  }
});
