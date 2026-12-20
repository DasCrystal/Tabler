import { ControllerError, asControllerError } from './errors.js';

/**
 * Controller 的前端部分：View 唯一的入口。
 *
 * View 只會呼叫 call(操作名稱, 輸入)。Controller 依 controller/protocol/operations.js
 * （由 openapi.yaml 產生）決定由哪一個 Model 回答：
 * - backend：交給 backend（https.js），走 HTTPS 到後端 Model。
 * - frontend：在 App 裡呼叫前端 Model。輸入與輸出都經過 JSON 轉換，
 *   和走 HTTPS 的格式完全一樣（日期變字串、沒有 undefined、不會共用物件）。
 *
 * 前端 Model 需要後端資料時，拿到的也是 Controller：只能呼叫 backend 的操作。
 *
 * @param {object} deps
 * @param {Record<string, {model: 'backend'|'frontend', method?: string, path?: string, safe: boolean, offline: boolean}>} deps.operations
 * @param {(op: string, input: object) => Promise<any>} deps.backend 走 HTTPS 的呼叫（https.js）
 * @param {Record<string, Function> | ((ctx: {call: (op: string, input?: object) => Promise<any>}) => Record<string, Function>) | null} deps.frontend
 *   前端 Model 的操作，或是建立它的函式（會拿到只能呼叫後端操作的 call）。
 *   null 表示這個頁面只用後端操作（管理頁）：呼叫前端操作會得到 not_found。
 */
export function createController({ operations, backend, frontend }) {
  const callBackend = async (id, input = {}) => {
    const op = operations[id];
    if (!op || op.model !== 'backend') throw new Error(`前端 Model 只能呼叫後端操作，${id} 不是`);
    return backend(id, wire(input));
  };
  const handlers = frontend === null ? null : typeof frontend === 'function' ? frontend({ call: callBackend }) : frontend;
  if (handlers !== null && typeof handlers !== 'object') throw new Error('frontend 要是前端 Model、建立它的函式，或是 null（只用後端操作）');

  // 定義檔裡的前端操作都要有實作，實作也不能多出定義檔沒有的操作
  for (const [id, op] of Object.entries(operations)) {
    if (handlers && op.model === 'frontend' && typeof handlers[id] !== 'function') throw new Error(`前端 Model 沒有實作 ${id}`);
  }
  for (const id of Object.keys(handlers || {})) {
    if (operations[id]?.model !== 'frontend') throw new Error(`定義檔沒有前端操作 ${id}`);
  }

  /**
   * @param {string} id 操作名稱（operationId）
   * @param {object} [input]
   */
  async function call(id, input = {}) {
    const op = operations[id];
    if (!op) throw new ControllerError({ code: 'not_found', message: `沒有這個操作：${id}`, status: 404 });
    if (input === null || typeof input !== 'object' || Array.isArray(input)) {
      throw new ControllerError({ code: 'invalid', message: '輸入要是一個物件', status: 400 });
    }
    if (op.model === 'backend') return backend(id, wire(input));
    if (!handlers) throw new ControllerError({ code: 'not_found', message: `這個頁面沒有前端 Model，不能呼叫 ${id}`, status: 404 });
    try {
      const out = await handlers[id](wire(input));
      return out === undefined ? null : wire(out);
    } catch (e) {
      throw asControllerError(e);
    }
  }

  return Object.freeze({ call, operations });
}

/** 和走 HTTPS 一樣，經過一次 JSON 轉換。 */
function wire(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}
