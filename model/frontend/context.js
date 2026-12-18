import { fail } from '../../controller/frontend/errors.js';
import { DEMO_FAVORITES, DEMO_PLAN, DEMO_PROFILE, DEMO_RECORD, DEMO_TERM } from './demo.js';

/**
 * 前端 Model 各部分共用的資料與工具。
 *
 * 裝置上存的東西（鍵）：
 *   profile                身分、姓名、系級（demo 表示示範資料）
 *   record                 修課紀錄（已修課名與各類門檻），只用來請後端計算，不會保存在伺服器
 *   plan:<學期> / unchecked:<學期> / evaluation:<學期>   預選課表、離線時加入還沒檢查的課、上次的檢查結果
 *   favorites:<學期>       收藏
 *   feed                   公告已讀、追蹤、靜音
 *   todos / settings / school-account / meta
 *
 * @param {object} deps
 * @param {(op: string, input?: object) => Promise<any>} deps.call 只能呼叫後端操作的 Controller
 * @param {ReturnType<import('./store.js').createStore>} deps.store
 * @param {() => Date} deps.now
 */
export function createContext({ call, store, now }) {
  const courses = new Map(); // 開課代碼 → 最近看過的課（離線時顯示課名用）
  let metaMemo = null;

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

    /** 代碼表與預設學期；一分鐘內重用，離線時用上次存的 */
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

    async term() {
      try {
        return (await ctx.meta()).defaultTerm;
      } catch (e) {
        if (ctx.isOffline(e)) return DEMO_TERM;
        throw e;
      }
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

    /** 請後端計算門檻與「適合我」用的學生資料；教職員與訪客為 null */
    student() {
      const p = ctx.profile();
      if (p.role !== 'student' || !p.dept) return null;
      const r = ctx.record();
      return { dept: p.dept, grade: p.grade, passed: r.passed, requirements: r.requirements };
    },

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

    /** 公告河道用的讀者資料（系級、身分、已讀、追蹤、靜音），只用來排序 */
    reader() {
      const p = ctx.profile();
      const s = ctx.feedState();
      return { dept: p.dept, grade: p.grade, role: p.role, read: s.read, muted: s.muted, followed: s.followed };
    },

    /** 記住看過的課，離線時還能顯示課名 */
    remember(list) {
      for (const c of list || []) {
        if (c && typeof c.id === 'string') {
          courses.delete(c.id);
          courses.set(c.id, c);
        }
      }
      while (courses.size > 600) courses.delete(courses.keys().next().value);
    },
    course: id => courses.get(id) || null,

    /**
     * 檢查預選課表（衝堂、學分、門檻、每週狀況）。連線時清掉「還沒檢查」的標記並存下結果；
     * 離線時用上次的結果，加上之後加入、還沒檢查的課。
     */
    async evaluate(term, state = {}) {
      const ids = ctx.planIds(term);
      let ev = null;
      try {
        ev = await call('evaluatePlan', { term, plan: ids, student: ctx.student() });
      } catch (e) {
        if (!ctx.isOffline(e)) throw e;
      }
      if (ev && !ev.stale) {
        ctx.remember(ev.courses);
        store.set('evaluation:' + term, ev);
        store.set('unchecked:' + term, []);
        return { ...ev, unchecked: [] };
      }
      state.offline = true;
      const last = ev || store.get('evaluation:' + term);
      if (!last) throw fail('unavailable', '目前離線，連上網路後才能檢查課表');
      ctx.remember(last.courses);
      const keep = (last.courses || []).filter(c => ids.includes(c.id));
      const added = ids.filter(id => !keep.some(c => c.id === id)).map(ctx.course).filter(Boolean);
      const list = [...keep, ...added].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      const unchecked = ids.filter(id => !(last.courses || []).some(c => c.id === id));
      const conflicts = (last.conflicts || []).filter(x => ids.includes(x.a) && ids.includes(x.b));
      const credits = list.reduce((n, c) => n + (c.credits || 0), 0);
      return {
        ...last,
        ids: list.map(c => c.id),
        count: list.length,
        credits,
        overCap: credits > last.cap,
        conflicts,
        conflictIds: [...new Set(conflicts.flatMap(x => [x.a, x.b]))],
        conflictSlots: [...new Set(conflicts.flatMap(x => x.slots))].sort(),
        courses: list,
        missing: [],
        unchecked,
        stale: true,
      };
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
