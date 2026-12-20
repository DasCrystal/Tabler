import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEMO_PLAN, DEMO_PROFILE, DEMO_RECORD } from '../demo.js';
import { createAudit } from '../rules/audit.js';
import { createCatalog, createCodes, deriveCourse, parseSlotKey } from '../rules/catalog.js';
import { MAX_CANDIDATES, evaluate, resolve, slotCandidates, swapCandidates } from '../rules/planner.js';
import { encodeCursor, page, parseCursor, rank, score } from '../rules/ranking.js';
import { MAX_LIMIT, checkCriteria, search } from '../rules/search.js';

// 查課、衝堂、門檻與河道排序的規則（以前在後端 Go，現在在前端 Model）。
// 課程資料用後端的種子資料，組成和 listCourses 一樣的格式。

const COLUMNS = ['id', 'group', 'className', 'name', 'englishName', 'deptCode', 'grade', 'type', 'credits', 'enrolled', 'weeks',
  'weeklyHours', 'teacher', 'meetings', 'note', 'abstract', 'withdrawn', 'rev', 'updatedAt'];
const SEED = JSON.parse(readFileSync(new URL('../../backend/seed/courses-1151.json', import.meta.url), 'utf8'));
const META = {
  departments: [{ code: '11', name: '護理系' }, { code: '22', name: '資訊管理系' }],
  systemCodes: [{ code: '4', name: '四技' }, { code: '2', name: '二技' }],
};
const codes = createCodes(META);

function table(rows = SEED, withdrawn = new Set()) {
  return {
    term: '1151',
    etag: '"1151-1-0"',
    columns: COLUMNS,
    rows: rows.map(r => [...r.slice(0, 14), '', '', withdrawn.has(r[0]) ? 1 : 0, 1, '2026-09-14T01:00:00Z']),
  };
}
const cat = createCatalog(table(), codes);
const student = { dept: DEMO_PROFILE.dept, grade: DEMO_PROFILE.grade, passed: DEMO_RECORD.passed, requirements: DEMO_RECORD.requirements };
const audit = createAudit(student);

/** 翻完所有頁 */
function all(criteria, context = {}) {
  const out = [];
  let offset = 0;
  for (;;) {
    const r = search(cat, { ...criteria, limit: MAX_LIMIT, offset }, context);
    out.push(...r.items);
    if (out.length >= r.total || !r.items.length) return out;
    offset += r.items.length;
  }
}

// ---- 課程資料 ----

test('課程資料表推導出系所、學制、教師、時段與課表方塊', () => {
  assert.equal(cat.all().length, SEED.length);
  assert.equal(cat.term, '1151');
  const c = cat.get(DEMO_PLAN[3]);
  assert.equal(c.name, '身體評估與實作');
  assert.deepEqual([c.deptName, c.system], ['護理系', '四技']);
  assert.ok(c.slots.length > 0 && c.segments.length > 0);
  assert.equal(cat.alternatives(c).length, 5);
  // 重複的節次只算一次、教室去掉空白、教師拆開
  const odd = deriveCourse({ ...Object.fromEntries(COLUMNS.slice(0, 16).map(k => [k, ''])), id: 'X1', name: 'x', deptCode: '22140', type: '專業選修',
    grade: 1, credits: 2, teacher: '甲、乙,丙', meetings: [{ day: 2, periods: [3, 3, 2], room: ' F606 ' }] }, { term: '1151', withdrawn: false, rev: 1 }, codes);
  assert.deepEqual([odd.slots, odd.rooms, odd.teachers, odd.deptName], [['2-2', '2-3'], ['F606'], ['甲', '乙', '丙'], '資訊管理系']);
  assert.equal(createCodes(null).departmentName('99140'), '系所 99140');
  assert.deepEqual([parseSlotKey('3-6'), parseSlotKey('8-1'), parseSlotKey('3-15'), parseSlotKey('3-')], [{ day: 3, period: 6 }, null, null, null]);
});

// ---- 查課 ----

test('關鍵字忽略系所與年級、多個關鍵字全部要符合、可以用教室找', () => {
  const got = all({ q: '解剖', dept: '99', grades: [4] });
  assert.equal(got.length, 19);
  const two = all({ q: '解剖 實驗' });
  assert.ok(two.length > 0 && two.length < got.length);
  assert.ok(all({ q: 'b113' }).length > 0);
});

