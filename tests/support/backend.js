/**
 * 測試用：啟動真的後端（開發伺服器，SQLite 記憶體資料庫＋示範資料），
 * 以及用 Controller 定義檔檢查一批回應（go run ./controller/protocol/cmd/validate）。
 * 需要 Go；沒有 Go 時 hasGo() 為 false，測試會跳過。
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');

export function hasGo() {
  return spawnSync('go', ['version'], { stdio: 'ignore' }).status === 0;
}

/**
 * @param {{web?: string}} [options] web：前端檔案目錄（端對端測試用建置好的 dist）
 * @returns {Promise<{url: string, stop: () => void}>}
 */
export async function startBackend({ web } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'dbg-backend-'));
  const bin = join(dir, 'devserver');
  execFileSync('go', ['build', '-o', bin, './controller/backend/cmd/devserver'], { cwd: ROOT, stdio: 'inherit' });
  const proc = spawn(bin, ['-addr', '127.0.0.1:0', '-quiet', '-web', web || dir], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, fail) => {
    let log = '';
    const timer = setTimeout(() => fail(new Error('開發伺服器沒有啟動：' + log)), 60000);
    proc.stderr.on('data', d => {
      log += d;
      const m = log.match(/http:\/\/(127\.0\.0\.1:\d+)/);
      if (m) {
        clearTimeout(timer);
        ok('http://' + m[1]);
      }
    });
    proc.on('exit', code => fail(new Error(`開發伺服器結束（${code}）：${log}`)));
  });
  return {
    url,
    stop() {
      proc.kill();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

/**
 * 用定義檔檢查回應。
 * @param {{op: string, status: number, body: any}[]} records
 * @returns {{index: number, op: string, error: string}[]} 不符合的回應
 */
export function validate(records) {
  const r = spawnSync('go', ['run', './controller/protocol/cmd/validate'], { cwd: ROOT, input: JSON.stringify(records), encoding: 'utf8' });
  if (r.status === 2 || r.error) throw new Error('檢查程式無法執行：' + (r.stderr || r.error));
  return r.stdout.trim() ? r.stdout.trim().split('\n').map(l => JSON.parse(l)) : [];
}

/** 一個瀏覽器的 Cookie（登入管理頁的測試用） */
export function cookieFetch(base) {
  const jar = new Map();
  return async (path, init = {}) => {
    const headers = new Headers(init.headers);
    if (jar.size) headers.set('Cookie', [...jar].map(([k, v]) => `${k}=${v}`).join('; '));
    const res = await fetch(new URL(path, base), { ...init, headers });
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';');
      const [k, v] = pair.split('=');
      if (attrs.some(a => /max-age=0|max-age=-/i.test(a))) jar.delete(k.trim());
      else jar.set(k.trim(), v);
    }
    return res;
  };
}
