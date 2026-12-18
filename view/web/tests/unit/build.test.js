/**
 * 建置腳本（build.py）：輸出到暫存資料夾，檢查路徑、預先載入與 Service Worker 的快取清單。
 *
 * 所有輸出都在作業系統的暫存資料夾裡；「拒絕輸出到原始碼資料夾」的檢查也是對一份暫存的專案複本做，
 * 就算檢查失效，也不會動到真正的專案。
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'dabiaoge-build-'));
after(() => rmSync(work, { recursive: true, force: true }));

/**
 * @param {string} out 輸出資料夾（一定在暫存資料夾裡）
 * @param {string} [root] 用哪一份專案的 build.py
 */
function build(out, root = ROOT) {
  return execFileSync('python3', [join(root, 'build.py'), '--out', out], { encoding: 'utf8' });
}

/** 某資料夾底下的所有檔案（相對路徑） */
function filesUnder(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    return e.isDirectory() ? filesUnder(p, base) : [p.slice(base.length + 1)];
  });
}

test('建置：資源放在有版本號的資料夾，index.html 預先載入所有模組與課程資料', () => {
  const out = join(work, 'dist');
  const version = /版本 ([0-9a-f]{10})/.exec(build(out))[1];
  const base = `assets/${version}`;
  const html = readFileSync(join(out, 'index.html'), 'utf8');

  assert.ok(html.includes(`<link rel="stylesheet" href="${base}/css/app.css">`));
  assert.ok(html.includes(`<script type="module" src="${base}/js/main.js"></script>`));
  const jsFiles = filesUnder(join(ROOT, 'src/js'));
  const preloads = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => m[1]);
  assert.equal(preloads.length, jsFiles.length);
  assert.ok(html.includes(`<link rel="preload" href="${base}/data/courses.json" as="fetch" crossorigin>`));
  assert.ok(html.includes('<meta name="service-worker" content="sw.js">'));
  for (const p of [...preloads, `${base}/css/app.css`, `${base}/data/courses.json`, 'manifest.json']) {
    assert.ok(existsSync(join(out, p)), `${p} 存在`);
  }
});

test('建置：Service Worker 帶版本號，預先快取清單的每個檔案都存在', () => {
  const out = join(work, 'dist-sw');
  const version = /版本 ([0-9a-f]{10})/.exec(build(out))[1];
  const sw = readFileSync(join(out, 'sw.js'), 'utf8');
  assert.ok(sw.includes(`const VERSION = 'dabiaoge-${version}';`));
  assert.doesNotMatch(sw, /build:version|build:precache|這是範本/);
  const precache = JSON.parse(/const PRECACHE = (\[.*\]);/.exec(sw)[1]);
  assert.equal(precache[0], './');
  for (const p of ['./manifest.json', `./assets/${version}/js/main.js`, `./assets/${version}/data/courses.json`]) {
    assert.ok(precache.includes(p), `${p} 有預先快取`);
  }
  for (const p of precache.slice(1)) assert.ok(existsSync(join(out, p)), `${p} 存在`);
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  for (const icon of manifest.icons) {
    assert.ok(precache.includes(`./${icon.src.replace(/^\.\//, '')}`), `${icon.src} 有預先快取`);
  }
});

test('建置：內容沒變，版本號就不變', () => {
  const a = /版本 (\w+)/.exec(build(join(work, 'a')))[1];
  const b = /版本 (\w+)/.exec(build(join(work, 'b')))[1];
  assert.equal(a, b);
});

test('建置：拒絕輸出到專案本身或 src（在暫存的專案複本上檢查）', () => {
  const copy = join(work, 'project');
  cpSync(join(ROOT, 'build.py'), join(copy, 'build.py'));
  cpSync(join(ROOT, 'src'), join(copy, 'src'), { recursive: true });
  for (const bad of [copy, join(copy, 'src'), join(copy, 'src/js')]) {
    const r = spawnSync('python3', [join(copy, 'build.py'), '--out', bad], { encoding: 'utf8' });
    assert.notEqual(r.status, 0, bad);
    assert.match(r.stderr, /不能輸出到/);
  }
  assert.ok(existsSync(join(copy, 'src/index.html')));
  assert.ok(existsSync(join(copy, 'src/js/main.js')));
  // 複本本身仍可正常建置到自己的 dist
  assert.match(build(join(copy, 'dist'), copy), /版本 [0-9a-f]{10}/);
});
