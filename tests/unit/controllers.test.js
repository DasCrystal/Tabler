/**
 * Controller 與畫面更新規則：用假 View 組出整個應用程式，模擬 View 送出的動作。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL } from '../../src/js/model/SearchCriteria.js';
import { RESULTS_PAGE_SIZE } from '../../src/js/model/UiState.js';
import { makeApp } from './fakeView.js';
import { course } from './fixtures.js';

/** 等 Promise（例如複製到剪貼簿）處理完 */
const settle = () => new Promise(resolve => setImmediate(resolve));

test('開啟時畫出查課頁', () => {
  const { view } = makeApp();
  assert.equal(view.screen.template, 'query');
  assert.equal(view.screen.page, 'query');
  assert.equal(view.screen.data.results.cards.length, RESULTS_PAGE_SIZE);
});

test('一個動作改了好幾個 Model，畫面只重畫一次，訊息在重畫之後', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('auth.logout');
  view.log.length = 0;
  dispatch('auth.guest'); // 改了 session、ui（頁面）、criteria（時段條件）
  assert.equal(view.count('render'), 1);
  assert.equal(view.count('renderBar'), 1);
  assert.deepEqual(view.log.map(c => c[0]).filter(n => n === 'render' || n === 'toast'), ['render', 'toast']);
  assert.equal(view.toasts.at(-1), '以訪客身分查課，登入後才能收藏與排課');
  assert.equal(models.criteria.mode, 'all');
});

test('輸入關鍵字只重畫查課結果，不重建輸入框', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('query.keyword', { value: '倫理' });
  assert.equal(view.count('render'), 0);
  assert.equal(view.count('renderResults'), 1);
  const [data] = view.last('renderResults');
  assert.ok(data.total > 0 && data.total < models.catalog.size);
  assert.ok(data.cards.every(c => c.course.name.includes('倫理') || JSON.stringify(c.course).includes('倫理')));
});

test('切換詳細資料分頁與載入更多結果不重畫整頁', () => {
  const { view, dispatch, models } = makeApp();
  const id = view.screen.data.results.cards[0].course.id;
  dispatch('course.open', { id });
  assert.equal(view.last('openCourseDetail')[0].course.id, id);
  dispatch('course.tab', { id, tab: 'note' });
  assert.equal(view.last('showDetailTab')[1], 'note');
  assert.equal(models.ui.detailTab(id), 'note');
  dispatch('course.tab', { id, tab: 'nope' });
  assert.equal(view.count('showDetailTab'), 1);

  const total = view.screen.data.results.total;
  dispatch('query.more');
  const [cards, shown, all] = view.last('appendResults');
  assert.equal(cards.length, Math.min(RESULTS_PAGE_SIZE, total - RESULTS_PAGE_SIZE));
  assert.equal(shown, Math.min(RESULTS_PAGE_SIZE * 2, total));
  assert.equal(all, total);
  assert.equal(view.count('render'), 0);
});

test('改查課條件，結果回到第一段', () => {
  const { dispatch, models } = makeApp();
  dispatch('query.more');
  assert.equal(models.ui.shown, RESULTS_PAGE_SIZE * 2);
  dispatch('query.choose', { key: 'grade', value: ALL });
  assert.equal(models.ui.shown, RESULTS_PAGE_SIZE);
});

test('多選條件點勾選框：切換並更新選單；單選與排序：直接選定', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('query.select', { k: 'dept' });
  const [box] = view.last('openListbox');
  assert.equal(box.multi, true);
  assert.equal(box.options[0].value, ALL);
  dispatch('query.choose', { key: 'dept', value: '資訊管理系', toggle: true });
  assert.ok(models.criteria.isSelected('dept', '資訊管理系'));
  assert.equal(view.count('updateListbox'), 1);
  assert.ok(view.last('updateListbox')[0].options.find(o => o.value === '資訊管理系').selected);

  dispatch('query.choose', { key: 'sort', value: 'grad' });
  assert.equal(models.criteria.sort, 'grad');
  assert.equal(view.count('updateListbox'), 1);

  dispatch('query.select', { k: 'term' });
  assert.equal(view.last('openListbox')[0].note, '（原型僅有 115-1 資料）');
});

test('在詳細資料點教師：關閉彈窗、回查課頁並用它搜尋', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('nav.go', { v: 'plan' });
  dispatch('course.search', { kw: '柳舒祥' });
  assert.equal(models.ui.view, 'query');
  assert.equal(models.criteria.keyword, '柳舒祥');
  assert.ok(view.count('closeSheet') >= 1);
  assert.equal(view.toasts.at(-1), '已用「柳舒祥」搜尋');
  assert.ok(view.screen.data.results.cards.every(c => c.course.teachers.some(t => t.includes('柳舒祥'))));
});

