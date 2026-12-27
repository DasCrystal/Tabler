// 第一次收到請求時建立資料表並放入示範資料，部署時不用另外跑指令。
// 示範帳號的密碼來自 Cloudflare 的 Secrets：DEMO_PASSWORD（所有示範帳號）與 ROOT_PASSWORD（root）。
// 兩個都沒設定時不會建立帳號，網站會提示要先設定。
import { SCHEMA, MIGRATIONS } from './schema.js';
import { hashPassword, HttpError } from './lib.js';
import { upgradeForms } from './forms.js';
import demo from '../seed/demo.json' with { type: 'json' };
import demoForms from '../seed/forms.json' with { type: 'json' };

let ready = false;
const AT0 = '2026-12-01T00:00:00.000Z';

export async function ensureDb(env) {
  if (ready) return;
  const db = env.DB;
  const done = await db.prepare("SELECT v FROM meta WHERE k = 'seeded'").first().catch(() => null);
  if (done) { await migrate(db); ready = true; return; }
  await db.batch(SCHEMA.map(s => db.prepare(s)));
  if (await db.prepare("SELECT v FROM meta WHERE k = 'seeded'").first()) { await migrate(db); ready = true; return; }
  if (!env.DEMO_PASSWORD || !env.ROOT_PASSWORD) throw new HttpError(503, '網站還沒設定好：請在 Cloudflare 的 Variables and Secrets 加上 DEMO_PASSWORD 和 ROOT_PASSWORD 兩個 Secret');
  if (String(env.ROOT_PASSWORD).length < 10) throw new HttpError(503, 'ROOT_PASSWORD 至少要 10 個字');
  await seed(db, env);
  await migrate(db);
  ready = true;
}

