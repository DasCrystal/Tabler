// cache.js：按需更新與離線存取。讀過的資料留在記憶體，大多數也存進這台裝置（Cache Storage）。
//   需要資料時：還新鮮就直接用；不新鮮就帶著版本去問，沒變只回 304；連不上就先用存下來的，並標明是什麼時候的。
//   新鮮多久：和伺服器保持連線、等它通知更新時是十分鐘，沒有連線時是一分鐘。伺服器通知、或自己改過資料，就立刻作廢。
//   存下來的資料七天後刪除；登出或換帳號，全部刪除。
import { call, ApiError } from './net.js';

const MIN = 60e3, WEEK = 7 * 864e5, KEEP = 80, BIG = 200000, kept = new Map(), going = new Map(), wrote = {};
let epoch = 0;
const topic = path => path.split(/[/?]/)[2];
// 每次都要最新的：訊息、審核、課程版本、單篇公告、單份表單與回覆
const LIVE = /^\/api\/(threads|admin|courses|official|(posts|forms)\/)/;
// 不存進裝置的：私人訊息、申請、表單的回覆、管理資料
const SECRET = /^\/api\/(threads|requests|admin|courses|official|forms\/[^/]+\/)/;
// 改了左邊的資料，右邊的列表要重新問；沒列到的，全部重新問
const TOUCH = { posts: ['posts'], comments: ['posts'], events: ['events'], materials: ['materials'], threads: [], timetables: ['timetables', 'shared'], shared: ['timetables', 'shared'], favs: ['timetables'], follows: ['posts'], me: [], forms: ['forms', 'posts'] };
const stale = t => { wrote[t] = (wrote[t] || 0) + 1; };
const touch = path => (TOUCH[topic(path)] || ['all']).forEach(stale);

// ---------- 存在裝置上的資料 ----------
// 每個帳號一個名字，換帳號就刪掉別人的。瀏覽器不給存（例如私密瀏覽）時，照樣可以連線使用
const name = id => 'now-data ' + id, open = id => globalThis.caches?.open(name(id)).catch(() => null);
let owner = localStorage.getItem('now-owner'), disk = owner ? open(owner) : null;
const pack = r => new Response(r.text, { headers: { 'content-type': 'application/json; charset=utf-8', 'x-tag': r.tag || '', 'x-at': String(r.at) } });
async function save(path, r) { if (!SECRET.test(path)) try { await (await disk)?.put(path, pack(r)); } catch { } } // 空間滿了就不存
async function stored(path) {
  try {
    const r = await (await disk)?.match(path), at = Number(r?.headers.get('x-at')); if (!r || Date.now() - at > WEEK) return;
    return { text: await r.text(), tag: r.headers.get('x-tag'), at };
  } catch { }
}
async function drop(path) { kept.delete(path); try { await (await disk)?.delete(path); } catch { } }
async function sweep() {
  try { const c = await disk; for (const q of await c?.keys() || []) if (Date.now() - Number((await c.match(q))?.headers.get('x-at')) > WEEK) await c.delete(q); } catch { }
}
// 在存下來的列表裡找一筆
export async function find(prefix, pick) {
  try { const c = await disk; for (const q of await c?.keys() || []) if (q.url.startsWith(location.origin + prefix)) { const x = pick(await (await c.match(q)).json()); if (x) return x; } } catch { }
}

// ---------- 離線狀態 ----------
// 畫面聽 now:net：detail 是正在用的資料裡最舊的時間，連上了是 0
let off = 0, skip = 0;
const net = at => { if (at === off) return; off = at; dispatchEvent(new CustomEvent('now:net', { detail: at })); };
const lost = e => !e.status || (e.status >= 500 && e.status !== 503); // 503 是維護中，不是連不上
// 帶著版本去問；連不上而手上有舊的，就用舊的。剛等過頭的 15 秒內不再重等
async function ask(path, old) {
  try {
    if (old && Date.now() < skip) throw new ApiError(0, '');
    const r = await call('GET', path, undefined, { tag: old?.tag, wait: old && 8000 }); skip = 0; net(0);
    return { text: r.same ? old.text : r.text, tag: r.same ? old.tag : r.tag, at: Date.now() };
  } catch (e) {
    if (!lost(e)) { if ([401, 403, 404].includes(e.status)) drop(path); throw e; }
    if (!old) { e.off = true; throw e; }
    if (Date.now() >= skip) skip = Date.now() + 15e3;
    net(Math.min(off || Infinity, old.at)); return { ...old, late: true };
  }
}
addEventListener('online', () => { skip = 0; if (off) call('GET', '/api/bootstrap').then(() => net(0), () => { }); });

