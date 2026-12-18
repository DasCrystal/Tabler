import { createContext } from './context.js';
import { courseOperations } from './courses.js';
import { deviceOperations } from './device.js';
import { feedOperations } from './feed.js';
import { homeOperations } from './home.js';
import { planOperations } from './plan.js';

/**
 * 前端 Model：回答定義檔裡 x-model: frontend 的操作。
 *
 * 只屬於使用者的資料（課表、收藏、已讀、待辦打勾、身分、學校帳密）存在這台裝置；
 * 共用的資料與規則（課程、衝堂、門檻、公告排序）由後端 Model 回答，
 * 前端 Model 透過 Controller 呼叫後端操作時，才把需要的部分放進請求。
 *
 * @param {object} deps
 * @param {(op: string, input?: object) => Promise<any>} deps.call Controller 給的：只能呼叫後端操作
 * @param {ReturnType<import('./store.js').createStore>} deps.store
 * @param {ReturnType<import('./vault.js').createVault> | null} [deps.vault]
 * @param {() => Date} [deps.now]
 * @returns {Record<string, (input: any) => Promise<any>>}
 */
export function createFrontendModel({ call, store, vault = null, now = () => new Date() }) {
  const ctx = createContext({ call, store, now });
  const device = deviceOperations(ctx, vault);
  return {
    ...homeOperations(ctx, device),
    ...courseOperations(ctx),
    ...planOperations(ctx),
    ...feedOperations(ctx),
    ...device,
  };
}
