import assert from 'node:assert/strict';
import { test } from 'node:test';
import { course, makeModels } from './fixtures.js';

test('門檻貢獻：訪客、已修過、可計入', () => {
  const m = makeModels();
  const passed = m.catalog.all().find(c => c.deptCode === '11140' && c.grade === 1);
  assert.deepEqual(m.audit.contributionOf(passed), { status: 'passed', rank: -1 });
  const c = course('病理學', '二Ａ');
  assert.deepEqual(m.audit.contributionOf(c), { status: 'counts', category: '專業必修', need: 54, rank: 54 });
  m.session.logout();
  assert.deepEqual(m.audit.contributionOf(c), { status: 'guest', rank: 0 });
});

test('分類：通識課算通識、外系的課算自由選修', () => {
  const m = makeModels();
  const ge = m.catalog.all().find(c => c.type.startsWith('通識'));
  assert.equal(m.audit.categoryOf(ge), '通識');
  const other = m.catalog.all().find(c => !c.deptCode.startsWith('11') && !c.type.startsWith('通識'));
  assert.equal(m.audit.categoryOf(other), '自由選修');
});

test('門檻進度含本次預選，已修過的不重複計入', () => {
  const m = makeModels();
  const prog = m.audit.progress(m.plans.courses());
  assert.deepEqual(prog.map(p => p.category), ['專業必修', '專業選修', '通識', '自由選修']);
  const add = prog.reduce((s, p) => s + p.add, 0);
  const expected = m.plans.courses().filter(c => !m.audit.isPassed(c)).reduce((s, c) => s + c.credits, 0);
  assert.equal(add, expected);
});
