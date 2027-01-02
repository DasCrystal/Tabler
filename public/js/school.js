// 學期與行事曆（管理者）：設定總覽、學期設定、行事曆匯入。所有學校資料都從這裡進來，沒有預設值。
import { readODS } from './office.js';
import { readPDF } from './pdf.js';
import { readGrid, semOf } from './calfile.js';
import { codesHTML, readCodes } from './codes.js';
import { officialHTML, checkedText } from './official.js';
import { api } from './api.js';
import { esc, ic, ymd, dayName, today } from './util.js';
import { $, toast, ask } from './dlg.js';
import { CAT, updated } from './catalog.js';
import { reloadCourses } from './course.js'; // 系所名稱改了，課程也要換上新名稱
import { readFile } from './import.js';
import { saveCSV } from './forms.js';

const store = () => window.Alpine.store('s');
let cal = null,
  redraw = () => {};
export const onSchool = fn => {
  redraw = fn;
};
export const redrawSchool = () => redraw();

// 存檔後整站重讀，週次、行程、課表一起換
export async function save(d, text, undo) {
  try {
    await api.saveSchool(d);
    await store().load();
    toast(
      text,
      undo &&
        (async () => {
          try {
            await api.saveSchool(undo);
            await store().load();
            toast('已復原');
          } catch (e) {
            toast(e.message);
          }
        }),
    );
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}

// ---------- 總覽 ----------
export function overviewHTML(versions) {
  const s = store().school,
    v = versions[0],
    src = s.calSource,
    need = [...new Set(CAT.map(c => c.dept.slice(0, 2)).filter(k => !s.depts[k]))];
  const step = (ok, name, text, tab, btn) =>
    `<div class="sw"><div><span class="b">${ok ? '已完成' : '還沒做'}　${name}</span><span class="s13">${text}</span></div><a class="btn sm${ok ? '' : ' dk'}" href="${tab}">${btn}</a></div>`;
  const periods = s.periods.slice(1).filter(p => p[0]).length;
  return `<div class="blk"><h2>開學前要準備的資料</h2><p class="s13">照順序做。系統沒有內建任何學期、行事曆或課程資料。學期日期和行事曆可以在「學期設定」從學校的檔案一次帶入，節次時間第一次要自己填。</p>${store().official?.changed ? checkedText() : ''}
  ${step(s.term && s.termStart && s.termEnd && periods, '1. 學期與節次', s.termStart ? `${esc(s.term)}，${s.termStart} 到 ${s.termEnd}，共 ${store().weeks()} 週，今天是${store().termOff() ? '學期結束後' : store().week() ? `第 ${store().week()} 週` : '開學前'}。節次 ${periods} 節。` : '學期名稱、開學日、結束日、每一節的時間。週次照這裡算。', '#courseadmin/term', '學期設定')}
  ${step(s.calendar.length || Object.keys(s.holidays).length, '2. 行事曆', src ? `${s.calendar.length} 件事、${Object.keys(s.holidays).length} 天放假，來自 ${esc(src.file)}（${ymd(new Date(src.at))} ${esc(src.by)}匯入）` : '匯入學校行事曆（ods、pdf、xlsx、csv 或 ics）。', '#courseadmin/cal', '匯入行事曆')}
  ${step(CAT.length, '3. 全校課表', CAT.length ? `${CAT.length.toLocaleString()} 門課，${v ? esc(v.title) : ''}` : '匯入教務系統匯出的全校課程檔。找課和課表都用這份。', '#courseadmin/imp', '匯入課表')}
  ${step(CAT.length && !need.length, '4. 系所名稱', need.length ? `課表裡有 ${need.length} 個系所代碼還沒有名稱：${need.slice(0, 8).join('、')}` : CAT.length ? '課表裡的系所代碼都有名稱了。' : '匯入課表後，到「學期設定」確認預存的系所名稱並儲存。', '#courseadmin/term', '對應系所名稱')}</div>
  ${store().can('root') ? '<div class="blk stack"><h2>人員</h2><p>啟用單位帳號、建立老師與學生、指定老師的授課班級（課號），都在「帳號與身分」。</p><div class="df"><a class="btn" href="#admin">帳號與身分</a></div></div>' : '<p class="s13">帳號與老師的授課班級由系統管理者（root）建立。</p>'}`;
}

// ---------- 學期設定 ----------
const lines = v =>
  String(v)
    .split('\n')
    .map(x => x.trim())
    .filter(Boolean);
export function termHTML() {
  const s = store().school;
  const f = (k, l, v, type = 'text', more = '') =>
    `<label class="fl"><span class="s13">${l}</span><input class="tin" name="${k}" type="${type}" value="${esc(v)}" ${more}></label>`;
  const area = (k, l, v, hint, rows = 6) =>
    `<label class="fl"><span class="s13">${l}</span><textarea class="tin" name="${k}" rows="${rows}" placeholder="${esc(hint)}">${esc(v)}</textarea></label>`;
  return `${officialHTML()}<form id="termF" class="blk stack"><h2>學期設定</h2>
  <div class="f3">${f('term', '學期名稱，例如 115-2', s.term, 'text', 'maxlength="20"')}${f('termStart', '開學日（第 1 週）', s.termStart, 'date')}${f('termEnd', '學期結束日', s.termEnd, 'date')}</div>
  ${area(
    'periods',
    '節次時間，一行一節，依序是第 1、2、3 節',
    s.periods
      .slice(1)
      .filter(p => p[0])
      .map(p => p.join('-'))
      .join('\n'),
    '08:10-09:00\n09:10-10:00',
  )}
  ${codesHTML('depts', s.depts)}
  ${codesHTML('systems', s.systems)}
  ${f('creditCap', '每學期學分上限（0 是不限制）', s.creditCap, 'number', 'min="0" max="60"')}
  ${area('grad', '畢業門檻，一行一項「名稱=應修學分」，體育寫「體育=4門」（可以不填）', s.grad.map(g => `${g[0]}=${g[2]}${g[3] || ''}`).join('\n'), '專業必修=64', 4)}
  <p class="cl2" role="alert" id="termMsg"></p><div class="df"><button class="btn dk grow" type="submit">儲存學期設定</button></div></form>`;
}
async function saveTerm(F) {
  const msg = m => {
    $('#termMsg').textContent = m;
    toast(m);
  };
  let d;
  try {
    d = {
      term: F.term.value.trim(),
      termStart: F.termStart.value,
      termEnd: F.termEnd.value,
      creditCap: Number(F.creditCap.value || 0),
      periods: lines(F.periods.value).map(l => {
        const m = l.match(/(\d{1,2}):(\d\d)\s*[-~到至–]\s*(\d{1,2}):(\d\d)/);
        if (!m) throw new Error(`節次要寫成「08:10-09:00」：${l}`);
        return [`${m[1].padStart(2, '0')}:${m[2]}`, `${m[3].padStart(2, '0')}:${m[4]}`];
      }),
      depts: readCodes(F, 'depts'),
      systems: readCodes(F, 'systems'),
      grad: lines(F.grad.value).map(l => {
        const m = l.match(/^(.+?)\s*[=＝:：]\s*(\d+)\s*(\S*)$/);
        if (!m) throw new Error(`畢業門檻要寫成「名稱=學分」：${l}`);
        return [m[1], 0, Number(m[2]), ...(m[3] && m[3] !== '學分' ? [m[3]] : [])];
      }),
    };
  } catch (e) {
    return msg(e.message);
  }
  if (!d.term || !d.termStart || !d.termEnd) return msg('學期名稱、開學日和結束日都要填');
  if (await save(d, '學期設定已儲存')) {
    await reloadCourses();
    redraw();
  } else $('#termMsg').textContent = '沒有存成功';
}

// ---------- 行事曆匯入 ----------
const HEAD = ['日期', '名稱', '時間', '類別'];
// 日期可以寫 2027-02-15、2027/2/15、民國 116/2/15，xlsx 裡的日期是一個序號
export function asDate(v) {
  const t = String(v ?? '').trim();
  if (/^\d{5}(\.\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5).toISOString().slice(0, 10);
  const m = t.match(/^(\d{3,4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/);
  if (!m) return '';
  const y = +m[1] < 1911 ? +m[1] + 1911 : +m[1],
    d = new Date(y, m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 ? ymd(d) : '';
}
const asTime = v => {
  const t = String(v ?? '').trim();
  if (!t) return '';
  if (/^0?\.\d+$/.test(t)) {
    const n = Math.round(+t * 1440);
    return `${String((n / 60) | 0).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  }
  const m = t.match(/^(\d{1,2})[:：](\d\d)/);
  return m && +m[1] < 24 ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};
function fromTable(table) {
  const head = (table[0] || []).map(x => String(x ?? '').trim()),
    at = HEAD.map(h => head.indexOf(h));
  if (at[0] < 0 || at[1] < 0) throw new Error('第一列要有「日期」和「名稱」兩個欄位，可以先下載範本');
  return table
    .slice(1)
    .map((r, n) => ({
      where: `第 ${n + 2} 列`,
      d: r[at[0]],
      t: String(r[at[1]] ?? '').trim(),
      time: at[2] < 0 ? '' : r[at[2]],
      kind: at[3] < 0 ? '' : String(r[at[3]] ?? '').trim(),
    }))
    .filter(x => (String(x.d ?? '').trim() || x.t) && !x.t.startsWith('範例'));
}
// iCalendar（學校或 Google 行事曆匯出的 .ics）。多天的事每天各算一次放假
function fromICS(text) {
  const out = [];
  for (const block of text
    .replace(/\r?\n[ \t]/g, '')
    .split('BEGIN:VEVENT')
    .slice(1)) {
    const get = k => block.match(new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, 'm'))?.[1].trim() || '';
    const stamp = v => {
      const m = v.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z)?)?/);
      if (!m) return null;
      if (m[6]) {
        const x = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4] + 8, +m[5])).toISOString();
        return [x.slice(0, 10), x.slice(11, 16)];
      } // UTC 換成台灣時間
      return [`${m[1]}-${m[2]}-${m[3]}`, m[4] ? `${m[4]}:${m[5]}` : ''];
    };
    const s = stamp(get('DTSTART')),
      e = stamp(get('DTEND')),
      t = get('SUMMARY')
        .replace(/\\([,;\\])/g, '$1')
        .replace(/\\n/g, ' ');
    if (!s || !t) continue;
    const days = [s[0]];
    if (e && !s[1] && /放假|停課|假期/.test(t))
      for (let d = new Date(s[0] + 'T12:00'); days.length < 60;) {
        d.setDate(d.getDate() + 1);
        if (ymd(d) >= e[0]) break;
        days.push(ymd(d));
      }
    days.forEach(d => out.push({ where: t, d, t, time: s[1], kind: '' }));
  }
  return out;
}
export function readCalendar(items) {
  const calendar = [],
    holidays = {},
    errs = [];
  let start = '',
    end = '';
  for (const x of items) {
    const d = asDate(x.d),
      time = asTime(x.time);
    if (!d) {
      errs.push(`${x.where}：日期看不懂「${x.d ?? ''}」`);
      continue;
    }
    if (!x.t) {
      errs.push(`${x.where}：沒有名稱`);
      continue;
    }
    if (time === null) {
      errs.push(`${x.where}：時間看不懂「${x.time}」`);
      continue;
    }
    const kind =
      x.kind ||
      (/放假|停課一天|補假/.test(x.t)
        ? '放假'
        : /^開學|開學日|開始上課/.test(x.t)
          ? '開學'
          : /學期(課程)?結束/.test(x.t)
            ? '學期結束'
            : '');
    if (kind === '放假') holidays[d] = x.t.slice(0, 40);
    if (kind === '開學') start = start && start < d ? start : d;
    if (/^(學期)?結束$/.test(kind) || kind === '學期結束') end = end > d ? end : d;
    calendar.push([d, x.t.slice(0, 80), time]);
  }
  calendar.sort((a, b) => (a[0] + a[2]).localeCompare(b[0] + b[2]));
  return { calendar, holidays, start, end, errs };
}
export function calHTML() {
  const s = store().school,
    src = s.calSource;
  const table = l =>
    `<div class="tw"><table class="adt"><thead><tr><th>日期</th><th>名稱</th><th>時間</th><th>放假</th></tr></thead><tbody>${l.map(([d, t, h, off]) => `<tr><td data-h="日期">${d.slice(0, 4)}/${dayName(d)}</td><td data-h="名稱">${esc(t)}</td><td data-h="時間">${h}</td><td data-h="放假">${off ? '放假' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  const preview = cal
    ? `<div class="blk stack"><div class="bh"><h2>預覽 ${esc(cal.name)}</h2></div><p class="b">${cal.calendar.length} 件事、${Object.keys(cal.holidays).length} 天放假${cal.errs.length ? `，${cal.errs.length} 列有問題不會匯入` : ''}</p>${cal.errs
        .slice(0, 10)
        .map(x => `<p class="s13">${esc(x)}</p>`)
        .join('')}
    ${cal.start || cal.end ? `<label class="chk"><input type="checkbox" id="calT" checked>同時更新學期設定${cal.sem ? `（${cal.sem} 學期）` : ''}：${[cal.start && `開學日 ${cal.start}`, cal.end && `結束日 ${cal.end}${cal.sem ? '（最後一個週次的週六）' : ''}`].filter(Boolean).join('、')}</label>` : '<p class="s13">檔案裡沒有類別是「開學」或「學期結束」的列，開學日和結束日到「學期設定」填。</p>'}
    ${table(cal.calendar.slice(0, 8).map(r => [...r, cal.holidays[r[0]]]))}<div class="df"><button class="btn" type="button" data-cal="drop">換一個檔案</button><button class="btn dk grow" type="button" data-cal="go" ${cal.calendar.length ? '' : 'disabled'}>匯入，取代目前的行事曆</button></div></div>`
    : '';
  return `<div class="blk stack"><h2>匯入行事曆</h2><p>可以直接用學校公告的行事曆（ods 或 pdf，紅字算放假），或行事曆軟體匯出的 ics。自己做的 xlsx、csv 要有「日期、名稱」兩欄，「時間」和「類別」可以不填。類別寫放假、開學或學期結束。</p>
    <div class="df"><label class="btn dk">${ic('folder')}選擇檔案<input class="vh" type="file" id="calF" accept=".ods,.pdf,.xlsx,.csv,.ics"></label><button class="btn" type="button" data-cal="tpl">${ic('dl')}下載範本</button></div></div>${preview}
    <div class="blk stack"><h2>目前的行事曆</h2>${src ? `<p class="s13">來自 ${esc(src.file)}，${ymd(new Date(src.at))} 由${esc(src.by)}匯入。</p>` : ''}${checkedText()}${
      s.calendar.length
        ? `${table(
            s.calendar
              .filter(r => r[0] >= today())
              .slice(0, 10)
              .map(r => [...r, s.holidays[r[0]]]),
          )}<p class="s13">共 ${s.calendar.length} 件，這裡列出接下來的 10 件。</p><div class="df"><button class="btn" type="button" data-cal="out">${ic('dl')}下載目前的行事曆</button></div>`
        : '<p>還沒有行事曆。</p>'
    }</div>`;
}
// 記下匯入的是哪一份，每天檢查時才比得出學校有沒有更新
const fileHash = async f =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
// ods、pdf 是學校公告的月曆版面
async function fromGrid(f) {
  const rows = /\.pdf$/i.test(f.name) ? await readPDF(await f.arrayBuffer()) : await readODS(await f.arrayBuffer());
  return { rows, grid: readGrid(rows) };
}
async function pickCal(f) {
  try {
    if (f.size > 3e7) throw new Error('檔案超過 30 MB');
    let table = null;
    if (/\.(ods|pdf)$/i.test(f.name)) {
      const { rows, grid } = await fromGrid(f),
        ods = /\.ods$/i.test(f.name);
      if (grid) {
        // 一個檔案常有兩個學期，開學日和結束日用目前設定的那一個
        const t =
          grid.terms.find(x => x.sem === semOf(store().school.term)) ||
          grid.terms.find(x => x.end >= today()) ||
          grid.terms[grid.terms.length - 1];
        cal = { name: f.name, hash: ods ? await fileHash(f) : '', ...grid, start: t.start, end: t.end, sem: t.sem };
        return redraw();
      }
      if (/\.pdf$/i.test(f.name)) throw new Error('這個 pdf 看不出學校行事曆的版面，請改用 ods 檔');
      table = rows.map(r => r.map(c => c.t));
    }
    const items = /\.ics$/i.test(f.name) ? fromICS(await f.text()) : fromTable(table || (await readFile(f)));
    if (!items.length) return toast('檔案裡沒有事件');
    cal = { name: f.name, ...readCalendar(items) };
    redraw();
  } catch (e) {
    toast(e.message);
  }
}
function importCal() {
  const c = cal,
    s = store().school,
    term = $('#calT')?.checked,
    was = { calendar: s.calendar, holidays: s.holidays, ...(term ? { termStart: s.termStart, termEnd: s.termEnd } : {}) };
  ask(
    `匯入 ${c.calendar.length} 件行事曆？`,
    [
      s.calendar.length ? `目前的 ${s.calendar.length} 件會換掉。` : '匯入後會出現在大家的行程裡。',
      `放假日 ${Object.keys(c.holidays).length} 天，這幾天課表不排課。`,
    ],
    '確認匯入',
    async () => {
      const d = {
        calendar: c.calendar,
        holidays: c.holidays,
        source: c.name,
        sourceHash: c.hash || '',
        ...(term && c.start ? { termStart: c.start } : {}),
        ...(term && c.end ? { termEnd: c.end } : {}),
      };
      if (await save(d, '行事曆已匯入', was)) {
        cal = null;
        redraw();
      }
    },
  );
}
document.addEventListener('submit', e => {
  if (e.target.id === 'termF') {
    e.preventDefault();
    saveTerm(e.target);
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'calF' && e.target.files[0]) pickCal(e.target.files[0]);
});
document.addEventListener('click', e => {
  const a = e.target.closest?.('#cad [data-cal]')?.dataset.cal;
  if (!a) return;
  if (a === 'tpl')
    saveCSV('北護NOW_行事曆範本.csv', [
      HEAD,
      ['2027-02-15', '範例：開學（刪掉「範例：」兩個字才會匯入）', '', '開學'],
      ['2027-02-28', '範例：和平紀念日放假', '', '放假'],
      ['2027-03-01', '範例：加退選截止', '17:00', ''],
      ['2027-06-18', '範例：學期結束', '', '學期結束'],
    ]);
  if (a === 'out') {
    const s = store().school;
    saveCSV('行事曆.csv', [
      HEAD,
      ...s.calendar.map(([d, t, h]) => [
        d,
        t,
        h,
        s.holidays[d] ? '放假' : d === s.termStart && /開學/.test(t) ? '開學' : d === s.termEnd && /結束/.test(t) ? '學期結束' : '',
      ]),
    ]);
  }
  if (a === 'drop') {
    cal = null;
    redraw();
  }
  if (a === 'go') importCal();
});
