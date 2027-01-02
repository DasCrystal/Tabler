// 第一次收到請求時建立資料表、身分組、單位和 root，部署時不用另外跑指令。
// root 的密碼來自 Cloudflare 的 Secret：ROOT_PASSWORD。沒設定時不會建立帳號，網站會提示要先設定。
import { SCHEMA, MIGRATIONS } from './schema.js';
import { hashPassword, HttpError } from './lib.js';
import { upgradeForms } from './forms.js';
import base from '../seed/base.json' with { type: 'json' };

let ready = false;
const AT0 = '2026-12-01T00:00:00.000Z';

export async function ensureDb(env) {
  if (ready) return;
  const db = env.DB;
  const done = await db
    .prepare("SELECT v FROM meta WHERE k = 'seeded'")
    .first()
    .catch(() => null);
  if (done) {
    await migrate(db);
    ready = true;
    return;
  }
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  if (await db.prepare("SELECT v FROM meta WHERE k = 'seeded'").first()) {
    await migrate(db);
    ready = true;
    return;
  }
  if (!env.ROOT_PASSWORD)
    throw new HttpError(503, '網站還沒設定好：請在 Cloudflare 的 Variables and Secrets 加上 ROOT_PASSWORD 這個 Secret');
  if (String(env.ROOT_PASSWORD).length < 10) throw new HttpError(503, 'ROOT_PASSWORD 至少要 10 個字');
  await migrate(db);
  await seed(db, env);
  ready = true;
}
// 補跑還沒跑過的改版。兩個請求同時跑也沒關係：欄位已經存在就略過
async function migrate(db) {
  const v = Number((await db.prepare("SELECT v FROM meta WHERE k = 'schema'").first())?.v || 1);
  for (const [n, stmts] of MIGRATIONS) {
    if (n <= v) continue;
    for (const s of stmts) {
      try {
        await db.prepare(s).run();
      } catch (e) {
        if (!/duplicate column/i.test(String(e?.message || e))) throw e;
      }
    }
    if (n === 3) await upgradeForms(db);
    await db.prepare("INSERT INTO meta(k, v) VALUES('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(n)).run();
  }
}

// 只建立運作必要的資料：身分組、組織規程裡的單位（還不能登入）和 root。其他內容都在網站上建立
async function seed(db, env) {
  const j = JSON.stringify,
    pw = await hashPassword(String(env.ROOT_PASSWORD));
  const S = base.roles.map(r =>
    db.prepare('INSERT OR IGNORE INTO roles(k,name,descr,perms) VALUES(?,?,?,?)').bind(r.k, r.name, r.descr, j(r.perms)),
  );
  const add = (id, name, ini, color, role, unit, kind, perms, hash, salt) =>
    S.push(
      db
        .prepare(
          'INSERT OR IGNORE INTO accounts(id,name,ini,color,role,unit,kind,perms,pw_hash,pw_salt,active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?)',
        )
        .bind(id, name, ini, color, role, unit, kind, j(perms), hash, salt, AT0),
    );
  add('root', 'root', 'r', '--d4', 'root', null, null, {}, pw.hash, pw.salt);
  // 上級單位要先建立
  for (const u of [...base.units].sort((a, b) => (a.unit ? 1 : 0) - (b.unit ? 1 : 0)))
    add(u.id, u.name, u.ini, u.color, 'unit', u.unit, '校內', u.id === 'curri' ? { course: 'all' } : {}, null, null);
  S.push(db.prepare("INSERT OR IGNORE INTO meta(k, v) VALUES('seeded', ?)").bind(new Date().toISOString()));
  for (let i = 0; i < S.length; i += 80) await db.batch(S.slice(i, i + 80));
}
