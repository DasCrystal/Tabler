import { DATA_UPDATED, FILTER_LABELS, FILTER_OPTIONS, SORT_OPTIONS, TERM, TERM_NAME } from '../model/codes.js';
import { searchCourses } from '../model/courseSearch.js';
import { PERIOD_COUNT, periodInfo } from '../model/schedule.js';
import { ALL } from '../model/SearchCriteria.js';
import { Controller } from './Controller.js';
import { courseCardData, planButtonState, planStats } from './viewData.js';

/** 詳細資料的分頁 */
const DETAIL_TABS = ['abs', 'note', 'info'];

/**
 * 查課（UC-05 查詢課程、UC-06 看畢業門檻貢獻）：搜尋與條件、結果分段載入、課程詳細資料。
 */
export class QueryController extends Controller {
  /** @param {import('./Controller.js').Context} ctx */
  constructor(ctx) {
    super(ctx);
    // 條件一改，結果就從第一段重新顯示
    this.m.criteria.subscribe(() => this.m.ui.resetPaging());
  }

  actions() {
    return {
      'query.select': p => this.openSelect(p),
      'query.choose': p => this.choose(p),
      'query.picker': () => this.openPicker(),
      'query.applyTime': p => this.applyTime(p),
      'query.keyword': p => this.m.criteria.setKeyword(p.value),
      'query.more': () => this.more(),
      'query.focusSlot': p => this.m.criteria.focusEmptySlot(+p.d, +p.p),
      'query.clearSlot': () => this.m.criteria.clearEmptySlot(),
      'course.open': p => this.openDetail(p),
      'course.tab': p => this.showTab(p),
      'course.search': p => this.searchFor(p),
    };
  }

  // ---------- 條件 ----------

  /** @param {{k: string}} p */
  openSelect({ k }) {
    this.view.openListbox(this.listboxData(k));
  }

  /**
   * 選了下拉選單的選項。多選條件點勾選框（或按空白鍵）是切換，選單保持開啟；其餘只選這一項。
   * @param {{key: string, value: string, toggle: boolean}} p
   */
  choose({ key, value, toggle }) {
    const { criteria } = this.m;
    if (key === 'sort') {
      criteria.setSort(value);
    } else if (toggle && criteria.isMulti(key)) {
      criteria.toggle(key, value);
      this.view.updateListbox(this.listboxData(key));
    } else {
      criteria.choose(key, value);
    }
  }

  openPicker() {
    const { criteria, session } = this.m;
    this.view.openSlotPicker({
      slots: [...criteria.slots],
      // 選過時段後改回不限，再打開時仍顯示上次選的時段
      mode: criteria.mode === 'all' && criteria.slots.length ? 'pick' : criteria.mode,
      loggedIn: session.isLoggedIn,
      periods: Array.from({ length: PERIOD_COUNT }, (_, i) => periodInfo(i + 1)),
    });
  }

  /** @param {{slots: string[], mode: 'all'|'free'|'pick'}} p */
  applyTime({ slots, mode }) {
    this.m.criteria.applyTime(slots, mode);
  }

  /**
   * 下拉選單的內容。
   * @param {string} key
   * @returns {import('../view/overlays/Popover.js').ListboxData}
   */
  listboxData(key) {
    const { criteria, catalog } = this.m;
    if (key === 'sort') {
      return { key, label: '排序', multi: false, note: '', options: SORT_OPTIONS.map(([value, text]) => ({ value, text, selected: criteria.sort === value })) };
    }
    const values = key === 'dept' ? catalog.departmentNames() : FILTER_OPTIONS[key];
    const multi = criteria.isMulti(key);
    const pairs = (multi ? [[ALL, '全部']] : []).concat(values.map(v => [v, v]));
    return {
      key,
      label: FILTER_LABELS[key],
      multi,
      note: key === 'term' ? `（原型僅有 ${TERM} 資料）` : '',
      options: pairs.map(([value, text]) => ({ value, text, selected: criteria.isSelected(key, value) })),
    };
  }

  // ---------- 結果 ----------

  /** 往下捲到底：再載入一段 */
  more() {
    const { ui } = this.m;
    if (ui.view !== 'query') return;
    const list = this.#search();
    if (ui.shown >= list.length) return;
    const from = ui.shown;
    ui.showMore(list.length);
    this.view.appendResults(list.slice(from, ui.shown).map(c => courseCardData(this.m, c)), ui.shown, list.length);
  }

  #search() {
    const { catalog, criteria, plans, session, audit } = this.m;
    return searchCourses({ catalog, criteria, plans, session, audit });
  }

  /** @returns {import('../view/pages/QueryPage.js').ResultsData} */
  resultsData() {
    const { criteria, ui } = this.m;
    const list = this.#search();
    const shown = Math.min(ui.shown, list.length);
    return {
      total: list.length,
      cards: list.slice(0, shown).map(c => courseCardData(this.m, c)),
      emptySlot: criteria.emptySlot,
      sortLabel: SORT_OPTIONS.find(([v]) => v === criteria.sort)?.[1] ?? '',
      emptyHint: criteria.mode !== 'all' ? 'time' : criteria.grade.length ? 'grade' : '',
    };
  }

  /** @returns {import('../view/pages/QueryPage.js').QueryPageData} */
  pageData() {
    const m = this.m;
    const { criteria, catalog, session, plans, ui } = m;
    /** @type {Record<string, {label: string, value: string|string[]}>} */
    const filters = {};
    for (const key of ['term', 'dept', 'sys', 'grade', 'type']) filters[key] = { label: FILTER_LABELS[key], value: criteria.valueFor(key) };
    return {
      termName: TERM_NAME,
      total: catalog.size,
      keyword: criteria.keyword,
      filters,
      time: { mode: criteria.mode, count: criteria.slots.length, groups: criteria.slotGroups() },
      dataUpdated: DATA_UPDATED,
      results: this.resultsData(),
      mini: session.isLoggedIn
        ? { planName: plans.activeName, stats: planStats(m), courses: plans.courses(), flash: ui.flash }
        : null,
    };
  }

  // ---------- 詳細資料 ----------

  /** @param {{id: string}} p */
  openDetail({ id }) {
    const course = this.m.catalog.get(id);
    if (!course) return;
    this.view.openCourseDetail({ course, tab: this.m.ui.detailTab(id), action: planButtonState(this.m, id) });
  }

  /** @param {{id: string, tab: string}} p */
  showTab({ id, tab }) {
    const course = this.m.catalog.get(id);
    if (!course || !DETAIL_TABS.includes(tab)) return;
    this.m.ui.setDetailTab(id, tab);
    this.view.showDetailTab(course, tab);
  }

  /**
   * 在詳細資料點了班級、教師或教室：直接用它搜尋。
   * @param {{kw: string}} p
   */
  searchFor({ kw }) {
    this.view.closeSheet();
    this.m.ui.setView('query');
    this.m.criteria.searchFor(kw);
    this.app.flush();
    this.view.scrollToTop();
    this.view.toast(`已用「${kw}」搜尋`);
  }
}
