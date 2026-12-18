import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esc, lines, safeUrl } from '../src/js/ui/dom.js';
import { fromLocalInput, localInput, rng, runs, slotsText, statusOf, timeText } from '../src/js/ui/format.js';

// View 的小工具只管「怎麼顯示」，不含課程規則；這裡確認跳脫與格式。

test('來自 Model 的文字一律跳脫，連結只收 https', () => {
  assert.equal(esc(`<img src=x onerror="alert('1')">&`), '&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;');
  assert.equal(esc(null), '');
  assert.equal(lines('a<b>\nc'), 'a&lt;b&gt;<br>c');
  assert.equal(safeUrl('https://www.ntunhs.edu.tw/a?b=1'), 'https://www.ntunhs.edu.tw/a?b=1');
  for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://a.b/"onmouseover="x', ' https://a.b', 42]) assert.equal(safeUrl(bad), '', String(bad));
});

test('節次與上課時間的文字', () => {
  assert.deepEqual(runs([6, 3, 4]), [[3, 4], [6, 6]]);
  assert.equal(rng(3, 3), '3');
  assert.equal(rng(1, 4), '1–4');
  assert.equal(timeText({ segments: [{ day: 4, from: 1, to: 4 }, { day: 5, from: 6, to: 7 }] }), '週四 1–4 節、週五 6–7 節');
  assert.equal(timeText({ segments: [] }), '未排定');
  assert.equal(slotsText(['4-1', '4-2', '4-4', '2-8']), '週四第 1–2、4 節、週二第 8 節');
});

test('一門課對我的狀態：衝堂優先，再來是門檻', () => {
  assert.deepEqual(statusOf({ conflictNames: ['藥理學'], contribution: { status: 'counts', category: '專業選修', need: 4 } }), { t: '與 藥理學 衝堂', k: 'bad' });
  assert.deepEqual(statusOf({ conflictNames: [], contribution: { status: 'counts', category: '專業選修', need: 4 } }), { t: '可計入專業選修，尚缺 4 學分', k: 'good' });
  assert.equal(statusOf({ contribution: { status: 'passed' } }).t, '已修畢，不重複計入');
  assert.equal(statusOf(null).t, '');
});

test('datetime-local 與 ISO 時間互轉（以分鐘為單位）', () => {
  const iso = '2026-12-18T04:05:00.000Z';
  assert.equal(fromLocalInput(localInput(iso)), iso);
  assert.equal(localInput(null), '');
  assert.equal(fromLocalInput(''), null);
});
