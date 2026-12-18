import { fail } from '../../controller/frontend/errors.js';

/**
 * 公告河道：已讀、追蹤與靜音只存在裝置上。看河道時把它們和系級一起帶給後端 Model 排序，算完就丟。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 */
export function feedOperations(ctx) {
  const posterId = v => {
    if (!Number.isInteger(v) || v <= 0) throw fail('invalid', '發布單位不正確', { posterId: '發布單位不正確' });
    return v;
  };
  const preferences = async () => {
    const s = ctx.feedState();
    let posters = [];
    try {
      posters = (await ctx.call('listPosters', {})).items || [];
    } catch (e) {
      if (!ctx.isOffline(e)) throw e;
    }
    return { followed: s.followed, muted: s.muted, posters };
  };

  return {
    async getMyFeed({ cursor = '', limit = 20 } = {}) {
      return ctx.call('getFeed', { reader: ctx.reader(), cursor, limit: Math.min(50, Math.max(1, limit | 0)) });
    },

    async markRead({ ids = [], all = false } = {}) {
      const s = ctx.feedState();
      let add = Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
      if (all || !add.length) {
        const page = await ctx.call('getFeed', { reader: ctx.reader(), limit: 50 });
        add = (page.items || []).map(x => x.id);
      }
      s.read = [...new Set([...s.read, ...add])];
      ctx.saveFeedState(s);
      return { read: add.length };
    },

    getFeedPreferences: preferences,

    async setPosterPreference({ posterId: id, follow, mute } = {}) {
      posterId(id);
      const s = ctx.feedState();
      const toggle = (list, on) => (on ? [...new Set([...list, id])] : list.filter(x => x !== id));
      if (typeof follow === 'boolean') {
        s.followed = toggle(s.followed, follow);
        if (follow) s.muted = toggle(s.muted, false);
      }
      if (typeof mute === 'boolean') {
        s.muted = toggle(s.muted, mute);
        if (mute) s.followed = toggle(s.followed, false);
      }
      ctx.saveFeedState(s);
      return preferences();
    },

    async openAnnouncement({ id }) {
      if (!Number.isInteger(id) || id <= 0) throw fail('invalid', '公告編號不正確', { id: '公告編號不正確' });
      const a = await ctx.call('getAnnouncement', { id });
      const s = ctx.feedState();
      if (!s.read.includes(id)) {
        s.read.push(id);
        ctx.saveFeedState(s);
      }
      return { ...a, followed: s.followed.includes(a.posterId), muted: s.muted.includes(a.posterId) };
    },
  };
}
