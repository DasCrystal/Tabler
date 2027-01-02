// 更新通知（Durable Object）：登入的分頁各保持一條 WebSocket。
// 有人改了資料，就告訴相關的人「哪一筆變了」，不帶內容；沒有事的時候會休眠，不佔執行時間。
// 通知也留兩小時的紀錄：離開再回來的人帶著上次收到的編號，補收中間漏掉的，手上的資料就能繼續用。
import { HttpError, all, one, now, SOURCE_ROLES } from './lib.js';

const HOLD = 2 * 36e5;
export class Hub {
  constructor(state) {
    this.state = state;
    this.sql = state.storage.sql;
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sql.exec('CREATE TABLE IF NOT EXISTS log (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT, t TEXT NOT NULL)');
  }
  last() {
    return this.sql.exec("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'log'), 0) n").one().n;
  }
  async fetch(req) {
    const u = new URL(req.url);
    if (req.headers.get('upgrade') === 'websocket') {
      const id = u.searchParams.get('id'),
        tab = u.searchParams.get('tab'),
        since = u.searchParams.get('since'),
        mine = this.state.getWebSockets(id),
        [a, b] = Object.values(new WebSocketPair());
      if (mine.length >= 20) mine[0].close(1008, 'too many'); // 同一個帳號最多 20 個分頁
      this.state.acceptWebSocket(b, [id]);
      b.serializeAttachment(tab);
      const n = this.last();
      let t = [];
      if (since) {
        // 紀錄已經清掉、或編號對不起來（資料庫換過），就請他全部重新確認
        const first = this.sql.exec('SELECT MIN(n) n FROM log').one().n ?? n + 1,
          s = Number(since);
        t =
          s > n || s < first - 1
            ? ['all']
            : this.sql
                .exec('SELECT DISTINCT t FROM log WHERE n > ? AND (who IS NULL OR who = ?)', s, id)
                .toArray()
                .map(r => r.t);
        if (t.length > 60) t = ['all'];
      }
      b.send(JSON.stringify({ n, t, hi: 1 }));
      return new Response(null, { status: 101, webSocket: a });
    }
    const { list, tab } = await req.json(),
      at = Date.now(),
      send = new Map(); // 每一條連線要收到的
    this.sql.exec('DELETE FROM log WHERE at < ?', at - HOLD);
    for (const [ids, topics] of list) {
      // ids 是 null 就通知所有人
      for (const who of ids ? new Set(ids) : [null]) {
        for (const t of topics) this.sql.exec('INSERT INTO log(at, who, t) VALUES(?,?,?)', at, who, t);
        for (const ws of who === null ? this.state.getWebSockets() : this.state.getWebSockets(who)) {
          if (!send.has(ws)) send.set(ws, new Set());
          topics.forEach(t => send.get(ws).add(t));
        }
      }
    }
    const n = this.last(); // me：這是這個分頁自己改的，它已經知道了，只要記下編號
    for (const [ws, t] of send)
      try {
        ws.send(JSON.stringify({ n, t: [...t], me: tab && ws.deserializeAttachment() === tab ? 1 : 0 }));
      } catch {}
    return new Response(null, { status: 204 });
  }
  webSocketMessage() {}
  webSocketClose(ws, code) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {}
  }
}
const hub = env => env.HUB.get(env.HUB.idFromName('now'));

export async function live({ env, me, req, url }) {
  if (req.headers.get('upgrade') !== 'websocket' || !env.HUB) throw new HttpError(426, '這個網址只給更新通知使用');
  if (req.headers.get('origin') !== url.origin) throw new HttpError(403, '來源不符');
  if (!me) throw new HttpError(401, '請先登入');
  return hub(env).fetch(
    `https://hub/?${new URLSearchParams({ id: me.id, tab: url.searchParams.get('tab') || '', since: url.searchParams.get('since') || '' })}`,
    { headers: { upgrade: 'websocket' } },
  );
}

