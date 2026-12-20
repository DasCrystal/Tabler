/** 畫面用的文字格式：時間、節次、狀態說明。不含任何課程規則（衝堂、門檻由 Model 計算）。 */
import { esc } from './dom.js';

export const DAYN = ['', '一', '二', '三', '四', '五', '六', '日'];
export const NUMN = ['', '一', '二', '三', '四', '五', '六', '七'];
/** 公告的重要程度（priority 0／1／2） */
export const LEVEL = ['', '重要', '緊急'];

/** 連續節次合併：[3,4,6] → [[3,4],[6,6]] */
export function runs(ps) {
  const s = [...ps].sort((a, b) => a - b);
  const out = [];
  for (const p of s) {
    const last = out.at(-1);
    if (last && p === last[1] + 1) last[1] = p;
    else out.push([p, p]);
  }
  return out;
}
export const rng = (a, b) => (a === b ? `${a}` : `${a}–${b}`);

/** 課程的上課時間：「週一 3–4 節、週四 6–7 節」 */
export function timeText(c) {
  const segs = c?.segments || [];
  if (!segs.length) return '未排定';
  const byDay = new Map();
  for (const s of segs) {
    if (!byDay.has(s.day)) byDay.set(s.day, []);
    byDay.get(s.day).push(rng(s.from, s.to));
  }
  return [...byDay].map(([d, r]) => `週${DAYN[d]} ${r.join('、')} 節`).join('、');
}
export const roomsText = c => (c?.rooms || []).filter(Boolean).join('、') || '未定';
export const teacherOf = c => (c?.teachers || [])[0] || c?.teacher || '';

/** 一門課對我的狀態說明（衝堂優先，其次是門檻） */
export function statusOf(item) {
  if (!item) return { t: '', k: '' };
  const names = item.conflictNames || [];
  if (names.length) return { t: `與 ${names.join('、')} 衝堂`, k: 'bad' };
  const c = item.contribution;
  if (!c) return { t: '', k: '' };
  if (c.status === 'passed') return { t: '已修畢，不重複計入', k: '' };
  if (c.status === 'complete') return { t: `${c.category}已修滿`, k: '' };
  return { t: `可計入${c.category}，尚缺 ${c.need} 學分`, k: 'good' };
}

/** 衝堂時段：「週一第 3–4 節」 */
export function slotsText(slots) {
  const byDay = new Map();
  for (const k of slots || []) {
    const [d, p] = k.split('-').map(Number);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(p);
  }
  return [...byDay].map(([d, ps]) => `週${DAYN[d]}第 ${runs(ps).map(([a, b]) => rng(a, b)).join('、')} 節`).join('、');
}

const pad = n => String(n).padStart(2, '0');
/** 9/16 */
export const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
/** YYYY-MM-DD → 9/16 */
export const mdOf = iso => {
  const [, m, d] = String(iso).split('-').map(Number);
  return `${m}/${d}`;
};
/** 9/16 14:00 */
export const mdhm = iso => {
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : `${md(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** 給 <input type=datetime-local> 的值 */
export const localInput = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = v => (v ? new Date(v).toISOString() : null);

/** 錯誤訊息（ControllerError 的 message 已經是給使用者看的說明） */
export const errorText = e => esc(e?.message || '發生錯誤，請稍後再試');
