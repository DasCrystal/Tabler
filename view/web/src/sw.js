// 大表哥 Service Worker：學生用的 App 離線也能打開。
// 這是範本：python3 view/web/build.py 會填入版本與預先快取的檔案清單，輸出到 dist/sw.js（開發時不會註冊）。
//
// API（/api/）不經過這裡：離線時由 Controller 的離線快取回最近一次的結果，並標上 stale。
const VERSION = 'dabiaoge-dev'; // build:version
const PRECACHE = ['./', './manifest.json']; // build:precache

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

// 換版後刪掉舊版的快取（Controller 的離線快取 dbg-api-* 不是這裡管的，保留）
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('dabiaoge-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/**
 * 存進目前版本的快取。
 * @param {Request|string} key
 * @param {Response} res
 */
const keep = (key, res) => caches.open(VERSION).then(c => c.put(key, res));

/** App 本身的網址（./、index.html）；其他頁面（管理頁）不離線 */
const isApp = u => u.pathname === new URL('./', self.registration.scope).pathname || u.pathname.endsWith('/index.html');

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  if (same && u.pathname.startsWith('/api/')) return;

  // 頁面：先連網（確保拿到新版），失敗才用快取。只有 App 本身會存起來。
  // start_url 用「./」，不要用 index.html（Workers 靜態資源會把 /index.html 轉址到 /，轉址回應不能拿來當離線頁面）
  if (r.mode === 'navigate') {
    if (!same || !isApp(u)) return;
    e.respondWith(fetch(r).then(res => {
      if (res.ok && !res.redirected) keep('./', res.clone());
      return res;
    }).catch(() => caches.match('./').then(hit => hit || Response.error())));
    return;
  }
  // assets/版本/… 的檔案內容不會變：有快取就直接用
  if (same && u.pathname.includes('/assets/')) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok) keep(r, res.clone());
      return res;
    })));
    return;
  }
  // 其他同網域檔案與字型：先用快取、背景更新
  if (same || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(r).then(hit => {
      const net = fetch(r).then(res => {
        if (res && (res.ok || res.type === 'opaque')) keep(r, res.clone());
        return res;
      }).catch(() => hit || Response.error());
      return hit || net;
    }));
  }
});