// 補跑還沒跑過的改版。兩個請求同時跑也沒關係：欄位已經存在就略過
async function migrate(db) {
  const v = Number((await db.prepare("SELECT v FROM meta WHERE k = 'schema'").first())?.v || 1);
  for (const [n, stmts] of MIGRATIONS) {
    if (n <= v) continue;
    for (const s of stmts) {
      try { await db.prepare(s).run(); } catch (e) { if (!/duplicate column/i.test(String(e?.message || e))) throw e; }
    }
    if (n === 2) await fillDemo(db);
    if (n === 3) await upgradeForms(db, demoForms, AT0);
    await db.prepare("INSERT INTO meta(k, v) VALUES('schema', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(n)).run();
  }
}

async function seed(db, env) {
  const d = demo, S = [], q = (sql, ...a) => S.push(db.prepare(sql).bind(...a.map(v => v === undefined ? null : v)));
  const j = v => v == null ? null : JSON.stringify(v);
  const pwDemo = await hashPassword(String(env.DEMO_PASSWORD)), pwRoot = await hashPassword(String(env.ROOT_PASSWORD));
  let n = 0; const id = p => p + String(++n).padStart(5, '0');
  for (const r of d.roles) q('INSERT OR IGNORE INTO roles(k,name,descr,perms) VALUES(?,?,?,?)', r.k, r.name, r.descr, j(r.perms));
  for (const a of [...d.accounts].sort((x, y) => (x.unit ? 1 : 0) - (y.unit ? 1 : 0))) {
    const pw = a.login ? (a.role === 'root' ? pwRoot : pwDemo) : { hash: null, salt: null };
    q('INSERT OR IGNORE INTO accounts(id,name,ini,color,role,unit,kind,dept,grade,track,meta,perms,classes,prefs,pw_hash,pw_salt,active,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      a.id, a.name, a.ini, a.color, a.role, a.unit, a.kind, a.dept, a.grade, a.track, j(a.meta || []), '{}', j(a.classes || []), '{}', pw.hash, pw.salt, a.login ? 1 : 0, AT0);
  }
  for (const p of d.posts) {
    q('INSERT OR IGNORE INTO posts(id,author,at,md,aud,ev,dl,pin,pin_end,link,form_id,att,likes0) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
      p.id, p.author, p.at, p.md, j(p.aud), j(p.ev), p.dl, p.pin, p.pinEnd, p.link, p.formId, j(p.att), p.likes0);
    for (const c of p.comments) q('INSERT OR IGNORE INTO comments(id,post_id,author,body,at) VALUES(?,?,?,?,?)', id('c'), p.id, c.author, c.body, c.at);
    if (p.liked) q("INSERT OR IGNORE INTO likes VALUES(?, 'an.lin')", p.id);
    if (p.saved) q("INSERT OR IGNORE INTO saves VALUES(?, 'an.lin')", p.id);
  }
  for (const m of d.marks) q("INSERT OR IGNORE INTO marks VALUES(?, 'an.lin')", m);
  for (const f of d.follows) q("INSERT OR IGNORE INTO follows VALUES('an.lin', ?)", f);
  for (const f of d.forms) q("INSERT OR IGNORE INTO forms(id,owner,title,spec,status,limit_one,created_at,updated_at) VALUES(?,?,?,?,'open',1,?,?)", f.id, f.owner, f.title, j(f.spec), AT0, AT0);
  for (const t of d.threads) {
    const [a, b] = [t.a, t.b].sort(), tid = id('t');
    const msgs = t.m.map((m, i) => ({ ...m, at: m.at || t.m.slice(0, i).reverse().find(x => x.at)?.at || AT0 }));
    q('INSERT OR IGNORE INTO threads(id,a,b,post_id,last_at) VALUES(?,?,?,?,?)', tid, a, b, t.post, msgs.reduce((x, m) => m.at > x ? m.at : x, AT0));
    for (const m of msgs) q("INSERT OR IGNORE INTO messages(id,thread_id,sender,body,att,form_id,at) VALUES(?,(SELECT id FROM threads WHERE a = ? AND b = ?),?,?,'[]',?,?)", id('g'), a, b, m.from, m.body || '', m.form || null, m.at);
  }
  for (const p of d.plans) q('INSERT OR IGNORE INTO timetables(id,owner,name,ids,main,updated_at) VALUES(?,?,?,?,?,?)', id('tt'), p.owner, p.name, j(p.ids), p.main ? 1 : 0, AT0);
  for (const m of d.materials) q('INSERT OR IGNORE INTO materials(id,cls,owner,private,title,md,att,at) VALUES(?,?,?,0,?,?,?,?)', id('mt'), m.cls, m.owner, m.title, m.md, j(m.att), m.at);
  for (const r of d.requests) q("INSERT OR IGNORE INTO requests(id,title,by,at,kind,data,status) VALUES(?,?,?,?,?,?,'pending')", r.id, r.title, r.by, r.at, r.kind, j(r.data));
  q("INSERT OR IGNORE INTO meta(k, v) VALUES('seeded', ?)", new Date().toISOString());
  // 一次送太多會超過限制，分批送
  for (let i = 0; i < S.length; i += 80) await db.batch(S.slice(i, i + 80));
}

// 新欄位要用到的示範內容。只補還是原樣的示範資料，改過的不動
async function fillDemo(db) {
  const A = '111400049012A0', B = '111400049012B0', q = (sql, ...a) => db.prepare(sql).bind(...a);
  const S = [
    q("UPDATE accounts SET classes = ? WHERE id = 'fang' AND classes = '[]'", JSON.stringify([A, B, '111400049012C0'])),
    q("UPDATE accounts SET perms = json_set(perms, '$.course', 'all') WHERE id = 'curri'"),
    q("UPDATE timetables SET owner = 'demo.1', main = 1, share_token = 'demoshare115peiqing' WHERE owner = 'an.lin' AND name = '沛晴分享的'"),
    q("INSERT OR IGNORE INTO shared_in(account_id, token, at) SELECT 'an.lin', share_token, ? FROM timetables WHERE share_token = 'demoshare115peiqing'", new Date().toISOString()),
  ];
  for (const [cls, title, week, on] of [[A, '心血管疾病', 16], [A, '練習題與解答', 16, '2027-01-04'], [A, '腫瘤', 15], [A, '發炎與修復', 13], [B, '心血管疾病', 16], ['111400050012A0', '抗高血壓藥', 14]])
    S.push(q('UPDATE materials SET week = ?, open_on = ? WHERE cls = ? AND title = ?', week, on || null, cls, title));
  await db.batch(S);
}
