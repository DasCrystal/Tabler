import { coursesForEmptySlot } from '../model/courseSearch.js';
import { PERIOD_COUNT, PERIOD_TIMES, periodInfo, WEEKDAYS } from '../model/schedule.js';
import { DAY_NAMES, timeText } from '../view/format.js';
import { Controller } from './Controller.js';
import { exportText, planStats } from './viewData.js';

/**
 * 預選課表（UC-08 預選課模擬）：加入、移除、換班、方案管理、空堂找課、匯出課號。
 */
export class PlanController extends Controller {
  actions() {
    return {
      'plan.add': p => this.add(p),
      'plan.remove': p => this.remove(p),
      'plan.clear': () => this.clear(),
      'plan.select': p => this.select(p),
      'plan.duplicate': () => this.duplicate(),
      'plan.delete': () => this.deleteActive(),
      'plan.move': p => this.openMove(p),
      'plan.swap': p => this.swap(p),
      'plan.drop': p => this.drop(p),
      'plan.day': p => this.m.ui.setMobileDay(+p.v),
      'plan.emptySlot': p => this.openEmptySlot(p),
      'plan.copy': () => this.copy(),
    };
  }

  /** @param {{id: string}} p */
  add({ id }) {
    const r = this.m.plans.add(id);
    if (!r) return;
    this.m.ui.mark({ flash: id, bump: true });
    const cf = r.conflicts;
    this.notice(cf.length ? `已加入 ${r.course.name}，與 ${cf[0].name} 衝堂` : `已加入 ${r.course.name}`);
  }

  /** @param {{id: string}} p */
  remove({ id }) {
    const course = this.m.catalog.get(id);
    if (!course) return;
    this.m.plans.remove(id);
    this.m.ui.mark({ bump: true });
    this.notice(`已移除 ${course.name}`);
  }

  clear() {
    this.m.plans.clear();
    this.m.ui.mark({ bump: true });
    this.notice(`${this.m.plans.activeName}已清空`);
  }

  /** @param {{v: string}} p */
  select({ v }) {
    this.m.plans.select(v);
    this.m.ui.mark({ bump: true });
  }

  duplicate() {
    const name = this.m.plans.duplicateActive();
    this.notice(`已建立${name}`);
  }

  deleteActive() {
    const name = this.m.plans.deleteActive();
    if (name) this.notice(`已刪除${name}`);
  }

  /**
   * 換班選單：同科目的其他班（標出換過去會不會衝堂），或從課表移除。
   * @param {{id: string}} p
   */
  openMove({ id }) {
    const { catalog, plans } = this.m;
    const course = catalog.get(id);
    if (!course) return;
    const others = plans.courses().filter(x => x.id !== id);
    this.view.openMoveMenu({
      course,
      alternatives: catalog.otherSections(course).map(a => ({ course: a, conflict: plans.conflictsOf(a, others).length > 0 })),
    });
  }

  /** @param {{from: string, to: string}} p */
  swap({ from, to }) {
    const r = this.m.plans.swap(from, to);
    if (!r) return;
    this.m.ui.mark({ flash: to, bump: true });
    const cf = r.conflicts;
    this.notice(`${r.from.name} 改為 ${r.to.className}（${timeText(r.to)}）${cf.length ? '，仍與 ' + cf[0].name + ' 衝堂' : ''}`);
  }

  /**
   * 週課表拖曳放下：那一格是同科目某班開始上課的時間就換過去，否則放回原位。
   * @param {{id: string, d: string, p: string}} p
   */
  drop({ id, d, p }) {
    const { catalog } = this.m;
    const course = catalog.get(id);
    if (!course) return;
    const day = +d;
    const period = +p;
    const alt = catalog.sectionStartingAt(course, day, period);
    if (alt && alt.id !== id) this.swap({ from: id, to: alt.id });
    else if (!alt) this.view.toast(`${course.name} 在週${DAY_NAMES[day]}第 ${period} 節沒有開課，已放回原位`);
  }

  /**
   * 點空堂：列出那一節可修、不衝堂的本系與通識課。
   * @param {{d: string, p: string}} p
   */
  openEmptySlot({ d, p }) {
    const { catalog, plans, audit, session } = this.m;
    const day = +d;
    const period = +p;
    const homeDeptCode = session.student.deptCode;
    const list = coursesForEmptySlot({ catalog, plans, audit, homeDeptCode }, day, period);
    this.view.openEmptySlot({
      day, period, range: PERIOD_TIMES[period - 1],
      items: list.map(course => ({ course, contribution: audit.contributionOf(course) })),
    });
  }

  copy() {
    const text = exportText(this.m.plans.courses());
    this.#copy(text, '已複製課號，可貼到選課系統');
  }

  /**
   * @param {string} text
   * @param {string} success
   */
  #copy(text, success) {
    copyWithFallback(this.view, text, success);
  }

  /** @returns {import('../view/pages/PlanPage.js').PlanPageData & {dropTargets: Record<string, Record<string, number>>}} */
  pageData() {
    const m = this.m;
    const { plans, audit, ui, catalog } = m;
    const courses = plans.courses();
    /** @type {Record<string, Record<string, number>>} */
    const dropTargets = {};
    for (const c of courses) dropTargets[c.id] = catalog.dropTargets(c);
    return {
      planName: plans.activeName,
      planNames: plans.names(),
      courses,
      credits: plans.credits(),
      stats: planStats(m),
      periods: Array.from({ length: PERIOD_COUNT }, (_, i) => periodInfo(i + 1)),
      mobileDay: ui.mobileDay,
      dayTabs: WEEKDAYS.map(day => ({ day, count: plans.countOn(day), conflict: plans.hasConflictOn(day) })),
      progress: audit.progress(courses),
      exportText: exportText(courses),
      canDelete: plans.names().length > 1,
      flash: ui.flash,
      dropTargets,
    };
  }
}

/**
 * 複製文字，成功顯示 success；瀏覽器不允許時改為選取課號清單，請使用者自己複製。
 * @param {import('../view/AppView.js').AppView} view
 * @param {string} text
 * @param {string} success
 */
export function copyWithFallback(view, text, success) {
  return view.copyText(text).then(result => {
    view.toast(result === 'copied' ? success : result === 'selected' ? '已選取課號，請按複製' : '無法自動複製，請手動選取');
  });
}
