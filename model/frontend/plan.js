import { fail } from '../../controller/frontend/errors.js';
import { courseId } from './context.js';

/**
 * 預選課表：課表存在裝置上，衝堂、學分與門檻請後端 Model 計算（帶著課表，算完就丟）。
 * 離線時一樣可以加課、換班、移出，新加的課標成「還沒檢查」，連上網路後再檢查。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 */
export function planOperations(ctx) {
  const maxSize = async () => {
    try {
      return (await ctx.meta()).maxPlanSize || 60;
    } catch {
      return 60;
    }
  };

  /** 查一門課對「課表扣掉 except」的狀態；離線時回傳 null */
  const check = async (term, id, base) => {
    let look;
    try {
      look = await ctx.call('lookupCourses', { term, ids: [id], plan: base, student: ctx.student() });
    } catch (e) {
      if (ctx.isOffline(e)) return null;
      throw e;
    }
    if (look.missing.includes(id)) throw fail('invalid', '找不到這門課，可能已經不在這學期的資料裡', { id: '找不到這門課' });
    const item = look.items[0];
    ctx.remember([item.course]);
    return look.stale ? null : item;
  };

  /** 換掉或加入一門課，回傳 PlanChange */
  const change = async (term, previous, next, id, base) => {
    const item = await check(term, id, base);
    ctx.savePlan(term, next);
    const out = { ids: next, previous };
    if (item) {
      Object.assign(out, { course: item.course, conflictsWith: item.conflictsWith || [], conflictNames: item.conflictNames || [] });
    } else {
      ctx.markUnchecked(term, id);
      const known = ctx.course(id);
      if (known) out.course = known;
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
      const max = await maxSize();
      if (previous.length >= max) throw fail('invalid', `預選課表最多 ${max} 門課，先移出一些再加`);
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
      const max = await maxSize();
      if (ids.length > max) throw fail('invalid', `預選課表最多 ${max} 門課`);
      const term = await ctx.term();
      const previous = ctx.planIds(term);
      ctx.savePlan(term, [...new Set(ids)]);
      return { ids: [...new Set(ids)], previous };
    },

    async getMyCandidates({ slot = '', swap = '' } = {}) {
      if (!slot && !swap) throw fail('invalid', '要指定空堂（slot）或要換班的課（swap）');
      if (swap) courseId(swap, 'swap');
      const term = await ctx.term();
      const res = await ctx.call('getCandidates', { term, plan: ctx.planIds(term), student: ctx.student(), slot, swap });
      ctx.remember((res.items || []).map(x => x.course));
      return { items: res.items || [] };
    },
  };
}
