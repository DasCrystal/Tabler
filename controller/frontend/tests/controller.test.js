import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createController } from '../controller.js';
import { ControllerError, fail } from '../errors.js';
import { buildRequest, createHttpsGateway } from '../https.js';

const operations = {
  getMeta: { model: 'backend', method: 'GET', path: '/api/v1/meta', safe: true, offline: true },
  getCourse: { model: 'backend', method: 'GET', path: '/api/v1/terms/{term}/courses/{id}', safe: true, offline: true },
  searchCourses: { model: 'backend', method: 'POST', path: '/api/v1/terms/{term}/search', safe: true, offline: true },
  deleteAnnouncement: { model: 'backend', method: 'DELETE', path: '/api/v1/console/announcements/{id}', safe: false, offline: false },
  login: { model: 'backend', method: 'POST', path: '/api/v1/auth/login', safe: false, offline: false },
  getProfile: { model: 'frontend', safe: true, offline: false },
  addToPlan: { model: 'frontend', safe: false, offline: false },
};

test('View 的呼叫依定義檔交給後端或前端 Model，格式和走 HTTPS 一樣', async () => {
  const seen = [];
  const state = { profile: { name: '林小安', when: new Date('2026-09-14T01:00:00Z') } };
  const c = createController({
    operations,
    backend: async (op, input) => {
      seen.push([op, input]);
      return { ok: true };
    },
    frontend: ({ call }) => ({
      getProfile: async () => state.profile,
      addToPlan: async ({ id }) => {
        await assert.rejects(call('getProfile'), /只能呼叫後端操作/);
        return call('getCourse', { term: '1151', id });
      },
    }),
  });

  assert.deepEqual(await c.call('getMeta'), { ok: true });
  const p = await c.call('getProfile');
  assert.equal(p.when, '2026-09-14T01:00:00.000Z', '日期和走 HTTPS 一樣變成字串');
  p.name = '改掉';
  assert.equal(state.profile.name, '林小安', '回傳的是副本，View 改不到 Model 的資料');

  await c.call('addToPlan', { id: 'X1', extra: undefined });
  assert.deepEqual(seen.at(-1), ['getCourse', { term: '1151', id: 'X1' }]);

  await assert.rejects(c.call('nothing'), e => e instanceof ControllerError && e.code === 'not_found');
  await assert.rejects(c.call('getMeta', [1]), e => e.code === 'invalid');
});

test('前端 Model 的錯誤變成 ControllerError；程式錯誤不把細節給使用者看', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const c = createController({
      operations,
      backend: async () => null,
      frontend: {
        getProfile: async () => {
          throw new TypeError('x is undefined');
        },
        addToPlan: async () => {
          throw fail('invalid', '找不到這門課', { id: '找不到' });
        },
      },
    });
    await assert.rejects(c.call('addToPlan', { id: 'A' }), e => e.code === 'invalid' && e.status === 400 && e.fields.id === '找不到');
    await assert.rejects(c.call('getProfile'), e => e.code === 'internal' && !e.message.includes('undefined'));
  } finally {
    console.error = original;
  }
});

test('前端 Model 少實作或多實作操作，都在啟動時就發現', () => {
  assert.throws(() => createController({ operations, backend: async () => null, frontend: { getProfile: async () => ({}) } }), /addToPlan/);
  assert.throws(
    () => createController({ operations, backend: async () => null, frontend: { getProfile: async () => ({}), addToPlan: async () => ({}), hack: async () => ({}) } }),
    /hack/,
  );
});

test('只用後端操作的頁面（管理頁）不必建立前端 Model', async () => {
  const c = createController({ operations, backend: async op => ({ op }), frontend: null });
  assert.deepEqual(await c.call('login', { username: 'root', password: 'x' }), { op: 'login' });
  await assert.rejects(c.call('getProfile'), e => e instanceof ControllerError && e.code === 'not_found');
  assert.throws(() => createController({ operations, backend: async () => null, frontend: undefined }));
});

