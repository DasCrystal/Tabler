import { fail } from '../../controller/frontend/errors.js';
import { courseId } from './context.js';

/** 門檻類別對應的課別與是否只看本系 */
const CATEGORY_SEARCH = {
  專業必修: { types: ['專業必修'], ownDept: true },
  專業選修: { types: ['專業選修'], ownDept: true },
  通識: { types: ['通識必修', '通識選修'], ownDept: false },
};

/**
 * 查課、課程詳細資料、收藏與畢業門檻：都帶著裝置上的課表與修課紀錄請後端 Model 計算。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 */
export function courseOperations(ctx) {
  const lookup = async (term, ids) => {
    const res = await ctx.call('lookupCourses', { term, ids, plan: ctx.planIds(term), student: ctx.student() });
    ctx.remember((res.items || []).map(x => x.course));
    return res;
  };

  return {
    async findCourses({ criteria = {} } = {}) {
      if (!criteria || typeof criteria !== 'object') throw fail('invalid', '查詢條件格式不正確');
      const term = await ctx.term();
      const res = await ctx.call('searchCourses', { term, criteria, context: { plan: ctx.planIds(term), student: ctx.student() } });
      ctx.remember((res.items || []).map(x => x.course));
      return res;
    },

    async getCourseForMe({ id }) {
      courseId(id);
      const term = await ctx.term();
      const [detail, mine] = await Promise.all([ctx.call('getCourse', { term, id }), lookup(term, [id])]);
      ctx.remember([detail.course, ...(detail.alternatives || [])]);
      const item = (mine.items || [])[0];
      const out = {
        ...detail,
        inPlan: !!item?.inPlan,
        favorite: ctx.favorites(term).includes(id),
        conflictsWith: item?.conflictsWith || [],
        conflictNames: item?.conflictNames || [],
      };
      if (item?.contribution) out.contribution = item.contribution;
      if (detail.stale || mine.stale) out.stale = true;
      return out;
    },

    async listFavorites() {
      const term = await ctx.term();
      const ids = ctx.favorites(term);
      if (!ids.length) return { items: [], missing: [], etag: '' };
      return lookup(term, ids);
    },

    async toggleFavorite({ id }) {
      courseId(id);
      const term = await ctx.term();
      const ids = ctx.favorites(term);
      const favorite = !ids.includes(id);
      if (favorite && ids.length >= 200) throw fail('invalid', '收藏最多 200 門課');
      ctx.store.set('favorites:' + term, favorite ? [...ids, id] : ids.filter(x => x !== id));
      return { favorite, name: ctx.course(id)?.name || '' };
    },

    /** 畢業門檻：各類已修、這次預選、還差多少；還差的類別列出這學期能補、不會衝堂的課 */
    async getGraduation() {
      const term = await ctx.term();
      const ev = await ctx.evaluate(term);
      const rows = (ev.progress || []).map(({ category, have, add, need }) => ({ category, have, add, need }));
      const summary = {
        have: rows.reduce((n, r) => n + r.have + r.add, 0),
        need: rows.reduce((n, r) => n + r.need, 0),
        rows,
      };
      const student = ctx.student();
      if (!student || !rows.length) return { ...summary, categories: [] };

      const ids = ctx.planIds(term);
      const state = {};
      const planned = (ids.length && (await ctx.soft('lookupCourses', { term, ids, plan: ids, student }, state))) || { items: [] };
      const categories = await Promise.all(rows.map(async r => {
        const left = Math.max(0, r.need - r.have - r.add);
        const mine = (planned.items || []).filter(x => x.contribution?.category === r.category && x.contribution.status !== 'passed');
        const out = { ...r, planned: [...new Set(mine.map(x => x.course.name))], suggestions: [] };
        const how = CATEGORY_SEARCH[r.category];
        if (!left || !how) return out;
        const criteria = { types: how.types, noConflict: true, sort: 'grad', limit: 100 };
        if (how.ownDept) criteria.dept = student.dept;
        const res = await ctx.soft('searchCourses', { term, criteria, context: { plan: ids, student } }, state);
        if (!res) return out;
        ctx.remember((res.items || []).map(x => x.course));
        const seen = new Set(out.planned);
        for (const it of res.items || []) {
          const c = it.contribution;
          if (it.inPlan || !c || c.status !== 'counts' || c.category !== r.category || !it.course.segments?.length || seen.has(it.course.name)) continue;
          seen.add(it.course.name);
          out.suggestions.push(it);
          if (out.suggestions.length === 4) break;
        }
        return out;
      }));
      const out = { ...summary, categories };
      if (ev.stale || state.offline) out.stale = true;
      return out;
    },
  };
}