test('選了通識課別時不限系所年級', () => {
  for (const it of all({ dept: '11140', grades: [2] })) assert.deepEqual([it.course.deptCode, it.course.grade], ['11140', 2]);
  assert.equal(all({ dept: '11140', grades: [2], types: ['通識選修'] }).length, 22);
});

test('「適合我」要有學生資料，排除已在課表與修過的課', () => {
  assert.equal(search(cat, { forMe: true }).total, 0);
  const got = all({ forMe: true }, { plan: [...DEMO_PLAN], audit });
  assert.ok(got.length > 0);
  for (const it of got) assert.ok(!it.inPlan && !student.passed.includes(it.course.name) && it.contribution, it.course.name);
});

test('不衝堂：課表裡的課保留，其餘不能和課表衝堂', () => {
  const got = all({ dept: '11140', grades: [2], noConflict: true }, { plan: [...DEMO_PLAN] });
  assert.equal(got.filter(it => it.inPlan).length, 5);
  for (const it of got) if (!it.inPlan) assert.deepEqual(it.conflictsWith, [], it.course.name);
});

test('時段、星期與「只在這些時段內」', () => {
  for (const it of all({ slot: '3-6' })) assert.ok(it.course.slots.includes('3-6'));
  const r = search(cat, { day: 2, sort: 'time' });
  assert.equal(r.dayCounts[2], r.total);
  assert.ok(r.dayCounts.slice(1).reduce((a, b) => a + b, 0) >= cat.all().length);
  const within = ['1-1', '1-2', '1-3', '1-4'];
  for (const it of all({ within })) for (const k of it.course.slots) assert.ok(within.includes(k));
});

test('排序與分頁', () => {
  const r = search(cat, { sort: 'credits', limit: 20 });
  for (let i = 1; i < r.items.length; i++) assert.ok(r.items[i - 1].course.credits >= r.items[i].course.credits);
  const p2 = search(cat, { sort: 'credits', limit: 20, offset: 20 });
  assert.ok(p2.total === r.total && p2.items[0].course.id !== r.items[0].course.id);
  const past = search(cat, { offset: 99999 });
  assert.deepEqual([past.items.length, past.total], [0, cat.all().length]);
  const big = search(cat, { limit: 5000 });
  assert.deepEqual([big.limit, big.items.length], [MAX_LIMIT, MAX_LIMIT]);
  const first = c => Math.min(...c.meetings.filter(m => m.day === 3).flatMap(m => m.periods));
  const day = search(cat, { day: 3, sort: 'time', limit: 100 }).items;
  for (let i = 1; i < day.length; i++) assert.ok(first(day[i - 1].course) <= first(day[i].course));
});

test('已下架的課不出現在查課結果', () => {
  const small = createCatalog(table(SEED.slice(0, 2), new Set([SEED[0][0]])), codes);
  assert.equal(search(small, {}).total, 1);
  assert.equal(small.get(SEED[0][0]).withdrawn, true);
});

test('查課條件的檢查', () => {
  const meta = { types: ['專業必修'], systems: ['四技'] };
  const fields = c => Object.keys(checkCriteria(c, meta));
  assert.deepEqual(fields({ q: '解剖', grades: [2], slot: '3-6' }), []);
  assert.deepEqual(fields({ q: '長'.repeat(101) }), ['q']);
  assert.deepEqual(fields({ grades: [9] }), ['grades']);
  assert.deepEqual(fields({ types: ['八卦'] }), ['types']);
  assert.deepEqual(fields({ slot: '3:6' }), ['slot']);
  assert.deepEqual(fields({ within: ['1-1', 'x'] }), ['within']);
});

// ---- 預選課表 ----

test('檢查示範課表：學分、衝堂、門檻與這週哪天能補課', () => {
  const ev = evaluate(cat, [...DEMO_PLAN, 'nope', DEMO_PLAN[0]], audit);
  assert.deepEqual([ev.count, ev.credits, ev.overCap], [5, 13, false]);
  assert.deepEqual([ev.missing, ev.ids.length], [['nope'], 5]);
  assert.deepEqual(ev.conflictSlots, ['4-1', '4-2', '4-3', '4-4']);
  assert.deepEqual([ev.conflicts.length, ev.conflictIds.length], [1, 2]);
  assert.deepEqual([ev.progress.length, ev.progress[0].add], [4, 11]);
  assert.equal(ev.week.length, 5);
  assert.deepEqual([ev.week[3].day, ev.week[3].free, ev.week[3].classes], [4, 2, 3]);
  const guest = evaluate(cat, [...DEMO_PLAN], null);
  assert.ok(!('progress' in guest) && !('week' in guest), '訪客不算門檻與每週狀況');
  const heavy = cat.all().filter(c => c.credits >= 3).slice(0, 9).map(c => c.id);
  assert.equal(evaluate(cat, heavy, null).overCap, true);
});

