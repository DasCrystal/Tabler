/**
 * 組裝（Composition Root）：管理頁。
 *
 * 管理頁只用後端操作（登入、公告、帳號、課程資料），所以 Controller 不接前端 Model：
 * 呼叫前端操作會直接被拒絕。登入狀態在 HttpOnly Cookie，程式碰不到。
 */
import { operations } from '../../../../controller/protocol/operations.js';
import { createController } from '../../../../controller/frontend/controller.js';
import { createHttpsGateway } from '../../../../controller/frontend/https.js';
import { startConsole } from './console/Console.js';

const controller = createController({
  operations,
  backend: createHttpsGateway({ operations, timeout: 60000 }),
  frontend: null,
});

startConsole({
  call: controller.call,
  el: {
    app: document.getElementById('app'),
    overlay: document.getElementById('ov'),
    toast: document.getElementById('toast'),
  },
});
