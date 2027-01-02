// cache.js：手上的資料。進站時把用得到的一次載完，之後切換畫面、打開內容都直接用手上的。
//   只有兩種情況會再向伺服器要資料：放超過一小時，或伺服器通知哪一筆變了。自己改過的，當場改手上的或重新讀那一筆。
//   資料存在這台裝置（Cache Storage），重新整理、關掉再開都還在；Shift 加重新整理會全部重新下載。
//   離開期間的變動，回來連上通知時伺服器會補說。登出或換帳號時，上一個帳號的資料全部刪除。
import { call, ApiError } from './net.js';

const HOUR = 36e5,
  MIN = 60e3,
  MONTH = 30 * 864e5,
  KEEP = 400,
  BOOT = '/api/bootstrap',
  EDITS = '/api/course-edits';
const kept = new Map(),
  going = new Map(),
  wrote = {};
let epoch = 0;
const topic = path => path.split(/[/?]/)[2];
const enc = encodeURIComponent,
  emit = (n, detail) => dispatchEvent(new CustomEvent(n, { detail }));
const wait = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- 存在裝置上的資料 ----------
// 每個帳號一個名字，換帳號就刪掉別人的。瀏覽器不給存（例如私密瀏覽）時，照樣可以連線使用
const name = id => 'now-data ' + id,
  open = id => globalThis.caches?.open(name(id)).catch(() => null);
const wipe = async keep => {
  try {
    for (const n of await caches.keys()) if (n === 'now-media' || (n.startsWith('now-data') && n !== keep)) await caches.delete(n);
  } catch {}
};
// 按 Shift 重新整理時，瀏覽器會繞過已經裝好的 Service Worker，用這點認出來
async function hard() {
  const w = navigator.serviceWorker;
  if (!w || w.controller) return false;
  const r = await w.getRegistration().catch(() => null);
  if (!r?.active) return false;
  r.active.postMessage('fresh');
  return true;
}
let owner = localStorage.getItem('now-owner'),
  disk = hard().then(async h => {
    if (h) {
      await wipe();
      for (const k of ['now-seq', 'now-owner']) localStorage.removeItem(k);
    }
    return owner ? open(owner) : null;
  });
const pack = r =>
  new Response(r.text, { headers: { 'content-type': 'application/json; charset=utf-8', 'x-tag': r.tag || '', 'x-at': String(r.at) } });
async function save(path, r) {
  try {
    await (await disk)?.put(path, pack(r));
  } catch {}
} // 空間滿了就不存
async function stored(path) {
  try {
    const r = await (await disk)?.match(path);
    if (!r) return;
    return { text: await r.text(), tag: r.headers.get('x-tag'), at: Number(r.headers.get('x-at')), v: '0.0.0' }; // 開站之後沒有作廢過，就還能用
  } catch {}
}
async function drop(path) {
  kept.delete(path);
  try {
    await (await disk)?.delete(path);
  } catch {}
}
const paths = async () => {
  const l = new Set(kept.keys());
  try {
    for (const q of (await (await disk)?.keys()) || []) l.add(q.url.slice(location.origin.length));
  } catch {}
  return [...l];
};
// 一個月沒有更新過的，是已經用不到的
async function sweep() {
  try {
    const c = await disk;
    for (const q of (await c?.keys()) || []) if (Date.now() - Number((await c.match(q))?.headers.get('x-at')) > MONTH) await c.delete(q);
  } catch {}
}

// ---------- 離線狀態 ----------
// 畫面聽 now:net：detail 是正在用的資料裡最舊的時間，連上了是 0
let off = 0,
  skip = 0;
const net = at => {
  if (at === off) return;
  off = at;
  emit('now:net', at);
  if (!at) later(0);
};
const lost = e => !e.status || (e.status >= 500 && e.status !== 503); // 503 是維護中，不是連不上
// 帶著版本去問；連不上而手上有舊的，就用舊的。剛等過頭的 15 秒內不再重等
async function ask(path, old, quiet) {
  try {
    if (old && Date.now() < skip) throw new ApiError(0, '');
    const r = await call('GET', path, undefined, { tag: old?.tag, wait: old && 8000, quiet });
    skip = 0;
    net(0);
    return { text: r.same ? old.text : r.text, tag: r.same ? old.tag : r.tag, at: Date.now() };
  } catch (e) {
    if (!lost(e)) {
      if ([401, 403, 404].includes(e.status)) await drop(path);
      if ((e.status === 401 && owner !== 'visitor') || e.status === 503) recheck();
      throw e;
    }
    if (!old) {
      e.off = true;
      throw e;
    }
    if (Date.now() >= skip) skip = Date.now() + 15e3;
    net(Math.min(off || Infinity, old.at));
    return { ...old, late: true };
  }
}
// 一小時內的資料不用問就能顯示，所以斷線要另外認出來，照樣標明是什麼時候的
const cut = async () => {
  const k = kept.get(BOOT) || (await stored(BOOT));
  if (k && !off) net(k.at);
};
addEventListener('offline', cut);
if (!navigator.onLine) setTimeout(cut);
addEventListener('online', () => {
  skip = 0;
  if (off)
    call('GET', '/api/version').then(
      () => net(0),
      () => {},
    );
});

