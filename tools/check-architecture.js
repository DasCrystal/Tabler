#!/usr/bin/env node
/**
 * MVC 分層檢查：node tools/check-architecture.js（npm run check）
 *
 * 前端的程式分三塊，各自只能依賴允許的部分：
 *
 *   view/web/src/js/**          View：畫面。只能 import View 自己的檔案。
 *   view/web/src/js/main.js     組裝學生用的 App：可以 import Controller、定義檔與前端 Model。
 *   view/web/src/js/console-main.js  組裝管理頁：可以 import Controller 與定義檔（管理頁沒有前端 Model）。
 *   controller/frontend/**      Controller（前端部分）：只能 import 自己的檔案。
 *   model/frontend/**           前端 Model：只能 import 自己的檔案與 Controller 的錯誤格式（errors.js）。
 *
 * 另外檢查：
 *   1. 瀏覽器 API：只有 Controller 的 https.js 能連網（fetch）；只有前端 Model 能用 localStorage、IndexedDB；
 *      只有 Controller 的離線快取與 Service Worker 能用 Cache Storage；Model 與 Controller 不能碰 DOM。
 *   2. 操作名稱：View 與前端 Model 呼叫的每個操作都要在定義檔裡；管理頁與前端 Model 只能呼叫後端操作。
 *   3. 後端（Go）的 import 方向：後端 Model 不能依賴 Controller 與 View；定義檔不依賴任何一邊；
 *      Controller 的 HTTPS 介面只能透過 service 使用後端 Model，不能直接碰資料庫（權限都在 service 檢查）。
 *      cmd/ 底下的進入點負責組裝，不檢查。
 *
 * 有違規時列出檔案與行號，並以非零結束碼結束（CI 會跑）。測試檔（tests/）不檢查。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rel = p => relative(ROOT, p).split(sep).join('/');

/** 檔案屬於哪一塊 */
function layerOf(path) {
  const r = rel(path);
  if (r === 'controller/protocol/operations.js') return 'protocol';
  if (r === 'view/web/src/js/main.js') return 'app-root';
  if (r === 'view/web/src/js/console-main.js') return 'console-root';
  if (r === 'view/web/src/sw.js') return 'sw';
  if (r.startsWith('view/web/src/js/console/')) return 'console-view';
  if (r.startsWith('view/web/src/js/')) return 'view';
  if (r.startsWith('controller/frontend/')) return 'controller';
  if (r.startsWith('model/frontend/')) return 'model';
  return null;
}

/** 各塊可以 import 的對象（塊名，或專案內的單一檔案） */
const IMPORTS = {
  protocol: [],
  sw: [],
  view: ['view'],
  'console-view': ['view', 'console-view'],
  controller: ['controller'],
  model: ['model', 'controller/frontend/errors.js'],
  'app-root': ['view', 'controller', 'protocol', 'model'],
  'console-root': ['view', 'console-view', 'controller', 'protocol'],
};

const DOM = ['document', 'window', 'history', 'matchMedia', 'requestAnimationFrame', 'IntersectionObserver', 'HTMLElement', 'Element', 'getComputedStyle', 'alert', 'confirm', 'prompt'];
const NET = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];
const STORE = ['localStorage', 'sessionStorage', 'indexedDB'];

/** 各塊不能用的全域 API；例外（某個檔案可以用）寫在 ALLOW */
const FORBIDDEN = {
  view: [...NET, ...STORE, 'caches'],
  'console-view': [...NET, ...STORE, 'caches'],
  'app-root': [...NET, ...STORE, 'caches'],
  'console-root': [...NET, ...STORE, 'caches'],
  controller: [...DOM, ...STORE, ...NET, 'caches'],
  model: [...DOM, ...NET, 'caches', 'sessionStorage'],
  protocol: [...DOM, ...NET, ...STORE, 'caches'],
  sw: [...DOM, ...STORE],
};
const ALLOW = {
  'controller/frontend/https.js': ['fetch'],
  'controller/frontend/offline-cache.js': ['caches'],
  'view/web/src/sw.js': ['fetch', 'caches'],
};

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (name === 'tests' || name === 'node_modules') return [];
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

/** 去掉註解（保留行數）；字串裡的 // 不算註解 */
function stripComments(code) {
  code = code.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return code.split('\n').map(line => {
    for (let i = line.indexOf('//'); i >= 0; i = line.indexOf('//', i + 2)) {
      const before = line.slice(0, i);
      const open = ["'", '"', '`'].some(q => (before.split(q).length - 1) % 2 === 1);
      if (!open && !before.endsWith(':')) return before;
    }
    return line;
  }).join('\n');
}

const lineOf = (code, index) => code.slice(0, index).split('\n').length;

const problems = [];
const report = (file, line, msg) => problems.push(`${rel(file)}:${line}  ${msg}`);

const { operations } = await import(pathToFileURL(join(ROOT, 'controller/protocol/operations.js')).href);

