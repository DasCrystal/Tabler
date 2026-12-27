// 學校公告的行事曆檔案（ods）。只抓檔案，不讀網頁，學校改版面也不受影響。
// 瀏覽器不能直接讀別的網站，所以由後端代抓；檔案內容在瀏覽器判讀，管理者看過預覽才存。
import { fail, now, parse, need, one, all, run, scope, threadWith, newId } from './lib.js';
import { readSchool } from './school.js';

// 註冊組平常的檔名。修正後有時會換檔名（例如 114-calendar1140813.ods），管理者可以改貼新的檔案網址
const usual = year => `https://reg-acad.ntunhs.edu.tw/var/file/39/1039/img/1325/${year}-calendar.ods`;
const fromSchool = u => u.protocol === 'https:' && !u.port && u.hostname.endsWith('.ntunhs.edu.tw');
const hex = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
const bad = (message, status) => Object.assign(new Error(message), { status });

export async function officialCalendar(link) {
  let r;
  try { r = await fetch(link, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; school-calendar-reader)' }, signal: AbortSignal.timeout(15000) }); } catch { throw bad('連不上學校網站'); }
  if (r.url && !fromSchool(new URL(r.url))) throw bad('檔案轉到學校以外的網站');
  if (r.status === 404 || r.status === 410) throw bad('學校網站上沒有這個檔案，可能換了檔名', 404);
  if (!r.ok) throw bad(`學校網站沒有正常回應（${r.status}）`);
  if (Number(r.headers.get('content-length')) > 1e6) throw bad('檔案太大，不像行事曆');
  const buf = await r.arrayBuffer(), u = new Uint8Array(buf);
  if (buf.byteLength > 1e6) throw bad('檔案太大，不像行事曆');
  if (u[0] !== 0x50 || u[1] !== 0x4b) throw bad('學校網站回傳的不是 ods 檔，可能換了檔名', 404); // ods 是 zip，開頭是 PK
  return { file: decodeURIComponent(new URL(link).pathname.split('/').pop()).slice(0, 120), url: link, hash: await hex(buf), buf };
}
// 只收學校網域的 ods 網址，不然這支 API 會變成能抓任何網址的跳板
export function calendarUrl(v) {
  let u; try { u = new URL(String(v)); } catch { fail(400, '檔案網址的格式不對'); }
  if (!fromSchool(u) || u.href.length > 500 || !/\.ods$/i.test(u.pathname)) fail(400, '檔案網址要是學校網站（ntunhs.edu.tw）上的 ods 檔');
  return u.href;
}

// GET /api/official?term=115-2&url=：抓回來給管理者預覽，不會存檔
export async function getOfficial({ me, url }) {
  need(me, 'course');
  const m = (url.searchParams.get('term') || '').match(/^(\d{3})-[12]$/); if (!m) fail(400, '學期要寫成 115-2');
  const link = url.searchParams.get('url') ? calendarUrl(url.searchParams.get('url')) : usual(m[1]);
  let c; try { c = await officialCalendar(link); } catch (e) { fail(502, e.message); }
  let s = ''; for (const b of new Uint8Array(c.buf)) s += String.fromCharCode(b);
  return { file: c.file, url: c.url, hash: c.hash, data: btoa(s) };
}

// ---------- 每天檢查 ----------
const read = async db => parse((await one(db, "SELECT data FROM settings WHERE k = 'official'"))?.data, {});
// 給管理者看的檢查結果：changed 是通知過有更新，之後還沒重新匯入
export async function officialStatus(db) {
  const [o, s] = await Promise.all([read(db), readSchool(db)]);
  return o.at ? { at: o.at, error: o.error || '', file: o.file || '', changed: !!o.told && !(s.calSource?.at > o.toldAt) } : null;
}
export async function checkOfficial(db) {
  const s = await readSchool(db), year = String(s.term || '').match(/^\s*(\d{3})/)?.[1]; if (!year) return;
  const link = s.calSource?.url || usual(year), o = await read(db), same = o.url === link, next = { ...(same ? o : {}), url: link, at: now(), error: '' };
  const where = '請到「管理 → 學期與課程 → 學期設定」';
  try {
    const c = await officialCalendar(link), known = s.calSource?.hash || (same ? o.hash : '');
    Object.assign(next, { hash: c.hash, file: c.file, lost: false });
    // 同一份更新只通知一次
    if (known && known !== c.hash && next.told !== c.hash) {
      await tellManagers(db, `學校網站上的行事曆檔案（${c.file}）和目前匯入的不同，學校可能修正過。目前的設定沒有改動，${where}按「抓取並預覽」，確認後再匯入。`);
      next.told = c.hash; next.toldAt = now();
    }
  } catch (e) {
    next.error = e.message;
    // 本來抓得到的檔案不見了，多半是修正後換了檔名
    if (e.status === 404 && !next.lost && (s.calSource?.url || next.hash)) { await tellManagers(db, `學校網站上的行事曆檔案不見了，可能是修正後換了檔名（${link}）。目前的設定沒有改動，${where}貼上新的檔案網址再抓一次。`); next.lost = true; }
  }
  await run(db, "INSERT INTO settings(k,data,at,by) VALUES('official',?1,?2,'root') ON CONFLICT(k) DO UPDATE SET data = ?1, at = ?2", JSON.stringify(next), next.at);
}
// root 和其他能管理全校課程資料的帳號。系統說明沒有寄件人，對話的兩邊都會看到未讀
async function tellManagers(db, text) {
  const rows = await all(db, "SELECT a.id, a.perms, r.perms rp FROM accounts a JOIN roles r ON r.k = a.role WHERE a.active = 1 AND a.id != 'root'");
  const ids = rows.filter(a => scope({ perms: parse(a.perms, {}), rolePerms: parse(a.rp, {}) }, 'course') === 'all').map(a => a.id).slice(0, 20);
  for (const id of ids) {
    const t = await threadWith(db, 'root', id), at = now();
    await db.batch([
      db.prepare("INSERT INTO messages(id,thread_id,sender,body,at,kind) VALUES(?,?,'',?,?,'sys')").bind(newId('g'), t.id, text, at),
      db.prepare('UPDATE threads SET last_at = ? WHERE id = ?').bind(at, t.id),
    ]);
  }
}
