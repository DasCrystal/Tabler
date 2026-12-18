/**
 * 上課時段：星期與節次。
 * 時段鍵（slot key）寫成「星期-節次」，例如 '3-5' 是週三第 5 節。
 */

/** 節次時間：節 01 = 08:10–09:00 … 節 14 = 21:20–22:10 */
export const PERIOD_TIMES = Object.freeze([
  '08:10–09:00', '09:10–10:00', '10:10–11:00', '11:10–12:00', '12:40–13:30', '13:40–14:30', '14:40–15:30',
  '15:40–16:30', '16:40–17:30', '17:40–18:30', '18:35–19:25', '19:30–20:20', '20:25–21:15', '21:20–22:10',
]);

/** 一天的節數 */
export const PERIOD_COUNT = PERIOD_TIMES.length;

/** 週一到週五（課表與迷你課表顯示的範圍） */
export const WEEKDAYS = Object.freeze([1, 2, 3, 4, 5]);

/**
 * @param {number} day 1–7
 * @param {number} period 1–14
 */
export const slotKey = (day, period) => `${day}-${period}`;

/** @param {string} key */
export const parseSlotKey = key => key.split('-').map(Number);

/**
 * 把節次整理成連續區段：[1, 2, 3, 5] → [[1, 3], [5, 5]]
 * @param {number[]} periods
 * @returns {Array<[number, number]>}
 */
export function toRuns(periods) {
  if (!periods.length) return [];
  const sorted = [...periods].sort((a, b) => a - b);
  const runs = [];
  let from = sorted[0];
  let to = sorted[0];
  for (const p of sorted.slice(1)) {
    if (p === to + 1) {
      to = p;
    } else {
      runs.push([from, to]);
      from = to = p;
    }
  }
  runs.push([from, to]);
  return runs;
}

/**
 * 節次的時間資訊。
 * @param {number} period 1–14
 * @returns {{number: number, range: string, start: string}}
 */
export function periodInfo(period) {
  const range = PERIOD_TIMES[period - 1];
  return { number: period, range, start: range.split('–')[0] };
}

/**
 * 依星期分組並整理成連續區段，給「時段摘要」用。
 * @param {string[]} keys 時段鍵
 * @returns {Array<{day: number, runs: Array<[number, number]>}>}
 */
export function groupSlotsByDay(keys) {
  /** @type {Record<string, number[]>} */
  const byDay = {};
  for (const key of keys) {
    const [day, period] = parseSlotKey(key);
    (byDay[day] = byDay[day] || []).push(period);
  }
  return Object.keys(byDay)
    .sort()
    .map(day => ({ day: Number(day), runs: toRuns(byDay[day]) }));
}
