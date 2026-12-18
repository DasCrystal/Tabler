/**
 * 端對端測試：建置前端 → 開發伺服器（真的後端 Model、SQLite、示範資料）→ 瀏覽器操作。
 *
 *   npm run e2e
 *
 * 需要 Go、Python 3 與 Playwright（npm i --no-save playwright && npx playwright install chromium）。
 * 缺任何一個就跳過並說明原因。頁面上只要出現程式錯誤或 CSP 違規，測試就失敗。
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT, hasGo, startBackend } from '../support/backend.js';

const DEMO_PASSWORD = 'DemoPass2026';

function load(name) {
  try {
    return createRequire(import.meta.url)(name);
  } catch {
    return null;
  }
}
const pw = load('playwright');
const skip = !hasGo() ? '沒有 Go，無法啟動後端' : !pw ? '沒有 Playwright：npm i --no-save playwright && npx playwright install chromium' : false;

let dist, backend, browser;
const problems = [];

before(async () => {
  if (skip) return;
  dist = mkdtempSync(join(tmpdir(), 'dbg-dist-'));
  execFileSync('python3', ['view/web/build.py', '--out', dist], { cwd: ROOT, stdio: 'inherit' });
  backend = await startBackend({ web: dist });
  browser = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
});

after(async () => {
  await browser?.close();
  backend?.stop();
  if (dist) rmSync(dist, { recursive: true, force: true });
});

/** 新的瀏覽器環境（像一台新裝置）：擋掉字型、記下頁面錯誤 */
async function device({ width = 1280, height = 900, serviceWorkers = 'block' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', serviceWorkers });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', e => problems.push(`程式錯誤：${e.message}`));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // 管理頁沒登入時 getMe 回 401、故意輸錯密碼回 401，是預期的
    if (/status of 401/.test(t)) return;
    problems.push(`主控台錯誤：${t}`);
  });
  return { ctx, page };
}

const noProblems = () => assert.deepEqual(problems.splice(0), [], '頁面不應該有錯誤');
const text = (page, sel) => page.locator(sel).first().innerText();

test('首頁：排版 C 的磚塊、今天的課、公告、畢業門檻都畫出來', { skip }, async () => {
  const { ctx, page } = await device();
  await page.goto(backend.url + '/');
  await page.waitForSelector('.bento .today');
  for (const sel of ['.today', '.plan', '.todo', '.find', '.news', '.week', '.favs', '.gradt', '.go']) {
    assert.equal(await page.locator(`.bento ${sel}`).count(), 1, sel);
  }
  assert.equal(await page.locator('.news .nw2').count(), 3, '首頁列出前 3 則公告');
  assert.match(await text(page, '.plan'), /5\s*門課/);
  assert.match(await text(page, '.plan'), /衝堂/, '示範課表週四有衝堂');
  await ctx.close();
  noProblems();
});

test('找課：搜尋、加入課表，首頁的課表數字跟著變', { skip }, async () => {
  const { ctx, page } = await device();
  await page.goto(backend.url + '/');
  await page.waitForSelector('.bento .plan');
  await page.click('.find .big');
  await page.fill('#kw', '流行病學');
  const add = page.locator('#qres [data-act=add]').first();
  await add.waitFor();
  await add.click();
  await page.waitForSelector('#toast.on');
  assert.match(await text(page, '#toast'), /已加入/);
  await page.goBack();
  await page.waitForFunction(() => /6\s*門課/.test(document.querySelector('.plan')?.innerText || ''));
  await ctx.close();
  noProblems();
});

test('公告：打開一則就變成已讀，未讀數少一', { skip }, async () => {
  const { ctx, page } = await device();
  await page.goto(backend.url + '/');
  await page.waitForSelector('.news .nw2');
  const unread = async () => +((await text(page, '.news .th span')).match(/(\d+) 則未讀/)?.[1] || 0);
  const before = await unread();
  assert.ok(before > 0);
  await page.click('.news .nw2 >> nth=0');
  await page.waitForSelector('#ov.on .det');
  await page.goBack();
  await page.waitForFunction(n => +(document.querySelector('.news .th span')?.innerText.match(/(\d+) 則未讀/)?.[1] || 0) === n - 1, before);
  await ctx.close();
  noProblems();
});

