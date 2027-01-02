// 註冊與忘記密碼：把驗證碼寄到學校信箱，輸入正確才能設定密碼。
// 學生的信箱是「學號@ntunhs.edu.tw」，能收到信就代表是本人；其他帳號用管理者登記的信箱。
import { fail, json, now, newId, str, one, run, audit, sha256, timingSafeEqual, hashPassword, account, SOURCE_ROLES } from './lib.js';
import { mailOn, sendMail } from './mail.js';
import { readSchool } from './school.js';
import { signIn } from './routes.js';

const SCHOOL = 'ntunhs.edu.tw',
  SID = /^\d{8,10}$/,
  MINUTES = 60; // 學校的過濾主機可能讓信晚到，所以給一小時
const mailOf = a => a.email || (a.role === 'student' && SID.test(a.id) ? `${a.id}@${SCHOOL}` : null);
const later = ms => new Date(Date.now() + ms).toISOString();

// 同一個帳號一分鐘一封、一天五封；同一個網路一小時 40 封；全站一天 400 封（Gmail 一天的上限是 500）
async function limit(env, req, id) {
  const ip = await sha256(`ip:${req.headers.get('cf-connecting-ip') || ''}`),
    day = later(-864e5);
  const c = await one(
    env.DB,
    'SELECT COUNT(*) total, SUM(who = ?1) mine, SUM(who = ?1 AND at > ?3) just, SUM(ip = ?2 AND at > ?4) net FROM mails WHERE at > ?5',
    id,
    ip,
    later(-6e4),
    later(-36e5),
    day,
  );
  if (c.just) fail(429, '剛剛才寄過，請等一分鐘再試');
  if (c.mine >= 5) fail(429, '這個帳號今天寄太多次了，請明天再試');
  if (c.net >= 40 || c.total >= 400) fail(429, '現在寄信的人太多，請晚一點再試');
  await run(env.DB, 'INSERT INTO mails(at, who, ip) VALUES(?,?,?)', now(), id, ip);
}
// 六位數驗證碼。直接取餘數會讓小的數字多出現一點，所以超出整數倍的亂數要重抽
function newCode() {
  const top = 2 ** 32 - (2 ** 32 % 1e6);
  let n;
  do [n] = crypto.getRandomValues(new Uint32Array(1));
  while (n >= top);
  return String(n % 1e6).padStart(6, '0');
}
async function sendCode(env, kind, id, to) {
  const code = newCode(),
    what = kind === 'reg' ? '註冊' : '重設密碼';
  // 重寄時前幾封的驗證碼還能用：信可能不照順序到
  await run(
    env.DB,
    `INSERT INTO codes(id, kind, hash, tries, expires_at) VALUES(?1,?2,?3,0,?4) ON CONFLICT(id, kind) DO UPDATE
    SET hash = CASE WHEN expires_at > ?5 THEN substr(?3 || ' ' || hash, 1, 324) ELSE ?3 END, tries = 0, expires_at = ?4`,
    id,
    kind,
    await sha256(`${kind}:${id}:${code}`),
    later(MINUTES * 6e4),
    now(),
  );
  try {
    await sendMail(env, {
      to,
      subject: `NOW ${what}驗證碼 ${code}`,
      text: `${id} 你好：\n\n你的 NOW ${what}驗證碼是 ${code}，一小時內有效。\n\n如果不是你本人操作，請不用理會這封信，也不要把驗證碼告訴別人。\n\n北護 NOW 是系統分析課程的期末專題，不是北護官方網站。這封信由系統自動寄出。\n`,
    });
  } catch (e) {
    console.error('寄信失敗', e.message);
    fail(502, '驗證信寄不出去，請稍後再試');
  }
}
// 每組驗證碼最多試五次，用過就失效
async function useCode(env, kind, id, code) {
  const c = await one(
    env.DB,
    'UPDATE codes SET tries = tries + 1 WHERE id = ? AND kind = ? AND tries < 5 AND expires_at > ? RETURNING hash',
    id,
    kind,
    now(),
  );
  if (!c) fail(400, '驗證碼已經失效，請重新寄一次');
  const h = await sha256(`${kind}:${id}:${code}`);
  if (!c.hash.split(' ').some(x => timingSafeEqual(x, h))) fail(400, '驗證碼不對');
  if (!(await run(env.DB, 'DELETE FROM codes WHERE id = ? AND kind = ? AND hash = ?', id, kind, c.hash)).meta.changes)
    fail(400, '驗證碼已經用過了');
}
const codeIn = b => {
  const c = str(b.code, '驗證碼', { max: 10, min: 1 });
  if (!/^\d{6}$/.test(c)) fail(400, '驗證碼是六個數字');
  return c;
};
const passIn = b => str(b.password, '密碼', { max: 200, min: 10 });
const sidIn = b => {
  const id = str(b.id, '學號', { max: 64, min: 1 }).toLowerCase().replace(`@${SCHOOL}`, '');
  if (!SID.test(id)) fail(400, '學號是 8 到 10 個數字');
  return id;
};

