import { fail } from '../../controller/frontend/errors.js';
import { DEMO_FAVORITES, DEMO_PLAN, DEMO_PROFILE, DEMO_RECORD, DEMO_TERM } from './demo.js';
import { createAudit } from './rules/audit.js';
import { createCatalog, createCodes } from './rules/catalog.js';
import { CREDIT_CAP, evaluate } from './rules/planner.js';

/**
 * 前端 Model 各部分共用的資料與工具。
 *
 * 裝置上存的東西（鍵）：
 *   profile                身分、姓名、系級（demo 表示示範資料）
 *   record                 修課紀錄（已修課名與各類門檻），只在裝置上計算門檻
 *   plan:<學期> / unchecked:<學期>   預選課表、沒有課程資料時加入、還沒檢查的課
 *   favorites:<學期>       收藏
 *   feed                   公告已讀、追蹤、靜音
 *   todos / settings / school-account / meta
 *
 * 課程資料表與公告清單由 Controller 的離線快取保存（離線時用上次下載的）。
 *
 * @param {object} deps
 * @param {(op: string, input?: object) => Promise<any>} deps.call 只能呼叫後端操作的 Controller
 * @param {ReturnType<import('./store.js').createStore>} deps.store
 * @param {() => Date} deps.now
 */
export function createContext({ call, store, now }) {
  let metaMemo = null;
  const catalogs = new Map(); // 學期 → { etag, stale, value }
  const loading = new Map(); // 學期 → 下載中的 Promise（同一學期同時只下載一次）

  /** 下載（或從離線快取拿）課程資料表並建成目錄；離線又沒有快取時，有舊的就用舊的 */
  const load = (term, meta, previous) => {
    if (!loading.has(term)) {
      const job = (async () => {
        let table = null;
        try {
          table = await call('listCourses', { term });
        } catch (e) {
          if (!ctx.isOffline(e)) throw e;
        }
        if (!table) return previous ? { ...previous, stale: true } : null;
        const value = previous && previous.etag === table.etag ? previous.value : createCatalog(table, createCodes(meta));
        const memo = { etag: table.etag, stale: table.stale === true, value };
        catalogs.set(term, memo);
        return memo;
      })().finally(() => loading.delete(term));
      loading.set(term, job);
    }
    return loading.get(term);
  };

  const ctx = {
    call,
    store,
    now,

    /** 連不上、太久沒回應或伺服器暫時不能用 */
    isOffline: e => ['offline', 'timeout', 'unavailable'].includes(e?.code),

    /** 呼叫後端；離線時回傳 null，並記下這次用了舊資料或沒有資料 */
    async soft(op, input, state) {
      try {
        const out = await call(op, input);
        if (out && out.stale && state) state.offline = true;
        return out;
      } catch (e) {
        if (!ctx.isOffline(e)) throw e;
        if (state) state.offline = true;
        return null;
      }
    },

    /** 代碼表、門檻規則與各學期的資料版本；一分鐘內重用，離線時用上次存的 */
    async meta() {
      if (metaMemo && now() - metaMemo.at < 60_000) return metaMemo.value;
      try {
        const m = await call('getMeta', {});
        delete m.stale;
        metaMemo = { at: now(), value: m };
        store.set('meta', m);
        return m;
      } catch (e) {
        const saved = store.get('meta');
        if (ctx.isOffline(e) && saved) return saved;
        throw e;
      }
    },

    /** 離線又沒有存過時回傳 null */
    async metaOrNull() {
      try {
        return await ctx.meta();
      } catch (e) {
        if (ctx.isOffline(e)) return null;
        throw e;
      }
    },

    async term() {
      return (await ctx.metaOrNull())?.defaultTerm || DEMO_TERM;
    },

    /** 系所與學制的代碼表 */
    async codes() {
      return createCodes(await ctx.metaOrNull());
    },

    /** 每學期學分上限 */
    async creditCap() {
      return (await ctx.metaOrNull())?.creditCap || CREDIT_CAP;
    },

    /**
     * 這學期的課程目錄。資料版本（getMeta 的 etag）沒變就用記住的，不必再下載；
     * 離線時用上次下載的（每次都再試一次連網），並記下 state.offline。離線又從來沒下載過時回傳 null。
     */
    async catalog(term, state = {}) {
      const meta = await ctx.metaOrNull();
      const etag = meta?.terms?.find(t => t.term === term)?.etag;
      let memo = catalogs.get(term);
      if (!memo || memo.stale || (etag && memo.etag !== etag)) memo = await load(term, meta, memo);
      if (!memo || memo.stale) state.offline = true;
      return memo ? memo.value : null;
    },

    /** 課程目錄；沒有時（離線又沒下載過）丟出 unavailable */
    async requireCatalog(term, state) {
      const cat = await ctx.catalog(term, state);
      if (!cat) throw fail('unavailable', '目前離線，這台裝置還沒有這學期的課程資料，連上網路後再試');
      return cat;
    },

    profile() {
      const saved = store.get('profile');
      if (saved && typeof saved === 'object') return { ...DEMO_PROFILE, ...saved, demo: saved.demo === true };
      return { ...DEMO_PROFILE, demo: true };
    },

    record() {
      const p = ctx.profile();
      if (p.demo) return structuredClone(DEMO_RECORD);
      const r = store.get('record', { passed: [], requirements: [] });
      return { passed: Array.isArray(r.passed) ? r.passed : [], requirements: Array.isArray(r.requirements) ? r.requirements : [] };
    },

    /** 計算門檻與「適合我」用的學生資料；教職員與訪客為 null */
    student() {
      const p = ctx.profile();
      if (p.role !== 'student' || !p.dept) return null;
      const r = ctx.record();
      return { dept: p.dept, grade: p.grade, passed: r.passed, requirements: r.requirements };
    },

    /** 門檻計算；教職員與訪客為 null */
    audit: () => createAudit(ctx.student()),

    // 示範學期還沒動過課表與收藏時用示範資料（「還原示範資料」就是把它們刪掉）
    planIds(term) {
      const fallback = term === DEMO_TERM ? DEMO_PLAN : [];
      const ids = store.get('plan:' + term, fallback);
      return Array.isArray(ids) ? ids.filter(x => typeof x === 'string') : [];
    },
    savePlan(term, ids) {
      store.set('plan:' + term, ids);
      const unchecked = ctx.unchecked(term).filter(id => ids.includes(id));
      store.set('unchecked:' + term, unchecked);
    },
    unchecked(term) {
      const ids = store.get('unchecked:' + term, []);
      return Array.isArray(ids) ? ids : [];
    },
    markUnchecked(term, id) {
      const u = ctx.unchecked(term);
      if (!u.includes(id)) store.set('unchecked:' + term, [...u, id]);
    },

    favorites(term) {
      const fallback = term === DEMO_TERM ? DEMO_FAVORITES : [];
      const ids = store.get('favorites:' + term, fallback);
      return Array.isArray(ids) ? ids.filter(x => typeof x === 'string') : [];
    },

    feedState() {
      const s = store.get('feed', {});
      const ints = a => (Array.isArray(a) ? a.filter(Number.isInteger) : []);
      return { read: ints(s.read), followed: ints(s.followed), muted: ints(s.muted) };
    },
    saveFeedState(s) {
      store.set('feed', { read: s.read.slice(-500), followed: s.followed, muted: s.muted });
    },

    /** 公告河道用的讀者資料（系級、身分、已讀、追蹤、靜音），只在裝置上排序 */
    reader() {
      const p = ctx.profile();
      const s = ctx.feedState();
      return { dept: p.dept || '', grade: p.grade, role: p.role || '', read: s.read, muted: s.muted, followed: s.followed };
    },

    /**
     * 檢查預選課表（衝堂、學分、門檻、每週狀況），全部在裝置上算。
     * 離線時用上次下載的課程資料（stale）；這台裝置從沒下載過時丟出 unavailable。
     */
    async evaluate(term, state = {}) {
      const ids = ctx.planIds(term);
      const local = {};
      let cat;
      try {
        cat = await ctx.catalog(term, local);
      } finally {
        if (local.offline) state.offline = true;
      }
      if (!cat) {
        // 離線又從沒下載過課程資料：課表照樣列出，每門課都標成還沒檢查
        const cap = await ctx.creditCap();
        return { count: ids.length, credits: 0, cap, overCap: false, conflictSlots: [], conflictIds: [], ids, missing: [], withdrawn: [],
          conflicts: [], courses: [], etag: '', unchecked: [...ids], stale: true };
      }
      const ev = evaluate(cat, ids, ctx.audit(), await ctx.creditCap());
      store.set('unchecked:' + term, []);
      const out = { ...ev, etag: cat.etag, unchecked: [] };
      if (local.offline) out.stale = true;
      return out;
    },
  };
  return ctx;
}

/** 檢查課程代碼的格式（不檢查存不存在） */
export function courseId(id, field = 'id') {
  if (typeof id !== 'string' || !/^[0-9A-Za-z]{6,20}$/.test(id)) throw fail('invalid', '課程代碼不正確', { [field]: '課程代碼不正確' });
  return id;
}

/** 本地日期 YYYY-MM-DD */
export function isoDate(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
