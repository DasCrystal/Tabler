// root：帳號、身分組、可以代表的單位、申請與異動紀錄。
import { setPassword } from './signup.js';
import {
  fail,
  now,
  newId,
  parse,
  str,
  date,
  list,
  need,
  all,
  one,
  run,
  audit,
  tellSys,
  hashPassword,
  publicAccount,
  PERMS,
  SCOPES,
  SOURCE_ROLES,
} from './lib.js';

// ---------- root：帳號、身分組、申請、紀錄 ----------
const needRoot = me => {
  if (need(me, 'root') !== 'all') fail(403, '需要 root 權限');
};
export async function adminAccounts({ env, me }) {
  needRoot(me);
  return { accounts: (await all(env.DB, 'SELECT * FROM accounts ORDER BY role, id')).map(a => publicAccount(a, true)) };
}
function permsInput(p) {
  if (p == null) return {};
  if (typeof p !== 'object') fail(400, '授權格式不對');
  const out = {};
  for (const [k, v] of Object.entries(p)) {
    if (!PERMS.includes(k)) fail(400, '沒有這種授權');
    if (v === null) continue;
    if (!SCOPES.includes(v)) fail(400, '授權範圍不對');
    out[k] = v;
  }
  return out;
}
const mail = v => {
  const m = str(v, '信箱', { max: 100, optional: true });
  if (m && !/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(m)) fail(400, '信箱格式不對');
  return m;
};
async function accountInput(env, b, old) {
  const role = b.role ?? old?.role;
  if (!(await one(env.DB, 'SELECT k FROM roles WHERE k = ?', role))) fail(400, '沒有這個身分組');
  const name = b.name != null ? str(b.name, '名稱', { max: 40, min: 1 }) : old.name;
  const unit = b.unit !== undefined ? (b.unit ? str(b.unit, '所屬單位', { max: 64 }) : null) : (old?.unit ?? null);
  if (unit && !(await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', unit))) fail(400, '所屬單位不存在');
  const kind = SOURCE_ROLES.includes(role) ? { unit: '校內', club: '社團', coop: '合作單位', root: null }[role] : null;
  const acts = b.acts !== undefined ? [...new Set(list(b.acts, '代表的單位', 20))] : parse(old?.acts, []);
  if (
    b.acts?.length &&
    (
      await one(
        env.DB,
        "SELECT COUNT(*) n FROM accounts WHERE role IN ('unit','club','coop') AND id IN (SELECT value FROM json_each(?))",
        JSON.stringify(acts),
      )
    ).n !== acts.length
  )
    fail(400, '只能代表單位、社團或合作單位');
  return {
    name,
    role,
    unit,
    kind,
    acts,
    until: b.until !== undefined ? date(b.until, '有效期限') : old?.until || null,
    ini: b.ini != null ? str(b.ini, '頭像字', { max: 2, min: 1 }) : old?.ini || name[0],
    perms: b.perms !== undefined ? permsInput(b.perms) : parse(old?.perms, {}),
    classes: b.classes !== undefined ? list(b.classes, '班級', 60).filter(x => /^[0-9A-Za-z]{6,20}$/.test(x)) : parse(old?.classes, []),
    active: b.active !== undefined ? (b.active ? 1 : 0) : (old?.active ?? 1),
    meta:
      b.meta !== undefined
        ? list(b.meta, '名片欄位', 8).map(x => [str(x[0], '欄位名稱', { max: 10 }), str(x[1], '欄位內容', { max: 40 })])
        : parse(old?.meta, []),
    email: b.email !== undefined ? mail(b.email) : (old?.email ?? null),
    dept: b.dept !== undefined ? b.dept || null : (old?.dept ?? null),
    grade: b.grade !== undefined ? (b.grade ? Number(b.grade) : null) : (old?.grade ?? null),
  };
}
// 核准社團或合作單位的申請時可以不設密碼：負責人用自己的帳號登入後切換過去
export async function adminCreateAccount({ env, me, body, noPw = false }) {
  needRoot(me);
  const id = str(body.id, '帳號', { max: 40, min: 2 }).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(id)) fail(400, '帳號只能用英文小寫、數字和 . _ -');
  if (await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', id)) fail(409, '這個帳號已經有人用了');
  const v = await accountInput(env, body);
  const pw =
    noPw && !body.password ? { hash: null, salt: null } : await hashPassword(str(body.password, '初始密碼', { max: 200, min: 10 }));
  await run(
    env.DB,
    'INSERT INTO accounts(id,name,ini,color,role,unit,kind,dept,grade,meta,perms,classes,active,acts,until,email,pw_hash,pw_salt,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    v.name,
    v.ini,
    body.color || '--cT',
    v.role,
    v.unit,
    v.kind,
    v.dept,
    v.grade,
    JSON.stringify(v.meta),
    JSON.stringify(v.perms),
    JSON.stringify(v.classes),
    v.active,
    JSON.stringify(v.acts),
    v.until,
    v.email,
    pw.hash,
    pw.salt,
    now(),
  );
  await audit(env.DB, me.id, '新增帳號', `${id}（${v.role}）`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', id), true);
}
export async function adminUpdateAccount({ env, me, params, body }) {
  needRoot(me);
  const old = await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', params.id);
  if (!old) fail(404, '找不到這個帳號');
  if (body.unlock) {
    await run(env.DB, 'UPDATE accounts SET locked = NULL, fails = 0 WHERE id = ?', old.id);
    await audit(env.DB, me.id, '解除鎖定', `${old.id} ${old.name}`);
    return { ok: true };
  }
  const v = await accountInput(env, body, old);
  if (old.id === me.id && (v.role !== 'root' || !v.active)) fail(400, '不能拿掉自己的 root 身分或停用自己');
  await run(
    env.DB,
    'UPDATE accounts SET name=?,ini=?,role=?,unit=?,kind=?,dept=?,grade=?,meta=?,perms=?,classes=?,active=?,acts=?,until=?,email=? WHERE id=?',
    v.name,
    v.ini,
    v.role,
    v.unit,
    v.kind,
    v.dept,
    v.grade,
    JSON.stringify(v.meta),
    JSON.stringify(v.perms),
    JSON.stringify(v.classes),
    v.active,
    JSON.stringify(v.acts),
    v.until,
    v.email,
    old.id,
  );
  if (body.password) {
    const pw = await hashPassword(str(body.password, '新密碼', { max: 200, min: 10 }));
    await run(env.DB, 'UPDATE accounts SET pw_hash = ?, pw_salt = ? WHERE id = ?', pw.hash, pw.salt, old.id);
    await run(env.DB, 'DELETE FROM sessions WHERE account_id = ?', old.id);
  }
  if (!v.active) await run(env.DB, 'DELETE FROM sessions WHERE account_id = ?', old.id);
  const ch = [];
  if (old.role !== v.role) ch.push(`身分組 ${old.role} → ${v.role}`);
  if ((old.unit || '') !== (v.unit || '')) ch.push(`單位 ${old.unit || '無'} → ${v.unit || '無'}`);
  if (old.perms !== JSON.stringify(v.perms)) ch.push('授權範圍');
  if ((old.email || '') !== (v.email || '')) ch.push('信箱');
  if ((old.until || '') !== (v.until || '')) ch.push(`期限 ${v.until || '無'}`);
  if ((old.acts || '[]') !== JSON.stringify(v.acts)) ch.push(`可以代表 ${v.acts.join('、') || '（無）'}`);
  if (old.active !== v.active) ch.push(v.active ? '啟用' : '停用');
  if (body.password) ch.push('重設密碼');
  await audit(env.DB, me.id, '修改帳號', `${old.id}：${ch.join('、') || '資料'}`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', old.id), true);
}
export async function adminCreateRole({ env, me, body }) {
  needRoot(me);
  const name = str(body.name, '名稱', { max: 20, min: 1 }),
    from = await one(env.DB, "SELECT perms FROM roles WHERE k = ? AND k != 'root'", str(body.from, '授權先照著', { max: 40, min: 1 }));
  if (!from) fail(400, '找不到要照著的身分組');
  if (await one(env.DB, 'SELECT k FROM roles WHERE name = ?', name)) fail(409, '已經有這個名稱');
  const k = newId('g_');
  await run(env.DB, 'INSERT INTO roles(k,name,descr,perms) VALUES(?,?,?,?)', k, name, str(body.descr, '說明', { max: 200 }), from.perms);
  await audit(env.DB, me.id, '新增身分組', name);
  return { k };
}
export async function adminUpdateRole({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM roles WHERE k = ?', params.k);
  if (!r) fail(404, '找不到這個身分組');
  if (r.k === 'root') fail(400, 'root 的授權不能修改');
  const perms = { ...parse(r.perms, {}), ...permsInput(body.perms) },
    name = body.name != null ? str(body.name, '名稱', { max: 20, min: 1 }) : r.name;
  if (perms.root) fail(400, '管理帳號的授權只能給 root');
  if (name !== r.name && (await one(env.DB, 'SELECT k FROM roles WHERE name = ?', name))) fail(409, '已經有這個名稱');
  await run(
    env.DB,
    'UPDATE roles SET perms = ?, descr = ?, name = ? WHERE k = ?',
    JSON.stringify(perms),
    body.descr != null ? str(body.descr, '說明', { max: 200 }) : r.descr,
    name,
    r.k,
  );
  await audit(env.DB, me.id, '修改身分組', str(body.text, '說明', { max: 200 }) || `${name}的名稱或說明`);
  return { k: r.k, perms };
}
export async function adminDeleteRole({ env, me, params }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM roles WHERE k = ?', params.k);
  if (!r || !r.k.startsWith('g_')) fail(400, '只能刪除自己新增的身分組');
  if (await one(env.DB, 'SELECT id FROM accounts WHERE role = ?', r.k)) fail(400, '還有帳號在用這個身分組');
  await run(env.DB, 'DELETE FROM roles WHERE k = ?', r.k);
  await audit(env.DB, me.id, '刪除身分組', r.name);
  return { ok: true };
}
export async function adminRequests({ env, me }) {
  needRoot(me);
  return {
    requests: (await all(env.DB, "SELECT * FROM requests ORDER BY status = 'pending' DESC, at DESC LIMIT 200")).map(r => ({
      ...r,
      data: parse(r.data, {}),
    })),
  };
}
export async function adminDecide({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM requests WHERE id = ?', params.id);
  if (!r || r.status !== 'pending') fail(404, '找不到待處理的申請');
  const ok = !!body.approve,
    reply = str(body.reply, '原因', { max: 200 }),
    d = parse(r.data, {}),
    db = env.DB;
  const acts = async (id, fn) => {
    const a = await one(db, 'SELECT acts FROM accounts WHERE id = ?', id);
    if (a) await run(db, 'UPDATE accounts SET acts = ? WHERE id = ?', JSON.stringify([...new Set(fn(parse(a.acts, [])))]), id);
  };
  const there = async id => {
    if (!(await one(db, 'SELECT id FROM accounts WHERE id = ? AND active = 1', id)))
      fail(409, `帳號 ${id} 已經停用或不存在，請退回這件申請`);
  };
  if (ok && ['pin', 'ext'].includes(r.kind)) {
    await there(d.id);
    await run(db, `UPDATE accounts SET perms = json_set(perms, '$.${r.kind}', 'all') WHERE id = ?`, d.id);
  }
  if (ok && r.kind === 'act') {
    await there(d.id);
    await there(d.unit);
    await acts(d.id, l => [...l, d.unit]);
  }
  // 更換負責人：原本的人不能再代表這個社團，改由新的人代表
  if (ok && r.kind === 'swap') {
    await there(d.unit);
    await there(d.to);
    await acts(d.from, l => l.filter(x => x !== d.unit));
    await acts(d.to, l => [...l, d.unit]);
    await run(db, 'UPDATE sessions SET as_id = NULL WHERE account_id = ? AND as_id = ?', d.from, d.unit);
  }
  if (ok && r.kind === 'account') {
    await there(d.lead);
    await adminCreateAccount({ env, me, body: d, noPw: true });
    await acts(d.lead, l => [...l, d.id]);
  }
  if (ok && r.kind === 'reset') {
    await there(d.id);
    await setPassword(db, d.id, str(body.password, '新密碼', { max: 200, min: 10 }));
  }
  await run(db, 'UPDATE requests SET status = ?, reply = ?, done_at = ? WHERE id = ?', ok ? 'approved' : 'rejected', reply, now(), r.id);
  await audit(db, me.id, ok ? '核准申請' : '退回申請', r.title);
  // 忘記密碼的人登入不了，不用傳訊息
  if (r.kind !== 'reset') {
    const text = ok
      ? `你的申請「${r.title}」已經核准。${{ act: '重新整理後，可以在帳戶選單切換身分。', account: '負責人可以在帳戶選單切換成這個帳號。' }[r.kind] || ''}`
      : `你的申請「${r.title}」沒有通過。${reply ? `原因：${reply}` : ''}`;
    await tellSys(db, r.by, text, 'root');
    if (ok && r.kind === 'swap') await tellSys(db, d.to, `你現在可以代表社團或合作單位了：${r.title}。在帳戶選單可以切換身分。`, 'root');
  }
  return { ok: true };
}
export async function adminAudit({ env, me }) {
  needRoot(me);
  return { audit: await all(env.DB, 'SELECT * FROM audit ORDER BY id DESC LIMIT 200') };
}
