import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { operations } from '../../../controller/protocol/operations.js';
import { createController } from '../../../controller/frontend/controller.js';
import { createHttpsGateway } from '../../../controller/frontend/https.js';
import { DEMO_PLAN } from '../demo.js';
import { createFrontendModel } from '../index.js';
import { createStore } from '../store.js';
import { createVault } from '../vault.js';
import { hasGo, startBackend, validate } from '../../../tests/support/backend.js';

// 前端 Model ＋ Controller ＋ 真的後端 Model（開發伺服器）。
// 每個前端操作的輸出（包含錯誤）都記下來，最後用定義檔檢查格式。

const skip = !hasGo() && '沒有 Go，無法啟動後端';
let backend;
const records = [];
let online = true;

/** 一台裝置：自己的儲存空間、Controller 與前端 Model */
function device({ now = () => new Date(2026, 8, 16, 10, 0), store = createStore({ backing: null }), cache = new Map() } = {}) {
  const https = createHttpsGateway({
    operations,
    base: backend.url,
    fetch: (url, init) => (online ? fetch(url, init) : Promise.reject(new TypeError('Failed to fetch'))),
    cache: {
      get: async (op, input) => cache.get(op + JSON.stringify(input)) ?? null,
      put: async (op, input, body) => void cache.set(op + JSON.stringify(input), body),
    },
  });
  const vault = createVault({ store, keys: memoryKeys(), passkeys: null, now });
  const controller = createController({ operations, backend: https, frontend: ({ call }) => createFrontendModel({ call, store, vault, now }) });
  const call = async (op, input) => {
    try {
      const out = await controller.call(op, input);
      if (operations[op].model === 'frontend') records.push({ op, status: 200, body: out });
      return out;
    } catch (e) {
      if (operations[op].model === 'frontend' && e.status) records.push({ op, status: e.status, body: e.toJSON() });
      throw e;
    }
  };
  return { call, store, cache };
}

function memoryKeys() {
  const m = new Map();
  return { get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async k => void m.delete(k) };
}

before(async () => {
  if (!skip) backend = await startBackend();
});
after(() => backend?.stop());

test('首頁：今天的課、預選、待辦、補課、收藏、門檻與公告一次給齊', { skip }, async () => {
  const { call } = device();
  const home = await call('getHome');
  assert.equal(home.date, '2026-09-16');
  assert.equal(home.profile.name, '林小安');
  assert.equal(home.profile.deptName, '護理系');
  assert.equal(home.offline, false);
  assert.deepEqual([home.today.label, home.today.day], ['今天', 3]);
  for (const c of home.today.classes) assert.ok(c.name && c.start && c.from <= c.to);
  assert.ok(home.today.classes.filter(c => c.next).length <= 1);
  assert.deepEqual([home.plan.count, home.plan.credits, home.plan.conflictSlots.length], [5, 13, 4]);
  assert.ok(home.plan.usedSlots.length > 10);
  assert.equal(home.week.length, 5);
  assert.equal(home.todos.open, 6);
  assert.equal(home.favorites.count, 3);
  assert.equal(home.favorites.top.length, 3);
  assert.deepEqual(home.grad.rows.map(r => r.category), ['專業必修', '專業選修', '通識', '自由選修']);
  assert.ok(home.feed.unread > 0 && home.feed.top.length > 0 && home.feed.top.length <= 3);
  assert.equal(home.term.term, '1151');
});

test('首頁今天的課：衝堂標示照課表檢查算出的衝堂時段', { skip }, async () => {
  // 示範課表在週四有衝堂
  const { call } = device({ now: () => new Date(2026, 8, 17, 8, 0) });
  const home = await call('getHome');
  assert.equal(home.today.day, 4);
  const slots = new Set(home.plan.conflictSlots);
  const clashing = home.today.classes.filter(c => c.clash);
  assert.ok(clashing.length >= 2, '週四應該有兩門以上的課標成衝堂');
  for (const c of home.today.classes) {
    const hit = Array.from({ length: c.to - c.from + 1 }, (_, k) => `4-${c.from + k}`).some(k => slots.has(k));
    assert.equal(c.clash, hit, `${c.name} 的衝堂標示要和課表檢查一致`);
  }
});

test('週末時首頁顯示下週一的課', { skip }, async () => {
  const { call } = device({ now: () => new Date(2026, 8, 19, 15, 0) });
  const home = await call('getHome');
  assert.deepEqual([home.today.label, home.today.day], ['下週一', 1]);
  if (home.today.classes.length) assert.ok(home.today.classes[0].next);
});

test('查課與詳細資料帶著裝置上的課表：標出已在課表、衝堂的課名與門檻', { skip }, async () => {
  const { call } = device();
  const res = await call('findCourses', { criteria: { q: '解剖' } });
  assert.equal(res.total, 19);
  const d = await call('getCourseForMe', { id: DEMO_PLAN[3] });
  assert.equal(d.course.name, '身體評估與實作');
  assert.equal(d.inPlan, true);
  assert.equal(d.favorite, false);
  assert.deepEqual(d.conflictNames, ['基本護理學與實作']);
  assert.ok(d.alternatives.length > 0);
  await assert.rejects(call('getCourseForMe', { id: 'NOPE00000000' }), e => e.code === 'not_found' && e.status === 404);
  await assert.rejects(call('getCourseForMe', { id: '../meta' }), e => e.code === 'invalid');
});

