#!/usr/bin/env node
/**
 * MVC 架構檢查：node tools/check-architecture.js
 *
 * 1. 相依方向：每一層只能 import 允許的層（見 RULES）。JSDoc 裡的型別引用不算。
 * 2. 瀏覽器 API：Model 與 Controller 不能直接碰 DOM、localStorage、fetch 等；View 不能存取儲存空間或網路。
 * 3. 動作對照：View 送出的每個動作都有 Controller 處理，Controller 處理的動作也都有畫面會送出。
 *
 * 有違規時列出檔案與行號，並以非零結束碼結束（可放進 CI）。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'js');

/** 各層可以 import 的層。main.js 是組裝的地方，可以 import 全部。 */
const RULES = {
  core: ['core'],
  infra: ['core', 'infra'],
  model: ['core', 'model'],
  view: ['view'],
  controller: ['core', 'model', 'controller', 'view/format'],
  main: ['core', 'infra', 'model', 'view', 'controller'],
};

const DOM = ['document', 'window', 'navigator', 'location', 'history', 'requestAnimationFrame', 'cancelAnimationFrame',
  'matchMedia', 'getComputedStyle', 'IntersectionObserver', 'Image', 'HTMLElement', 'Element', 'Node'];
const STORAGE = ['localStorage', 'sessionStorage', 'indexedDB', 'fetch', 'XMLHttpRequest', 'caches'];

/** 各層禁止使用的全域名稱 */
const FORBIDDEN = {
  core: [...DOM, ...STORAGE, 'setTimeout', 'setInterval'],
  model: [...DOM, ...STORAGE, 'setTimeout', 'setInterval'],
  controller: [...DOM, ...STORAGE],
  view: STORAGE,
  infra: [],
  main: [],
};

/** @param {string} dir */
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

/** @param {string} file */
function layerOf(file) {
  const rel = relative(SRC, file).split(sep);
  return rel.length === 1 ? 'main' : rel[0];
}

/**
 * 依 import 的目標判斷層（view/format 單獨算，因為 Controller 可以用它組訊息文字）。
 * @param {string} target 絕對路徑
 */
function targetLayer(target) {
  const rel = relative(SRC, target).split(sep).join('/');
  if (rel === 'view/format.js') return 'view/format';
  return rel.includes('/') ? rel.split('/')[0] : 'main';
}

/**
 * 把註解換成空白、字串內容換成空白（保留行號），方便找 import 與全域名稱。
 * 樣板字串裡的 ${…} 運算式保留，因為裡面是程式。
 * @param {string} src
 * @param {{keepStrings?: boolean}} [o]
 */