test('加入課表：閃一下的標記在動畫時間後清掉，不另外重畫', () => {
  const { view, dispatch, models, timers } = makeApp();
  const c = course('生理學', '');
  dispatch('plan.add', { id: c.id });
  assert.ok(models.plans.has(c.id));
  assert.equal(view.count('render'), 1);
  assert.equal(view.toasts.at(-1).startsWith(`已加入 ${c.name}`), true);
  assert.equal(models.ui.flash, c.id);
  assert.ok(timers.length > 0);
  timers.splice(0).forEach(fn => fn());
  assert.equal(models.ui.hasMarks, false);
  assert.equal(view.count('render'), 1);
});

test('導覽列：換頁帶方向；再點目前頁面捲回頂端或回到 iClass 全部課程', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('nav.go', { v: 'iclass', source: 'bar' });
  assert.deepEqual(view.last('render')[1], { viewChanged: true, slide: 1 });
  dispatch('nav.go', { v: 'query', source: 'bar' });
  assert.deepEqual(view.last('render')[1], { viewChanged: true, slide: -1 });

  dispatch('nav.go', { v: 'iclass', source: 'bar' });
  const id = models.iclass.summaries()[0].id;
  dispatch('iclass.open', { id });
  assert.equal(models.ui.iclassCourse, id);

  view.scrolled = true;
  const renders = view.count('render');
  dispatch('nav.go', { v: 'iclass', source: 'bar' });
  assert.deepEqual(view.last('scrollToTop'), [{ smooth: true }]);
  assert.equal(view.count('render'), renders);

  view.scrolled = false;
  dispatch('nav.go', { v: 'iclass', source: 'bar' });
  assert.equal(models.ui.iclassCourse, 'all');
  assert.deepEqual(view.last('render')[1], { viewChanged: false, slide: -1 });
});

test('未登入開啟需要登入的頁面：顯示登入表單與原因', () => {
  const { view, dispatch } = makeApp({ loggedIn: false });
  dispatch('nav.go', { v: 'plan' });
  assert.equal(view.screen.template, 'login');
  assert.equal(view.screen.view, 'plan');
  assert.equal(view.screen.data.message, '登入後才能排預選課表。');
});

test('登入：欄位錯誤顯示在表單，成功後回到查課', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('nav.go', { v: 'account' });
  dispatch('auth.logout');
  assert.equal(view.screen.template, 'login');
  dispatch('auth.login', { id: ' ', password: 'x' });
  assert.deepEqual(view.last('showFormError'), ['login', '請輸入學號或教職員編號']);
  dispatch('auth.login', { id: '111123045', password: '' });
  assert.deepEqual(view.last('showFormError'), ['login', '請輸入密碼']);
  dispatch('auth.login', { id: '111123045', password: 'x' });
  assert.equal(models.session.isLoggedIn, true);
  assert.equal(view.screen.template, 'query');
  assert.equal(view.toasts.at(-1), '已登入 林小安');
});

test('帳號：信箱格式錯誤、儲存成功、密碼檢查', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('account.email', { value: 'nope' });
  assert.equal(view.last('showFormError')[0], 'email');
  dispatch('account.email', { value: 'xiaoan@mail.example' });
  assert.equal(models.session.email, 'xiaoan@mail.example');
  assert.equal(view.toasts.at(-1), '聯絡信箱已儲存');
  dispatch('account.password', { current: 'a', next: 'newpass123', confirm: 'newpass124' });
  assert.equal(view.last('showFormError')[0], 'pw');
  dispatch('account.password', { current: 'a', next: 'newpass123', confirm: 'newpass123' });
  assert.equal(view.count('resetPasswordForm'), 1);
  assert.equal(view.toasts.at(-1), '密碼已更新（原型：不會真的變更密碼）');
});

test('訪客收藏：提示登入，不改收藏', () => {
  const { view, dispatch, models } = makeApp({ loggedIn: false });
  const before = models.favorites.count;
  dispatch('fav.toggle', { id: course('生理學').id });
  assert.equal(view.toasts.at(-1), '登入後才能收藏');
  assert.equal(models.favorites.count, before);
});

test('收藏全部加入：有新加入才重畫；都已在課表中只顯示訊息', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('nav.go', { v: 'favs' });
  view.log.length = 0;
  dispatch('fav.addAll');
  assert.match(view.toasts.at(-1), /^已把 \d+ 門收藏加入方案 A$/);
  assert.equal(view.count('render'), 1);
  assert.ok(models.favorites.liveIds().every(id => models.plans.has(id)));
  dispatch('fav.addAll');
  assert.equal(view.toasts.at(-1), '收藏的課都已在課表中');
  assert.equal(view.count('render'), 1);
});

test('收藏：標記待移除、確認後永久移除', () => {
  const { view, dispatch, models } = makeApp();
  const [a, b] = models.favorites.liveIds();
  dispatch('fav.pend', { id: a });
  dispatch('fav.pend', { id: b });
  dispatch('fav.undo', { id: b });
  dispatch('fav.confirmPurge');
  assert.equal(view.last('openPurgeConfirm')[0].items.length, 1);
  dispatch('fav.purge');
  assert.equal(models.favorites.has(a), false);
  assert.equal(models.favorites.has(b), true);
  assert.equal(view.toasts.at(-1), '已移除 1 門收藏');
});

