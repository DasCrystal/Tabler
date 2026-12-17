import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupSlotsByDay, parseSlotKey, PERIOD_COUNT, periodInfo, slotKey, toRuns } from '../../src/js/model/schedule.js';

test('節次時間：14 節，開始時間取區間前半', () => {
  assert.equal(PERIOD_COUNT, 14);
  assert.deepEqual(periodInfo(1), { number: 1, range: '08:10–09:00', start: '08:10' });
  assert.equal(periodInfo(14).start, '21:20');
});

test('時段鍵', () => {
  assert.equal(slotKey(3, 5), '3-5');
  assert.deepEqual(parseSlotKey('7-14'), [7, 14]);
});

test('連續節次合併成區段（不需事先排序）', () => {
  assert.deepEqual(toRuns([3, 1, 2, 6, 7, 9]), [[1, 3], [6, 7], [9, 9]]);
  assert.deepEqual(toRuns([5]), [[5, 5]]);
  assert.deepEqual(toRuns([]), []);
});

test('時段依星期分組', () => {
  assert.deepEqual(groupSlotsByDay(['3-2', '1-1', '1-2', '3-4']), [
    { day: 1, runs: [[1, 2]] },
    { day: 3, runs: [[2, 2], [4, 4]] },
  ]);
});