function strip(src, { keepStrings = false } = {}) {
  let out = '';
  let i = 0;
  /** @type {string[]} 樣板字串的巢狀層次 */
  const stack = [];
  const blank = s => s.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    const inTemplateExpr = stack.length && stack[stack.length - 1] === '${';
    if (c === '/' && n === '/') {
      const end = src.indexOf('\n', i);
      const j = end < 0 ? src.length : end;
      out += blank(src.slice(i, j));
      i = j;
    } else if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      const j = end < 0 ? src.length : end + 2;
      out += blank(src.slice(i, j));
      i = j;
    } else if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      const body = src.slice(i + 1, j);
      out += c + (keepStrings ? body : blank(body)) + c;
      i = j + 1;
    } else if (c === '`') {
      // 樣板字串：讀到 ` 或 ${
      let j = i + 1;
      let body = '';
      while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) {
        body += src[j];
        j += src[j] === '\\' ? 2 : 1;
      }
      out += '`' + (keepStrings ? body : blank(body));
      if (src[j] === '$') {
        stack.push('${');
        out += '${';
        i = j + 2;
      } else {
        out += '`';
        i = j + 1;
      }
    } else if (c === '}' && inTemplateExpr) {
      stack.pop();
      // 回到樣板字串
      let j = i + 1;
      let body = '';
      while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) {
        body += src[j];
        j += src[j] === '\\' ? 2 : 1;
      }
      out += '}' + (keepStrings ? body : blank(body));
      if (src[j] === '$') {
        stack.push('${');
        out += '${';
        i = j + 2;
      } else {
        out += '`';
        i = j + 1;
      }
    } else if (c === '{' && stack.length) {
      stack.push('{');
      out += c;
      i++;
    } else if (c === '}' && stack.length) {
      stack.pop();
      out += c;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

const files = walk(SRC);
const problems = [];
/** @type {Record<string, Record<string, number>>} 層 → 被 import 的層 → 次數 */
const graph = {};
const emitted = new Map();
const handled = new Map();

for (const file of files) {
  const layer = layerOf(file);
  const raw = readFileSync(file, 'utf8');
  const code = strip(raw);
  const withStrings = strip(raw, { keepStrings: true });
  const rel = relative(ROOT, file);

  // 1. import
  const importRe = /\bimport\s*(?:[\w*{}\s,$]+\s*from\s*)?(['"])([^'"]+)\1|\bimport\s*\(\s*(['"])([^'"]+)\3\s*\)|\bexport\s*[\w*{}\s,$]+\s*from\s*(['"])([^'"]+)\5/g;
  for (const m of withStrings.matchAll(importRe)) {
    // 只看程式碼裡真的有 import 的位置（註解已經被換成空白）
    if (!/\b(import|export)\b/.test(code.slice(m.index, m.index + 6))) continue;
    const spec = m[2] || m[4] || m[6];
    if (!spec.startsWith('.')) {
      problems.push(`${rel}:${lineOf(raw, m.index)}  不允許外部套件：${spec}`);
      continue;
    }
    const to = targetLayer(resolve(dirname(file), spec));
    graph[layer] = graph[layer] || {};
    graph[layer][to] = (graph[layer][to] || 0) + 1;
    if (!RULES[layer].includes(to) && !(to === 'view/format' && RULES[layer].includes('view'))) {
      problems.push(`${rel}:${lineOf(raw, m.index)}  ${layer} 不能 import ${to}（${spec}）`);
    }
  }

  // 2. 全域名稱（前面不是「.」或「#」，也不是物件屬性名稱）
  // view/format.js 給 Controller 組訊息文字用，必須和 Model 一樣是不碰瀏覽器的純函式
  const forbidden = relative(SRC, file).split(sep).join('/') === 'view/format.js' ? FORBIDDEN.model : FORBIDDEN[layer];
  for (const name of forbidden) {
    const re = new RegExp(`(^|[^.#\\w$])${name}\\b(?!\\s*:)`, 'g');
    for (const m of code.matchAll(re)) {
      problems.push(`${rel}:${lineOf(raw, m.index + m[1].length)}  ${layer} 不能使用 ${name}`);
    }
  }

  // 3. 動作：View 裡像「功能.動詞」的字串（data-act 屬性或傳給 emit 的名稱），Controller 裡 actions() 的鍵
  if (layer === 'view') {
    for (const m of withStrings.matchAll(/data-act="([a-z]+\.[A-Za-z]+)"|['"]([a-z]+\.[A-Za-z]+)['"]/g)) {
      const name = m[1] || m[2];
      if (!emitted.has(name)) emitted.set(name, `${rel}:${lineOf(raw, m.index)}`);
    }
  }
  if (layer === 'controller') {
    for (const m of withStrings.matchAll(/'([a-z]+\.[A-Za-z]+)':/g)) handled.set(m[1], `${rel}:${lineOf(raw, m.index)}`);
  }
}

// View 裡的字串只算前綴與 Controller 動作相同的（排除 'sw.js' 這類檔名）
const prefixes = new Set([...handled.keys()].map(n => n.split('.')[0]));
for (const name of [...emitted.keys()]) if (!prefixes.has(name.split('.')[0])) emitted.delete(name);

for (const [name, where] of emitted) if (!handled.has(name)) problems.push(`${where}  畫面送出的動作「${name}」沒有 Controller 處理`);
for (const [name, where] of handled) if (!emitted.has(name)) problems.push(`${where}  動作「${name}」沒有畫面會送出`);

console.log(`檢查 ${files.length} 個模組、${handled.size} 個動作`);
for (const [from, tos] of Object.entries(graph).sort()) {
  console.log(`  ${from.padEnd(10)} → ${Object.entries(tos).sort().map(([t, n]) => `${t} ${n}`).join('、')}`);
}
if (problems.length) {
  console.log(`\n${problems.length} 個問題：`);
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log('\n沒有違規：Model 不認識 View 與 Controller，View 不認識 Model 與 Controller，畫面送出的動作都有人處理。');