test('預選課表：加入、換班、移出、復原，衝堂在裝置上計算', { skip }, async () => {
  const { call } = device();
  const plan = await call('getPlan');
  assert.deepEqual(plan.ids, [...DEMO_PLAN]);
  assert.equal(plan.conflicts.length, 1);
  assert.deepEqual(plan.unchecked, []);

  // 換班：身體評估與實作換到不衝堂的班
  const swap = await call('getMyCandidates', { swap: DEMO_PLAN[3] });
  const free = swap.items.find(x => x.conflictsWith.length === 0);
  assert.ok(free, '應該有不衝堂的其他班');
  const replaced = await call('replaceInPlan', { from: DEMO_PLAN[3], to: free.course.id });
  assert.equal(replaced.ids[3], free.course.id);
  assert.deepEqual(replaced.conflictNames, []);
  assert.equal((await call('getPlan')).conflicts.length, 0);

  // 空堂候選、加入、移出
  const slot = await call('getMyCandidates', { slot: '4-6' });
  const pick = slot.items[0].course;
  const added = await call('addToPlan', { id: pick.id });
  assert.equal(added.ids.length, 6);
  assert.equal(added.course.id, pick.id);
  const again = await call('addToPlan', { id: pick.id });
  assert.deepEqual(again.ids, added.ids, '重複加入不會變');
  const removed = await call('removeFromPlan', { id: pick.id });
  assert.equal(removed.ids.length, 5);
  await call('restorePlan', { ids: removed.previous });
  assert.equal((await call('getPlan')).count, 6);

  await assert.rejects(call('addToPlan', { id: 'NOPE00000000' }), e => e.code === 'invalid');
  await assert.rejects(call('replaceInPlan', { from: 'NOPE00000000', to: pick.id }), e => e.code === 'invalid');
  await assert.rejects(call('getMyCandidates', {}), e => e.code === 'invalid');
});

test('收藏與畢業門檻', { skip }, async () => {
  const { call } = device();
  const favs = await call('listFavorites');
  assert.deepEqual(favs.items.map(x => x.course.name), ['流行病學', '生死學', '家庭與婚姻']);
  const on = await call('toggleFavorite', { id: DEMO_PLAN[0] });
  assert.equal(on.favorite, true);
  assert.equal((await call('listFavorites')).items.length, 4);
  assert.equal((await call('toggleFavorite', { id: DEMO_PLAN[0] })).favorite, false);

  const g = await call('getGraduation');
  assert.equal(g.rows.length, 4);
  const req = g.categories.find(c => c.category === '專業必修');
  assert.ok(req.planned.includes('病理學'));
  assert.ok(req.suggestions.length > 0 && req.suggestions.length <= 4);
  for (const s of req.suggestions) assert.deepEqual([s.inPlan, s.conflictsWith.length, s.contribution.status], [false, 0, 'counts']);
});

test('公告河道：已讀、追蹤、靜音只在裝置上，排序也在裝置上', { skip }, async () => {
  const { call, store } = device();
  const feed = await call('getMyFeed', {});
  assert.ok(feed.items.length >= 5);
  const first = feed.items[0];
  const opened = await call('openAnnouncement', { id: first.id });
  assert.equal(opened.title, first.title);
  assert.deepEqual(store.get('feed').read, [first.id]);
  const after1 = await call('getMyFeed', {});
  assert.equal(after1.unread, feed.unread - 1);

  const prefs = await call('setPosterPreference', { posterId: first.posterId, follow: true });
  assert.deepEqual(prefs.followed, [first.posterId]);
  assert.ok(prefs.posters.length >= 3);
  const muted = await call('setPosterPreference', { posterId: first.posterId, mute: true });
  assert.deepEqual([muted.followed, muted.muted], [[], [first.posterId]]);
  assert.ok(!(await call('getMyFeed', {})).items.some(x => x.posterId === first.posterId), '靜音的單位不出現');
  await call('setPosterPreference', { posterId: first.posterId, mute: false });
  assert.deepEqual((await call('getFeedPreferences')).muted, []);

  await call('markRead', { all: true });
  assert.equal((await call('getMyFeed', {})).unread, 0);
  await assert.rejects(call('openAnnouncement', { id: 999999 }), e => e.code === 'not_found');
});

