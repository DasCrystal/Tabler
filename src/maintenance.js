// 維護模式：學期、行事曆、全校課表還沒備齊時自動開啟，系統管理員也可以手動開啟。
// 開啟期間只有 root 能用，其他人（含訪客）的 API 一律回 503。
import { fail, now, parse, need, one, all, run, audit } from './lib.js';

export async function maintenance(db) {
  const [rows, v] = await Promise.all([
    all(db, "SELECT k, data FROM settings WHERE k IN ('school', 'maintenance')"),
    one(db, 'SELECT length(data) n FROM course_versions ORDER BY n DESC LIMIT 1'),
  ]);
  const get = k => parse(rows.find(r => r.k === k)?.data, {}),
    s = get('school'),
    manual = !!get('maintenance').on;
  const missing = [
    !(s.term && s.termStart && s.termEnd) && '學期與節次',
    !s.calendar?.length && '行事曆',
    !(v?.n > 40) && '全校課表', // 沒有任何課的版本只有三十個字左右
  ].filter(Boolean);
  return { on: manual || missing.length > 0, manual, missing };
}
export const isRoot = me => !!me && (me.role === 'root' || me.real?.id === 'root');
export const DOWN = '系統維護中';

export async function putMaintenance({ env, me, body }) {
  need(me, 'root');
  if (typeof body.on !== 'boolean') fail(400, '格式不對');
  await run(
    env.DB,
    "INSERT INTO settings(k,data,at,by) VALUES('maintenance',?1,?2,?3) ON CONFLICT(k) DO UPDATE SET data=?1, at=?2, by=?3",
    JSON.stringify({ on: body.on }),
    now(),
    me.id,
  );
  await audit(env.DB, me.id, body.on ? '開啟維護模式' : '關閉維護模式');
  return maintenance(env.DB);
}
