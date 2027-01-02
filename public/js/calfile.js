// 讀學校的月曆版面行事曆（ods 或 pdf）：年月、週次、日到六、備註。紅字代表放假。
// 兩種檔案都先整理成同一種格子：rows[i][欄] = { t, red }，再一起判讀。
import { ymd } from './util.js';

const WD = '日一二三四五六';
const blank = { t: '', red: false };

export function readGrid(rows) {
  const calendar = [],
    holidays = {},
    errs = [],
    terms = [],
    seen = new Set();
  const add = (d, t) => {
    t = t.slice(0, 80);
    if (t && !seen.has(d + t)) {
      seen.add(d + t);
      calendar.push([d, t, '']);
    }
  };
  let sem = null,
    col = -1,
    i = 0;
  const day = (base, n) => {
    const d = new Date(base);
    d.setDate(d.getDate() + n);
    return d;
  };
  const flush = () => {
    if (!sem) return;
    for (const n of sem.notes) note(n);
    for (const [d, x] of sem.days) {
      const wd = new Date(d + 'T12:00').getDay(),
        work = wd > 0 && wd < 6,
        named = x.ev.filter(e => !/開始|結束|開學/.test(e.t)),
        off = named.filter(e => e.red && (work || /節|假|國慶|元旦|除夕|初[一二三]|紀念|清明|兒童/.test(e.t))); // 週末整欄都是紅字，只算節日
      if ((work && x.red) || off.length)
        holidays[d] =
          (off.length ? off : named)
            .map(e => e.t)
            .join('、')
            .slice(0, 40) || '放假日';
      for (const e of x.ev) {
        add(d, e.t);
        if (/^開學/.test(e.t)) sem.start ||= d;
        if (/學期結束/.test(e.t)) sem.over = d;
      }
    }
    terms.push({ sem: sem.id, start: sem.start || '', end: sem.lastWeek || sem.over || '' });
    sem = null;
  };
  // 備註：「7-11日…」「11/30-12/8日…」照日期放；沒寫日期的（期中考週）放在那一週的星期一
  const note = n => {
    const m = n.t.match(/^(?:(\d{1,2})\/)?(\d{1,2})(?:\s*[-~–至]\s*(?:(\d{1,2})\/)?(\d{1,2}))?日\s*(為?)(.*)$/s),
      mon = day(n.week, 1);
    if (!m) {
      const x = n.t.match(/為\s*(\d{3})年(\d{1,2})月(\d{1,2})日$/);
      return add(x ? ymd(new Date(+x[1] + 1911, x[2] - 1, +x[3])) : ymd(mon < sem.first ? sem.first : mon), n.t);
    }
    const [, mo, d1, mo2, d2, , rest] = m,
      hit = [0, 1, 2, 3, 4, 5, 6].map(k => day(n.week, k)).find(d => d.getDate() === +d1),
      base = hit || mon;
    const from = mo ? new Date(sem.year + (+mo < sem.month ? 1 : 0), mo - 1, +d1) : new Date(base.getFullYear(), base.getMonth(), +d1);
    let tail = '';
    if (d2) {
      const to = new Date(from.getFullYear(), mo2 ? mo2 - 1 : from.getMonth() + (+d2 < +d1 ? 1 : 0), +d2);
      tail = `（到 ${to.getMonth() + 1}/${to.getDate()}）`;
    }
    add(ymd(from), rest.trim().slice(0, 80 - tail.length) + tail);
  };
  for (; i < rows.length; i++) {
    const r = rows[i],
      all = r.map(c => c?.t || '').join('');
    const title = all.match(/(\d{3})\s*學年度\s*第\s*([12一二])\s*學期\s*行事曆/);
    if (title) {
      flush();
      const second = /[2二]/.test(title[2]),
        year = +title[1] + 1911 + (second ? 1 : 0);
      sem = { id: `${title[1]}-${second ? 2 : 1}`, year, month: second ? 2 : 8, days: new Map(), notes: [], week: null, noteRow: -9 };
      col = -1;
      continue;
    }
    if (!sem) continue;
    const h = r.findIndex((c, k) => c?.t === '日' && [...WD].every((w, j) => r[k + j]?.t === w));
    if (h >= 0) {
      col = h;
      continue;
    }
    if (col < 0) continue;
    const cells = [0, 1, 2, 3, 4, 5, 6].map(k => r[col + k] || blank),
      nums = cells.map(c => c.t.split('\n').find(x => /^\d{1,2}$/.test(x.trim())));
    if (nums.some(Boolean)) {
      const k = nums.findIndex(Boolean),
        n = +nums[k];
      if (!sem.week) {
        const first = new Date(sem.year, sem.month - 1 - (n > 20 ? 1 : 0), n);
        sem.week = day(first, -k);
        sem.first = new Date(sem.year, sem.month - 1, 1);
      } else sem.week = day(sem.week, 7);
      nums.forEach((v, j) => {
        if (!v) return;
        const d = day(sem.week, j);
        if (d.getDate() !== +v) errs.push(`${sem.id} 學期：${ymd(d)} 這一格寫的是 ${+v} 日，請檢查檔案`);
        sem.days.set(ymd(d), { red: cells[j].red, ev: [] });
      });
      if (/^[一二三四五六七八九十]+$/.test(r[col - 1]?.t || '')) sem.lastWeek = ymd(day(sem.week, 6));
    }
    if (!sem.week) continue;
    cells.forEach((c, j) => {
      const x = sem.days.get(ymd(day(sem.week, j)));
      if (!x) return;
      for (const line of c.t
        .split('\n')
        .map(s => s.trim())
        .filter(s => s && !/^\d{1,2}$/.test(s))) {
        const last = x.ev[x.ev.length - 1];
        if (line.length <= 2 && last) last.t += line;
        else x.ev.push({ t: line, red: c.red }); // 太窄換行的尾巴接回去
      }
    });
    for (const line of (r[col + 7]?.t || '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)) {
      const prev = sem.notes[sem.notes.length - 1];
      if (prev && i - sem.noteRow <= 1 && !/^\d{1,2}([/~\-–至日])/.test(line)) prev.t += line;
      else sem.notes.push({ t: line, week: sem.week });
      sem.noteRow = i;
    }
  }
  flush();
  if (!terms.length) return null;
  calendar.sort((a, b) => a[0].localeCompare(b[0]));
  return { calendar, holidays, terms, errs };
}
// 學期設定的名稱裡找「115-1」「115 學年度第 1 學期」「1151」
export const semOf = t => {
  const m = String(t || '').match(/(\d{3})\D*?([12])/);
  return m ? `${m[1]}-${m[2]}` : '';
};
