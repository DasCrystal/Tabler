// api.js：畫面和後端之間唯一的通道。畫面不直接用 fetch，都透過這裡。
// 超過 0.3 秒還沒回來，頂端顯示進度條。一次操作常接連發好幾個請求：
// 整串只出現一條，往前走到底一次，中間的空檔不收起來重畫。
let waiting = 0, showT = 0, endT = 0, goneT = 0;
const root = () => document.documentElement.dataset;
function busy(d) {
  waiting += d;
  if (waiting) {
    clearTimeout(endT); endT = 0;
    if (root().busy === 'done') { clearTimeout(goneT); delete root().busy; }
    if (!root().busy && !showT) showT = setTimeout(() => { showT = 0; root().busy = 'on'; }, 300);
    return;
  }
  endT = setTimeout(() => { // 0.15 秒內沒有下一個請求，才算整串做完
    clearTimeout(showT); showT = 0;
    if (root().busy) { root().busy = 'done'; goneT = setTimeout(() => delete root().busy, 350); }
  }, 150);
}
async function call(method, path, body, tag) {
  busy(1);
  try { return await send(method, path, body, tag); } finally { busy(-1); }
}
async function send(method, path, body, tag) {
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  if (tag) opt.headers['if-none-match'] = tag;
  let r, text, data;
  try { r = await fetch(path, opt); text = await r.text(); } catch { throw new ApiError(0, '連不上伺服器，請檢查網路後再試一次'); }
  if (r.status === 304) return { same: true };
  try { data = JSON.parse(text); } catch { data = null; }
  if (data?.maintenance === true && r.status === 503 && !document.body.hasAttribute('data-down')) location.reload(); // 使用中被切成維護模式
  if (!r.ok || !data) throw new ApiError(r.status, data?.error || '發生錯誤，請再試一次');
  return { data, text, tag: r.headers.get('etag') };
}
export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

// ---------- 按需更新 ----------
// 讀過的資料留在記憶體，重新整理就清空，不寫進這台電腦。再次需要同一份資料時：
//   列表一分鐘內直接用；超過一分鐘，或屬於每次都要最新的，就帶著版本去問，沒變只回 304，不重傳內容。
//   自己改過資料，相關的列表立刻作廢；換帳號就全部丟掉。
const FRESH = 60e3, KEEP = 80, kept = new Map(), going = new Map(), wrote = {};
let epoch = 0, owner;
const topic = path => path.split(/[/?]/)[2];
// 每次都要最新的：訊息、審核、課程版本、單篇公告、單份表單與回覆
const LIVE = /^\/api\/(threads|admin|courses|official|(posts|forms)\/)/;
// 改了左邊的資料，右邊的列表要重新問；沒列到的，全部重新問
const TOUCH = { posts: ['posts'], comments: ['posts'], events: ['events'], materials: ['materials'], threads: [], timetables: ['timetables', 'shared'], shared: ['timetables', 'shared'], favs: ['timetables'], follows: ['posts'], me: [], forms: ['forms', 'posts'] };
const touch = path => { for (const t of TOUCH[topic(path)] || ['all']) wrote[t] = (wrote[t] || 0) + 1; };
const forget = () => { epoch++; kept.clear(); going.clear(); };

async function get(path) {
  const v = `${wrote.all || 0}.${wrote[topic(path)] || 0}`, k = kept.get(path), key = v + path;
  if (k?.v === v && Date.now() - k.at < FRESH && !LIVE.test(path)) return JSON.parse(k.text);
  if (!going.has(key)) { // 同一份資料已經在讀，就等同一個請求
    const e = epoch, p = call('GET', path, undefined, k?.tag).then(r => {
      const n = r.same ? k : r;
      if (e === epoch && n.tag) {
        kept.delete(path); kept.set(path, { text: n.text, tag: n.tag, v, at: Date.now() });
        if (kept.size > KEEP) kept.delete(kept.keys().next().value);
      }
      return n.text;
    }).finally(() => { if (going.get(key) === p) going.delete(key); });
    going.set(key, p);
  }
  return JSON.parse(await going.get(key)); // 每次都給新的一份，畫面改了內容也不會動到留著的
}
// 送出前後都作廢一次：送出途中讀到的可能還是舊的
async function write(method, path, body) {
  touch(path);
  try { return (await call(method, path, body)).data; } finally { touch(path); }
}
// 留著的資料屬於哪個帳號；開站、登入、登出、切換代表單位都會回傳現在是誰，不同就全部丟掉
function own(b) {
  const id = `${b.me?.id}/${b.me?.real?.id}`;
  if (id !== owner) { forget(); owner = id; }
  return b;
}
const swap = async (path, body) => own((await call('POST', path, body)).data);
const bootstrap = async () => own((await call('GET', '/api/bootstrap')).data); // 每次都讀，在別的分頁換了帳號也會發現

