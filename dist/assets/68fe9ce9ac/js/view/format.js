/**
 * 把資料轉成畫面上的文字（呈現格式屬於 View）。
 */

/** 星期的中文（索引 1–7） */
export const DAY_NAMES = Object.freeze(['', '一', '二', '三', '四', '五', '六', '日']);

/**
 * 「週三 5–7 節」
 * @param {{day: number, runs: ReadonlyArray<readonly [number, number]>}} meeting
 */
export const meetingText = ({ day, runs }) => `週${DAY_NAMES[day]} ` + runs.map(([a, b]) => (a === b ? a : a + '–' + b)).join('、') + ' 節';

/**
 * 一門課的所有上課時間，以「、」連接。
 * @param {{meetings: ReadonlyArray<any>}} course
 */
export const timeText = course => (course.meetings.length ? course.meetings.map(meetingText).join('、') : '未排定');

/**
 * 課程對畢業門檻的貢獻說明。
 * @param {import('../model/GraduationAudit.js').Contribution} c
 */
export function contributionText(c) {
  switch (c.status) {
    case 'guest': return '登入後可看此課對畢業門檻的貢獻';
    case 'passed': return '已修畢，不重複計入';
    case 'complete': return `${c.category}已修滿`;
    default: return `可計入${c.category}，尚缺 ${c.need} 學分`;
  }
}

/**
 * 貢獻說明的文字色：可計入用「好消息」色，其餘用一般文字色。
 * @param {import('../model/GraduationAudit.js').Contribution} c
 */
export const contributionTone = c => (c.status === 'counts' ? 'ok' : 'mu');

/**
 * 下拉條件格子上顯示的值。
 * @param {string|string[]} value
 */
export function filterText(value) {
  if (!Array.isArray(value)) return value;
  if (!value.length) return '全部';
  return value.length === 1 ? value[0] : `${value[0]} 等 ${value.length} 項`;
}

/**
 * 「上課時段」格子上顯示的值。
 * @param {{mode: string, count: number, groups: Array<{day: number, runs: Array<[number, number]>}>}} time
 */
export function timeFilterText({ mode, count, groups }) {
  if (mode === 'free') return '只看我的空堂';
  if (mode === 'pick' && count) return groups.length > 2 ? `${count} 個時段` : groups.map(meetingText).join('；');
  return '不限';
}
