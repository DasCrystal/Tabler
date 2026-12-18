import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CREDIT_CAP, PlanBook } from '../../src/js/model/PlanBook.js';
import { course, makeModels, realCatalog } from './fixtures.js';

const changes = model => {
  const got = [];
  model.subscribe(c => got.push(c.change ?? c.type));
  return got;
};

test('加入：同一科目的其他班會被換掉，回傳衝堂的課', () => {
  const { plans } = makeModels();
  const log = changes(plans);
  const b = course('身體評估與實作', '二Ｃ');
  const r = plans.add(b.id);
  assert.equal(r.course.id, b.id);
  assert.equal(plans.courses().filter(c => c.name === '身體評估與實作').length, 1);
  assert.equal(plans.ids().at(-1), b.id);
  assert.deepEqual(log, ['add']);
  assert.equal(plans.add('no-such-id'), null);
});

test('移除、清空、學分與上限', () => {
  const { plans } = makeModels();
  const total = plans.courses().reduce((s, c) => s + c.credits, 0);
  assert.equal(plans.credits(), total);
  assert.equal(plans.creditCap, CREDIT_CAP);
  const first = plans.ids()[0];
  plans.remove(first);
  assert.ok(!plans.has(first));
  plans.clear();
  assert.deepEqual(plans.ids(), []);
  assert.equal(plans.credits(), 0);
});

test('換班：位置不變，回傳換過去後的衝堂', () => {
  const { plans, catalog } = makeModels();
  const from = plans.courses()[3];
  const to = catalog.otherSections(from)[0];
  const before = plans.ids();
  const r = plans.swap(from.id, to.id);
  assert.equal(r.to.id, to.id);
  assert.equal(plans.ids()[3], to.id);
  assert.equal(plans.ids().length, before.length);
  assert.equal(plans.swap('x', to.id), null);
});

test('衝堂節數、某天有沒有衝堂、某天幾門課', () => {
  const { plans } = makeModels();
  // 示範課表：身體評估與實作（週四）與基本護理學與實作衝堂
  assert.ok(plans.conflictCount() > 0);
  assert.equal(plans.hasConflictOn(4), true);
  assert.equal(plans.hasConflictOn(3), false);
  assert.equal(plans.countOn(3), plans.courses().filter(c => c.meetings.some(m => m.day === 3)).length);
});

test('複製方案：取第一個還沒用過的字母（修正：重構前刪除後再複製會覆蓋既有方案）', () => {
  const plans = new PlanBook(realCatalog(), { plans: { '方案 A': ['c1'], '方案 B': ['c2'], '方案 C': ['c3'] }, active: '方案 C' });
  plans.select('方案 B');
  assert.equal(plans.deleteActive(), '方案 B');
  assert.deepEqual(plans.names(), ['方案 A', '方案 C']);
  plans.select('方案 C');
  // 重構前用「方案數量」算字母，會得到「方案 C」並把它蓋掉
  assert.equal(plans.duplicateActive(), '方案 B');
  assert.deepEqual(plans.toJSON().plans['方案 C'], ['c3']);
  assert.deepEqual(plans.toJSON().plans['方案 B'], ['c3']);
  assert.equal(plans.activeName, '方案 B');
});

test('刪除方案：至少保留一個，刪除後回到第一個方案', () => {
  const plans = new PlanBook(realCatalog(), { plans: { '方案 A': [], '方案 B': [] }, active: '方案 B' });
  assert.equal(plans.deleteActive(), '方案 B');
  assert.equal(plans.activeName, '方案 A');
  assert.equal(plans.deleteActive(), null);
});

test('讀檔：不存在的課程拿掉；沒有方案時建立「方案 A」；目前方案不存在時用第一個', () => {
  const a = new PlanBook(realCatalog(), { plans: { 'X': ['c1', 'nope'] }, active: '不存在' });
  assert.equal(a.activeName, 'X');
  assert.deepEqual(a.ids(), ['c1']);
  const b = new PlanBook(realCatalog(), { plans: {} });
  assert.deepEqual(b.names(), ['方案 A']);
});

test('選不存在的方案不會改變', () => {
  const { plans } = makeModels();
  const log = changes(plans);
  plans.select('方案 Z');
  assert.equal(plans.activeName, '方案 A');
  assert.deepEqual(log, []);
});
