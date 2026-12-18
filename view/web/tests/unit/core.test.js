import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ActionRouter } from '../../src/js/core/ActionRouter.js';
import { Observable } from '../../src/js/core/Observable.js';

test('Observable：訂閱、通知、取消訂閱', () => {
  const o = new Observable();
  const got = [];
  const off = o.subscribe((change, source) => got.push([change.type, source === o]));
  o.notify({ type: 'a' });
  off();
  o.notify({ type: 'b' });
  assert.deepEqual(got, [['a', true]]);
});

test('Observable：通知時取消訂閱不影響這一輪', () => {
  const o = new Observable();
  const got = [];
  let off2;
  o.subscribe(() => { got.push(1); off2(); });
  off2 = o.subscribe(() => got.push(2));
  o.notify({ type: 'x' });
  o.notify({ type: 'x' });
  assert.deepEqual(got, [1, 2, 1]);
});

test('ActionRouter：分派到處理函式，之後執行 afterDispatch', () => {
  const r = new ActionRouter();
  const log = [];
  r.register('plan.add', p => log.push(['add', p.id]));
  r.afterDispatch(name => log.push(['after', name]));
  assert.equal(r.dispatch('plan.add', { id: 'c1' }), true);
  assert.deepEqual(log, [['add', 'c1'], ['after', 'plan.add']]);
});

test('ActionRouter：沒有處理函式回傳 false，也不執行 afterDispatch', () => {
  const r = new ActionRouter();
  let after = 0;
  r.afterDispatch(() => after++);
  assert.equal(r.dispatch('nope'), false);
  assert.equal(after, 0);
});

test('ActionRouter：同一個動作不能註冊兩次', () => {
  const r = new ActionRouter();
  r.register('a.b', () => {});
  assert.throws(() => r.register('a.b', () => {}), /重複註冊/);
  assert.throws(() => r.register('a.c', null), TypeError);
});

test('ActionRouter：處理函式出錯時仍會執行 afterDispatch（畫面不會停在一半）', () => {
  const r = new ActionRouter();
  let after = 0;
  r.register('x.y', () => { throw new Error('boom'); });
  r.afterDispatch(() => after++);
  assert.throws(() => r.dispatch('x.y'), /boom/);
  assert.equal(after, 1);
  assert.deepEqual(r.names(), ['x.y']);
});
