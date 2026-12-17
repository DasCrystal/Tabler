import { Controller } from './Controller.js';

/**
 * iClass 摘要（UC-09）：全部課程，或點進某一門課。
 */
export class IClassController extends Controller {
  actions() {
    return {
      'iclass.open': p => this.show(p.id),
      'iclass.all': () => this.show('all'),
    };
  }

  /** @param {string} id 課程 id 或 'all' */
  show(id) {
    this.m.ui.setIclassCourse(id);
    this.app.flush();
    this.view.scrollToTop();
  }

  /** @returns {import('../view/pages/IClassPage.js').IClassPageData} */
  pageData() {
    const { iclass, ui } = this.m;
    const summaries = iclass.summaries();
    const course = ui.iclassCourse === 'all' ? null : summaries.find(c => c.id === ui.iclassCourse) ?? null;
    return {
      course,
      courses: summaries,
      totalEvents: iclass.totalEvents(),
      digest: iclass.digest(course ? course.id : 'all'),
    };
  }
}