// 誰的哪一筆要重新讀：回傳 [[帳號…或 null（所有人）, [種類或「種類:編號」…]]…]
const MINE = {
  favs: ['timetables'],
  timetables: ['timetables', 'shared'],
  shared: ['timetables', 'shared'],
  events: ['events'],
  me: ['bootstrap'],
  follows: ['bootstrap'],
};
const EVERY = { courses: ['course-edits', 'courses'], school: ['bootstrap'], unit: ['bootstrap'], maintenance: ['bootstrap'] };
async function changed(db, me, method, path, body, out) {
  const [, , what, id, part] = path.split('/').map(decodeURIComponent),
    mine = [me?.id];
  const ids = async (sql, ...a) => (await all(db, sql, ...a)).map(r => r.x).filter(Boolean);
  if (what === 'posts')
    return part === 'view'
      ? []
      : ['like', 'save', 'mark'].includes(part)
        ? [[mine, ['posts:' + id]]]
        : [[null, ['posts:' + (id || out.id)]]]; // 讚數不急，不用通知每個人
  if (what === 'comments') return [[null, ['posts:' + out.post]]];
  if (what === 'materials') {
    const cls = out.cls || body.cls;
    return [[(out.private ?? body.private) ? mine : null, ['materials:' + cls]]];
  }
  if (what === 'forms') {
    const f = id || out.id,
      t = ['forms:' + f];
    if (part !== 'responses')
      return [[null, [...t, 'bootstrap', ...(await ids('SELECT id x FROM posts WHERE form_id = ? LIMIT 50', f)).map(p => 'posts:' + p)]]];
    // 有人送出：通知表單的單位；單位處理了：通知填過的人
    const owner = (await one(db, 'SELECT owner FROM forms WHERE id = ?', f))?.owner;
    return [
      [
        [
          ...mine,
          owner,
          ...(method === 'POST' ? [] : await ids('SELECT DISTINCT account_id x FROM responses WHERE form_id = ?', f)),
        ].filter(Boolean),
        [...t, 'events'],
      ],
    ];
  }
  if (what === 'timetables' && method === 'PATCH')
    return [
      [mine, MINE.timetables],
      [
        await ids('SELECT s.account_id x FROM shared_in s JOIN timetables t ON t.share_token = s.token WHERE t.id = ?', id),
        MINE.timetables,
      ],
    ];
  if (what === 'requests')
    return [
      [mine, ['requests']],
      [['root'], ['admin']],
    ];
  if (what === 'classes' && part === 'tas')
    return [
      [body.ids, ['bootstrap']],
      [null, ['materials:' + id]],
    ];
  if (what === 'admin') {
    const all0 =
      id === 'roles' ||
      SOURCE_ROLES.includes(body.role) ||
      (id === 'accounts' && part && SOURCE_ROLES.includes((await one(db, 'SELECT role FROM accounts WHERE id = ?', part))?.role)) ||
      (id === 'requests' && body.approve);
    const who = id === 'accounts' ? [part] : id === 'requests' ? await ids('SELECT by x FROM requests WHERE id = ?', part) : [];
    return [[['root'], ['admin']], [all0 ? null : who.filter(Boolean), ['bootstrap']], ...(id === 'requests' ? [[who, ['requests']]] : [])];
  }
  return EVERY[what] ? [[null, EVERY[what]]] : MINE[what] ? [[mine, MINE[what]]] : [];
}
export async function notice(env, me, { method = '', path = '', body = {}, out = {}, since, tab = '' }) {
  const list = (await changed(env.DB, me, method, path, body, out))
    .map(([ids, t]) => [ids && ids.filter(Boolean), t])
    .filter(([ids]) => !ids || ids.length);
  // 很多動作會順便傳訊息（通知修課學生、審核結果……），所以直接查這段時間有新訊息的對話
  const T = await all(env.DB, 'SELECT id, a, b FROM threads WHERE last_at >= ?', since),
    read = path.match(/^\/api\/threads\/([^/]+)\/read$/);
  for (const t of T) list.push([[t.a, t.b], ['threads:' + t.id]]);
  if (read) list.push([[me.id], ['threads:' + read[1]]]); // 在別的裝置讀過了
  if (list.length) await hub(env).fetch('https://hub/', { method: 'POST', body: JSON.stringify({ list, tab }) });
}