test('呼叫慣例：路徑參數、網址參數、JSON 內容與 CSRF 標頭', () => {
  let r = buildRequest(operations.getCourse, { term: '1151', id: 'A B/1' });
  assert.equal(r.url, '/api/v1/terms/1151/courses/A%20B%2F1');
  assert.equal(r.init.method, 'GET');
  assert.equal(r.init.body, undefined);
  assert.equal(r.init.headers['X-Dbg-Csrf'], undefined);

  r = buildRequest(operations.searchCourses, { term: 'current', criteria: { q: '解剖' } });
  assert.equal(r.url, '/api/v1/terms/current/search');
  assert.deepEqual(JSON.parse(r.init.body), { criteria: { q: '解剖' } });
  assert.equal(r.init.headers['X-Dbg-Csrf'], '1');
  assert.equal(r.init.headers['Content-Type'], 'application/json');

  r = buildRequest(operations.deleteAnnouncement, { id: 7, rev: 3 });
  assert.equal(r.url, '/api/v1/console/announcements/7?rev=3');
  assert.equal(r.init.headers['X-Dbg-Csrf'], '1');

  assert.throws(() => buildRequest(operations.getCourse, { term: '1151' }), e => e.code === 'invalid' && e.fields.id === '必填');
});

/** 假的 fetch：依序回傳 replies 裡的東西（函式會被呼叫，Error 會被丟出） */
function fakeFetch(replies) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const r = replies.shift();
    if (r instanceof Error) throw r;
    if (typeof r === 'function') return r(init);
    return new Response(r.body === undefined ? null : typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status || 200 });
  };
  fn.calls = calls;
  return fn;
}

function memoryCache() {
  const m = new Map();
  return {
    get: async (op, input) => m.get(op + JSON.stringify(input)) ?? null,
    put: async (op, input, body) => void m.set(op + JSON.stringify(input), body),
  };
}

test('HTTPS：成功、沒有內容、錯誤格式', async () => {
  const fetch = fakeFetch([
    { body: { defaultTerm: '1151' } },
    { status: 204 },
    { status: 409, body: { error: { code: 'conflict', message: '只能刪除草稿', fields: {} } } },
    { status: 502, body: '<html>Bad gateway</html>' },
  ]);
  const call = createHttpsGateway({ operations, fetch });
  assert.deepEqual(await call('getMeta', {}), { defaultTerm: '1151' });
  assert.equal(await call('deleteAnnouncement', { id: 1, rev: 1 }), null);
  await assert.rejects(call('deleteAnnouncement', { id: 1, rev: 1 }), e => e.code === 'conflict' && e.status === 409 && e.message === '只能刪除草稿');
  await assert.rejects(call('getMeta', {}), e => e.code === 'unavailable' && e.status === 502);
  assert.equal(fetch.calls[0].init.credentials, 'same-origin');
});

test('HTTPS：離線時能離線使用的操作回上次的結果，其他操作回 offline', async () => {
  const states = [];
  const cache = memoryCache();
  const fetch = fakeFetch([
    { body: { items: [1], total: 1 } },
    new TypeError('Failed to fetch'),
    new TypeError('Failed to fetch'),
    new TypeError('Failed to fetch'),
    { status: 503, body: { error: { code: 'unavailable', message: '維護中' } } },
    { body: { items: [2], total: 1 } },
  ]);
  const call = createHttpsGateway({ operations, fetch, cache, onStatus: s => states.push(s.online) });
  const input = { term: '1151', criteria: { q: 'a' } };
  assert.deepEqual(await call('searchCourses', input), { items: [1], total: 1 });
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(await call('searchCourses', input), { items: [1], total: 1, stale: true });
  await assert.rejects(call('searchCourses', { term: '1151', criteria: { q: 'b' } }), e => e.code === 'offline');
  await assert.rejects(call('login', { username: 'a', password: 'b' }), e => e.code === 'offline');
  assert.deepEqual(await call('searchCourses', input), { items: [1], total: 1, stale: true }, '伺服器暫時不能用時也用上次的結果');
  assert.deepEqual(await call('searchCourses', input), { items: [2], total: 1 });
  assert.deepEqual(states, [false, true]);
});

test('HTTPS：太久沒回應回 timeout', async () => {
  const fetch = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  const call = createHttpsGateway({ operations, fetch, timeout: 20 });
  await assert.rejects(call('getMeta', {}), e => e.code === 'timeout');
});
