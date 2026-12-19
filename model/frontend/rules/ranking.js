/**
 * 公告河道的排序：先篩掉看不到、不是給這位讀者、被靜音的公告，再依「和我有關、急不急、新不新、有沒有讀過」排序，
 * 最後把同一單位連續出現的往後挪，避免一個單位洗版。
 *
 * 讀者的系級、已讀、追蹤與靜音只存在裝置上，這裡在裝置上排，不會送出去。
 */
import { fail } from '../../../controller/frontend/errors.js';

// 權重全部寫在這裡，調整時只改這一處；測試會檢查相對順序。
const WEIGHT_PINNED = 3.0; // 置頂
const WEIGHT_PRIORITY = 1.2; // 緊急程度（一般 0、重要 0.5、緊急 1）
const WEIGHT_DEADLINE = 1.0; // 七天內截止，越近越高
const WEIGHT_RELEVANCE = 1.0; // 對象越明確地指向讀者越高
const WEIGHT_FRESH = 1.5; // 新鮮度，三天減半
const WEIGHT_FOLLOWED = 0.4; // 追蹤的發布單位
const READ_FACTOR = 0.35; // 讀過的往下沉
const EXPIRED_DEADLINE = 0.5; // 已過截止時間的往下沉
const FRESH_HALF_LIFE = 72 * 3600_000;
const DEADLINE_WINDOW = 7 * 86400_000;
const SAME_SOURCE_DECAY = 0.7; // 同一單位連續出現時，每多一則乘一次
const DIVERSITY_WINDOW = 3; // 往回看幾則

/** 分頁位置的有效期限 */
const CURSOR_TTL = 24 * 3600_000;

const time = s => (s ? Date.parse(s) : null);

/**
 * @typedef {{dept: string, grade: number, role: string, read: number[], muted: number[], followed: number[]}} Reader
 */

/**
 * 公告此刻是否還該出現在河道。發布與否由伺服器決定（listAnnouncements 只給已發布、到了發布時間的），
 * 裝置只再檢查有沒有過下架時間：離線時手上的是舊資料，裡面可能有已經下架的。
 * 不用裝置的時間判斷發布時間，免得裝置時鐘慢了就看不到剛發布的公告。
 */
export function visible(a, now) {
  if (a.status !== undefined && a.status !== 'published') return false;
  const expires = time(a.expiresAt);
  return expires === null || expires > now;
}

/**
 * 公告對象是否包含這位讀者。
 * @returns {number} 符合的明確條件數（0＝全校公告）；不是給這位讀者的回傳 -1
 */
export function matches(a, r, codes) {
  const au = a.audience || {};
  const dept = r.dept || '';
  let specific = 0;
  if (au.depts?.length) {
    if (!au.depts.some(d => dept !== '' && dept.startsWith(d))) return -1;
    specific++;
  }
  if (au.grades?.length) {
    if (!au.grades.includes(r.grade)) return -1;
    specific++;
  }
  if (au.systems?.length) {
    if (!au.systems.includes(dept ? codes.systemName(dept) : '')) return -1;
    specific++;
  }
  if (au.roles?.length) {
    if (!au.roles.includes(r.role || '')) return -1;
    specific++;
  }
  return specific;
}

const pinnedAt = (a, now) => {
  const p = time(a.pinnedUntil);
  return p !== null && p > now;
};

/** 一則公告對這位讀者的分數與理由（給讀者看的短句） */
export function score(a, r, now, codes) {
  const specific = Math.max(0, matches(a, r, codes));
  let s = 0;
  const reasons = [];
  if (pinnedAt(a, now)) {
    s += WEIGHT_PINNED;
    reasons.push('置頂');
  }
  if (a.priority === 2) {
    s += WEIGHT_PRIORITY;
    reasons.push('緊急');
  } else if (a.priority === 1) {
    s += WEIGHT_PRIORITY * 0.5;
    reasons.push('重要');
  }
  const deadline = time(a.deadlineAt);
  if (deadline !== null) {
    const left = deadline - now;
    if (left >= 0 && left <= DEADLINE_WINDOW) {
      s += WEIGHT_DEADLINE * (1 - left / DEADLINE_WINDOW);
      const days = Math.floor(left / 86400_000);
      reasons.push(days === 0 ? '今天截止' : `${days} 天後截止`);
    }
  }
  s += WEIGHT_RELEVANCE * Math.min(1, 0.4 + 0.2 * specific);
  if (specific > 0) reasons.push('給你的' + audienceText(a.audience, codes));
  const age = Math.max(0, now - time(a.publishAt));
  s += WEIGHT_FRESH * Math.pow(0.5, age / FRESH_HALF_LIFE);
  if (r.followed.includes(a.posterId)) {
    s += WEIGHT_FOLLOWED;
    reasons.push('你追蹤的單位');
  }
  if (deadline !== null && deadline < now) {
    s *= EXPIRED_DEADLINE;
    reasons.push('已過截止時間');
  }
  let read = false;
  if (r.read.includes(a.id)) {
    read = true;
    s *= READ_FACTOR;
  }
  return { ...a, score: s, reasons, read };
}

