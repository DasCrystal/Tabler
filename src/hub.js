// 更新通知（Durable Object）：登入的分頁各保持一條 WebSocket。
// 有人改了資料，就告訴相關的分頁「哪一類變了」，不帶內容；沒有事的時候會休眠，不佔執行時間。
import { HttpError, all, now } from './lib.js';

export class Hub {
  constructor(state) { this.state = state; state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    const u = new URL(req.url);
    if (req.headers.get('upgrade') === 'websocket') {
      const id = u.searchParams.get('id'), mine = this.state.getWebSockets(id), [a, b] = Object.values(new WebSocketPair());
      if (mine.length >= 20) mine[0].close(1008, 'too many'); // 同一個帳號最多 20 個分頁
      this.state.acceptWebSocket(b, [id]);
      return new Response(null, { status: 101, webSocket: a });
    }
    for (const [ids, topics] of await req.json()) { // ids 是 null 就通知所有人
      const text = JSON.stringify(topics);
      for (const ws of ids ? new Set(ids.flatMap(id => this.state.getWebSockets(id))) : this.state.getWebSockets()) try { ws.send(text); } catch { }
    }
    return new Response(null, { status: 204 });
  }
  webSocketMessage() { }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { } }
}
const hub = env => env.HUB.get(env.HUB.idFromName('now'));

export async function live({ env, me, req, url }) {
  if (req.headers.get('upgrade') !== 'websocket' || !env.HUB) throw new HttpError(426, '這個網址只給更新通知使用');
  if (req.headers.get('origin') !== url.origin) throw new HttpError(403, '來源不符');
  if (!me) throw new HttpError(401, '請先登入');
  return hub(env).fetch('https://hub/?id=' + encodeURIComponent(me.id), { headers: { upgrade: 'websocket' } });
}

// 改了哪個網址，哪一類資料要重新讀。mine 只通知自己的其他分頁與裝置；沒列到的不通知
const MINE = { follows: ['posts'], favs: ['timetables'], timetables: ['timetables', 'shared'], shared: ['timetables', 'shared'], events: ['events'], requests: ['requests'] };
const EVERY = { posts: ['posts'], comments: ['posts'], materials: ['materials'], forms: ['forms', 'posts'], courses: ['all'], classes: ['all'], school: ['all'], unit: ['all'], admin: ['all'] };
export async function notice(env, me, path, since) {
  const [, , what, , part] = path.split('/'), out = [];
  if (what === 'posts' && ['like', 'save', 'mark'].includes(part)) out.push([[me?.id], ['posts']]); // 讚數不急，不用通知每個人
  else if (what === 'forms' && part === 'responses') { if (me) out.push([[me.id], ['forms']]); }
  else if (EVERY[what]) out.push([null, EVERY[what]]);
  else if (MINE[what] && me) out.push([[me.id], MINE[what]]);
  // 很多動作會順便傳訊息（通知修課學生、審核結果……），所以直接查這段時間有新訊息的對話
  const who = new Set((await all(env.DB, 'SELECT a, b FROM threads WHERE last_at >= ?', since)).flatMap(t => [t.a, t.b]));
  if (who.size) out.push([[...who], ['threads']]);
  if (out.length) await hub(env).fetch('https://hub/', { method: 'POST', body: JSON.stringify(out) });
}
