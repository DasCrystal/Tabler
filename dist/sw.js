// 大表哥 Service Worker：離線可用。改版時調整 VERSION 即可換新快取。
const VERSION='dabiaoge-v2', CORE=['./','./manifest.json','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==VERSION).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return; const u=new URL(r.url);
  // 頁面：先連網、失敗用快取（確保更新），其餘：先快取、背景更新。
  // 注意：start_url 用「./」，不要用 index.html（Workers 靜態資源會把 /index.html 轉址到 /，轉址回應不能拿來當離線頁面）
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{const cp=res.clone(); caches.open(VERSION).then(c=>c.put('./',cp)); return res}).catch(()=>caches.match('./')));
    return;
  }
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(r).then(hit=>{
      const net=fetch(r).then(res=>{ if(res&&(res.ok||res.type==='opaque')){const cp=res.clone(); caches.open(VERSION).then(c=>c.put(r,cp))} return res }).catch(()=>hit);
      return hit||net;
    }));
  }
});
