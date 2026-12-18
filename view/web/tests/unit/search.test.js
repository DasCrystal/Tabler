import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coursesForEmptySlot, searchCourses, sortCourses } from '../../src/js/model/courseSearch.js';
import { course, makeModels } from './fixtures.js';

const search = m => searchCourses(m);

test('預設條件：護理系、四技、二年級，依名稱排序', () => {
  const m = makeModels();
  const list = search(m);
  assert.equal(list.length, 48);
  assert.ok(list.every(c => c.deptName === '護理系' && c.system === '四技' && c.grade === 2));
  const names = list.map(c => c.name);
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'zh-Hant')));
});

test('有關鍵字時搜尋全校，不套用系所、學制、年級', () => {
  const m = makeModels();
  m.criteria.setKeyword('倫理');
  const list = search(m);
  assert.ok(list.length > 0);
  assert.ok(list.some(c => c.deptName !== '護理系' || c.grade !== 2));
  assert.ok(list.every(c => (c.name + c.teacher + c.code + c.roomSummary + c.className + c.englishName).toLowerCase().includes('倫理')));
});

test('課號關鍵字不分大小寫（修正：重構前小寫輸入找不到含英文字母的課號）', () => {
  const m = makeModels();
  const target = m.catalog.all().find(c => /[A-Z]/.test(c.code));
  m.criteria.setKeyword(target.code.toLowerCase());
  assert.ok(search(m).some(c => c.id === target.id));
  m.criteria.setKeyword(target.code);
  assert.ok(search(m).some(c => c.id === target.id));
});

test('教室與英文課名不分大小寫，教師與班級照原字比對', () => {
  const m = makeModels();
  m.criteria.setKeyword('b213');
  assert.ok(search(m).length > 0);
  assert.ok(search(m).every(c => c.roomSummary.toLowerCase().includes('b213') || c.englishName.toLowerCase().includes('b213') || c.code.toLowerCase().includes('b213')));
});

test('課別條件在有關鍵字時仍然有效', () => {
  const m = makeModels();
  m.criteria.setKeyword('護理');
  m.criteria.choose('type', '專業選修');
  assert.ok(search(m).every(c => c.type === '專業選修'));
});

test('指定時段：課程所有節次都要在選取的格子內', () => {
  const m = makeModels();
  m.criteria.choose('grade', '__all');
  m.criteria.applyTime(['1-1', '1-2', '1-3', '1-4'], 'pick');
  const list = search(m);
  assert.ok(list.length > 0);
  assert.ok(list.every(c => c.slotKeys.length && c.slotKeys.every(k => ['1-1', '1-2', '1-3', '1-4'].includes(k))));
});

test('指定時段卻沒選格子＝不限', () => {
  const m = makeModels();
  m.criteria.applyTime([], 'pick');
  assert.equal(m.criteria.mode, 'all');
});

test('只看我的空堂：排除會衝堂與沒有上課時間的課；訪客不套用', () => {
  const m = makeModels();
  m.criteria.choose('grade', '__all');
  m.criteria.applyTime([], 'free');
  const planned = m.plans.courses();
  const list = search(m);
  assert.ok(list.every(c => c.slotKeys.length && !planned.some(p => p.id !== c.id && p.slotKeys.some(k => c.slotKeys.includes(k)))));
  const guest = makeModels({ loggedIn: false });
  guest.criteria.choose('grade', '__all');
  guest.criteria.applyTime([], 'free');
  assert.ok(search(guest).length > list.length);
});

test('迷你課表點空白格：只看那一節，而且是空堂模式', () => {
  const m = makeModels();
  m.criteria.focusEmptySlot(1, 3);
  assert.equal(m.criteria.mode, 'free');
  assert.ok(search(m).every(c => c.slotKeys.includes('1-3')));
  m.criteria.clearEmptySlot();
  assert.equal(m.criteria.mode, 'all');
  assert.equal(m.criteria.emptySlot, null);
});

test('排序：門檻貢獻、上課時段、修課人數少、學分多', () => {
  const m = makeModels();
  const list = search(m);
  const rank = c => m.audit.contributionOf(c).rank;
  const byGrad = sortCourses(list, 'grad', m.audit);
  for (let i = 1; i < byGrad.length; i++) assert.ok(rank(byGrad[i - 1]) >= rank(byGrad[i]));
  const byCount = sortCourses(list, 'count', m.audit);
  for (let i = 1; i < byCount.length; i++) assert.ok(byCount[i - 1].enrolled <= byCount[i].enrolled);
  const byCredits = sortCourses(list, 'credits', m.audit);
  for (let i = 1; i < byCredits.length; i++) assert.ok(byCredits[i - 1].credits >= byCredits[i].credits);
  assert.notStrictEqual(sortCourses(list, 'time', m.audit), list, '排序不改動原陣列');
});

test('空堂可修的課：不在方案、不衝堂、本系或通識，最多 8 門', () => {
  const m = makeModels();
  const homeDeptCode = '11';
  const list = coursesForEmptySlot({ ...m, homeDeptCode }, 2, 3);
  assert.ok(list.length <= 8);
  const planned = m.plans.courses();
  for (const c of list) {
    assert.ok(c.slotKeys.includes('2-3'));
    assert.ok(!m.plans.has(c.id));
    assert.ok(!planned.some(p => p.slotKeys.some(k => c.slotKeys.includes(k))));
    assert.ok(c.deptCode.startsWith('11') || c.type.startsWith('通識'));
  }
  const ranks = list.map(c => m.audit.contributionOf(c).rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => b - a));
});

test('示範資料的預選課表', () => {
  const m = makeModels();
  assert.deepEqual(m.plans.courses().map(c => c.name), ['病理學', '藥理學', '基本護理學與實作', '身體評估與實作', '環境教育']);
  assert.equal(course('身體評估與實作', '二Ｂ').id, m.plans.ids()[3]);
});
