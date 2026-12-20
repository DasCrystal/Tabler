import { createContext } from './context.js';
import { courseOperations } from './courses.js';
import { deviceOperations } from './device.js';
import { feedOperations } from './feed.js';
import { homeOperations } from './home.js';
import { planOperations } from './plan.js';

/**
 * 前端 Model：回答定義檔裡 x-model: frontend 的操作。
 *
 * 只屬於使用者的資料（課表、收藏、修課紀錄、已讀、待辦打勾、身分、學校帳密）存在這台裝置，不會送出去。
 * 後端 Model 只提供共用的資料（課程、代碼表、公告）與驗證；查課、衝堂、學分上限、換班與空堂找課、
 * 畢業門檻、河道排序這些計算都在這裡（rules/），用透過 Controller 下載的資料在裝置上算。
 * 離線時用 Controller 的離線快取裡上次下載的資料，照樣能查課與檢查衝堂。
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
