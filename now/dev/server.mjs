// 本機開發伺服器：不用安裝任何套件，用 Node 內建的 SQLite 模擬 D1、用資料夾模擬 R2。
// 用法：node dev/server.mjs [port]　→　http://127.0.0.1:8788/
// 資料存在 dev/.data/，刪掉這個資料夾就會重新建立示範資料。
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { handle } from '../src/worker.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(root, 'dev/.data');
const fresh = !existsSync(join(dataDir, 'now.sqlite'));
mkdirSync(join(dataDir, 'media'), { recursive: true });

export function makeD1(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');
  const clean = a => a.map(v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async all() { return { results: db.prepare(sql).all(...clean(args)) }; },
    async first() { return db.prepare(sql).get(...clean(args)) ?? null; },
    async run() { const r = db.prepare(sql).run(...clean(args)); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: sql => stmt(sql), exec: sql => db.exec(sql), raw: db };
}
export function makeR2(dir) {
  return {
    async put(key, buf, opt) { writeFileSync(join(dir, key), Buffer.from(buf)); writeFileSync(join(dir, key + '.type'), opt?.httpMetadata?.contentType || ''); },
    async get(key) { const p = join(dir, key); if (!existsSync(p)) return null; return { body: readFileSync(p) }; },
  };
}

const DB = makeD1(join(dataDir, 'now.sqlite'));
if (fresh) {
  if (!existsSync(join(root, 'migrations/0002_demo.sql'))) execFileSync(process.execPath, [join(root, 'tools/seed.mjs')], { stdio: 'inherit' });
  for (const f of readdirSync(join(root, 'migrations')).filter(f => f.endsWith('.sql')).sort()) DB.exec(readFileSync(join(root, 'migrations', f), 'utf8'));
  console.log('已建立示範資料');
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const ASSETS = {
  async fetch(req) {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = join(root, 'public', p);
    if (!f.startsWith(join(root, 'public')) || !existsSync(f)) return new Response(readFileSync(join(root, 'public/index.html')), { headers: { 'content-type': TYPES['.html'] } });
    return new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream' } });
  },
};
const env = { DB, MEDIA: makeR2(join(dataDir, 'media')), ASSETS };

const port = Number(process.argv[2]) || 8788;
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await handle(new Request(`http://127.0.0.1:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, '127.0.0.1', () => console.log(`北護 NOW：http://127.0.0.1:${port}/`));
