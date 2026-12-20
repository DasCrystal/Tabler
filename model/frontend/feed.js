import { fail } from '../../controller/frontend/errors.js';
import { isoTime, page, parseCursor, rank } from './rules/ranking.js';

/** 一頁最多幾則 */
const MAX_PAGE = 50;

/**
 * 公告河道：後端只給此刻看得到的公告；依系級、已讀、追蹤與靜音排序在裝置上做，這些資料不會送出去。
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
  /** 排好的河道（全部）；at 是排序用的時間（毫秒） */
  const ranked = async at => {
    const list = await ctx.call('listAnnouncements', {});
    return { items: rank(list.items || [], ctx.reader(), at, await ctx.codes()), stale: list.stale === true };
  };

  return {
    async getMyFeed({ cursor = '', limit = 20 } = {}) {
      const cur = parseCursor(cursor, ctx.now().getTime());
      const all = await ranked(cur.at);
      const { items, next } = page(all.items, cur, Math.min(MAX_PAGE, Math.max(1, limit | 0)));
      const out = { items, next, at: isoTime(cur.at), unread: all.items.filter(x => !x.read).length };
      if (all.stale) out.stale = true;
      return out;
    },

    async markRead({ ids = [], all = false } = {}) {
      const s = ctx.feedState();
      let add = Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
      if (all || !add.length) add = (await ranked(ctx.now().getTime())).items.map(x => x.id);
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

/**
 * 首頁用：河道最前面幾則與未讀數；離線又沒有公告資料時回傳 null。
 * @param {ReturnType<import('./context.js').createContext>} ctx
 * @param {number} limit
 * @param {{offline?: boolean}} state
 */
export async function feedTop(ctx, limit, state) {
  const list = await ctx.soft('listAnnouncements', {}, state);
  if (!list) return null;
  const items = rank(list.items || [], ctx.reader(), Math.floor(ctx.now().getTime() / 1000) * 1000, await ctx.codes());
  return { items: items.slice(0, limit), unread: items.filter(x => !x.read).length };
}
