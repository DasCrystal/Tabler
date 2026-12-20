import { fail } from '../../controller/frontend/errors.js';
import { courseId } from './context.js';
import { parseSlotKey } from './rules/catalog.js';
import { MAX_PLAN_SIZE, clashes, resolve, slotCandidates, swapCandidates } from './rules/planner.js';

/**
 * 預選課表：課表存在裝置上，衝堂、學分與門檻也在裝置上算（用後端給的課程資料）。
 * 離線時用上次下載的課程資料；這台裝置從沒下載過時一樣可以加課、換班、移出，
 * 新加的課標成「還沒檢查」，有課程資料後再檢查。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 */
export function planOperations(ctx) {
  /** 查一門課對課表（base）的衝堂；沒有課程資料時回傳 null。offline 表示用的是離線時手上的舊資料 */
  const check = async (term, id, base) => {
    const state = {};
    const cat = await ctx.catalog(term, state);
    if (!cat) return null;
    const course = cat.get(id);
    if (!course) throw fail('invalid', '找不到這門課，可能已經不在這學期的資料裡', { id: '找不到這門課' });
    const { ids, names } = clashes(course, resolve(cat, base).courses);
    return { course, conflictsWith: ids, conflictNames: names, offline: state.offline === true };
  };

  /** 換掉或加入一門課，回傳 PlanChange */
  const change = async (term, previous, next, id, base) => {
    const checked = await check(term, id, base);
    ctx.savePlan(term, next);
    const out = { ids: next, previous };
    if (checked) {
      const { offline, ...rest } = checked;
      Object.assign(out, rest);
      if (offline) out.offline = true;
    } else {
      ctx.markUnchecked(term, id);
      out.offline = true;
    }
    return out;
  };

  return {
    async getPlan() {
      const term = await ctx.term();
      return ctx.evaluate(term);
    },

    async addToPlan({ id }) {
      courseId(id);
      const term = await ctx.term();
      const previous = ctx.planIds(term);
      if (previous.includes(id)) return { ids: previous, previous };
      if (previous.length >= MAX_PLAN_SIZE) throw fail('invalid', `預選課表最多 ${MAX_PLAN_SIZE} 門課，先移出一些再加`);
      return change(term, previous, [...previous, id], id, previous);
    },

    async removeFromPlan({ id }) {
      courseId(id);
      const term = await ctx.term();
      const previous = ctx.planIds(term);
      const ids = previous.filter(x => x !== id);
      ctx.savePlan(term, ids);
      return { ids, previous };
    },

    async replaceInPlan({ from, to }) {
      courseId(from, 'from');
      courseId(to, 'to');
      const term = await ctx.term();
      const previous = ctx.planIds(term);
      if (!previous.includes(from)) throw fail('invalid', '要換的課不在預選課表裡', { from: '不在課表裡' });
      if (from === to || previous.includes(to)) throw fail('invalid', '這一班已經在課表裡了', { to: '已經在課表裡' });
      const next = previous.map(x => (x === from ? to : x));
      return change(term, previous, next, to, previous.filter(x => x !== from));
    },

    async restorePlan({ ids }) {
      if (!Array.isArray(ids)) throw fail('invalid', '課表格式不正確', { ids: '要是課程代碼的清單' });
      ids.forEach(x => courseId(x, 'ids'));
      if (ids.length > MAX_PLAN_SIZE) throw fail('invalid', `預選課表最多 ${MAX_PLAN_SIZE} 門課`);
      const term = await ctx.term();
      const previous = ctx.planIds(term);
      ctx.savePlan(term, [...new Set(ids)]);
      return { ids: [...new Set(ids)], previous };
    },

    /** 空堂能修的課（slot），或同名課程的其他班（swap） */
    async getMyCandidates({ slot = '', swap = '' } = {}) {
      if (!slot === !swap) throw fail('invalid', '要指定一個空堂（slot）或一門要換班的課（swap）');
      if (slot && !parseSlotKey(slot)) throw fail('invalid', '時段要寫成「星期-節次」，例如 3-6', { slot: '時段格式不正確' });
      if (swap) courseId(swap, 'swap');
      const term = await ctx.term();
      const cat = await ctx.requireCatalog(term);
      const plan = resolve(cat, ctx.planIds(term)).courses;
      const audit = ctx.audit();
      const cap = await ctx.creditCap();
      if (slot) return { items: slotCandidates(cat, plan, audit, slot, cap) };
      const from = cat.get(swap);
      if (!from) throw fail('not_found', '找不到要換班的課');
      return { items: swapCandidates(cat, plan, audit, from, cap) };
    },
  };
}
