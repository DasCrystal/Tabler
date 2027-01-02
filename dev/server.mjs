// 本機開發伺服器：不用安裝任何套件，用 Node 內建的 SQLite 模擬 D1。
// 用法：node dev/server.mjs [port]　→　http://127.0.0.1:8788/
// 資料存在 dev/.data/，刪掉這個資料夾就會回到空白網站。本機 root 的密碼第一次啟動時隨機產生，
// 印在終端機並存在 dev/.data/root-password；想自己決定就設定環境變數 ROOT_PASSWORD。
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { handle } from '../src/worker.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(root, 'dev/.data');
mkdirSync(dataDir, { recursive: true });

// 密碼不寫在程式裡：沒有指定時隨機產生，存在不進 Git 的 dev/.data/
function devRootPassword() {
  if (process.env.ROOT_PASSWORD) return process.env.ROOT_PASSWORD;
  const file = join(dataDir, 'root-password');
  if (!existsSync(file)) writeFileSync(file, randomBytes(12).toString('hex'), { mode: 0o600 });
  return readFileSync(file, 'utf8').trim();
}

export function makeD1(file) {
  const db = new DatabaseSync(file);
  const clean = a =>
    a.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v instanceof ArrayBuffer ? new Uint8Array(v) : v));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async all() {
      return { results: db.prepare(sql).all(...clean(args)) };
    },
    async first() {
      return db.prepare(sql).get(...clean(args)) ?? null;
    },
    async run() {
      const r = db.prepare(sql).run(...clean(args));
      return { meta: { changes: Number(r.changes) } };
    },
  });
  return {
    prepare: sql => stmt(sql),
    async batch(list) {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of list) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const TYPES = {
  '.woff2': 'font/woff2',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
// public/_headers：Cloudflare 靜態資源的標頭規則。只支援「路徑 + *」這種寫法，夠本機用
const HEADER_RULES = (() => {
  const rules = [];
  let cur = null;
  if (!existsSync(join(root, 'public/_headers'))) return rules;
  for (const line of readFileSync(join(root, 'public/_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      cur = { path: line.trim(), headers: {} };
      rules.push(cur);
      continue;
    }
    const i = line.indexOf(':');
    if (cur && i > 0) cur.headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return rules;
})();
const headersFor = p =>
  Object.assign(
    {},
    ...HEADER_RULES.filter(r => (r.path.endsWith('*') ? p.startsWith(r.path.slice(0, -1)) : p === r.path)).map(r => r.headers),
  );
const ASSETS = {
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = join(root, 'public', p);
    // 和 Cloudflare 一樣：找不到的路徑回 404（網址用 # 切換頁面，不需要把所有路徑都導到 index.html），_headers 與 _ 開頭的檔案不公開
    if (!f.startsWith(join(root, 'public')) || p.split('/').some(s => s.startsWith('_')) || !existsSync(f) || !statSync(f).isFile())
      return new Response('Not found', { status: 404, headers: headersFor(p) });
    return new Response(readFileSync(f), {
      headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream', ...headersFor(p) },
    });
  },
};
const env = {
  // 本機的版本編號：public/ 最後修改的時間
  VERSION: {
    get id() {
      return String(
        Math.max(...readdirSync(join(root, 'public'), { recursive: true }).map(f => statSync(join(root, 'public', f)).mtimeMs)),
      );
    },
  },
  DB: makeD1(join(dataDir, 'now.sqlite')),
  ASSETS,
  // 本機不真的寄信：內容印在終端機，也存成 dev/.data/mail.txt
  DEV_MAIL: m => {
    const t = `寄給 ${m.to}\n${m.subject}\n\n${m.text}`;
    console.log(t);
    writeFileSync(join(dataDir, 'mail.txt'), t);
  },
  ROOT_PASSWORD: devRootPassword(),
};

const port = Number(process.argv[2]) || 8788;
createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  // 奇怪的請求（TRACE 之類 fetch 不支援的方法、壞掉的網址）只回錯誤，不讓整個伺服器當掉
  let r;
  try {
    r = await handle(
      new Request(`http://${req.headers.host || `127.0.0.1:${port}`}${req.url}`, {
        method: req.method,
        headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
      }),
      env,
    );
  } catch (e) {
    console.error(e);
    res.writeHead(e instanceof TypeError ? 400 : 500);
    res.end();
    return;
  }
  const h = {};
  r.headers.forEach((v, k) => {
    h[k] = v;
  });
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () =>
  console.log(
    `北護 NOW：http://127.0.0.1:${port}/\nroot 的密碼${process.env.ROOT_PASSWORD ? '用環境變數 ROOT_PASSWORD 指定的' : '在 dev/.data/root-password'}`,
  ),
);
