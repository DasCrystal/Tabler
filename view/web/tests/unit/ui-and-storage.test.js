import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryStore, createWebStore } from '../../src/js/infra/storage.js';
import { EggScores } from '../../src/js/model/EggScores.js';
import { PatternDirection } from '../../src/js/model/PatternDirection.js';
import { RESULTS_PAGE_SIZE, UiState } from '../../src/js/model/UiState.js';
import { USER_DATA_KEY, UserDataStore } from '../../src/js/model/UserDataStore.js';
import { makeModels } from './fixtures.js';

test('需要登入的頁面在未登入時顯示登入頁', () => {
  const ui = new UiState();
  ui.setView('plan');
  assert.equal(ui.pageFor(false), 'login');
  assert.equal(ui.pageFor(true), 'plan');
  ui.setView('iclass');
  assert.equal(ui.pageFor(false), 'iclass');
});

test('換頁：進 iClass 回到全部課程，查課結果回到第一段', () => {
  const ui = new UiState();
  ui.setIclassCourse('ethics');
  ui.showMore(100);
  assert.equal(ui.shown, RESULTS_PAGE_SIZE * 2);
  ui.setView('iclass');
  assert.equal(ui.iclassCourse, 'all');
  assert.equal(ui.shown, RESULTS_PAGE_SIZE);
  ui.showMore(13);
  assert.equal(ui.shown, 13);
});

test('強調動畫的標記：設定不通知、清掉不通知', () => {
  const ui = new UiState();
  let n = 0;
  ui.subscribe(() => n++);
  ui.mark({ flash: 'c1', bump: true });
  assert.equal(ui.hasMarks, true);
  ui.clearMarks();
  assert.equal(ui.hasMarks, false);
  assert.equal(n, 0);
});

test('詳細資料的分頁依課程記住，預設摘要', () => {
  const ui = new UiState();
  assert.equal(ui.detailTab('c1'), 'abs');
  ui.setDetailTab('c1', 'info');
  assert.equal(ui.detailTab('c1'), 'info');
  assert.equal(ui.detailTab('c2'), 'abs');
});

test('存檔格式與重構前相同（多了聯絡信箱）', () => {
  const store = createMemoryStore();
  const m = makeModels({ store });
  const repo = new UserDataStore(store);
  repo.save(m);
  const saved = JSON.parse(store.dump()[USER_DATA_KEY]);
  assert.deepEqual(Object.keys(saved), ['user', 'favs', 'plans', 'plan', 'email']);
  assert.equal(saved.user, 's');
  m.session.logout();
  repo.save(m);
  assert.equal(JSON.parse(store.dump()[USER_DATA_KEY]).user, null);
});

test('讀檔：沒有存檔＝第一次使用；重構前的存檔照樣讀得到', () => {
  assert.deepEqual(new UserDataStore(createMemoryStore()).load(), { loggedIn: true, favs: null, plans: null, plan: null, email: null });
  const old = { user: null, favs: ['c1'], plans: { '方案 A': ['c2'] }, plan: '方案 A' };
  const store = createMemoryStore({ [USER_DATA_KEY]: JSON.stringify(old) });
  assert.deepEqual(new UserDataStore(store).load(), { loggedIn: false, favs: ['c1'], plans: { '方案 A': ['c2'] }, plan: '方案 A', email: null });
  const broken = createMemoryStore({ [USER_DATA_KEY]: '{oops' });
  assert.equal(new UserDataStore(broken).load().favs, null);
});

test('自動存檔：課表、收藏、登入狀態一改就存', () => {
  const store = createMemoryStore();
  const m = makeModels({ store });
  const off = new UserDataStore(store).autoSave(m);
  m.plans.clear();
  assert.deepEqual(JSON.parse(store.dump()[USER_DATA_KEY]).plans['方案 A'], []);
  m.favorites.toggle('c5');
  assert.ok(JSON.parse(store.dump()[USER_DATA_KEY]).favs.includes('c5'));
  off();
  m.favorites.toggle('c6');
  assert.ok(!JSON.parse(store.dump()[USER_DATA_KEY]).favs.includes('c6'));
});

test('背景花紋方向：每次開啟往下一個方向，壞掉的值從 0 開始', () => {
  const store = createMemoryStore();
  assert.equal(new PatternDirection(store).step, 0);
  assert.equal(new PatternDirection(store).step, 1);
  const store7 = createMemoryStore({ bgstep: '7' });
  assert.equal(new PatternDirection(store7).step, 0);
  assert.equal(new PatternDirection(createMemoryStore({ bgstep: 'NaN' })).step, 0);
  const p = new PatternDirection(createMemoryStore());
  p.turn();
  assert.equal(p.angle, Math.PI / 4);
});

test('彩蛋最高分：破紀錄才存', () => {
  const store = createMemoryStore();
  const s = new EggScores(store);
  assert.equal(s.record('query', 3), 3);
  assert.equal(s.record('query', 2), 3);
  assert.equal(new EggScores(store).best('query'), 3);
  assert.equal(new EggScores(createMemoryStore({ 'egg-best': 'null' })).best('x'), 0);
});

test('瀏覽器儲存空間不能用時安靜略過', () => {
  const s = createWebStore({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } });
  assert.equal(s.read('a', 'fallback'), 'fallback');
  s.write('a', 1);
  const none = createWebStore(null);
  assert.equal(none.readText('a'), null);
});
