// 本機開發伺服器：不用安裝任何套件，用 Node 內建的 SQLite 模擬 D1。
// 用法：node dev/server.mjs [port]　→　http://127.0.0.1:8788/
// 資料存在 dev/.data/，刪掉這個資料夾就會重新建立示範資料。示範帳號的密碼是 DemoPass2026，
// 想換可以設定環境變數 DEMO_PASSWORD、ROOT_PASSWORD。
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../src/worker.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(root, 'dev/.data');
mkdirSync(dataDir, { recursive: true });

export function makeD1(file) {
  const db = new DatabaseSync(file);
  const clean = a => a.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v instanceof ArrayBuffer ? new Uint8Array(v) : v));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async all() { return { results: db.prepare(sql).all(...clean(args)) }; },
    async first() { return db.prepare(sql).get(...clean(args)) ?? null; },
    async run() { const r = db.prepare(sql).run(...clean(args)); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: sql => stmt(sql),
    async batch(list) { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const ASSETS = {
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = join(root, 'public', p);
    if (!f.startsWith(join(root, 'public')) || !existsSync(f)) return new Response(readFileSync(join(root, 'public/index.html')), { headers: { 'content-type': TYPES['.html'] } });
    return new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream' } });
  },
};
const env = {
  DB: makeD1(join(dataDir, 'now.sqlite')), ASSETS,
  DEMO_PASSWORD: process.env.DEMO_PASSWORD || 'DemoPass2026', ROOT_PASSWORD: process.env.ROOT_PASSWORD || 'DemoPass2026',
};

const port = Number(process.argv[2]) || 8788;
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await handle(new Request(`http://${req.headers.host || `127.0.0.1:${port}`}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`北護 NOW：http://127.0.0.1:${port}/`));