function audienceText(au, codes) {
  return [
    ...(au.depts || []).map(codes.departmentName),
    ...(au.grades || []).map(g => `${g} 年級`),
    ...(au.systems || []),
    ...(au.roles || []).map(r => (r === 'student' ? '學生' : '教職員')),
  ].join('、');
}

/** 分數高的在前；同分時新的在前，再依編號（固定順序，分頁才不會跳動） */
function better(a, b, sa, sb) {
  if (Math.abs(sa - sb) > 1e-9) return sa > sb;
  const pa = time(a.publishAt);
  const pb = time(b.publishAt);
  if (pa !== pb) return pa > pb;
  return a.id > b.id;
}

function recentFrom(out, poster) {
  let n = 0;
  for (let i = out.length - 1; i >= 0 && i >= out.length - DIVERSITY_WINDOW; i--) if (out[i].posterId === poster) n++;
  return n;
}

/**
 * 排出河道。置頂的不受「同一單位往後挪」影響。
 * @param {object[]} all 後端給的公告（listAnnouncements）
 * @param {Reader} r
 * @param {number} now 毫秒
 * @param {ReturnType<import('./catalog.js').createCodes>} codes
 */
export function rank(all, r, now, codes) {
  const pool = [];
  for (const a of all) {
    if (!visible(a, now) || r.muted.includes(a.posterId)) continue;
    if (matches(a, r, codes) < 0) continue;
    pool.push(score(a, r, now, codes));
  }
  pool.sort((x, y) => (better(x, y, x.score, y.score) ? -1 : better(y, x, y.score, x.score) ? 1 : 0));

  const out = [];
  while (pool.length) {
    let best = -1;
    let bestScore = 0;
    pool.forEach((s, i) => {
      let adj = s.score;
      if (!pinnedAt(s, now)) adj *= Math.pow(SAME_SOURCE_DECAY, recentFrom(out, s.posterId));
      if (best < 0 || better(s, pool[best], adj, bestScore)) {
        best = i;
        bestScore = adj;
      }
    });
    out.push(pool[best]);
    pool.splice(best, 1);
  }
  return out;
}

/** 時間轉成 RFC 3339（到秒，和後端的格式一樣） */
export const isoTime = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

const toBase64Url = text => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** 分頁位置：記下第一頁的時間，之後每頁都用同一個時間排序，順序才不會跳動 */
export function encodeCursor(at, offset) {
  return toBase64Url(JSON.stringify({ t: Math.floor(at / 1000), o: offset }));
}

/**
 * 解析分頁位置；空字串代表第一頁（時間取到秒）。
 * @returns {{at: number, offset: number}}
 */
export function parseCursor(s, now) {
  if (!s) return { at: Math.floor(now / 1000) * 1000, offset: 0 };
  let v;
  try {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+$/.test(s)) throw new Error();
    v = JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    throw fail('invalid', '分頁位置不正確', { cursor: '分頁位置不正確' });
  }
  if (!v || !Number.isInteger(v.t) || !Number.isInteger(v.o) || v.o < 0 || v.t <= 0) {
    throw fail('invalid', '分頁位置不正確', { cursor: '分頁位置不正確' });
  }
  const at = v.t * 1000;
  if (at > now + 60_000 || now - at > CURSOR_TTL) throw fail('invalid', '分頁位置過期，請重新整理', { cursor: '分頁位置過期' });
  return { at, offset: v.o };
}

/**
 * 取出一頁；next 為空字串代表沒有下一頁。
 * @param {object[]} ranked
 * @param {{at: number, offset: number}} cursor
 * @param {number} limit
 */
export function page(ranked, { at, offset }, limit) {
  if (offset >= ranked.length) return { items: [], next: '' };
  const end = Math.min(offset + limit, ranked.length);
  return { items: ranked.slice(offset, end), next: end < ranked.length ? encodeCursor(at, end) : '' };
}