// ---------- 讀取與修改 ----------
export async function get(path) {
  const v = `${wrote.all || 0}.${wrote[topic(path)] || 0}`, k = kept.get(path), key = v + path;
  if (k?.v === v && !LIVE.test(path) && Date.now() - k.at < (up && k.conn === conn ? 10 * MIN : MIN)) return JSON.parse(k.text);
  if (!going.has(key)) { // 同一份資料已經在讀，就等同一個請求
    const e = epoch, c = conn, p = (async () => {
      const r = await ask(path, k || await stored(path));
      if (e === epoch && !r.late) {
        kept.delete(path); if (r.text.length < BIG) kept.set(path, { ...r, v, conn: c });
        if (kept.size > KEEP) kept.delete(kept.keys().next().value);
        save(path, r);
      }
      return r.text;
    })().finally(() => { if (going.get(key) === p) going.delete(key); });
    going.set(key, p);
  }
  return JSON.parse(await going.get(key)); // 每次都給新的一份，畫面改了內容也不會動到留著的
}
// 送出前後都作廢一次：送出途中讀到的可能還是舊的
export async function write(method, path, body) {
  touch(path);
  try { return (await call(method, path, body)).data; } finally { touch(path); }
}

// ---------- 現在是誰 ----------
// 開站、登入、登出、切換代表單位都會回傳現在是誰；和上次不同，留著的就全部刪掉
function own(b) {
  const id = b.me ? `${b.me.id}/${b.me.real?.id || ''}` : 'visitor';
  if (id !== owner) {
    epoch++; kept.clear(); going.clear(); owner = id; localStorage.setItem('now-owner', id); disk = open(id);
    globalThis.caches?.keys().then(l => l.forEach(n => (n === 'now-media' || (n.startsWith('now-data') && n !== name(owner))) && caches.delete(n))).catch(() => { });
  }
  if (!b.maintenance?.on) save('/api/bootstrap', { text: JSON.stringify(b), at: Date.now() });
  listen(b.live && b.me ? id : '');
  return b;
}
export const swap = async (path, body) => own((await call('POST', path, body)).data);
// 開站資料每次都讀；連不上就用上次存的，畫面照上次的帳號顯示
export async function bootstrap() {
  const r = await ask('/api/bootstrap', await stored('/api/bootstrap')), b = JSON.parse(r.text);
  if (r.late) return b; sweep(); return own(b);
}

// ---------- 伺服器的更新通知 ----------
// 保持一條 WebSocket。伺服器只說「哪一類資料變了」，內容還是照平常的方式讀，權限檢查只有一套
let ws = null, who = '', up = false, conn = 0, tries = 0, timer = 0, pong = 0;
function listen(id) { if (id === who && ws) return; who = id; tries = 0; up = false; clearTimeout(timer); const w = ws; ws = null; w?.close(); if (id) dial(); }
function dial() {
  clearTimeout(timer); const w = ws = new WebSocket(`${location.origin.replace('http', 'ws')}/api/live`);
  w.onopen = () => { if (w !== ws) return; up = true; conn++; tries = 0; pong = Date.now(); };
  w.onmessage = e => { pong = Date.now(); if (w !== ws || e.data === 'pong') return; for (const t of JSON.parse(e.data)) { stale(t); dispatchEvent(new CustomEvent('now:notice', { detail: t })); } };
  // 斷了就慢慢重連：2、4、8 秒……最久五分鐘一次。回到這個分頁或恢復網路時馬上再試
  w.onclose = () => { if (w !== ws) return; ws = null; up = false; timer = setTimeout(dial, Math.min(300e3, 2 ** ++tries * 1000) * (1 + Math.random() / 2)); };
}
setInterval(() => { if (!up) return; if (Date.now() - pong > 120e3) { up = false; ws.close(); } else ws.send('ping'); }, 45e3); // 沒有回應就當作斷線
const again = () => { if (who && !ws && !document.hidden) { tries = 0; dial(); } };
addEventListener('online', again); document.addEventListener('visibilitychange', again);
