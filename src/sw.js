// 大表哥 Service Worker：離線可用。
// 這是範本：python3 build.py 會填入版本與預先快取的檔案清單，輸出到 dist/sw.js（開發時不會註冊）。
const VERSION = 'dabiaoge-dev'; // build:version
const PRECACHE = ['./', './manifest.json']; // build:precache

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

// 換版後刪掉舊版的快取
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/**
 * 存進目前版本的快取。
 * @param {Request|string} key
 * @param {Response} res
 */
const keep = (key, res) => caches.open(VERSION).then(c => c.put(key, res));

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // 頁面：先連網、失敗用快取（確保拿到新版）
  // 注意：start_url 用「./」，不要用 index.html（Workers 靜態資源會把 /index.html 轉址到 /，轉址回應不能拿來當離線頁面）
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) keep('./', res.clone());
      return res;
    }).catch(() => caches.match('./')));
    return;
  }
  // assets/版本/… 的檔案內容不會變：有快取就直接用
  if (u.origin === location.origin && u.pathname.includes('/assets/')) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
      if (res.ok) keep(r, res.clone());
      return res;
    })));
    return;
  }
  // 其他同網域檔案與字型：先用快取、背景更新
  if (u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(r).then(hit => {
      const net = fetch(r).then(res => {
        if (res && (res.ok || res.type === 'opaque')) keep(r, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
