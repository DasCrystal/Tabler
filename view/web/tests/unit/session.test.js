import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_STUDENT } from '../../src/js/model/demo/student.js';
import { Session } from '../../src/js/model/Session.js';

test('登入：學號與密碼都要填，任何密碼都登入示範學生', () => {
  const s = new Session(DEMO_STUDENT, { loggedIn: false });
  assert.equal(s.isLoggedIn, false);
  assert.deepEqual(s.login('  ', 'x'), { ok: false, error: '請輸入學號或教職員編號' });
  assert.deepEqual(s.login('111', ''), { ok: false, error: '請輸入密碼' });
  assert.deepEqual(s.login('111', 'whatever'), { ok: true });
  assert.equal(s.user, DEMO_STUDENT);
});

test('訪客與登出', () => {
  const s = new Session(DEMO_STUDENT);
  const log = [];
  s.subscribe(c => log.push(c.type));
  s.continueAsGuest();
  assert.equal(s.user, null);
  s.login('1', '2');
  s.logout();
  assert.equal(s.isLoggedIn, false);
  assert.deepEqual(log, ['session', 'session', 'session']);
});

test('聯絡信箱：格式檢查、去掉前後空白；預設為學生信箱', () => {
  const s = new Session(DEMO_STUDENT);
  assert.equal(s.email, DEMO_STUDENT.email);
  assert.equal(s.updateEmail('abc').ok, false);
  assert.equal(s.updateEmail('a b@c.d').ok, false);
  assert.deepEqual(s.updateEmail('  me@school.example  '), { ok: true });
  assert.equal(s.email, 'me@school.example');
  assert.equal(new Session(DEMO_STUDENT, { email: 'saved@x.example' }).email, 'saved@x.example');
});

test('修改密碼的檢查順序與訊息', () => {
  const s = new Session(DEMO_STUDENT);
  const msg = (...a) => (r => (r.ok ? 'ok' : r.error))(s.changePassword(...a));
  assert.equal(msg('', 'abcd1234', 'abcd1234'), '請輸入目前密碼');
  assert.equal(msg('old', 'abc123', 'abc123'), '新密碼需至少 8 碼，並包含英文與數字');
  assert.equal(msg('old', 'abcdefgh', 'abcdefgh'), '新密碼需至少 8 碼，並包含英文與數字');
  assert.equal(msg('old', '12345678', '12345678'), '新密碼需至少 8 碼，並包含英文與數字');
  assert.equal(msg('old', 'abcd1234', 'abcd1235'), '兩次輸入的新密碼不一致');
  assert.equal(msg('abcd1234', 'abcd1234', 'abcd1234'), '新密碼不能與目前密碼相同');
  assert.equal(msg('old', 'abcd1234', 'abcd1234'), 'ok');
});