test('身分：改成教職員就不算門檻；還原示範資料', { skip }, async () => {
  const { call } = device();
  const p = await call('updateProfile', { role: 'staff', name: '王老師', dept: '', grade: 0 });
  assert.deepEqual([p.role, p.demo, p.studentId], ['staff', false, '']);
  const home = await call('getHome');
  assert.deepEqual([home.grad.rows.length, home.week.length], [0, 0]);
  assert.equal(home.plan.count, 5, '課表還在');
  await assert.rejects(call('updateProfile', { role: 'admin' }), e => e.code === 'invalid' && !!e.fields.role);
  await assert.rejects(call('updateProfile', { dept: '護理系' }), e => e.code === 'invalid' && !!e.fields.dept);

  await call('resetLocalData');
  const back = await call('getProfile');
  assert.deepEqual([back.name, back.demo], ['林小安', true]);
});

test('待辦、學習歷程與設定', { skip }, async () => {
  const { call } = device();
  const t = await call('listTodos');
  assert.equal(t.open.length, 6);
  assert.equal(t.open[0].due, '2026-09-17');
  assert.equal((await call('toggleTodo', { id: 't1' })).done, true);
  assert.equal((await call('listTodos')).done.length, 1);
  await assert.rejects(call('toggleTodo', { id: 'nope' }), e => e.code === 'invalid');
  assert.equal((await call('getPortfolio')).goals.length, 3);
  assert.equal((await call('getSettings')).theme, 'system');
  assert.equal((await call('updateSettings', { theme: 'dark' })).theme, 'dark');
  await assert.rejects(call('updateSettings', { theme: 'pink' }), e => e.code === 'invalid');
});

test('學校帳密加密存在裝置，操作的輸出從不含密碼', { skip }, async () => {
  const { call, store } = device();
  assert.deepEqual(await call('getSchoolAccount'), { saved: false, passkeySupported: false });
  await assert.rejects(call('saveSchoolAccount', { username: '', password: '' }), e => e.code === 'invalid' && !!e.fields.username && !!e.fields.password);
  const saved = await call('saveSchoolAccount', { username: '111123045', password: 'S3cret-密碼' });
  assert.deepEqual([saved.saved, saved.username, saved.protection], [true, '111123045', 'device']);
  const raw = JSON.stringify(store.get('school-account'));
  assert.ok(!raw.includes('S3cret'), '存的是密文');
  const verified = await call('verifySchoolAccount');
  assert.equal(verified.saved, true);
  assert.ok(!JSON.stringify(verified).includes('S3cret'));
  // 密文被改過就解不開
  store.set('school-account', { ...store.get('school-account'), username: '別人' });
  await assert.rejects(call('verifySchoolAccount'), e => e.code === 'forbidden');
  assert.equal((await call('removeSchoolAccount')).saved, false);
  await call('resetLocalData');
});

test('離線：用上次下載的課程資料照樣查課與檢查衝堂；從沒下載過的裝置，新加的課等連線才檢查', { skip }, async () => {
  const first = device();
  await first.call('getHome');
  const slot = await first.call('getMyCandidates', { slot: '2-8' });
  const pick = slot.items[0].course;
  online = false;
  try {
    // 重新打開 App：記憶體裡什麼都沒有，只剩裝置上存的資料與 Controller 的離線快取
    const again = device({ store: first.store, cache: first.cache });
    const home = await again.call('getHome');
    assert.equal(home.offline, true);
    assert.deepEqual([home.plan.count, home.plan.conflictSlots.length], [5, 4]);
    const found = await again.call('findCourses', { criteria: { q: '解剖' } });
    assert.deepEqual([found.total, found.stale], [19, true]);
    assert.equal((await again.call('findCourses', { criteria: { q: '沒查過的字' } })).total, 0);
    const added = await again.call('addToPlan', { id: pick.id });
    assert.deepEqual([added.offline, added.course.name, added.conflictsWith], [true, pick.name, []]);
    const plan = await again.call('getPlan');
    assert.deepEqual([plan.stale, plan.unchecked, plan.count], [true, [], 6]);

    // 從沒連上網路的裝置：沒有課程資料，查課說明原因；加課照樣可以，等有資料再檢查
    const fresh = device();
    await assert.rejects(fresh.call('findCourses', { criteria: { q: '解剖' } }), e => e.code === 'unavailable' && e.message.includes('離線'));
    const blind = await fresh.call('addToPlan', { id: pick.id });
    assert.deepEqual([blind.offline, blind.course], [true, undefined]);
    const freshPlan = await fresh.call('getPlan');
    assert.deepEqual([freshPlan.stale, freshPlan.unchecked.length, freshPlan.count, freshPlan.courses], [true, 6, 6, []]);
    online = true;
    const checked = await fresh.call('getPlan');
    assert.deepEqual([checked.stale, checked.unchecked, checked.count], [undefined, [], 6]);
  } finally {
    online = true;
  }
});

test('所有前端操作的輸出都符合 Controller 定義檔', { skip }, () => {
  const ops = new Set(records.map(r => r.op));
  const frontend = Object.entries(operations).filter(([, o]) => o.model === 'frontend').map(([k]) => k);
  assert.deepEqual(frontend.filter(op => !ops.has(op)), [], '每個前端操作都要測到');
  assert.deepEqual(validate(records), []);
});
