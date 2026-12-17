import { Controller } from './Controller.js';
import { copyWithFallback } from './PlanController.js';
import { exportText } from './viewData.js';

/**
 * 我的最愛（UC-07 收藏課程）：收藏、兩步移除、全部加入課表、複製課號。
 */
export class FavoritesController extends Controller {
  actions() {
    return {
      'fav.toggle': p => this.toggle(p),
      'fav.pend': p => this.m.favorites.markPending(p.id),
      'fav.undo': p => this.m.favorites.undoPending(p.id),
      'fav.confirmPurge': () => this.confirmPurge(),
      'fav.purge': () => this.purge(),
      'fav.addAll': () => this.addAll(),
      'fav.copy': () => this.copy(),
    };
  }

  /** @param {{id: string}} p */
  toggle({ id }) {
    const { favorites, session, catalog, ui } = this.m;
    if (!session.isLoggedIn) {
      this.view.toast('登入後才能收藏');
      return;
    }
    const course = catalog.get(id);
    if (!course) return;
    const on = favorites.toggle(id);
    ui.mark({ pop: on ? id : null });
    this.notice(on ? `已收藏 ${course.name}` : '已取消收藏');
  }

  /** 永久移除前先確認 */
  confirmPurge() {
    const { favorites, catalog } = this.m;
    const items = favorites.pendingIds().map(id => catalog.get(id)).filter(Boolean).map(c => ({ name: c.name, className: c.className }));
    this.view.openPurgeConfirm({ items });
  }

  purge() {
    const n = this.m.favorites.purgePending();
    this.notice(`已移除 ${n} 門收藏`);
  }

  /** 把沒有待移除的收藏都加進目前方案（同科目的其他班會被換掉） */
  addAll() {
    const { favorites, plans, ui } = this.m;
    let added = 0;
    for (const id of favorites.liveIds()) {
      if (!plans.has(id)) {
        plans.add(id);
        added++;
      }
    }
    if (added) ui.mark({ bump: true });
    this.notice(added ? `已把 ${added} 門收藏加入${plans.activeName}` : '收藏的課都已在課表中');
  }

  copy() {
    const { favorites, catalog } = this.m;
    const courses = favorites.liveIds().map(id => catalog.get(id)).filter(Boolean);
    copyWithFallback(this.view, exportText(courses), '已複製收藏課號');
  }

  /** @returns {import('../view/pages/FavoritesPage.js').FavoritesPageData} */
  pageData() {
    const { favorites, plans, audit } = this.m;
    return {
      items: favorites.courses().map(course => ({
        course,
        pending: favorites.isPending(course.id),
        inPlan: plans.has(course.id),
        conflict: plans.conflictsOf(course)[0]?.name ?? null,
        contribution: audit.contributionOf(course),
      })),
      liveCount: favorites.courses().filter(c => !favorites.isPending(c.id)).length,
      pendingCount: favorites.pendingIds().length,
    };
  }
}