const qs = o => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v != null && v !== '') p.set(k, v); const s = p.toString(); return s ? '?' + s : ''; };
// 開關類的操作畫面先改、再送出；同一個開關依點擊順序送，才不會後發先至
const chain = {};
const inOrder = (k, fn) => (chain[k] = (chain[k] || Promise.resolve()).catch(() => { }).then(fn));
const toggle = (path, on) => inOrder(path, () => write(on ? 'PUT' : 'DELETE', path));

export const api = {
  // 帳號
  login: (id, password) => swap('/api/login', { id, password }),
  logout: () => swap('/api/logout'),
  bootstrap,
  savePrefs: prefs => inOrder('prefs', () => write('PATCH', '/api/me', { prefs })),
  changePassword: (old, password) => write('POST', '/api/me/password', { old, password }),

  // 註冊與忘記密碼：先寄驗證碼，再帶驗證碼設定密碼
  registerCode: id => write('POST', '/api/register/code', { id }),
  register: o => swap('/api/register', o),
  forgot: id => write('POST', '/api/forgot', { id }),
  reset: (id, code, password) => write('POST', '/api/reset', { id, code, password }),

  // 申請
  myRequests: () => get('/api/requests'),
  createRequest: o => write('POST', '/api/requests', o),
  cancelRequest: id => write('DELETE', '/api/requests/' + encodeURIComponent(id)),

  // 附件：直接把檔案內容送出（訪客填表單時要帶表單代號），回傳 { id, name, type, size, url }
  async upload(file, formId) {
    let r;
    try { r = await fetch('/api/media' + qs({ form: formId }), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) }, body: file }); }
    catch { throw new ApiError(0, '上傳失敗，請檢查網路後再試一次'); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, data.error || '上傳失敗');
    return data;
  },

  // 公告
  posts: (o = {}) => get('/api/posts' + qs(o)),
  post: id => get('/api/posts/' + encodeURIComponent(id)),
  createPost: p => write('POST', '/api/posts', p),
  updatePost: (id, p) => write('PATCH', '/api/posts/' + encodeURIComponent(id), p),
  pullPost: (id, pulled = true, tell = '') => write('PATCH', '/api/posts/' + encodeURIComponent(id), { pulled, tell }),
  like: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/like`, on),
  save: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/save`, on),
  mark: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/mark`, on),
  comment: (id, body) => write('POST', `/api/posts/${encodeURIComponent(id)}/comments`, { body }),
  deleteComment: id => write('DELETE', '/api/comments/' + encodeURIComponent(id)),
  follow: (src, on) => toggle('/api/follows/' + encodeURIComponent(src), on),

  // 訊息
  threads: () => get('/api/threads'),
  openThread: (to, postId) => write('POST', '/api/threads', { to, postId }),
  messages: id => get(`/api/threads/${encodeURIComponent(id)}/messages`),
  send: (id, m) => write('POST', `/api/threads/${encodeURIComponent(id)}/messages`, m),

  forward: (id, b) => write('POST', `/api/threads/${encodeURIComponent(id)}/forward`, b),

  // 代表單位、單位資料
  as: id => swap('/api/as', { id }),
  saveUnit: d => write('PATCH', '/api/unit', d),

  // 課表
  timetables: () => get('/api/timetables'),
  createTimetable: t => write('POST', '/api/timetables', t),
  updateTimetable: (id, t) => write('PATCH', '/api/timetables/' + encodeURIComponent(id), t),
  deleteTimetable: id => write('DELETE', '/api/timetables/' + encodeURIComponent(id)),
  shared: token => get('/api/shared/' + encodeURIComponent(token)),
  keepShared: (token, on) => toggle('/api/shared/' + encodeURIComponent(token), on),
  fav: (id, on) => toggle('/api/favs/' + encodeURIComponent(id), on),

  // 課程目錄：解開後由 catalog.js 留著；原文很大，由瀏覽器快取，重新整理時只確認版本
  courseEdits: async () => (await call('GET', '/api/course-edits')).data,
  saveMaintenance: on => write('PUT', '/api/maintenance', { on }),
  saveSchool: d => write('PUT', '/api/school', d),
  official: (term, url) => get('/api/official' + qs({ term, url })),

  courseVersions: () => get('/api/courses/versions'),
  addCourseVersion: v => write('POST', '/api/courses/versions', v),
  dropCourseVersion: n => write('DELETE', '/api/courses/versions/' + n),
  courseImpact: ids => write('POST', '/api/courses/impact', { ids }),
  editCourse: (id, b) => write('PUT', '/api/courses/' + encodeURIComponent(id), b),
  notifyClass: (id, text) => write('POST', `/api/classes/${encodeURIComponent(id)}/notify`, { text }),
  setTas: (id, ids) => write('PUT', `/api/classes/${encodeURIComponent(id)}/tas`, { ids }),

  // 行程
  events: () => get('/api/events'),
  createEvent: e => write('POST', '/api/events', e),
  updateEvent: (id, e) => write('PATCH', '/api/events/' + encodeURIComponent(id), e),
  deleteEvent: id => write('DELETE', '/api/events/' + encodeURIComponent(id)),

  // 教材與我的筆記
  materials: cls => get('/api/materials' + qs({ cls })),
  materialCounts: ids => get('/api/materials/counts' + qs({ ids: ids.join(',') })),
  createMaterial: m => write('POST', '/api/materials', m),
  updateMaterial: (id, m) => write('PATCH', '/api/materials/' + encodeURIComponent(id), m),
  deleteMaterial: id => write('DELETE', '/api/materials/' + encodeURIComponent(id)),

  // 表單
  forms: () => get('/api/forms'),
  form: id => get('/api/forms/' + encodeURIComponent(id)),
  createForm: f => write('POST', '/api/forms', f),
  updateForm: (id, f) => write('PATCH', '/api/forms/' + encodeURIComponent(id), f),
  deleteForm: id => write('DELETE', '/api/forms/' + encodeURIComponent(id)),
  respond: (id, b) => write('POST', `/api/forms/${encodeURIComponent(id)}/responses`, b),
  editResponse: (id, rid, b) => write('PATCH', `/api/forms/${encodeURIComponent(id)}/responses/${encodeURIComponent(rid)}`, b),
  putResponses: (id, b) => write('PUT', `/api/forms/${encodeURIComponent(id)}/responses`, b),
  responses: id => get(`/api/forms/${encodeURIComponent(id)}/responses`),

  // root
  accounts: () => get('/api/admin/accounts'),
  createAccount: a => write('POST', '/api/admin/accounts', a),
  updateAccount: (id, a) => write('PATCH', '/api/admin/accounts/' + encodeURIComponent(id), a),
  createRole: r => write('POST', '/api/admin/roles', r),
  deleteRole: k => write('DELETE', '/api/admin/roles/' + encodeURIComponent(k)),
  updateRole: (k, r) => write('PATCH', '/api/admin/roles/' + encodeURIComponent(k), r),
  requests: () => get('/api/admin/requests'),
  decide: (id, approve, o = {}) => write('POST', '/api/admin/requests/' + encodeURIComponent(id), { approve, ...o }),
  audit: () => get('/api/admin/audit'),

  // 靜態資料（課程目錄、單位與服務、學校行事曆）
  staticData: name => fetch(`/data/${name}.json`).then(r => { if (!r.ok) throw new ApiError(r.status, '資料沒有載入成功，請重新整理'); return r.json(); }),
};
