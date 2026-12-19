import { fail } from '../../controller/frontend/errors.js';
import { courseId } from './context.js';
import { courseFromStored } from './rules/catalog.js';
import { resolve } from './rules/planner.js';
import { checkCriteria, itemOf, search } from './rules/search.js';

/** 門檻類別對應的課別與是否只看本系 */
const CATEGORY_SEARCH = {
  專業必修: { types: ['專業必修'], ownDept: true },
  專業選修: { types: ['專業選修'], ownDept: true },
  通識: { types: ['通識必修', '通識選修'], ownDept: false },
};

/** 收藏最多幾門 */
const MAX_FAVORITES = 200;

/**
 * 查課、課程詳細資料、收藏與畢業門檻：用後端給的課程資料，在裝置上配合自己的課表與修課紀錄計算。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 */
export function courseOperations(ctx) {
  /** 一次查幾門課和「我」的關係（定義檔的 LookupResult） */
  const lookup = (cat, ids, planIds, audit) => {
    const { courses, missing } = resolve(cat, ids);
    const { courses: plan } = resolve(cat, planIds);
    const inPlan = new Set(plan.map(c => c.id));
    return { items: courses.map(c => itemOf(c, plan, inPlan, audit)), missing, etag: cat.etag };
  };

  return {
    async findCourses({ criteria = {} } = {}) {
      if (!criteria || typeof criteria !== 'object' || Array.isArray(criteria)) throw fail('invalid', '查詢條件格式不正確');
      const fields = checkCriteria(criteria, await ctx.metaOrNull());
      if (Object.keys(fields).length) throw fail('invalid', Object.values(fields)[0], fields);
      const term = await ctx.term();
      const state = {};
      const cat = await ctx.requireCatalog(term, state);
      const out = { ...search(cat, criteria, { plan: ctx.planIds(term), audit: ctx.audit() }), etag: cat.etag };
      if (state.offline) out.stale = true;
      return out;
    },

    async getCourseForMe({ id }) {
      courseId(id);
      const term = await ctx.term();
      const state = {};
      const cat = await ctx.requireCatalog(term, state);
      const lite = cat.get(id);
      if (!lite) throw fail('not_found', '找不到這門課，可能已經不在這學期的資料裡');
      // 摘要與備註不在課程資料表裡，另外向後端拿；離線又沒看過時先顯示資料表裡有的
      const detail = await ctx.soft('getCourse', { term, id }, state);
      const course = detail?.course ? courseFromStored(detail.course, await ctx.codes()) : lite;
      const plan = resolve(cat, ctx.planIds(term)).courses;
      const audit = ctx.audit();
      const item = itemOf(course, plan, new Set(plan.map(c => c.id)), audit);
      const out = {
        course,
        alternatives: cat.alternatives(course),
        etag: cat.etag,
        inPlan: item.inPlan,
        favorite: ctx.favorites(term).includes(id),
        conflictsWith: item.conflictsWith,
        conflictNames: item.conflictNames,
      };
      if (item.contribution) out.contribution = item.contribution;
      if (state.offline) out.stale = true;
      return out;
    },

    async listFavorites() {
      const term = await ctx.term();
      const ids = ctx.favorites(term);
      if (!ids.length) return { items: [], missing: [], etag: '' };
      const state = {};
      const cat = await ctx.requireCatalog(term, state);
      const out = lookup(cat, ids, ctx.planIds(term), ctx.audit());
      if (state.offline) out.stale = true;
      return out;
    },

    async toggleFavorite({ id }) {
      courseId(id);
      const term = await ctx.term();
      const ids = ctx.favorites(term);
      const favorite = !ids.includes(id);
      if (favorite && ids.length >= MAX_FAVORITES) throw fail('invalid', `收藏最多 ${MAX_FAVORITES} 門課`);
      ctx.store.set('favorites:' + term, favorite ? [...ids, id] : ids.filter(x => x !== id));
      const cat = await ctx.catalog(term).catch(() => null);
      return { favorite, name: cat?.get(id)?.name || '' };
    },

    /** 畢業門檻：各類已修、這次預選、還差多少；還差的類別列出這學期能補、不會衝堂的課 */
    async getGraduation() {
      const term = await ctx.term();
      const state = {};
      const ev = await ctx.evaluate(term, state);
      const rows = (ev.progress || []).map(({ category, have, add, need }) => ({ category, have, add, need }));
      const summary = {
        have: rows.reduce((n, r) => n + r.have + r.add, 0),
        need: rows.reduce((n, r) => n + r.need, 0),
        rows,
      };
      const student = ctx.student();
      if (!student || !rows.length) return { ...summary, categories: [] };

      const ids = ctx.planIds(term);
      const audit = ctx.audit();
      const cat = await ctx.requireCatalog(term, state);
      const planned = lookup(cat, ids, ids, audit).items;
      const categories = rows.map(r => {
        const left = Math.max(0, r.need - r.have - r.add);
        const mine = planned.filter(x => x.contribution?.category === r.category && x.contribution.status !== 'passed');
        const out = { ...r, planned: [...new Set(mine.map(x => x.course.name))], suggestions: [] };
        const how = CATEGORY_SEARCH[r.category];
        if (!left || !how) return out;
        const criteria = { types: how.types, noConflict: true, sort: 'grad', limit: 100 };
        if (how.ownDept) criteria.dept = student.dept;
        const res = search(cat, criteria, { plan: ids, audit });
        const seen = new Set(out.planned);
        for (const it of res.items) {
          const c = it.contribution;
          if (it.inPlan || !c || c.status !== 'counts' || c.category !== r.category || !it.course.segments.length || seen.has(it.course.name)) continue;
          seen.add(it.course.name);
          out.suggestions.push(it);
          if (out.suggestions.length === 4) break;
        }
        return out;
      });
      const out = { ...summary, categories };
      if (ev.stale || state.offline) out.stale = true;
      return out;
    },
  };
}
