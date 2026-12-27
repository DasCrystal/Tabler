// 讀課程檔（xlsx、csv、json），轉成和 courses.json 一樣的 16 欄，並和目前的資料比對。全部在瀏覽器完成。
import { nf, DAY } from './util.js';
import { runs, rng } from './catalog.js';

// 欄位在一列裡的位置、匯出用的標題、認得的其他標題
export const COLS = [
  [0, '課號', '開課代碼 課程代碼 科目代碼 核心四碼'], [1, '班組', '組別'], [2, '班級', '開課班級 上課班級'], [3, '課名', '科目名稱 課程名稱 中文課名 科目中文名稱'], [4, '英文課名', '英文名稱 科目英文名稱'],
  [5, '系所代碼', '系所 開課單位 開課系所 系所代號'], [6, '年級', ''], [7, '課別', '修別 課別名稱 必選修'], [8, '學分', '學分數'], [9, '人數', '修課人數 選課人數'], [10, '週次', '上課週次'], [11, '時數', '每週時數'],
  [12, '教師', '授課教師 老師 主開課教師姓名 教師姓名'], [13, '上課時間', '時間 時間教室 上課時間教室'], [14, '備註', '課表備註'], [15, '摘要', '課程摘要 中文摘要 課程中文摘要'],
];
export const NAMES = Object.fromEntries(COLS.map(([i, n]) => [i, n]));
export const FIELD = ['id', 'group', 'cls', 'name', 'en', 'dept', 'grade', 'type', 'credits', 'people', 'weeks', 'hours', 'teacher', 'mt', 'note', 'abs'];
const NEED = [0, 3, 5, 7, 8, 13];
const TYPES = ['專業必修', '專業選修', '通識必修', '通識選修'];

// ---------- 讀檔 ----------
export function readCSV(text) {
  const out = []; let row = [], v = '', q = false; text = text.replace(/^\uFEFF/, ''); const sep = text.split('\n')[0].includes('\t') ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"' && !v) q = true;
    else if (c === sep) { row.push(v); v = ''; }
    else if (c === '\n') { row.push(v.replace(/\r$/, '')); out.push(row); row = []; v = ''; }
    else v += c;
  }
  if (v || row.length) { row.push(v); out.push(row); }
  return out;
}
// xlsx 是一個 zip，裡面是 XML。只讀第一張工作表的文字
async function readXLSX(buf) {
  const D = new DataView(buf), U = new Uint8Array(buf), dec = new TextDecoder(); let e = buf.byteLength - 22; while (e >= 0 && D.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('這不是有效的 xlsx 檔');
  const files = new Map(); let p = D.getUint32(e + 16, true);
  for (let n = D.getUint16(e + 10, true); n--;) {
    const nl = D.getUint16(p + 28, true), name = dec.decode(U.subarray(p + 46, p + 46 + nl)); files.set(name, { m: D.getUint16(p + 10, true), size: D.getUint32(p + 20, true), full: D.getUint32(p + 24, true), at: D.getUint32(p + 42, true) });
    p += 46 + nl + D.getUint16(p + 30, true) + D.getUint16(p + 32, true);
  }
  const xml = async name => {
    const f = files.get(name); if (!f) return null; if (f.full > 6e7) throw new Error('檔案太大');
    const s = f.at + 30 + D.getUint16(f.at + 26, true) + D.getUint16(f.at + 28, true), raw = U.subarray(s, s + f.size);
    const t = f.m === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(t, 'application/xml');
  };
  const tag = (n, t) => [...n.getElementsByTagNameNS('*', t)], text = n => tag(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const book = await xml('xl/workbook.xml'), rels = await xml('xl/_rels/workbook.xml.rels'); if (!book || !rels) throw new Error('這不是有效的 xlsx 檔');
  const rid = tag(book, 'sheet')[0]?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'), t = tag(rels, 'Relationship').find(r => r.getAttribute('Id') === rid)?.getAttribute('Target') || 'worksheets/sheet1.xml';
  const ss = await xml('xl/sharedStrings.xml'), S = ss ? tag(ss, 'si').map(text) : [], sheet = await xml(t.startsWith('/') ? t.slice(1) : 'xl/' + t);
  return tag(sheet, 'row').map(r => {
    const out = [];
    for (const c of tag(r, 'c')) {
      const L = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0], i = L ? [...L].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : out.length, k = c.getAttribute('t'), v = tag(c, 'v')[0]?.textContent ?? '';
      out[i] = k === 's' ? S[+v] ?? '' : k === 'inlineStr' ? text(c) : v;
    }
    return Array.from(out, x => x ?? '');
  });
}
export async function readFile(f) {
  if (f.size > 3e7) throw new Error('檔案超過 30 MB');
  const buf = await f.arrayBuffer();
  if (/\.xlsx$/i.test(f.name)) return readXLSX(buf);
  if (/\.xls$/i.test(f.name)) throw new Error('舊的 .xls 請先在 Excel 另存成 .xlsx');
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('big5').decode(buf); } // 學校系統匯出的 csv 可能是 Big5
  if (!/\.json$/i.test(f.name)) return readCSV(t);
  const j = JSON.parse(t), l = Array.isArray(j) ? j : j.courses || j.data; if (!Array.isArray(l) || !l.length) throw new Error('JSON 裡沒有課程清單');
  if (Array.isArray(l[0])) return [COLS.map(c => c[1]), ...l.map(r => COLS.map(([i]) => r[i]))];
  const keys = [...new Set(l.flatMap(o => Object.keys(o)))]; return [keys, ...l.map(o => keys.map(k => o[k]))];
}

