// root：帳號、身分組、可以代表的單位、申請與異動紀錄。
import { fail, now, newId, parse, str, date, list, need, all, one, run, audit, hashPassword, publicAccount, PERMS, SCOPES, SOURCE_ROLES } from './lib.js';

// ---------- root：帳號、身分組、申請、紀錄 ----------
const needRoot = me => { if (need(me, 'root') !== 'all') fail(403, '需要 root 權限'); };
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
async function accountInput(env, b, old) {
  const role = b.role ?? old?.role;
  if (!(await one(env.DB, 'SELECT k FROM roles WHERE k = ?', role))) fail(400, '沒有這個身分組');
  const name = b.name != null ? str(b.name, '名稱', { max: 40, min: 1 }) : old.name;
  const unit = b.unit !== undefined ? (b.unit ? str(b.unit, '所屬單位', { max: 64 }) : null) : old?.unit ?? null;
  if (unit && !(await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', unit))) fail(400, '所屬單位不存在');
  const kind = SOURCE_ROLES.includes(role) ? ({ unit: '校內', club: '社團', coop: '合作單位', root: null })[role] : null;
  const acts = b.acts !== undefined ? [...new Set(list(b.acts, '代表的單位', 20))] : parse(old?.acts, []);
  if (b.acts?.length && (await one(env.DB, "SELECT COUNT(*) n FROM accounts WHERE role IN ('unit','club','coop') AND id IN (SELECT value FROM json_each(?))", JSON.stringify(acts))).n !== acts.length) fail(400, '只能代表單位、社團或合作單位');
  return {
    name, role, unit, kind, acts, until: b.until !== undefined ? date(b.until, '有效期限') : old?.until || null,
    ini: b.ini != null ? str(b.ini, '頭像字', { max: 2, min: 1 }) : old?.ini || name[0],
    perms: b.perms !== undefined ? permsInput(b.perms) : parse(old?.perms, {}),
    classes: b.classes !== undefined ? list(b.classes, '班級', 60).filter(x => /^[0-9A-Za-z]{6,20}$/.test(x)) : parse(old?.classes, []),
    active: b.active !== undefined ? (b.active ? 1 : 0) : old?.active ?? 1,
    meta: b.meta !== undefined ? list(b.meta, '名片欄位', 8).map(x => [str(x[0], '欄位名稱', { max: 10 }), str(x[1], '欄位內容', { max: 40 })]) : parse(old?.meta, []),
    dept: b.dept !== undefined ? b.dept || null : old?.dept ?? null,
    grade: b.grade !== undefined ? (b.grade ? Number(b.grade) : null) : old?.grade ?? null,
  };
}
export async function adminCreateAccount({ env, me, body }) {
  needRoot(me);
  const id = str(body.id, '帳號', { max: 40, min: 2 }).toLowerCase();
  if (!/^[a-z0-9._-]+$/.test(id)) fail(400, '帳號只能用英文小寫、數字和 . _ -');
  if (await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', id)) fail(409, '這個帳號已經有人用了');
  const v = await accountInput(env, body);
  const pw = await hashPassword(str(body.password, '初始密碼', { max: 200, min: 10 }));
  await run(env.DB, 'INSERT INTO accounts(id,name,ini,color,role,unit,kind,dept,grade,meta,perms,classes,active,acts,until,pw_hash,pw_salt,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id, v.name, v.ini, body.color || '--cT', v.role, v.unit, v.kind, v.dept, v.grade, JSON.stringify(v.meta), JSON.stringify(v.perms), JSON.stringify(v.classes), v.active, JSON.stringify(v.acts), v.until, pw.hash, pw.salt, now());
  await audit(env.DB, me.id, '新增帳號', `${id}（${v.role}）`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', id), true);
}
export async function adminUpdateAccount({ env, me, params, body }) {
  needRoot(me);
  const old = await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', params.id);
  if (!old) fail(404, '找不到這個帳號');
  if (body.unlock) { await run(env.DB, 'UPDATE accounts SET locked = NULL, fails = 0 WHERE id = ?', old.id); await audit(env.DB, me.id, '解除鎖定', `${old.id} ${old.name}`); return { ok: true }; }
  const v = await accountInput(env, body, old);
  if (old.id === me.id && (v.role !== 'root' || !v.active)) fail(400, '不能拿掉自己的 root 身分或停用自己');
  await run(env.DB, 'UPDATE accounts SET name=?,ini=?,role=?,unit=?,kind=?,dept=?,grade=?,meta=?,perms=?,classes=?,active=?,acts=?,until=? WHERE id=?',
    v.name, v.ini, v.role, v.unit, v.kind, v.dept, v.grade, JSON.stringify(v.meta), JSON.stringify(v.perms), JSON.stringify(v.classes), v.active, JSON.stringify(v.acts), v.until, old.id);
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
  if ((old.until || '') !== (v.until || '')) ch.push(`期限 ${v.until || '無'}`);
  if ((old.acts || '[]') !== JSON.stringify(v.acts)) ch.push(`可以代表 ${v.acts.join('、') || '（無）'}`);
  if (old.active !== v.active) ch.push(v.active ? '啟用' : '停用');
  if (body.password) ch.push('重設密碼');
  await audit(env.DB, me.id, '修改帳號', `${old.id}：${ch.join('、') || '資料'}`);
  return publicAccount(await one(env.DB, 'SELECT * FROM accounts WHERE id = ?', old.id), true);
}
export async function adminCreateRole({ env, me, body }) {
  needRoot(me);
  const name = str(body.name, '名稱', { max: 20, min: 1 }), from = await one(env.DB, "SELECT perms FROM roles WHERE k = ? AND k != 'root'", str(body.from, '授權先照著', { max: 40, min: 1 }));
  if (!from) fail(400, '找不到要照著的身分組'); if (await one(env.DB, 'SELECT k FROM roles WHERE name = ?', name)) fail(409, '已經有這個名稱');
  const k = newId('g_'); await run(env.DB, 'INSERT INTO roles(k,name,descr,perms) VALUES(?,?,?,?)', k, name, str(body.descr, '說明', { max: 200 }), from.perms);
  await audit(env.DB, me.id, '新增身分組', name); return { k };
}
export async function adminUpdateRole({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM roles WHERE k = ?', params.k); if (!r) fail(404, '找不到這個身分組'); if (r.k === 'root') fail(400, 'root 的授權不能修改');
  const perms = { ...parse(r.perms, {}), ...permsInput(body.perms) }, name = body.name != null ? str(body.name, '名稱', { max: 20, min: 1 }) : r.name;
  if (perms.root) fail(400, '管理帳號的授權只能給 root');
  if (name !== r.name && await one(env.DB, 'SELECT k FROM roles WHERE name = ?', name)) fail(409, '已經有這個名稱');
  await run(env.DB, 'UPDATE roles SET perms = ?, descr = ?, name = ? WHERE k = ?', JSON.stringify(perms), body.descr != null ? str(body.descr, '說明', { max: 200 }) : r.descr, name, r.k);
  await audit(env.DB, me.id, '修改身分組', str(body.text, '說明', { max: 200 }) || `${name}的名稱或說明`);
  return { k: r.k, perms };
}
export async function adminDeleteRole({ env, me, params }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM roles WHERE k = ?', params.k); if (!r || !r.k.startsWith('g_')) fail(400, '只能刪除自己新增的身分組');
  if (await one(env.DB, 'SELECT id FROM accounts WHERE role = ?', r.k)) fail(400, '還有帳號在用這個身分組'); await run(env.DB, 'DELETE FROM roles WHERE k = ?', r.k);
  await audit(env.DB, me.id, '刪除身分組', r.name); return { ok: true };
}
export async function adminRequests({ env, me }) {
  needRoot(me);
  return { requests: (await all(env.DB, 'SELECT * FROM requests ORDER BY status = \'pending\' DESC, at DESC')).map(r => ({ ...r, data: parse(r.data, {}) })) };
}
export async function adminDecide({ env, me, params, body }) {
  needRoot(me);
  const r = await one(env.DB, 'SELECT * FROM requests WHERE id = ?', params.id);
  if (!r || r.status !== 'pending') fail(404, '找不到待處理的申請');
  const ok = !!body.approve;
  const d = parse(r.data, {}), acts = async (id, fn) => { const a = await one(env.DB, 'SELECT acts FROM accounts WHERE id = ?', id); if (a) await run(env.DB, 'UPDATE accounts SET acts = ? WHERE id = ?', JSON.stringify([...new Set(fn(parse(a.acts, [])))]), id); };
  // 更換負責人：原本的人不能再代表這個社團，改由新的人代表
  if (ok && r.kind === 'swap' && d.unit) { await acts(d.from, l => l.filter(x => x !== d.unit)); await acts(d.to, l => [...l, d.unit]); await run(env.DB, 'UPDATE sessions SET as_id = NULL WHERE account_id = ? AND as_id = ?', d.from, d.unit); }
  if (ok && r.kind === 'pin' && d.id) await run(env.DB, "UPDATE accounts SET perms = json_set(perms, '$.pin', 'all') WHERE id = ?", d.id);
  if (ok && r.kind === 'account') {
    await adminCreateAccount({ env, me, body: { ...d, password: body.password || d.password } });
    if (d.lead) await acts(d.lead, l => [...l, d.id]);
  }
  await run(env.DB, 'UPDATE requests SET status = ? WHERE id = ?', ok ? 'approved' : 'rejected', r.id);
  await audit(env.DB, me.id, ok ? '核准申請' : '退回申請', r.title);
  return { ok: true };
}
export async function adminAudit({ env, me }) {
  needRoot(me);
  return { audit: await all(env.DB, 'SELECT * FROM audit ORDER BY id DESC LIMIT 200') };
}
