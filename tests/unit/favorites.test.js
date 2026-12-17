import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Favorites } from '../../src/js/model/Favorites.js';
import { realCatalog } from './fixtures.js';

test('收藏與取消收藏', () => {
  const f = new Favorites(realCatalog(), ['c1', 'bad']);
  assert.deepEqual(f.ids(), ['c1']);
  assert.equal(f.toggle('c2'), true);
  assert.equal(f.toggle('c1'), false);
  assert.deepEqual(f.ids(), ['c2']);
  assert.equal(f.count, 1);
});

test('移除分兩步：待移除可以復原，確認後才真的移除', () => {
  const f = new Favorites(realCatalog(), ['c1', 'c2', 'c3']);
  f.markPending('c1');
  f.markPending('c1');
  f.markPending('c3');
  assert.deepEqual(f.pendingIds(), ['c1', 'c3']);
  assert.deepEqual(f.liveIds(), ['c2']);
  f.undoPending('c3');
  assert.equal(f.isPending('c3'), false);
  assert.equal(f.purgePending(), 1);
  assert.deepEqual(f.ids(), ['c2', 'c3']);
  assert.deepEqual(f.pendingIds(), []);
});

test('取消收藏時一併取消待移除', () => {
  const f = new Favorites(realCatalog(), ['c1']);
  f.markPending('c1');
  f.toggle('c1');
  f.toggle('c1');
  assert.equal(f.isPending('c1'), false);
});
