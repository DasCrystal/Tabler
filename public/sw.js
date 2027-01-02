// Service Worker：讓網站沒有網路、或網路不穩時也打得開。只管網站的檔案和圖片；/api/ 的資料由 js/cache.js 存取，不經過這裡。
//   檔案：整套一起存、一起換。開站時先問伺服器現在是哪一版：一樣就直接用存的；不一樣就下載整套，
//         每一個檔案都到齊、種類都對才換上，否則繼續用上一套完整的。不會有缺樣式、或新舊混在一起的畫面。
//   圖片：網址對應的內容不會變，載過的直接用存的。登出時由 cache.js 刪掉。
// public/ 裡增減檔案時，FILES 也要跟著改；CI 會比對。
const FILES = [
  '/css/fonts.css',
  '/css/now.css',
  '/css/style.css',
  '/data/codes.json',
  '/data/org.json',
  '/img/apple-touch-icon.png',
  '/img/favicon-32.png',
  '/img/favicon.svg',
  '/img/icon-sea.svg',
  '/js/agenda.js',
  '/js/api.js',
  '/js/app.js',
  '/js/apply.js',
  '/js/cache.js',
  '/js/calfile.js',
  '/js/catalog.js',
  '/js/codes.js',
  '/js/components.js',
  '/js/course.js',
  '/js/courseadmin.js',
  '/js/dlg.js',
  '/js/forms.js',
  '/js/home.js',
  '/js/import.js',
  '/js/mats.js',
  '/js/msgs.js',
  '/js/net.js',
  '/js/office.js',
  '/js/official.js',
  '/js/pdf.js',
  '/js/preload.js',
  '/js/rich.js',
  '/js/root.js',
  '/js/school.js',
  '/js/units.js',
  '/js/util.js',
  '/js/vendor/alpine-csp.min.js',
  '/js/wait.js',
];
const META = 'now-shell-meta',
  SET = 'now-shell-set-',
  MEDIA = 'now-media',
  IMAGES = 300,
  HOME = '/';
const TYPE = { css: 'text/css', js: 'javascript', json: 'json', svg: 'image/svg', png: 'image/png' };
const pinned = new Map(); // 開著的分頁用的是哪一套，載入到一半換版也不會混用
let busy = null;

// 現在用的是哪一套：{ set 名稱, v 版本, at 換上的時間, sure 換上之後確認過 }
const now = async () => (await (await caches.open(META)).match('/meta'))?.json();
const mark = async m => (await caches.open(META)).put('/meta', new Response(JSON.stringify(m)));
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

async function one(u, stop) {
  for (let i = 0; ; i++)
    try {
      const r = await fetch(u, { cache: 'no-cache', signal: stop }),
        type = r.headers.get('content-type') || '';
      // 找不到的檔案，伺服器會回首頁的 HTML，所以種類也要對
      if (!r.ok || !type.includes(u === HOME ? 'text/html' : TYPE[u.split('.').pop()])) throw new Error(`${u} ${r.status} ${type}`);
      return [u, new Response(await r.blob(), { headers: { 'content-type': type } })];
    } catch (x) {
      if (i === 2 || stop.aborted) throw x;
      await new Promise(ok => setTimeout(ok, 500 * 2 ** i));
    }
}
// 下載整套，到齊才換上。同時只跑一次；兩分鐘還沒好就放棄，下次開站再試
const update = v =>
  (busy ||= (async () => {
    const set = SET + Date.now(),
      old = await now();
    try {
      const all = await Promise.all(
        [HOME, ...FILES].map(
          (u => {
            const s = AbortSignal.timeout(120e3);
            return f => one(f, s);
          })(),
        ),
      );
      const c = await caches.open(set);
      await Promise.all(all.map(([u, r]) => c.put(u, r)));
      await mark({ set, v, at: Date.now(), sure: !!old && old.v === v });
    } catch (x) {
      await caches.delete(set);
      throw x;
    }
    // 上一套先留著，給還開著的分頁用；更早的刪掉
    for (const n of await caches.keys()) if (n.startsWith(SET) && n !== set && n !== old?.set) await caches.delete(n);
  })().finally(() => {
    busy = null;
  }));
const version = async () => {
  const r = await fetch('/api/version', { cache: 'no-store' });
  if (!r.ok) throw r;
  return (await r.json()).v;
};

self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      await update(await version().catch(() => ''));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      await caches.delete('now-shell'); // 第一版的存法，可能存到壞的檔案
      await self.clients.claim();
    })(),
  ),
);

// 按 Shift 重新整理：這一次瀏覽器直接向伺服器拿，順便把存的整套也換新
self.addEventListener('message', e => {
  if (e.data === 'fresh')
    e.waitUntil(
      version()
        .then(update)
        .catch(() => {}),
    );
});

self.addEventListener('fetch', e => {
  const q = e.request,
    u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/media/')) {
    if (q.destination === 'image') e.respondWith(image(e));
    return;
  }
  if (q.mode === 'navigate') e.respondWith(page(e));
  else if (FILES.includes(u.pathname)) e.respondWith(file(e, u.pathname));
});

async function page(e) {
  let m = await now();
  try {
    const v = await within(3000, version());
    // 剛換版的一分鐘內，各地的伺服器可能還沒全部換好，所以之後再核對一次
    if (m?.v !== v) {
      const up = update(v);
      e.waitUntil(up.catch(() => {}));
      await within(m ? 6000 : 60e3, up);
      m = await now();
    } else if (!m.sure && Date.now() - m.at > 60e3) e.waitUntil(update(v).catch(() => {}));
  } catch {} // 沒有網路、太慢或沒有到齊：用手上那一套
  const r = m && (await (await caches.open(m.set)).match(HOME));
  if (!r) return fetch(e.request);
  pinned.set(e.resultingClientId, m.set);
  if (pinned.size > 50) pinned.delete(pinned.keys().next().value);
  return r;
}
async function file(e, key) {
  const set = pinned.get(e.clientId) || (await now())?.set;
  return (set && (await (await caches.open(set)).match(key))) || fetch(e.request);
}
async function image(e) {
  const c = await caches.open(MEDIA),
    old = await c.match(e.request.url);
  if (old) return old;
  const r = await fetch(e.request);
  if (r.status === 200) {
    const copy = r.clone();
    e.waitUntil(
      c
        .put(e.request.url, copy)
        .then(() => c.keys())
        .then(l => Promise.all(l.slice(0, Math.max(0, l.length - IMAGES)).map(q => c.delete(q))))
        .catch(() => {}),
    );
  }
  return r;
}
