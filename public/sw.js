// Service Worker：讓網站沒有網路也打得開。只管網站的檔案和圖片；/api/ 的資料由 js/cache.js 存取，不經過這裡。
//   檔案：有網路就用最新的並更新存的那份，沒有網路或等超過五秒才用存的。同一次開站全部用同一個來源，新舊版本不會混在一起。
//   圖片：網址對應的內容不會變，看過的直接用存的。訊息裡的圖片（網址帶 ?p）不存。
// public/ 裡增減檔案時，FILES 也要跟著改；CI 會比對。
const FILES = [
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
  '/js/rich.js',
  '/js/root.js',
  '/js/school.js',
  '/js/units.js',
  '/js/util.js',
  '/js/vendor/alpine.min.js',
  '/js/wait.js',
];
const SHELL = 'now-shell', MEDIA = 'now-media', IMAGES = 120, HOME = '/';
const local = new Set(); // 這次開站改用存下來的檔案的分頁

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SHELL); await c.addAll([HOME, ...FILES].map(u => new Request(u, { cache: 'no-cache' }))); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(SHELL), want = new Set([HOME, ...FILES]);
  for (const q of await c.keys()) if (!want.has(new URL(q.url).pathname)) await c.delete(q); // 已經拿掉的檔案
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/media/')) { if (q.destination === 'image' && !u.search) e.respondWith(image(e)); return; }
  if (q.mode === 'navigate') e.respondWith(page(e)); else if (FILES.includes(u.pathname)) e.respondWith(file(e, u.pathname));
});

const keep = (e, name, key, r) => { const copy = r.clone(); e.waitUntil(caches.open(name).then(c => c.put(key, copy)).catch(() => { })); };
const saved = key => caches.open(SHELL).then(c => c.match(key));

async function page(e) {
  const old = await saved(HOME);
  try {
    const r = await fetch(e.request, old && { signal: AbortSignal.timeout(5000) });
    if (r.status >= 500 && old) throw r;
    if (r.ok && r.headers.get('content-type')?.includes('text/html')) keep(e, SHELL, HOME, r);
    return r;
  } catch (x) { if (!old) throw x; local.add(e.resultingClientId); return old; }
}
async function file(e, key) {
  const old = await saved(key); if (old && local.has(e.clientId)) return old;
  try { const r = await fetch(e.request); if (r.ok) keep(e, SHELL, key, r); else if (old) return old; return r; } catch (x) { if (old) return old; throw x; }
}
async function image(e) {
  const c = await caches.open(MEDIA), old = await c.match(e.request.url); if (old) return old;
  const r = await fetch(e.request);
  if (r.status === 200) { keep(e, MEDIA, e.request.url, r); e.waitUntil(c.keys().then(l => Promise.all(l.slice(0, Math.max(0, l.length - IMAGES)).map(q => c.delete(q))))); }
  return r;
}