test('空堂候選：不衝堂的在前，都適合我、不在課表裡', () => {
  const plan = resolve(cat, [...DEMO_PLAN]).courses;
  const got = slotCandidates(cat, plan, audit, '2-6');
  assert.ok(got.length > 0 && got.length <= MAX_CANDIDATES);
  let sawConflict = false;
  for (const c of got) {
    assert.ok(c.course.slots.includes('2-6') && !DEMO_PLAN.includes(c.course.id) && audit.isForMe(c.course), c.course.name);
    if (c.conflictsWith.length) sawConflict = true;
    else assert.ok(!sawConflict, '不會衝堂的課應排在前面');
    assert.equal(c.after.count, 6);
  }
});

test('換班：同名的其他班，第一個能解決衝堂', () => {
  const plan = resolve(cat, [...DEMO_PLAN]).courses;
  const from = cat.get('111400303012B0');
  const got = swapCandidates(cat, plan, audit, from);
  assert.equal(got.length, 5);
  assert.deepEqual([got[0].conflictsWith, got[0].after.conflictSlots, got[0].after.count], [[], [], 5]);
  for (const c of got) assert.ok(c.course.name === from.name && c.course.id !== from.id);
});

// ---- 畢業門檻 ----

const course = (id, name, deptCode, type, grade, credits) => ({ id, name, deptCode, type, grade, credits, slots: ['1-1'], withdrawn: false });

test('門檻：修過的、已修滿的、還差多少；外系算自由選修', () => {
  assert.equal(createAudit(null), null);
  const a = createAudit({ dept: '11140', grade: 2, passed: ['化學'], requirements: [{ category: '專業必修', have: 30, need: 84 },
    { category: '專業選修', have: 16, need: 16 }, { category: '通識', have: 14, need: 30 }, { category: '自由選修', have: 4, need: 10 }] });
  const cases = [
    [course('1', '化學', '11140', '專業必修', 1, 2), { status: 'passed' }],
    [course('2', '病理學', '11140', '專業必修', 2, 2), { status: 'counts', category: '專業必修', need: 54 }],
    [course('3', '性別與健康照護', '11140', '專業選修', 1, 2), { status: 'complete', category: '專業選修' }],
    [course('4', '國防科技', '22140', '通識選修', 2, 2), { status: 'counts', category: '通識', need: 16 }],
    [course('5', 'R語言', '43160', '專業選修', 1, 2), { status: 'counts', category: '自由選修', need: 6 }],
    [course('6', '護理學導論', '11120', '專業必修', 1, 2), { status: 'counts', category: '專業必修', need: 54 }],
  ];
  for (const [c, want] of cases) assert.deepEqual(a.contribution(c), want, c.name);
  const b = createAudit({ dept: '11140', grade: 2, passed: [], requirements: [{ category: '專業必修', have: 30, need: 84 }, { category: '通識', have: 14, need: 30 }] });
  const p = b.progress([course('1', '病理學', '11140', '專業必修', 2, 2), course('2', '病理學', '11140', '專業必修', 2, 2),
    course('3', '藥理學', '11140', '專業必修', 2, 3), course('4', '環境教育', '11140', '通識必修', 2, 2)]);
  assert.deepEqual(p.map(x => x.add), [5, 2], '同名課只算一次');
  for (const c of cat.all()) {
    if (audit.isForMe(c)) assert.ok(!audit.isPassed(c) && (c.type === '通識選修' || (c.deptCode === '11140' && c.grade === 2)), c.name);
  }
});

// ---- 公告河道 ----

