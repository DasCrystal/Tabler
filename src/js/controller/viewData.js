import { CREDIT_CAP } from '../model/PlanBook.js';
import { exportLine } from '../model/Course.js';

/**
 * 多個頁面共用的畫面資料。
 * @typedef {import('./Controller.js').Models} Models
 * @typedef {import('../model/Course.js').Course} Course
 */

/**
 * 預選課表統計：門數、學分、衝堂節數。
 * @param {Models} m
 */
export function planStats(m) {
  return {
    count: m.plans.courses().length,
    credits: m.plans.credits(),
    cap: CREDIT_CAP,
    conflicts: m.plans.conflictCount(),
    bump: m.ui.bump,
  };
}

/**
 * 加入課表按鈕的狀態。
 * @param {Models} m
 * @param {string} id
 */
export function planButtonState(m, id) {
  return { id, loggedIn: m.session.isLoggedIn, inPlan: m.plans.has(id) };
}

/**
 * 一張課程卡片的資料。
 * @param {Models} m
 * @param {Course} course
 * @returns {import('../view/components/courseCard.js').CourseCardData}
 */
export function courseCardData(m, course) {
  const loggedIn = m.session.isLoggedIn;
  return {
    course,
    fav: m.favorites.has(course.id),
    pop: m.ui.pop === course.id,
    inPlan: m.plans.has(course.id),
    loggedIn,
    conflicts: loggedIn ? m.plans.conflictsOf(course).map(x => x.name) : [],
    contribution: m.audit.contributionOf(course),
  };
}

/**
 * 匯出到選課系統的課號清單（一行一門）。
 * @param {Course[]} courses
 */
export function exportText(courses) {
  return courses.map(exportLine).join('\n');
}
