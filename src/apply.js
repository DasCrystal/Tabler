// 申請：需要系統管理者核准的事。這裡負責送出、查看與取消；核准或退回在 admin.js。
import { fail, now, newId, parse, str, one, all, run, audit, can, needLogin, SOURCE_ROLES } from './lib.js';

const ORGS = ['unit', 'club', 'coop'];
const org = async (env, id) => {
  const u = await one(
    env.DB,
    'SELECT id, name, role FROM accounts WHERE id = ? AND active = 1',
    str(id, '單位或社團', { max: 64, min: 1 }),
  );
  if (!u || !ORGS.includes(u.role)) fail(400, '找不到這個單位或社團');
  return u;
};
const person = async (env, id, what) => {
  const a = await one(
    env.DB,
    'SELECT id, name, role FROM accounts WHERE id = ? AND active = 1',
    str(id, what, { max: 64, min: 1 }).toLowerCase(),
  );
  if (!a || SOURCE_ROLES.includes(a.role)) fail(400, `${what}要填個人帳號，例如學號`);
  return a;
};

// 每種申請：檢查能不能送、要填什麼，回傳標題和核准時要用的資料
const KINDS = {
  async pin({ me }) {
    if (!can(me, 'post')) fail(403, '能發布公告的帳號才需要申請跑馬燈');
    if (can(me, 'pin')) fail(400, '這個帳號已經可以用跑馬燈');
    return [`${me.name}使用公告跑馬燈`, { id: me.id }];
  },
  async ext({ me }) {
    if (!can(me, 'post') && !can(me, 'form')) fail(403, '能發布公告或建立表單的帳號才需要申請');
    if (can(me, 'ext')) fail(400, '這個帳號已經可以開放給校外人士');
    return [`${me.name}開放內容給校外人士`, { id: me.id }];
  },
  async act({ env, me, body }) {
    if (me.real || SOURCE_ROLES.includes(me.role)) fail(400, '請先換回個人帳號再申請');
    const u = await org(env, body.unit);
    if (me.acts.includes(u.id)) fail(400, `你已經可以代表${u.name}`);
    return [`${me.name}代表${u.name}`, { id: me.id, unit: u.id }];
  },
  async swap({ env, me, body }) {
    const u = await org(env, body.unit),
      self = me.real || me;
    if (u.role === 'unit' || !(self.acts?.includes(u.id) || me.id === u.id)) fail(403, '只有目前的負責人可以申請更換');
    const to = await person(env, body.to, '新負責人');
    if (to.id === self.id) fail(400, '新負責人不能是自己');
    return [`${u.name}的負責人換成${to.name}`, { unit: u.id, from: self.id, to: to.id }];
  },
  async account({ env, body }) {
    if (!['club', 'coop'].includes(body.role)) fail(400, '請選社團或合作單位');
    const id = str(body.id, '帳號', { max: 40, min: 2 }).toLowerCase(),
      name = str(body.name, '名稱', { max: 40, min: 2 });
    if (!/^[a-z0-9._-]+$/.test(id)) fail(400, '帳號只能用英文小寫、數字和 . _ -');
    if (await one(env.DB, 'SELECT id FROM accounts WHERE id = ?', id)) fail(409, '這個帳號已經有人用了');
    const lead = await person(env, body.lead, '負責人');
    return [`新增${body.role === 'club' ? '社團' : '合作單位'}「${name}」`, { id, name, role: body.role, lead: lead.id }];
  },
};

const out = r => ({
  id: r.id,
  title: r.title,
  at: r.at,
  kind: r.kind,
  status: r.status,
  data: parse(r.data, {}),
  reply: r.reply,
  doneAt: r.done_at,
});
export async function myRequests({ env, me }) {
  needLogin(me);
  return {
    requests: (
      await all(
        env.DB,
        "SELECT * FROM requests WHERE by = ? AND kind != 'reset' ORDER BY status = 'pending' DESC, at DESC LIMIT 100",
        me.id,
      )
    ).map(out),
  };
}
export async function createRequest({ env, me, body }) {
  needLogin(me);
  if (me.role === 'root') fail(400, 'root 可以直接修改，不用申請');
  const make = Object.hasOwn(KINDS, body.kind) && KINDS[body.kind];
  if (!make) fail(400, '沒有這種申請');
  const note = str(body.note, '申請原因', { max: 300, min: 5 }),
    [title, data] = await make({ env, me, body });
  const wait = await all(env.DB, "SELECT title FROM requests WHERE by = ? AND status = 'pending'", me.id);
  if (wait.some(r => r.title === title)) fail(409, '已經送過同樣的申請，還在等核准');
  if (wait.length >= 5) fail(400, '最多同時送出五件申請，請等前面的處理完');
  const id = newId('r');
  await run(
    env.DB,
    'INSERT INTO requests(id,title,by,at,kind,data) VALUES(?,?,?,?,?,?)',
    id,
    title,
    me.id,
    now(),
    body.kind,
    JSON.stringify({ ...data, note }),
  );
  await audit(env.DB, (me.real || me).id, '送出申請', title);
  return out(await one(env.DB, 'SELECT * FROM requests WHERE id = ?', id));
}
export async function cancelRequest({ env, me, params }) {
  needLogin(me);
  const r = await run(env.DB, "DELETE FROM requests WHERE id = ? AND by = ? AND status = 'pending'", params.id, me.id);
  if (!r.meta.changes) fail(404, '這件申請已經處理，不能取消');
  return { ok: true };
}