// ---------- 讀取 ----------
const ver = path => `${wrote.all || 0}.${wrote[topic(path)] || 0}.${wrote[path] || 0}`;
const stale = t => {
  wrote[t] = (wrote[t] || 0) + 1;
};
// 登入了卻一直接不上通知（有些網路會擋）時，收不到變動，改成一分鐘
const limit = () => (who && !up && Date.now() - downAt > MIN ? MIN : HOUR);
const fresh = (k, path) => !!k && k.v === ver(path) && Date.now() - k.at < limit();

async function text(path, quiet) {
  let k = kept.get(path);
  if (fresh(k, path)) return k.text;
  const key = ver(path) + path;
  if (!going.has(key)) {
    // 同一份資料已經在讀，就等同一個請求
    const e = epoch,
      v = ver(path),
      p = (async () => {
        k ||= await stored(path);
        const have = fresh(k, path),
          r = have ? k : await ask(path, k, quiet);
        if (e === epoch && !r.late) {
          hold(path, { ...r, v });
          if (!have) await save(path, r);
        }
        return r.text;
      })().finally(() => {
        if (going.get(key) === p) going.delete(key);
      });
    going.set(key, p);
  }
  return going.get(key);
}
function hold(path, r) {
  // 課程目錄很大，解開後由 catalog.js 留著，這裡不重複放
  kept.delete(path);
  if (path !== EDITS) kept.set(path, r);
  if (kept.size > KEEP) kept.delete(kept.keys().next().value);
}
export const get = async path => JSON.parse(await text(path)); // 每次都給新的一份，畫面改了內容也不會動到留著的
// 進站時一次載完：同時四個，已經有的不重載。slow 是比較不急的，不顯示進度條
export async function fill(list) {
  const e = epoch,
    l = [...list];
  let ok = true;
  await Promise.all(
    Array(4)
      .fill(0)
      .map(async () => {
        while (l.length && e === epoch)
          try {
            await text(l.shift(), true);
          } catch (x) {
            if (lost(x)) {
              ok = false;
              l.length = 0;
            }
          }
      }),
  );
  return ok && e === epoch;
}
// 只改手上這一份的一部分，不用整份重讀
export async function patch(path, fn) {
  await Promise.all([...going].filter(([k]) => k.endsWith(path)).map(([, p]) => p.catch(() => {})));
  const e = epoch,
    k = kept.get(path) || (await stored(path));
  if (!k || e !== epoch) return false;
  const now = kept.get(path) || k,
    d = JSON.parse(now.text),
    r = { ...now, text: JSON.stringify(fn(d) || d), tag: '' };
  hold(path, r);
  await save(path, r);
  return true;
}
export const expire = (...l) => l.forEach(stale);

// ---------- 整批的公告與訊息 ----------
const asked = new Map(); // 剛讀過的對話：自己送出的訊息，不用因為通知再讀一次
export const POSTS = '/api/posts?all=1',
  TALKS = '/api/threads?all=1';
export const putPost = p =>
  patch(POSTS, d => {
    d.posts = [...d.posts.filter(x => x.id !== p.id), p].sort((a, b) => b.at.localeCompare(a.at));
  });
export const cutPost = id =>
  patch(POSTS, d => {
    d.posts = d.posts.filter(x => x.id !== id);
  });
export async function syncPost(id) {
  try {
    await putPost((await call('GET', `/api/posts/${enc(id)}?peek=1`, undefined, { quiet: true })).data);
  } catch (e) {
    if (e.status !== 404) throw e;
    await cutPost(id);
  }
}
export async function syncTalks(ids) {
  ids.forEach(id => asked.set(id, Date.now()));
  const n = (await call('GET', `${TALKS}&ids=${ids.map(enc).join()}`, undefined, { quiet: true })).data;
  ids.forEach(id => stale(`/api/threads/${enc(id)}/messages`));
  await patch(TALKS, d => {
    d.threads = [...d.threads.filter(t => !ids.includes(t.id)), ...n.threads].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
    ids.forEach(id => delete d.msgs[id]);
    Object.assign(d.msgs, n.msgs);
  });
}

