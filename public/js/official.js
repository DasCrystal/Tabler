// 從學校網站帶入學期設定：後端抓學校公告的行事曆檔案，這裡判讀、預覽，管理者確認後才存。
import { api } from './api.js';
import { esc, ymd } from './util.js';
import { $, toast, ask } from './dlg.js';
import { readODS } from './office.js';
import { readGrid, semOf } from './calfile.js';
import { save, redrawSchool } from './school.js';

const store = () => window.Alpine.store('s');
let got = null,
  pick = '',
  link = null,
  loading = false,
  err = '';

// 目前與下一個學期。第 1 學期是 8 月到隔年 1 月，第 2 學期是 2 月到 7 月
function terms(d = new Date()) {
  const m = d.getMonth() + 1,
    y = d.getFullYear() - 1911 - (m < 8 ? 1 : 0);
  return m >= 2 && m < 8 ? [`${y}-2`, `${y + 1}-1`] : [`${y}-1`, `${y}-2`];
}
const day = t => ymd(new Date(t));
// 上次匯入的檔案網址；換了學年度就不能沿用，留空由後端用平常的檔名
const lastUrl = term => {
  const u = store().school.calSource?.url || '';
  return u.split('/').pop().startsWith(term.slice(0, 3)) ? u : '';
};

// 每天檢查的結果
export function checkedText() {
  const o = store().official;
  if (!o) return '';
  return o.changed
    ? `<p class="cl2" role="alert">學校網站上的行事曆檔案（${esc(o.file)}）有更新，請到「學期設定」從學校網站重新帶入。</p>`
    : `<p class="s13">${o.error ? `${day(o.at)} 檢查學校網站時沒有成功：${esc(o.error)}。` : `${day(o.at)} 檢查過學校的行事曆檔案，沒有更新。`}</p>`;
}

export function officialHTML() {
  const s = store().school,
    opts = terms(),
    now = pick || (opts.includes(semOf(s.term)) ? semOf(s.term) : opts[0]);
  const row = (k, t, was, next) =>
    `<label class="chk"><input type="checkbox" data-ofk="${k}" checked><span><span class="b">${t}</span><br>${next}${was ? `<br><span class="s13">目前是 ${was}</span>` : ''}</span></label>`;
  let pre = '';
  if (got) {
    const { t, grid } = got;
    pre = `${row('term', '學期', s.termStart ? `${esc(s.term || '沒有名稱')}，${s.termStart} 到 ${s.termEnd}` : '', `${t.sem}，${t.start} 開學，${t.end} 結束（最後一個週次的週六）`)}
    ${row('cal', '行事曆與放假日', s.calendar.length ? `${s.calendar.length} 件事、${Object.keys(s.holidays).length} 天放假` : '', `${grid.calendar.length} 件事、${Object.keys(grid.holidays).length} 天放假，來自 ${esc(got.file)}`)}
    <details><summary>看放假日</summary><p>${Object.entries(grid.holidays)
      .map(([d, n]) => `${d} ${esc(n)}`)
      .join('<br>')}</p></details>${grid.errs
      .slice(0, 5)
      .map(x => `<p class="s13">${esc(x)}</p>`)
      .join('')}
    <div class="df"><button class="btn" type="button" data-of="drop">不要匯入</button><button class="btn dk grow" type="button" data-of="go">匯入勾選的項目</button></div>`;
  }
  return `<div class="blk stack" id="ofB"><h2>從學校網站帶入</h2><p>直接抓學校公告的行事曆檔案（ods），填好學期名稱、開學日、結束日、行事曆和放假日。先預覽，確認後才會存。其他欄位在下面填。</p>
  <label class="fl"><span class="s13">學期</span><select class="tin" id="ofT">${opts.map(x => `<option${x === now ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
  <label class="fl"><span class="s13">檔案網址，留空會用註冊組平常的檔名。學校換檔名時，把新的 ods 連結貼在這裡</span><input class="tin" id="ofU" type="url" value="${esc(link ?? lastUrl(now))}" placeholder="${esc(now.slice(0, 3))}-calendar.ods"></label>
  <div class="df"><button class="btn${got ? '' : ' dk'}" type="button" data-of="get" ${loading ? 'disabled' : ''}>${loading ? '抓取中' : '抓取並預覽'}</button></div>
  ${err ? `<p class="cl2" role="alert">${esc(err)}</p><p class="s13">也可以自己下載檔案，到<a class="lk" href="#courseadmin/cal">行事曆</a>上傳。</p>` : ''}${pre || checkedText()}</div>`;
}

// 只重畫這一塊，下面表單填到一半的內容才不會不見
const draw = () => {
  const b = $('#ofB');
  if (b) b.outerHTML = officialHTML();
};

async function fetchAll() {
  pick = $('#ofT').value;
  link = $('#ofU').value.trim();
  loading = true;
  got = null;
  err = '';
  draw();
  try {
    const r = await api.official(pick, link);
    let grid = null;
    try {
      grid = readGrid(await readODS(Uint8Array.from(atob(r.data), c => c.charCodeAt(0)).buffer));
    } catch {}
    const t = grid?.terms.find(x => x.sem === pick && x.start && x.end);
    if (t) got = { t, grid, file: r.file, url: r.url, hash: r.hash };
    else err = `${r.file} 裡讀不出 ${pick} 學期，可能不是這個學年度的檔案，或版面和以前不同`;
  } catch (e) {
    err = e.message;
  }
  loading = false;
  draw();
}

function importAll() {
  const on = k => !!$(`#ofB [data-ofk="${k}"]`)?.checked,
    { t, grid, file, url, hash } = got,
    s = store().school,
    d = {},
    was = {},
    L = [];
  if (on('term')) {
    Object.assign(d, { term: t.sem, termStart: t.start, termEnd: t.end });
    Object.assign(was, { term: s.term, termStart: s.termStart, termEnd: s.termEnd });
    L.push(`學期改成 ${t.sem}，${t.start} 到 ${t.end}。`);
    if (s.term && semOf(s.term) !== t.sem) L.push('學期換了之後，全校課表要另外匯入。');
  }
  if (on('cal')) {
    Object.assign(d, { calendar: grid.calendar, holidays: grid.holidays, source: file, sourceHash: hash, sourceUrl: url });
    Object.assign(was, { calendar: s.calendar, holidays: s.holidays });
    L.push(
      s.calendar.length
        ? `目前的 ${s.calendar.length} 件行事曆會換成 ${grid.calendar.length} 件。`
        : `匯入 ${grid.calendar.length} 件行事曆。`,
    );
  }
  if (!L.length) return toast('還沒有勾選項目');
  if ([...$('#termF').elements].some(x => x.classList.contains('tin') && x.value !== x.defaultValue))
    L.push('下面還沒儲存的修改會不見，要留的話請先儲存。');
  ask('從學校網站匯入？', L, '確認匯入', async () => {
    if (await save({ ...d, text: `從學校網站帶入${on('cal') ? ` ${file}` : ''}` }, '已匯入', was)) {
      got = null;
      link = null;
      redrawSchool();
    }
  });
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('#ofB [data-of]')?.dataset.of;
  if (!a) return;
  if (a === 'get') fetchAll();
  if (a === 'drop') {
    got = null;
    draw();
  }
  if (a === 'go') importAll();
});
document.addEventListener('change', e => {
  if (e.target.id === 'ofT') {
    pick = e.target.value;
    got = null;
    link = null;
    err = '';
    draw();
  }
});
