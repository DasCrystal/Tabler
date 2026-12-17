import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCourse, exportLine, firstMeetingOrder, overlaps } from '../../src/js/model/Course.js';
import { course, realCatalog, ROWS } from './fixtures.js';

test('課程資料：1,274 門課、16 個欄位', () => {
  assert.equal(ROWS.length, 1274);
  assert.ok(ROWS.every(r => r.length === 16));
  assert.equal(realCatalog().size, 1274);
});

test('一列資料轉成課程', () => {
  const row = ['1114001', '01', '護四二Ａ', '病理學', 'Pathology', '11140', 2, '專業必修', 3, 50, '1-18', '3', '甲老師、乙老師', [[1, [3, 1, 2], 'G201'], [4, [6], '']], '', '摘要'];
  const c = createCourse(row, 7);
  assert.equal(c.id, 'c7');
  assert.equal(c.deptName, '護理系');
  assert.equal(c.system, '四技');
  assert.deepEqual(c.teachers, ['甲老師', '乙老師']);
  assert.deepEqual(c.slotKeys, ['1-3', '1-1', '1-2', '4-6']);
  assert.deepEqual(c.meetings[0].runs, [[1, 3]]);
  assert.equal(c.roomSummary, 'G201');
  assert.deepEqual(c.segments, [{ day: 1, from: 1, to: 3, room: 'G201' }, { day: 4, from: 6, to: 6, room: '' }]);
  assert.equal(firstMeetingOrder(c), 101);
  assert.equal(exportLine(c), '1114001 01 病理學');
  assert.ok(Object.isFrozen(c));
});

test('沒有教室時顯示「未定」；未知系所與學制', () => {
  const c = createCourse(['X', '01', '班', '課', 'C', '99990', 1, '專業選修', 1, 1, '', '', '', [[2, [1], '']], '', ''], 0);
  assert.equal(c.roomSummary, '未定');
  assert.equal(c.deptName, '系所 99990');
  assert.equal(c.system, '學士後');
});

test('衝堂判斷', () => {
  const a = course('病理學', '二Ａ');
  assert.equal(overlaps(a, a), true);
  const other = realCatalog().all().find(c => !c.slotKeys.some(k => a.slotKeys.includes(k)));
  assert.equal(overlaps(a, other), false);
});

test('系所名稱依第一次出現的順序', () => {
  const names = realCatalog().departmentNames();
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.includes('護理系'));
});

test('同科目其他班別：同課名、同系所、同年級、有上課時間，不含自己', () => {
  const cat = realCatalog();
  const c = course('身體評估與實作', '二Ｂ');
  const others = cat.otherSections(c);
  assert.ok(others.length >= 2);
  assert.ok(others.every(o => o.name === c.name && o.deptCode === c.deptCode && o.grade === c.grade && o.id !== c.id && o.meetings.length));
});

test('拖曳放置點與「某格開始上課的班別」一致', () => {
  const cat = realCatalog();
  for (const c of cat.all().filter(x => x.deptCode === '11140').slice(0, 80)) {
    const targets = cat.dropTargets(c);
    for (const [key, len] of Object.entries(targets)) {
      const [d, p] = key.split('-').map(Number);
      const alt = cat.sectionStartingAt(c, d, p);
      assert.ok(alt, key);
      const seg = alt.segments.find(s => s.day === d && s.from === p);
      assert.equal(seg.to - p + 1, len);
    }
  }
});

test('只留下存在的課程 id', () => {
  assert.deepEqual(realCatalog().validIds(['c1', 'zzz', 'c99999']), ['c1']);
  assert.deepEqual(realCatalog().validIds(null), []);
});