test('帳號：改成教職員，首頁就沒有畢業門檻', { skip }, async () => {
  const { ctx, page } = await device({ width: 390, height: 844 });
  await page.goto(backend.url + '/');
  await page.waitForSelector('.bento .gradt');
  await page.click('.top .me');
  await page.click('[data-act=prole][data-v=staff]');
  await page.click('[data-act=psave]');
  await page.waitForSelector('#toast.on');
  await page.goBack();
  await page.waitForSelector('.bento.nograd');
  assert.equal(await page.locator('.bento .gradt').count(), 0);
  await ctx.close();
  noProblems();
});

test('離線：打開過一次後斷網，重新整理還看得到上次的資料', { skip }, async () => {
  const { ctx, page } = await device({ serviceWorkers: 'allow' });
  await page.goto(backend.url + '/');
  await page.waitForSelector('.bento .news .nw2');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector('.bento .news .nw2');
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.bento .today');
  await page.waitForFunction(() => /離線/.test(document.querySelector('.top p')?.innerText || ''));
  assert.ok(await page.locator('.news .nw2').count() > 0, '離線時公告用上次的結果');
  await ctx.close();
  // 斷網後 Service Worker 以外的請求失敗會記在主控台，這是預期的
  problems.splice(0);
});

test('管理頁：poster 發的公告，符合對象的學生在河道看得到；poster 看不到其他管理項目', { skip }, async () => {
  const title = `二年級實習說明會 ${Date.now() % 100000}`;
  const admin = await device();
  const p = admin.page;
  await p.goto(backend.url + '/console.html');
  await p.fill('form[data-form=login] [name=username]', 'nursing');
  await p.fill('form[data-form=login] [name=password]', 'wrong-password-1');
  await p.click('form[data-form=login] [type=submit]');
  await p.waitForFunction(() => document.querySelector('form[data-form=login] .msg')?.textContent);
  await p.fill('form[data-form=login] [name=password]', DEMO_PASSWORD);
  await p.click('form[data-form=login] [type=submit]');
  await p.waitForSelector('[data-act=annNew]');
  assert.equal(await p.locator('.tabs').count(), 0, 'poster 只有公告一項');
  await p.click('[data-act=annNew]');
  await p.fill('form[data-form=annSave] [name=title]', title);
  await p.fill('form[data-form=annSave] [name=body]', '週五中午在 B 棟演講廳。');
  await p.click('form[data-form=annSave] label.chip:has(input[name=grades][value="2"])');
  await p.selectOption('#annDeptPick', '11140');
  await p.click('[data-act=annAddDept]');
  await p.click('form[data-form=annSave] [name=publish]');
  await p.waitForSelector(`.crow:has-text("${title}")`);
  await admin.ctx.close();

  const student = await device();
  await student.page.goto(backend.url + '/');
  await student.page.waitForSelector('.news .nw2');
  await student.page.click('.news [data-v=feed]');
  await student.page.waitForSelector(`#ov .ann:has-text("${title}")`);
  await student.ctx.close();
  noProblems();
});

test('管理頁：yggdrasil 新增帳號拿到臨時密碼，對方第一次登入要先改密碼', { skip }, async () => {
  const { ctx, page } = await device();
  await page.goto(backend.url + '/console.html');
  await page.fill('[name=username]', 'root');
  await page.fill('[name=password]', DEMO_PASSWORD);
  await page.click('form[data-form=login] [type=submit]');
  await page.click('[data-act=go][data-v=acc]');
  await page.click('[data-act=accNew]');
  await page.fill('form[data-form=accCreate] [name=username]', 'e2e-poster');
  await page.fill('form[data-form=accCreate] [name=displayName]', '測試單位');
  await page.click('form[data-form=accCreate] [type=submit]');
  const temp = (await page.locator('#tempPw').innerText()).trim();
  assert.match(temp, /^\S{10,}$/);
  await page.click('#ov [data-sheet=close] >> nth=-1');
  await page.click('[data-act=logout]');

  await page.fill('[name=username]', 'e2e-poster');
  await page.fill('[name=password]', temp);
  await page.click('form[data-form=login] [type=submit]');
  await page.waitForSelector('form[data-form=password]');
  await page.fill('[name=current]', temp);
  await page.fill('[name=next]', 'Tester2026ok');
  await page.fill('[name=again]', 'Tester2026ok');
  await page.click('form[data-form=password] [type=submit]');
  await page.waitForSelector('[data-act=annNew]');
  await ctx.close();
  noProblems();
});
