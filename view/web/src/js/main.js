/**
 * 組裝（Composition Root）：學生與教職員用的 App。
 *
 * 這是 View 裡唯一認識 Controller 與前端 Model 的檔案（npm run check 會檢查）：
 * 建立 Controller，把前端 Model 交給它，再把 Controller 的 call 交給畫面。
 * 畫面之後只透過 call(操作, 輸入) 和兩個 Model 溝通，不知道誰回答。
 */
import { operations } from '../../../../controller/protocol/operations.js';
import { createController } from '../../../../controller/frontend/controller.js';
import { createHttpsGateway } from '../../../../controller/frontend/https.js';
import { createOfflineCache } from '../../../../controller/frontend/offline-cache.js';
import { createFrontendModel } from '../../../../model/frontend/index.js';
import { createStore } from '../../../../model/frontend/store.js';
import { browserPasskeys, createVault, indexedDbKeys } from '../../../../model/frontend/vault.js';
import { startApp } from './app/App.js';

/** @type {ReturnType<typeof startApp> | undefined} */
let app;

const backend = createHttpsGateway({
  operations,
  cache: createOfflineCache(),
  onStatus: s => app?.setOnline(s.online),
});

const store = createStore();
const keys = indexedDbKeys();
const vault = keys ? createVault({ store, keys, passkeys: browserPasskeys() }) : null;

const controller = createController({
  operations,
  backend,
  frontend: ({ call }) => createFrontendModel({ call, store, vault }),
});

app = startApp({
  call: controller.call,
  el: {
    app: document.getElementById('app'),
    overlay: document.getElementById('ov'),
    toast: document.getElementById('toast'),
  },
});

// 建置後的版本才有 Service Worker（開發時直接改檔案，不要被快取擋住）
const sw = document.querySelector('meta[name="service-worker"]')?.getAttribute('content');
if (sw && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register(sw).catch(() => {}));
}
