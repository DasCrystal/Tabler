// 大表哥 Service Worker：離線可用。
// 由 build.py 產生，請改 src/sw.js。
const VERSION = 'dabiaoge-68fe9ce9ac';
const PRECACHE = ["./", "./manifest.json", "./icons/apple-touch-icon.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./assets/68fe9ce9ac/css/app.css", "./assets/68fe9ce9ac/js/controller/AccountController.js", "./assets/68fe9ce9ac/js/controller/AppController.js", "./assets/68fe9ce9ac/js/controller/AuthController.js", "./assets/68fe9ce9ac/js/controller/Controller.js", "./assets/68fe9ce9ac/js/controller/EggController.js", "./assets/68fe9ce9ac/js/controller/FavoritesController.js", "./assets/68fe9ce9ac/js/controller/IClassController.js", "./assets/68fe9ce9ac/js/controller/NavigationController.js", "./assets/68fe9ce9ac/js/controller/PlanController.js", "./assets/68fe9ce9ac/js/controller/PortfolioController.js", "./assets/68fe9ce9ac/js/controller/QueryController.js", "./assets/68fe9ce9ac/js/controller/viewData.js", "./assets/68fe9ce9ac/js/core/ActionRouter.js", "./assets/68fe9ce9ac/js/core/Observable.js", "./assets/68fe9ce9ac/js/infra/courseSource.js", "./assets/68fe9ce9ac/js/infra/serviceWorker.js", "./assets/68fe9ce9ac/js/infra/storage.js", "./assets/68fe9ce9ac/js/main.js", "./assets/68fe9ce9ac/js/model/Course.js", "./assets/68fe9ce9ac/js/model/CourseCatalog.js", "./assets/68fe9ce9ac/js/model/EggScores.js", "./assets/68fe9ce9ac/js/model/Favorites.js", "./assets/68fe9ce9ac/js/model/GraduationAudit.js", "./assets/68fe9ce9ac/js/model/IClassFeed.js", "./assets/68fe9ce9ac/js/model/PatternDirection.js", "./assets/68fe9ce9ac/js/model/PlanBook.js", "./assets/68fe9ce9ac/js/model/PortfolioDirectory.js", "./assets/68fe9ce9ac/js/model/SearchCriteria.js", "./assets/68fe9ce9ac/js/model/Session.js", "./assets/68fe9ce9ac/js/model/UiState.js", "./assets/68fe9ce9ac/js/model/UserDataStore.js", "./assets/68fe9ce9ac/js/model/codes.js", "./assets/68fe9ce9ac/js/model/courseSearch.js", "./assets/68fe9ce9ac/js/model/demo/iclass.js", "./assets/68fe9ce9ac/js/model/demo/portfolio.js", "./assets/68fe9ce9ac/js/model/demo/student.js", "./assets/68fe9ce9ac/js/model/games/BeatGame.js", "./assets/68fe9ce9ac/js/model/games/BreakoutGame.js", "./assets/68fe9ce9ac/js/model/games/CatchGame.js", "./assets/68fe9ce9ac/js/model/games/GameModel.js", "./assets/68fe9ce9ac/js/model/games/LensGame.js", "./assets/68fe9ce9ac/js/model/games/MemoryGame.js", "./assets/68fe9ce9ac/js/model/games/RoamGame.js", "./assets/68fe9ce9ac/js/model/games/StackGame.js", "./assets/68fe9ce9ac/js/model/games/index.js", "./assets/68fe9ce9ac/js/model/schedule.js", "./assets/68fe9ce9ac/js/view/AppView.js", "./assets/68fe9ce9ac/js/view/components/NavBar.js", "./assets/68fe9ce9ac/js/view/components/common.js", "./assets/68fe9ce9ac/js/view/components/courseCard.js", "./assets/68fe9ce9ac/js/view/effects/Background.js", "./assets/68fe9ce9ac/js/view/effects/BoardDrag.js", "./assets/68fe9ce9ac/js/view/effects/PageTransition.js", "./assets/68fe9ce9ac/js/view/egg/EggView.js", "./assets/68fe9ce9ac/js/view/egg/painter.js", "./assets/68fe9ce9ac/js/view/egg/renderers.js", "./assets/68fe9ce9ac/js/view/format.js", "./assets/68fe9ce9ac/js/view/html.js", "./assets/68fe9ce9ac/js/view/icons.js", "./assets/68fe9ce9ac/js/view/overlays/Popover.js", "./assets/68fe9ce9ac/js/view/overlays/Sheet.js", "./assets/68fe9ce9ac/js/view/overlays/Toast.js", "./assets/68fe9ce9ac/js/view/pages/AccountPage.js", "./assets/68fe9ce9ac/js/view/pages/FavoritesPage.js", "./assets/68fe9ce9ac/js/view/pages/IClassPage.js", "./assets/68fe9ce9ac/js/view/pages/LoginPage.js", "./assets/68fe9ce9ac/js/view/pages/PlanPage.js", "./assets/68fe9ce9ac/js/view/pages/PortfolioPage.js", "./assets/68fe9ce9ac/js/view/pages/QueryPage.js", "./assets/68fe9ce9ac/js/view/sheets/CourseDetailSheet.js", "./assets/68fe9ce9ac/js/view/sheets/EmptySlotSheet.js", "./assets/68fe9ce9ac/js/view/sheets/PurgeSheet.js", "./assets/68fe9ce9ac/js/view/sheets/SlotPickerSheet.js", "./assets/68fe9ce9ac/data/courses.json"];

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
