import { NAV_ORDER } from '../model/UiState.js';
import { Controller } from './Controller.js';

/**
 * 換頁（UC-09 行動版跨系統切換）。
 *
 * 從底部導覽列換頁時，新舊頁面一起左右滑動；再點一次目前的頁面會捲回頂端，
 * 已經在頂端而且在 iClass 某門課裡，則回到全部課程。
 */
export class NavigationController extends Controller {
  actions() {
    return { 'nav.go': p => this.go(p) };
  }

  /**
   * @param {{v: string, source?: string}} p v：目標頁面；source 為 'bar' 表示從導覽列
   */
  go({ v, source }) {
    const { ui } = this.m;
    this.view.closeSheet();
    if (source === 'bar') {
      if (v === ui.view) {
        if (this.view.isScrolled()) this.view.scrollToTop({ smooth: true });
        else if (v === 'iclass' && ui.iclassCourse !== 'all') {
          this.app.slideNext(-1);
          ui.setIclassCourse('all');
        }
        return;
      }
      this.app.slideNext(NAV_ORDER.indexOf(v) > NAV_ORDER.indexOf(ui.view) ? 1 : -1);
    }
    ui.setView(v);
    this.app.flush();
    this.view.scrollToTop();
  }
}
