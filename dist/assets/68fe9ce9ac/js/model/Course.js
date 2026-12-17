import { DEPARTMENT_NAMES, SYSTEM_NAMES } from './codes.js';
import { slotKey, toRuns } from './schedule.js';

/**
 * @typedef {object} Meeting 一次上課（某一天的節次與教室）
 * @property {number} day 星期 1–7
 * @property {number[]} periods 節次
 * @property {string} room 教室（可能為空字串）
 * @property {Array<[number, number]>} runs 連續節次區段
 */

/**
 * @typedef {object} Segment 課表上的一個方塊
 * @property {number} day
 * @property {number} from 起始節
 * @property {number} to 結束節
 * @property {string} room
 */

/**
 * @typedef {object} Course 課程（建立後不可修改）
 * @property {string} id 'c' + 資料表列號
 * @property {string} code 科目代碼
 * @property {string} group 班組
 * @property {string} className 開課班級
 * @property {string} name 課名
 * @property {string} englishName 英文課名
 * @property {string} deptCode 開課系所代碼
 * @property {number} grade 年級
 * @property {string} type 課別（專業必修、通識選修…）
 * @property {number} credits 學分
 * @property {number} enrolled 修課人數
 * @property {string} weeks 上課週次
 * @property {string} weeklyHours 每週時數
 * @property {string} teacher 授課教師（原文）
 * @property {string[]} teachers 授課教師（逐一拆開）
 * @property {Meeting[]} meetings
 * @property {string} note 課表備註
 * @property {string} abstract 課程摘要
 * @property {string} deptName 系所名稱
 * @property {string} system 學制
 * @property {string[]} slotKeys 佔用的所有時段鍵
 * @property {string[]} rooms 不重複的教室
 * @property {string} roomSummary 教室摘要（以「、」連接，沒有教室時為「未定」）
 * @property {string[]} roomTokens 教室逐一拆開（給「點了變成搜尋條件」用）
 * @property {Segment[]} segments 課表方塊
 */

/**
 * 把資料表的一列轉成課程。
 * 欄位順序：科目代碼、班組、班級、課名、英文課名、系所代碼、年級、課別、學分、人數、週次、時數、教師、上課時間、備註、摘要。
 * @param {any[]} row
 * @param {number} index 列號
 * @returns {Course}
 */
export function createCourse(row, index) {
  const [code, group, className, name, englishName, deptCode, grade, type, credits, enrolled,
    weeks, weeklyHours, teacher, rawMeetings, note, abstract] = row;
  const meetings = rawMeetings.map(([day, periods, room]) => Object.freeze({
    day,
    periods: Object.freeze([...periods]),
    room: room || '',
    runs: Object.freeze(toRuns(periods)),
  }));
  const rooms = [...new Set(meetings.map(m => m.room).filter(Boolean))];
  const roomTokens = [...new Set(meetings.flatMap(m => m.room.split(/[,，、\s]+/)).filter(Boolean))];
  return Object.freeze({
    id: 'c' + index,
    code, group, className, name, englishName, deptCode, grade, type, credits, enrolled,
    weeks, weeklyHours, teacher,
    teachers: Object.freeze(teacher.split(/[、,，]/).map(x => x.trim()).filter(Boolean)),
    meetings: Object.freeze(meetings),
    note, abstract,
    deptName: DEPARTMENT_NAMES[deptCode.slice(0, 2)] || ('系所 ' + deptCode),
    system: SYSTEM_NAMES[deptCode[3]] || '其他',
    slotKeys: Object.freeze(meetings.flatMap(m => m.periods.map(p => slotKey(m.day, p)))),
    rooms: Object.freeze(rooms),
    roomSummary: rooms.join('、') || '未定',
    roomTokens: Object.freeze(roomTokens),
    segments: Object.freeze(meetings.flatMap(m => m.runs.map(([from, to]) => Object.freeze({ day: m.day, from, to, room: m.room })))),
  });
}

/**
 * 第一次上課的排序值（星期 × 100 + 最早節次），沒有上課時間排最後。
 * @param {Course} course
 */
export function firstMeetingOrder(course) {
  const m = course.meetings[0];
  return m ? m.day * 100 + Math.min(...m.periods) : 999;
}

/**
 * 匯出到選課系統的一行：「科目代碼 班組 課名」。
 * @param {Course} course
 */
export function exportLine(course) {
  return `${course.code} ${course.group} ${course.name}`;
}

/**
 * 兩門課是否有共同的時段。
 * @param {Course} a
 * @param {Course} b
 */
export function overlaps(a, b) {
  return b.slotKeys.some(k => a.slotKeys.includes(k));
}
