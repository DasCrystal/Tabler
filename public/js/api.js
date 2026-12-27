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
async function call(method, path, body) {
  busy(1);
  try { return await send(method, path, body); } finally { busy(-1); }
}
async function send(method, path, body) {
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r;
  try { r = await fetch(path, opt); } catch { throw new ApiError(0, '連不上伺服器，請檢查網路後再試一次'); }
  const data = await r.json().catch(() => ({}));
  if (data.maintenance === true && r.status === 503 && !document.body.hasAttribute('data-down')) location.reload(); // 使用中被切成維護模式
  if (!r.ok) throw new ApiError(r.status, data.error || '發生錯誤，請再試一次');
  return data;
}
export class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const qs = o => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v != null && v !== '') p.set(k, v); const s = p.toString(); return s ? '?' + s : ''; };
// 開關類的操作畫面先改、再送出；同一個開關依點擊順序送，才不會後發先至
const chain = {};
const inOrder = (k, fn) => (chain[k] = (chain[k] || Promise.resolve()).catch(() => { }).then(fn));
const toggle = (path, on) => inOrder(path, () => call(on ? 'PUT' : 'DELETE', path));

export const api = {
  // 帳號
  login: (id, password) => call('POST', '/api/login', { id, password }),
  logout: () => call('POST', '/api/logout'),
  bootstrap: () => call('GET', '/api/bootstrap'),
  savePrefs: prefs => inOrder('prefs', () => call('PATCH', '/api/me', { prefs })),
  changePassword: (old, password) => call('POST', '/api/me/password', { old, password }),

  // 註冊與忘記密碼：先寄驗證碼，再帶驗證碼設定密碼
  registerCode: id => call('POST', '/api/register/code', { id }),
  register: o => call('POST', '/api/register', o),
  forgot: id => call('POST', '/api/forgot', { id }),
  reset: (id, code, password) => call('POST', '/api/reset', { id, code, password }),

  // 申請
  myRequests: () => call('GET', '/api/requests'),
  createRequest: o => call('POST', '/api/requests', o),
  cancelRequest: id => call('DELETE', '/api/requests/' + encodeURIComponent(id)),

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
  posts: (o = {}) => call('GET', '/api/posts' + qs(o)),
  post: id => call('GET', '/api/posts/' + encodeURIComponent(id)),
  createPost: p => call('POST', '/api/posts', p),
  updatePost: (id, p) => call('PATCH', '/api/posts/' + encodeURIComponent(id), p),
  pullPost: (id, pulled = true, tell = '') => call('PATCH', '/api/posts/' + encodeURIComponent(id), { pulled, tell }),
  like: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/like`, on),
  save: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/save`, on),
  mark: (id, on) => toggle(`/api/posts/${encodeURIComponent(id)}/mark`, on),
  comment: (id, body) => call('POST', `/api/posts/${encodeURIComponent(id)}/comments`, { body }),
  deleteComment: id => call('DELETE', '/api/comments/' + encodeURIComponent(id)),
  follow: (src, on) => toggle('/api/follows/' + encodeURIComponent(src), on),

  // 訊息
  threads: () => call('GET', '/api/threads'),
  openThread: (to, postId) => call('POST', '/api/threads', { to, postId }),
  messages: id => call('GET', `/api/threads/${encodeURIComponent(id)}/messages`),
  send: (id, m) => call('POST', `/api/threads/${encodeURIComponent(id)}/messages`, m),

  forward: (id, b) => call('POST', `/api/threads/${encodeURIComponent(id)}/forward`, b),

  // 代表單位、單位資料
  as: id => call('POST', '/api/as', { id }),
  saveUnit: d => call('PATCH', '/api/unit', d),

  // 課表
  timetables: () => call('GET', '/api/timetables'),
  createTimetable: t => call('POST', '/api/timetables', t),
  updateTimetable: (id, t) => call('PATCH', '/api/timetables/' + encodeURIComponent(id), t),
  deleteTimetable: id => call('DELETE', '/api/timetables/' + encodeURIComponent(id)),
  shared: token => call('GET', '/api/shared/' + encodeURIComponent(token)),
  keepShared: (token, on) => toggle('/api/shared/' + encodeURIComponent(token), on),
  fav: (id, on) => toggle('/api/favs/' + encodeURIComponent(id), on),

  // 課程資料裡站上改過的部分
  courseEdits: () => call('GET', '/api/course-edits'),
  saveMaintenance: on => call('PUT', '/api/maintenance', { on }),
  saveSchool: d => call('PUT', '/api/school', d),
  official: (term, url) => call('GET', '/api/official' + qs({ term, url })),

  courseVersions: () => call('GET', '/api/courses/versions'),
  addCourseVersion: v => call('POST', '/api/courses/versions', v),
  dropCourseVersion: n => call('DELETE', '/api/courses/versions/' + n),
  courseImpact: ids => call('POST', '/api/courses/impact', { ids }),
  editCourse: (id, b) => call('PUT', '/api/courses/' + encodeURIComponent(id), b),
  notifyClass: (id, text) => call('POST', `/api/classes/${encodeURIComponent(id)}/notify`, { text }),
  setTas: (id, ids) => call('PUT', `/api/classes/${encodeURIComponent(id)}/tas`, { ids }),

  // 行程
  events: () => call('GET', '/api/events'),
  createEvent: e => call('POST', '/api/events', e),
  updateEvent: (id, e) => call('PATCH', '/api/events/' + encodeURIComponent(id), e),
  deleteEvent: id => call('DELETE', '/api/events/' + encodeURIComponent(id)),

  // 教材與我的筆記
  materials: cls => call('GET', '/api/materials' + qs({ cls })),
  materialCounts: ids => call('GET', '/api/materials/counts' + qs({ ids: ids.join(',') })),
  createMaterial: m => call('POST', '/api/materials', m),
  updateMaterial: (id, m) => call('PATCH', '/api/materials/' + encodeURIComponent(id), m),
  deleteMaterial: id => call('DELETE', '/api/materials/' + encodeURIComponent(id)),

  // 表單
  forms: () => call('GET', '/api/forms'),
  form: id => call('GET', '/api/forms/' + encodeURIComponent(id)),
  createForm: f => call('POST', '/api/forms', f),
  updateForm: (id, f) => call('PATCH', '/api/forms/' + encodeURIComponent(id), f),
  deleteForm: id => call('DELETE', '/api/forms/' + encodeURIComponent(id)),
  respond: (id, b) => call('POST', `/api/forms/${encodeURIComponent(id)}/responses`, b),
  editResponse: (id, rid, b) => call('PATCH', `/api/forms/${encodeURIComponent(id)}/responses/${encodeURIComponent(rid)}`, b),
  putResponses: (id, b) => call('PUT', `/api/forms/${encodeURIComponent(id)}/responses`, b),
  responses: id => call('GET', `/api/forms/${encodeURIComponent(id)}/responses`),

  // root
  accounts: () => call('GET', '/api/admin/accounts'),
  createAccount: a => call('POST', '/api/admin/accounts', a),
  updateAccount: (id, a) => call('PATCH', '/api/admin/accounts/' + encodeURIComponent(id), a),
  createRole: r => call('POST', '/api/admin/roles', r),
  deleteRole: k => call('DELETE', '/api/admin/roles/' + encodeURIComponent(k)),
  updateRole: (k, r) => call('PATCH', '/api/admin/roles/' + encodeURIComponent(k), r),
  requests: () => call('GET', '/api/admin/requests'),
  decide: (id, approve, o = {}) => call('POST', '/api/admin/requests/' + encodeURIComponent(id), { approve, ...o }),
  audit: () => call('GET', '/api/admin/audit'),

  // 靜態資料（課程目錄、單位與服務、學校行事曆）
  staticData: name => fetch(`/data/${name}.json`).then(r => { if (!r.ok) throw new ApiError(r.status, '資料沒有載入成功，請重新整理'); return r.json(); }),
};