const NOW = Date.UTC(2026, 11, 18, 10);
const H = 3600_000;
const iso = ms => (ms === null ? null : new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z'));
function ann(id, posterId, title, age, mod = {}) {
  return { id, posterId, posterName: '', posterDept: '', title, category: '課務', priority: 0, audience: { depts: [], grades: [], systems: [], roles: [] },
    publishAt: iso(NOW - age), expiresAt: null, deadlineAt: null, pinnedUntil: null, ...mod };
}
const nurse2 = { dept: '11140', grade: 2, role: 'student', read: [], muted: [], followed: [] };

test('河道：只留給這位讀者、沒過期、沒靜音的；對象越明確越前面', () => {
  const list = [
    ann(1, 1, '全校', H),
    ann(4, 1, '已過期', 48 * H, { expiresAt: iso(NOW - H) }),
    ann(5, 2, '資管系', H, { audience: { depts: ['22'], grades: [], systems: [], roles: [] } }),
    ann(6, 2, '護理系二年級', H, { audience: { depts: ['11'], grades: [2], systems: [], roles: [] } }),
    ann(7, 3, '被靜音的單位', H),
    ann(8, 1, '只給教職員', H, { audience: { depts: [], grades: [], systems: [], roles: ['staff'] } }),
    ann(10, 1, '四技', H, { audience: { depts: [], grades: [], systems: ['二技'], roles: [] } }),
  ];
  const got = rank(list, { ...nurse2, muted: [3] }, NOW, codes);
  assert.deepEqual(got.map(x => x.id), [6, 1]);
  assert.ok(got[0].reasons.join(' ').includes('護理系'));
  assert.equal(rank(list, { dept: '', grade: 0, role: '', read: [], muted: [], followed: [] }, NOW, codes).length, 2, '訪客只看得到全校公告');
  // 發布時間由伺服器判斷：裝置時鐘慢了也照樣看得到
  assert.equal(rank([ann(11, 1, '剛發布', -H)], nurse2, NOW, codes).length, 1);
});

test('河道：置頂、截止、緊急、已讀、追蹤', () => {
  const list = [
    ann(1, 1, '新的一般公告', H),
    ann(2, 2, '舊的緊急公告', 5 * 24 * H, { priority: 2 }),
    ann(3, 3, '明天截止的獎學金', 4 * 24 * H, { deadlineAt: iso(NOW + 24 * H) }),
    ann(4, 4, '置頂的舊公告', 20 * 24 * H, { pinnedUntil: iso(NOW + H) }),
    ann(5, 5, '已過截止的', H, { deadlineAt: iso(NOW - H) }),
  ];
  const got = rank(list, nurse2, NOW, codes);
  assert.equal(got[0].id, 4);
  const pos = Object.fromEntries(got.map((x, i) => [x.id, i]));
  assert.ok(pos[5] > pos[1], '已過截止的排在同時間的一般公告後面');
  assert.ok(got.find(x => x.id === 3).reasons.includes('1 天後截止'));
  const again = rank(list, { ...nurse2, read: [1] }, NOW, codes);
  const i = again.findIndex(x => x.id === 1);
  assert.ok(again[i].read && i > pos[1], '讀過的往下沉');
  assert.ok(score(list[4], { ...nurse2, followed: [5] }, NOW, codes).score > score(list[4], nurse2, NOW, codes).score, '追蹤的單位加分');
});

test('河道：同一單位連續出現時往後挪', () => {
  const list = [1, 2, 3, 4].map(i => ann(i, 1, '同一單位', i * 60_000));
  list.push(ann(9, 2, '另一個單位', 30 * H));
  const pos = rank(list, nurse2, NOW, codes).findIndex(x => x.posterId === 2);
  assert.ok(pos >= 0 && pos <= 3, `另一個單位排在第 ${pos}`);
});

test('河道分頁：每頁沿用第一頁的時間，不重複；壞掉或過期的分頁位置被拒絕', () => {
  const list = Array.from({ length: 25 }, (_, k) => ann(k + 1, (k + 1) % 4, '公告', (k + 1) * H));
  const ranked = rank(list, nurse2, NOW, codes);
  let cur = parseCursor('', NOW + 500);
  assert.equal(cur.at, NOW);
  const seen = new Set();
  let pages = 0;
  for (;;) {
    const { items, next } = page(ranked, cur, 10);
    pages++;
    for (const x of items) {
      assert.ok(!seen.has(x.id), `公告 ${x.id} 重複`);
      seen.add(x.id);
    }
    if (!next) break;
    cur = parseCursor(next, NOW + 60_000);
    assert.equal(cur.at, NOW);
  }
  assert.deepEqual([pages, seen.size], [3, 25]);
  for (const bad of ['%%%', 'eyJ0IjotMSwibyI6MH0']) assert.throws(() => parseCursor(bad, NOW), e => e.code === 'invalid' && !!e.fields.cursor);
  assert.throws(() => parseCursor(encodeCursor(NOW - 48 * H, 10), NOW), e => e.message.includes('過期'));
});