// ---------- 註冊 ----------
const old = (env, id) => one(env.DB, 'SELECT role, active, pw_hash FROM accounts WHERE id = ?', id);
// 管理者先建好、還沒設密碼的學生帳號，也可以用註冊啟用
const usable = a => {
  if (a?.pw_hash) fail(409, '這個學號已經有帳號了，忘記密碼可以重設');
  if (a && (a.role !== 'student' || !a.active)) fail(409, '這個帳號不能自己註冊，請聯絡系統管理者');
};
export async function registerCode({ env, req, body }) {
  if (!mailOn(env)) fail(503, '註冊還沒開放，請聯絡系統管理者');
  const id = sidIn(body);
  usable(await old(env, id));
  await limit(env, req, id);
  await sendCode(env, 'reg', id, `${id}@${SCHOOL}`);
  return { ok: true, minutes: MINUTES };
}
export async function register({ env, req, body }) {
  const id = sidIn(body),
    code = codeIn(body),
    password = passIn(body),
    name = str(body.name, '姓名', { max: 20, min: 2 });
  if (await one(env.DB, `SELECT id FROM accounts WHERE name = ? AND role IN ('${SOURCE_ROLES.join("','")}')`, name))
    fail(400, '這是單位或社團的名稱，請填自己的姓名');
  const dept = body.dept ? str(body.dept, '系所', { max: 10 }) : null,
    grade = body.grade ? Number(body.grade) : null;
  if (dept && !((await readSchool(env.DB)).depts || {})[dept]) fail(400, '沒有這個系所');
  if (grade != null && !(Number.isInteger(grade) && grade >= 1 && grade <= 7)) fail(400, '年級格式不對');
  const a = await old(env, id);
  usable(a);
  await useCode(env, 'reg', id, code);
  const pw = await hashPassword(password),
    to = `${id}@${SCHOOL}`;
  if (a)
    await run(
      env.DB,
      'UPDATE accounts SET name = ?, ini = ?, dept = COALESCE(?, dept), grade = COALESCE(?, grade), email = ?, pw_hash = ?, pw_salt = ? WHERE id = ? AND pw_hash IS NULL',
      name,
      [...name][0],
      dept,
      grade,
      to,
      pw.hash,
      pw.salt,
      id,
    );
  else
    await run(
      env.DB,
      "INSERT INTO accounts(id,name,ini,color,role,dept,grade,email,pw_hash,pw_salt,created_at) VALUES(?,?,?,'--cT','student',?,?,?,?,?,?)",
      id,
      name,
      [...name][0],
      dept,
      grade,
      to,
      pw.hash,
      pw.salt,
      now(),
    );
  await audit(env.DB, id, '註冊帳號', `${id} ${name}`);
  return signIn(env, req, id);
}

// ---------- 忘記密碼 ----------
// 不管帳號存不存在、有沒有信箱，回應都一樣，避免被拿來試探
export async function forgot({ env, req, body, later: bg }) {
  const id = str(body.id, '帳號', { max: 64, min: 1 }).toLowerCase();
  await limit(env, req, id);
  const a = await one(env.DB, 'SELECT id, name, role, email FROM accounts WHERE id = ? AND active = 1', id),
    to = a && mailOf(a);
  if (a && to && mailOn(env)) bg(sendCode(env, 'pw', a.id, to).catch(() => {}));
  // 沒有信箱，或網站還沒設定寄信：變成一筆申請，由系統管理者確認身分後重設
  else if (
    a &&
    a.role !== 'root' &&
    !(await one(env.DB, "SELECT id FROM requests WHERE by = ? AND kind = 'reset' AND status = 'pending'", a.id))
  )
    await run(
      env.DB,
      "INSERT INTO requests(id,title,by,at,kind,data) VALUES(?,?,?,?,'reset',?)",
      newId('r'),
      `重設${a.name}的密碼`,
      a.id,
      now(),
      JSON.stringify({ id: a.id, note: '從「忘記密碼」送出。請先確認是本人，再把新密碼交給對方。' }),
    );
  return { ok: true, mail: mailOn(env), minutes: MINUTES };
}
export async function reset({ env, req, body }) {
  const id = str(body.id, '帳號', { max: 64, min: 1 }).toLowerCase(),
    code = codeIn(body),
    password = passIn(body);
  await useCode(env, 'pw', id, code);
  await setPassword(env.DB, id, password);
  await audit(env.DB, id, '重設密碼', '用信箱驗證碼');
  if (!(await account(env.DB, id))) return json({ error: '密碼已經改好，但這個帳號已經過了有效期限或停用，請聯絡系統管理者' }, 403);
  return signIn(env, req, id);
}
// 換密碼：解除鎖定，所有裝置都要重新登入，還沒處理的重設申請也不用再處理
export async function setPassword(db, id, password) {
  const pw = await hashPassword(password);
  await db.batch([
    db.prepare('UPDATE accounts SET pw_hash = ?, pw_salt = ?, fails = 0, locked = NULL WHERE id = ?').bind(pw.hash, pw.salt, id),
    db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(id),
    db
      .prepare("UPDATE requests SET status = 'approved', done_at = ? WHERE by = ? AND kind = 'reset' AND status = 'pending'")
      .bind(now(), id),
  ]);
}