test('週課表拖曳：放到同科目其他班開始的格子就換班，否則放回原位', () => {
  const { view, dispatch, models } = makeApp();
  const a = models.plans.courses().find(c => c.name === '病理學');
  assert.ok(a, '示範課表有病理學');
  const alt = models.catalog.otherSections(a).find(o => o.segments.length === 1);
  const seg = alt.segments[0];

  dispatch('plan.drop', { id: a.id, d: '3', p: '9' });
  assert.equal(view.toasts.at(-1), `${a.name} 在週三第 9 節沒有開課，已放回原位`);
  assert.ok(models.plans.has(a.id));

  const own = a.segments[0];
  const toasts = view.toasts.length;
  dispatch('plan.drop', { id: a.id, d: String(own.day), p: String(own.from) });
  assert.equal(view.toasts.length, toasts, '放回自己的位置：什麼都不做');

  const first = models.catalog.sectionStartingAt(a, seg.day, seg.from);
  dispatch('plan.drop', { id: a.id, d: String(seg.day), p: String(seg.from) });
  assert.ok(models.plans.has(first.id));
  assert.equal(models.plans.has(a.id), false);
  assert.match(view.toasts.at(-1), new RegExp(`^${a.name} 改為 ${first.className}`));
});

test('複製課號：成功、只能選取、失敗各有訊息', async () => {
  const { view, dispatch, models } = makeApp();
  dispatch('plan.copy');
  await settle();
  const [text] = view.last('copyText');
  assert.equal(text.split('\n').length, models.plans.courses().length);
  assert.equal(view.toasts.at(-1), '已複製課號，可貼到選課系統');
  view.copyResult = 'selected';
  dispatch('plan.copy');
  await settle();
  assert.equal(view.toasts.at(-1), '已選取課號，請按複製');
  view.copyResult = 'failed';
  dispatch('fav.copy');
  await settle();
  assert.equal(view.toasts.at(-1), '無法自動複製，請手動選取');
});

test('方案：複製成新方案用沒用過的字母，刪除後回到第一個方案', () => {
  const { view, dispatch, models } = makeApp();
  dispatch('plan.duplicate');
  assert.equal(models.plans.activeName, '方案 C');
  assert.equal(view.toasts.at(-1), '已建立方案 C');
  dispatch('plan.select', { v: '方案 B' });
  dispatch('plan.delete');
  assert.deepEqual(models.plans.names(), ['方案 A', '方案 C']);
  dispatch('plan.duplicate');
  assert.equal(models.plans.activeName, '方案 B', '補上刪掉的字母，不覆蓋既有方案');
  assert.deepEqual(models.plans.names().sort(), ['方案 A', '方案 B', '方案 C']);
});

test('彩蛋：進行中暫停重畫，離開後補畫；結束後要等一下才能重新開始', () => {
  let now = 0;
  const { view, dispatch, models } = makeApp({ now: () => now });
  dispatch('egg.toggle');
  assert.equal(view.count('egg.start'), 1);
  assert.equal(view.count('egg.show'), 1);
  const game = view.egg.game;

  // 進行中改了資料（例如系統切換深色）：先不重畫
  dispatch('plan.clear');
  assert.equal(view.count('render'), 0);

  dispatch('egg.frame', { dt: 0.016, drag: null });
  game.addPoint();
  game.addPoint();
  game.addPoint();
  assert.deepEqual(view.last('egg.setScore'), [3, 3]);
  assert.equal(models.eggScores.best('query'), 3);

  dispatch('egg.pause');
  assert.deepEqual(view.last('egg.setPaused'), [true]);
  dispatch('egg.resume');
  assert.deepEqual(view.last('egg.setPaused'), [false]);

  now = 1000;
  game.end();
  assert.deepEqual(view.last('egg.setOver'), [true]);
  now = 1300;
  dispatch('egg.restart');
  assert.equal(view.count('egg.show'), 1, '剛結束不能馬上重新開始');
  now = 1700;
  dispatch('egg.restart');
  assert.equal(view.count('egg.show'), 2);
  assert.deepEqual(view.last('egg.setScore'), [0, null]);

  dispatch('egg.exit');
  assert.equal(view.count('egg.stop'), 1);
  assert.equal(view.count('render'), 1, '離開後補畫進行中的變更');
  assert.equal(models.plans.courses().length, 0);
});

test('彩蛋依頁面選遊戲：未登入開課表顯示登入頁，玩的是登入頁的遊戲；再點一次離開', () => {
  const { view, dispatch } = makeApp({ loggedIn: false });
  dispatch('nav.go', { v: 'plan' });
  dispatch('egg.toggle');
  assert.deepEqual(view.last('egg.show'), ['BreakoutGame']);
  assert.deepEqual(view.last('egg.start'), [{ hint: '左右滑動帶著擋板移動，點一下發球' }]);
  dispatch('egg.toggle');
  assert.equal(view.count('egg.stop'), 1);
});