const formPaths = id => ['/api/forms', `/api/forms/${enc(id)}`, `/api/forms/${enc(id)}/responses`];

// ---------- 修改 ----------
// 改了左邊的資料，右邊的要重新讀；沒列到的，全部重新讀
const TOUCH = {
  posts: [],
  comments: [],
  follows: [],
  me: [],
  threads: [],
  events: ['events'],
  materials: ['materials'],
  timetables: ['timetables', 'shared'],
  shared: ['timetables', 'shared'],
  favs: ['timetables'],
  forms: ['events', 'bootstrap'],
  requests: ['requests'],
  admin: ['admin', 'bootstrap'],
  courses: ['courses', 'course-edits'],
  classes: ['materials'],
  school: ['bootstrap'],
  unit: ['bootstrap'],
  maintenance: ['bootstrap'],
};
const touch = path => {
  const l = [...(TOUCH[topic(path)] || ['all'])];
  if (topic(path) === 'forms') l.push('forms:' + (path.split('/')[3] || ''));
  l.forEach(t => (t.startsWith('forms:') ? formPaths(t.slice(6)) : [t]).forEach(stale));
  return l;
};
export async function write(method, path, body, quiet) {
  touch(path); // 送出前後都作廢一次：送出途中讀到的可能還是舊的
  try {
    return (await call(method, path, body, { tab: TAB, quiet })).data;
  } catch (e) {
    if ((e.status === 401 && owner !== 'visitor') || e.status === 503) recheck();
    throw e;
  } finally {
    touch(path).forEach(t => todo.add(t));
    if (who && !up) todo.add('threads');
    later(400);
  } // 趁現在把變的讀回來，之後用到時就在手上
}

// ---------- 現在是誰 ----------
// 登入、登出、切換代表單位都會回傳現在是誰；和上次不同，留著的就全部刪掉
function own(b, r) {
  const id = b.me ? `${b.me.id}/${b.me.real?.id || ''}` : 'visitor';
  if (id !== owner) {
    epoch++;
    kept.clear();
    going.clear();
    todo.clear();
    owner = id;
    disk = open(id);
    wipe(name(id));
    localStorage.setItem('now-owner', id);
    localStorage.removeItem('now-seq');
  } else if (!localStorage.getItem('now-owner')) localStorage.setItem('now-owner', id);
  if (b.maintenance?.on) drop(BOOT);
  else {
    const k = { text: JSON.stringify(b), tag: '', at: Date.now(), v: ver(BOOT), ...r };
    hold(BOOT, k);
    save(BOOT, k);
  }
  listen(b.live && b.me ? id : '');
  return b;
}
export const swap = async (path, body) => own((await call('POST', path, body)).data);
// 開站：一小時內存過的直接用；連不上時用上次存的。force 是一定要重新問
export async function bootstrap(force) {
  await disk;
  const k = kept.get(BOOT) || (await stored(BOOT));
  if (!force && fresh(k, BOOT)) {
    const b = JSON.parse(k.text);
    listen(b.live && b.me ? owner : '');
    return b;
  }
  const r = await ask(BOOT, k),
    b = JSON.parse(r.text);
  if (r.late) return b;
  sweep();
  return own(b);
}
// 登入過期、被切成維護模式，或接不上通知：重新確認現在是誰
let checking = null;
const recheck = () =>
  (checking ||= call('GET', BOOT, undefined, { quiet: true })
    .then(
      r => {
        const was = owner,
          b = own(r.data);
        emit('now:boot', { b, hard: was !== owner });
      },
      e => {
        if (lost(e)) return cut();
      },
    )
    .finally(() => {
      checking = null;
    }));

// ---------- 伺服器的更新通知 ----------
// 保持一條 WebSocket。伺服器只說「哪一筆變了」，內容還是照平常的方式讀，權限檢查只有一套。
// 收到的編號存在 now-seq，處理完才往前記；下次連上時帶著它，補收中間漏掉的
const TAB = Math.random().toString(36).slice(2),
  todo = new Set(),
  far = new Set(); // far：別人改的，處理完要告訴畫面
let ws = null,
  who = '',
  up = false,
  tries = 0,
  timer = 0,
  pong = 0,
  downAt = Date.now(),
  seq = 0,
  due = 0,
  busy = false,
  ready,
  isReady;
const gate = () => {
  ready = new Promise(ok => {
    isReady = ok;
  });
};
gate();
export const synced = () => (who ? Promise.race([ready, wait(2000)]) : Promise.resolve());

