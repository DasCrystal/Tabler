import { isoDate } from './context.js';

/**
 * 首頁：一次給齊今天的課、預選課表、待辦、這週哪天能補課、收藏、門檻與公告。
 * 每一塊各自向後端要資料；離線時能給的先給，並標示 offline。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 * @param {{listTodos: () => Promise<any>, getProfile: () => Promise<any>}} device
 */
export function homeOperations(ctx, device) {
  return {
    async getHome() {
      const state = { offline: false };
      const now = ctx.now();
      const meta = await ctx.meta().catch(e => {
        if (!ctx.isOffline(e)) throw e;
        state.offline = true;
        return null;
      });
      const term = meta?.defaultTerm || (await ctx.term());
      const plan = ctx.planIds(term);
      const favorites = ctx.favorites(term);
      const student = ctx.student();

      const [ev, fav, feed, todos, profile] = await Promise.all([
        ctx.evaluate(term, state).catch(e => {
          if (e.code !== 'unavailable') throw e;
          return null;
        }),
        favorites.length ? ctx.soft('lookupCourses', { term, ids: favorites.slice(0, 4), plan, student }, state) : null,
        ctx.soft('getFeed', { reader: ctx.reader(), limit: 3 }, state),
        device.listTodos(),
        device.getProfile(),
      ]);

      // 今天（週末時是下週一）的課
      let day = now.getDay();
      let label = '今天';
      if (day < 1 || day > 5) {
        day = 1;
        label = '下週一';
      }
      const periods = meta?.periods || [];
      const segs = (ev?.courses || []).flatMap(c => (c.segments || []).filter(s => s.day === day).map(s => ({ c, s })))
        .sort((x, y) => x.s.from - y.s.from || x.s.to - y.s.to);
      // 衝堂只由後端 Model 判斷：這裡只看那門課的時段有沒有落在後端算出的衝堂時段裡
      const conflict = new Set(ev?.conflictSlots || []);
      const clashes = s => Array.from({ length: s.to - s.from + 1 }, (_, k) => `${s.day}-${s.from + k}`).some(k => conflict.has(k));
      const minutes = now.getHours() * 60 + now.getMinutes();
      const endOf = n => {
        const end = periods[n - 1]?.end || '23:59';
        const [h, m] = end.split(':').map(Number);
        return h * 60 + m;
      };
      const nextIndex = label === '今天' ? segs.findIndex(x => endOf(x.s.to) > minutes) : 0;
      const classes = segs.map((x, i) => ({
        id: x.c.id,
        name: x.c.name,
        from: x.s.from,
        to: x.s.to,
        start: periods[x.s.from - 1]?.start || '',
        room: x.s.room || '',
        teacher: (x.c.teachers || [])[0] || '',
        clash: clashes(x.s),
        next: i === nextIndex,
      }));

      const progress = ev?.progress || [];
      const home = {
        date: isoDate(now),
        profile,
        offline: state.offline,
        today: { label, day, classes },
        plan: ev
          ? {
              count: ev.count,
              credits: ev.credits,
              cap: ev.cap,
              conflictSlots: ev.conflictSlots || [],
              usedSlots: [...new Set((ev.courses || []).flatMap(c => c.slots || []))].sort(),
              unchecked: ev.unchecked || [],
              stale: !!ev.stale,
            }
          : { count: plan.length, credits: 0, cap: meta?.creditCap || 25, conflictSlots: [], usedSlots: [], unchecked: plan, stale: true },
        todos: { open: todos.open.length, top: todos.open.slice(0, 3) },
        week: (ev?.week || []).map(({ day: d, fit, free, classes: n }) => ({ day: d, fit, free, classes: n })),
        favorites: { count: favorites.length, top: fav?.items || [] },
        grad: {
          have: progress.reduce((n, r) => n + r.have + r.add, 0),
          need: progress.reduce((n, r) => n + r.need, 0),
          rows: progress.map(({ category, have, add, need }) => ({ category, have, add, need })),
        },
        feed: { unread: feed?.unread || 0, top: feed?.items || [] },
      };
      const info = meta?.terms?.find(t => t.term === term);
      if (info) home.term = info;
      return home;
    },
  };
}