// ---------- 上課時間的文字 ----------
export const timeText = mt => mt.map(([d, ps, room]) => `週${DAY[d]} ${runs(ps).map(rng).join('、').replace(/–/g, '-')}${room ? ` @${room}` : ''}`).join('；');
export function parseTime(v) {
  if (Array.isArray(v)) return v;
  const s = String(v ?? '').trim(); if (!s || s === '未排時間') return [];
  return s.split(/[；;\n]+/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = x.normalize('NFKC').match(/^(?:週|星期|周)?([一二三四五六日天1-7])\s*(?:第)?\s*([\d\s,、~\-–]+?)\s*節?\s*(?:@\s*(.*))?$/);
    if (!m) throw new Error(`上課時間看不懂「${x}」`);
    const d = '一二三四五六日'.indexOf(m[1]) + 1 || (m[1] === '天' ? 7 : +m[1]), ps = m[2].split(/[,、\s]+/).filter(Boolean).flatMap(r => { const [a, b = a] = r.split(/[~\-–]/).map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });
    if (!ps.length || ps.some(p => !Number.isInteger(p) || p < 1 || p > 14)) throw new Error(`節次要在 1 到 14 之間「${x}」`);
    return [d, ps, (m[3] || '').trim()];
  });
}

// ---------- 轉成課程列 ----------
// 回傳 { rows, has（檔案裡有哪些欄）, errs: [[位置, 問題, 怎麼改]], keep }
export function toRows(table) {
  const key = t => nf(t).replace(/[\s()（）*]/g, ''), alias = new Map(COLS.flatMap(([i, n, a]) => [[key(n), i], [key(FIELD[i]), i], ...a.split(' ').filter(Boolean).map(x => [key(x), i])]));
  const h = table.findIndex(r => r.filter(x => alias.has(key(x))).length >= 3); if (h < 0) throw new Error('找不到標題列。第一列要有課號、課名、學分這些欄位名稱');
  const at = new Map(); table[h].forEach((x, c) => { const i = alias.get(key(x)); if (i != null && !at.has(i)) at.set(i, c); });
  const miss = NEED.filter(i => !at.has(i)); if (miss.length) throw new Error(`檔案少了這些欄位：${miss.map(i => NAMES[i]).join('、')}`);
  const rows = [], errs = [], seen = new Map(), keep = new Set(); // keep：這一列有錯，但課號看得懂，原本的課要留著
  table.slice(h + 1).forEach((r, n) => {
    if (!r.some(x => String(x ?? '').trim())) return; const where = `第 ${h + n + 2} 列`, g = i => (at.has(i) ? r[at.get(i)] ?? '' : ''), s = i => String(g(i)).trim().replace(/\r\n?/g, '\n').replace(/^'(?=[=+\-@])/, ''); // 匯出時加的單引號拿掉
    const bad = (p, fix) => { errs.push([where, p, fix]); if (s(0)) keep.add(s(0)); return null; }, num = i => Number(s(i) || 0);
    const id = s(0); if (id.startsWith('範例')) return; if (!id) return bad('課號空白', '補上課號'); if (!/^[0-9A-Za-z]{6,20}$/.test(id)) return bad(`課號「${id}」格式不對`, '只能用 6 到 20 個英文字母或數字，不能是科學記號');
    if (seen.has(id)) return bad(`課號 ${id} 和${seen.get(id)}重複`, '刪掉其中一列'); if (!s(3)) return bad('課名空白', '補上課名');
    const type = s(7).normalize('NFKC'); if (!TYPES.includes(type)) return bad(`課別「${type}」看不懂`, `改成${TYPES.join('、')}其中一個`);
    const dept = s(5); if (!/^[0-9A-Za-z]{2,8}$/.test(dept)) return bad(`系所代碼「${dept}」看不懂`, '用學校的系所代碼，例如 11140');
    for (const i of [6, 8, 9]) if (!Number.isFinite(num(i)) || num(i) < 0) return bad(`${NAMES[i]}「${s(i)}」不是數字`, '改成數字');
    let mt; try { mt = parseTime(g(13)); } catch (e) { return bad(e.message, '寫成「週二 1-2 @F906；週四 3-4 @G302」，週一到週日、第 1 到 14 節'); }
    seen.set(id, where);
    rows.push([id, s(1), s(2), s(3), s(4), dept, num(6) || 1, type, num(8), num(9), s(10) || '全18週', s(11) ? num(11).toFixed(2) : '', s(12).replace(/[,，]/g, '、'), mt, s(14), s(15)]);
  });
  return { rows, has: new Set(at.keys()), errs, keep };
}

// ---------- 比對 ----------
const norm = v => (typeof v === 'string' ? v.trim().replace(/\r\n?/g, '\n').replace(/[,，]/g, '、') : Array.isArray(v) ? timeText(v).replace(/\s/g, '') : JSON.stringify(v)); // 前後空白、換行與逗號寫法不同不算改動
const same = (a, b) => norm(a) === norm(b), blank = v => v === '' || v == null;
export const show = (i, v) => (i === 13 ? timeText(v) || '未排時間' : String(v ?? '')) || '（空白）';
// base 是學期初的檔案，cur 是目前這個版本的資料。partial：檔案只有部分課程，沒列到的不下架
export function compare({ rows, has, keep }, base, cur, partial) {
  const B = new Map(base.map(r => [r[0], r])), C = new Map(cur.map(r => [r[0], r])), ids = new Set(rows.map(r => r[0])), add = [], chg = [];
  // 檔案沒有的欄位沿用原本的內容
  const full = rows.map(r => { const o = C.get(r[0]) || B.get(r[0]); return r.map((v, i) => (has.has(i) || !o ? v : o[i])); });
  for (const r of full) { const o = C.get(r[0]); if (!o) add.push(r); else for (let i = 1; i < 16; i++) if (!same(o[i], r[i]) && !(blank(o[i]) && blank(r[i]))) chg.push([r, i, o[i], r[i]]); }
  const rest = cur.filter(r => !ids.has(r[0])), gone = partial ? [] : rest.filter(r => !keep.has(r[0])), next = [...full, ...rest.filter(r => partial || keep.has(r[0]))];
  // 存成和學期初檔案的差異
  const data = { add: [], del: [], set: {} }, N = new Set(next.map(r => r[0]));
  for (const r of next) { const o = B.get(r[0]); if (!o) { data.add.push(r); continue; } const d = {}; for (let i = 2; i < 16; i++) if (!same(o[i], r[i])) d[FIELD[i]] = r[i]; if (Object.keys(d).length) data.set[r[0]] = d; }
  data.del = base.filter(r => !N.has(r[0])).map(r => r[0]);
  return { add, chg, gone, data, total: next.length };
}