function listen(id) {
  if (id === who && (ws || !id)) return;
  who = id;
  tries = 0;
  up = false;
  seq = 0;
  downAt = Date.now();
  clearTimeout(timer);
  const w = ws;
  ws = null;
  w?.close();
  if (id) {
    gate();
    dial();
  }
}
function dial() {
  clearTimeout(timer);
  const w = (ws = new WebSocket(
    `${location.origin.replace('http', 'ws')}/api/live?${new URLSearchParams({ tab: TAB, since: localStorage.getItem('now-seq') || '' })}`,
  ));
  let was = false;
  w.onmessage = e => {
    pong = Date.now();
    if (w !== ws || e.data === 'pong') return;
    const m = JSON.parse(e.data);
    seq = Math.max(m.hi ? 0 : seq, m.n);
    if (m.hi) {
      was = up = true;
      tries = 0;
      isReady();
      net(0);
    }
    for (const t of m.t) {
      // 自己改的不用再讀，除了順便傳出去的訊息
      if (m.me && !(t.startsWith('threads:') && Date.now() - (asked.get(t.slice(8)) || 0) > 2000)) continue;
      todo.add(t);
      far.add(t);
      if (!t.includes(':')) stale(t);
    }
    // 有新訊息馬上讀；大家都會收到的錯開一點，不要同時擠上去
    later(m.me || m.hi || m.t.some(t => t.startsWith('threads')) ? 30 : 200 + Math.random() * 1500);
  };
  // 斷了就慢慢重連：2、4、8 秒……最久五分鐘一次。回到這個分頁或恢復網路時馬上再試
  w.onclose = () => {
    if (w !== ws) return;
    ws = null;
    if (up) downAt = Date.now();
    up = false;
    if (!was && !tries && !off) recheck();
    timer = setTimeout(dial, Math.min(300e3, 2 ** ++tries * 1000) * (1 + Math.random() / 2));
  };
}
setInterval(() => {
  if (!up) return;
  if (Date.now() - pong > 120e3) {
    up = false;
    downAt = Date.now();
    ws.close();
  } else ws.send('ping');
}, 45e3); // 沒有回應就當作斷線
const again = () => {
  if (document.hidden) return;
  if (who && !ws) {
    tries = 0;
    dial();
  }
  later(0);
};
addEventListener('online', again);
document.addEventListener('visibilitychange', again);

function later(ms) {
  const t = Date.now() + ms;
  if (due && due <= t) return;
  clearTimeout(later.t);
  due = t;
  later.t = setTimeout(() => {
    due = 0;
    flush();
  }, ms);
}
// 把變了的讀回來，再告訴畫面。分頁在背景時先記著，回來再讀
async function flush() {
  if (busy) return later(300);
  if (document.hidden || off || (!todo.size && !seq)) return;
  busy = true;
  const l = [...todo],
    n = seq,
    e = epoch,
    F = [...far];
  todo.clear();
  far.clear();
  try {
    const of = k => l.filter(t => t.startsWith(k + ':')).map(t => t.slice(k.length + 1)),
      every = l.includes('all'),
      list = new Set(),
      have = l.length ? await paths() : [];
    if (!every) {
      if (have.includes(POSTS)) for (const id of of('posts')) await syncPost(id);
      const T = of('threads');
      if (T.length && have.includes(TALKS)) for (let i = 0; i < T.length; i += 60) await syncTalks(T.slice(i, i + 60));
    }
    for (const id of of('forms')) formPaths(id).forEach(p => list.add(p));
    for (const p of have) if (/^\/api\/materials(\?cls=|\/counts)/.test(p) && of('materials').some(c => p.includes(c))) list.add(p);
    list.forEach(stale);
    if (l.includes('threads')) stale('threads');
    const again = have.filter(p => (every || list.has(p) || l.includes(topic(p))) && p !== BOOT);
    if (!(await fill(again)) || off) throw new ApiError(0, '');
    if ((every || l.includes('bootstrap')) && e === epoch) await recheck();
    if (e !== epoch) return;
    if (n) localStorage.setItem('now-seq', Math.max(n, Number(localStorage.getItem('now-seq')) || 0));
    if (F.length) emit('now:notice', new Set([...F, ...F.map(t => t.split(':')[0])])); // 例如 posts 和 posts:p1
  } catch {
    if (e === epoch) {
      l.forEach(t => todo.add(t));
      F.forEach(t => far.add(t));
      if (!off) later(15e3);
    }
  } finally {
    busy = false;
    if (todo.size && !due && !off) later(300);
  }
}