const files = [
  ...walk(join(ROOT, 'view/web/src/js')),
  join(ROOT, 'view/web/src/sw.js'),
  ...walk(join(ROOT, 'controller/frontend')),
  ...walk(join(ROOT, 'model/frontend')),
  join(ROOT, 'controller/protocol/operations.js'),
];

for (const file of files) {
  const layer = layerOf(file);
  const code = stripComments(readFileSync(file, 'utf8'));

  // 1. import 的方向
  for (const m of code.matchAll(/^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) {
    const spec = m[1] || m[2];
    if (!spec.startsWith('.')) {
      report(file, lineOf(code, m.index), `不能 import 套件「${spec}」：前端不用外部套件`);
      continue;
    }
    const target = resolve(dirname(file), spec);
    const targetLayer = layerOf(target);
    const ok = IMPORTS[layer].some(a => a === targetLayer || a === rel(target));
    if (!ok) report(file, lineOf(code, m.index), `${layer} 不能 import ${rel(target)}（${targetLayer || '專案外'}）`);
  }
  if (/\bimport\s*\(/.test(code)) report(file, lineOf(code, code.search(/\bimport\s*\(/)), '不要用動態 import()：建置只追蹤靜態 import');

  // 2. 瀏覽器 API
  const allowed = ALLOW[rel(file)] || [];
  for (const name of FORBIDDEN[layer] || []) {
    if (allowed.includes(name)) continue;
    const re = new RegExp(`(?:(?<![\\w$.])|(?:globalThis|window|self|win)\\s*\\.\\s*)${name}\\b(?!\\s*:)`, 'g');
    for (const m of code.matchAll(re)) {
      const prev = code.slice(Math.max(0, m.index - 1), m.index);
      if (prev === '.' && !/(?:globalThis|window|self|win)\s*\.\s*$/.test(code.slice(Math.max(0, m.index - 20), m.index + 1))) continue;
      report(file, lineOf(code, m.index), `${layer} 不能用 ${name}`);
    }
  }
  if (!['view', 'console-view', 'app-root', 'console-root'].includes(layer) && /\.innerHTML\b|insertAdjacentHTML/.test(code)) {
    report(file, lineOf(code, code.search(/\.innerHTML\b|insertAdjacentHTML/)), `${layer} 不能改畫面（innerHTML）`);
  }

  // 3. 操作名稱
  if (['view', 'console-view', 'model'].includes(layer)) {
    for (const m of code.matchAll(/\b(?:call|run|soft)\(\s*'([A-Za-z]+)'/g)) {
      const op = operations[m[1]];
      if (!op) report(file, lineOf(code, m.index), `定義檔沒有操作 ${m[1]}`);
      else if (layer !== 'view' && op.model !== 'backend') report(file, lineOf(code, m.index), `${layer === 'model' ? '前端 Model' : '管理頁'} 只能呼叫後端操作，${m[1]} 是 ${op.model}`);
    }
  }
}

// 4. 後端（Go）的 import 方向
const MODULE = readFileSync(join(ROOT, 'go.mod'), 'utf8').match(/^module\s+(\S+)/m)[1] + '/';
const GO_RULES = [
  { dir: 'model/backend', deny: /^(controller|view)\//, why: '後端 Model 不能依賴 Controller 或 View' },
  { dir: 'controller/protocol', deny: /^(model|view)\//, why: '定義檔不能依賴 Model 或 View' },
  {
    dir: 'controller/backend/httpapi',
    deny: /^(view\/|model\/backend\/(store|fixture|migrations)(\/|$))/,
    why: 'HTTPS 介面只能透過 service 使用後端 Model，不能直接碰資料庫',
  },
];
const goFiles = dir => readdirSync(dir).flatMap(name => {
  const p = join(dir, name);
  if (statSync(p).isDirectory()) return name === 'cmd' || name === 'testdata' ? [] : goFiles(p);
  return name.endsWith('.go') && !name.endsWith('_test.go') ? [p] : [];
});
let goCount = 0;
for (const rule of GO_RULES) {
  for (const file of goFiles(join(ROOT, rule.dir))) {
    goCount++;
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
    const specs = [];
    for (const m of code.matchAll(/^import\s*\(([\s\S]*?)^\)/gm)) {
      for (const q of m[1].matchAll(/"([^"]+)"/g)) specs.push([q[1], m.index + m[0].indexOf(q[0])]);
    }
    for (const m of code.matchAll(/^import\s+(?:[\w.]+\s+)?"([^"]+)"/gm)) specs.push([m[1], m.index]);
    for (const [spec, at] of specs) {
      if (!spec.startsWith(MODULE)) continue;
      const target = spec.slice(MODULE.length);
      if (rule.deny.test(target)) report(file, lineOf(code, at), `${rule.why}：import 了 ${target}`);
    }
  }
}

if (problems.length) {
  console.error(`分層檢查沒有通過（${problems.length} 個問題）：\n` + problems.map(p => '  ' + p).join('\n'));
  process.exit(1);
}
console.log(`分層檢查通過：${files.length} 個 JavaScript 檔、${goCount} 個 Go 檔。`);
