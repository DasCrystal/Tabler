// 由 seed/demo.json 產生示範資料的 SQL（migrations/0002_demo.sql）。不需要安裝任何套件。
// 用法：node tools/seed.mjs [示範帳號的密碼] [root 的密碼]
// 兩個密碼都不給時用 DemoPass2026。要公開部署，請一定給 root 一個只有你知道的密碼。
import { readFileSync, writeFileSync } from 'node:fs';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const demoPw = process.argv[2] || 'DemoPass2026';
const rootPw = process.argv[3] || demoPw;
const d = JSON.parse(readFileSync(here('../seed/demo.json'), 'utf8'));

const q = v => v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const j = v => q(v == null ? null : JSON.stringify(v));
const hash = pw => { const salt = randomBytes(16).toString('hex'); return { salt, hash: pbkdf2Sync(pw, salt, 100000, 32, 'sha256').toString('hex') }; };
const at0 = '2026-12-01T00:00:00.000Z';
let n = 0; const id = p => p + String(++n).padStart(5, '0');
const out = ['-- 由 tools/seed.mjs 產生，請不要手動修改。人物、貼文與對話都是示範用的模擬內容。'];

for (const r of d.roles) out.push(`INSERT INTO roles(k,name,descr,perms) VALUES(${q(r.k)},${q(r.name)},${q(r.descr)},${j(r.perms)});`);
const pwDemo = hash(demoPw), pwRoot = hash(rootPw);
// 先放上層單位，所屬單位的參照才不會指到還沒建立的帳號
const accts = [...d.accounts].sort((a, b) => (a.unit ? 1 : 0) - (b.unit ? 1 : 0));
for (const a of accts) {
  const pw = a.login ? (a.role === 'root' ? pwRoot : pwDemo) : { hash: null, salt: null };
  out.push(`INSERT INTO accounts(id,name,ini,color,role,unit,kind,dept,grade,track,meta,perms,classes,prefs,pw_hash,pw_salt,active,created_at) VALUES(${[
    q(a.id), q(a.name), q(a.ini), q(a.color), q(a.role), q(a.unit), q(a.kind), q(a.dept), q(a.grade), q(a.track),
    j(a.meta || []), j({}), j(a.classes || []), j({}), q(pw.hash), q(pw.salt), a.login ? 1 : 0, q(at0)].join(',')});`);
}
for (const p of d.posts) {
  out.push(`INSERT INTO posts(id,author,at,md,aud,ev,dl,pin,pin_end,link,form_id,att,likes0) VALUES(${[
    q(p.id), q(p.author), q(p.at), q(p.md), j(p.aud), j(p.ev), q(p.dl), q(p.pin), q(p.pinEnd), q(p.link), q(p.formId), j(p.att), p.likes0].join(',')});`);
  for (const c of p.comments) out.push(`INSERT INTO comments(id,post_id,author,body,at) VALUES(${q(id('c'))},${q(p.id)},${q(c.author)},${q(c.body)},${q(c.at)});`);
  if (p.liked) out.push(`INSERT INTO likes VALUES(${q(p.id)},'an.lin');`);
  if (p.saved) out.push(`INSERT INTO saves VALUES(${q(p.id)},'an.lin');`);
}
for (const m of d.marks) out.push(`INSERT INTO marks VALUES(${q(m)},'an.lin');`);
for (const f of d.follows) out.push(`INSERT INTO follows VALUES('an.lin',${q(f)});`);
for (const f of d.forms) out.push(`INSERT INTO forms(id,owner,title,spec,aud,status,limit_one,created_at,updated_at) VALUES(${[q(f.id), q(f.owner), q(f.title), j(f.spec), 'NULL', "'open'", 1, q(at0), q(at0)].join(',')});`);
for (const t of d.threads) {
  const [a, b] = [t.a, t.b].sort(); const tid = id('t');
  const msgs = t.m.map((m, i) => ({ ...m, at: m.at || t.m.slice(0, i).reverse().find(x => x.at)?.at || at0 }));
  const last = msgs.reduce((x, m) => m.at > x ? m.at : x, at0);
  out.push(`INSERT OR IGNORE INTO threads(id,a,b,post_id,last_at) VALUES(${q(tid)},${q(a)},${q(b)},${q(t.post)},${q(last)});`);
  for (const m of msgs) out.push(`INSERT INTO messages(id,thread_id,sender,body,att,form_id,at) VALUES(${q(id('g'))},(SELECT id FROM threads WHERE a=${q(a)} AND b=${q(b)}),${q(m.from)},${q(m.body || '')},'[]',${q(m.form || null)},${q(m.at)});`);
}
for (const p of d.plans) out.push(`INSERT INTO timetables(id,owner,name,ids,main,updated_at) VALUES(${q(id('tt'))},${q(p.owner)},${q(p.name)},${j(p.ids)},${p.main ? 1 : 0},${q(at0)});`);
for (const m of d.materials) out.push(`INSERT INTO materials(id,cls,owner,private,title,md,att,at) VALUES(${q(id('mt'))},${q(m.cls)},${q(m.owner)},0,${q(m.title)},${q(m.md)},${j(m.att)},${q(m.at)});`);
for (const r of d.requests) out.push(`INSERT INTO requests(id,title,by,at,kind,data,status) VALUES(${q(r.id)},${q(r.title)},${q(r.by)},${q(r.at)},${q(r.kind)},${j(r.data)},'pending');`);

writeFileSync(here('../migrations/0002_demo.sql'), out.join('\n') + '\n');
console.log(`已寫入 migrations/0002_demo.sql（${out.length} 行）`);
