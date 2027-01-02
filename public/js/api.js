// api.js：畫面和後端之間唯一的通道。畫面不直接用 fetch，都透過這裡。
import { ApiError } from './net.js';
import { get, write, swap, bootstrap, fill, synced, patch, expire, putPost, cutPost, syncPost, syncTalks, POSTS, TALKS } from './cache.js';

const qs = o => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v != null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
};
// 開關類的操作畫面先改、再送出；同一個開關依點擊順序送，才不會後發先至
const chain = {};
const inOrder = (k, fn) => (chain[k] = (chain[k] || Promise.resolve()).catch(() => {}).then(fn));
const toggle = (path, on) => inOrder(path, () => write(on ? 'PUT' : 'DELETE', path));

// 進站時載了最新 300 則公告，列表的篩選與分頁都在這裡算；更早的才向伺服器要
const day = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
const SHOW = {
  saved: p => p.saved,
  marked: p => p.marked,
  mine: p => p.mine,
  pinned: p => p.pin && (p.pinEnd || p.ev?.at.slice(0, 10) || '9999') >= day(),
};
async function posts({ filter, source, limit = 20, before = '9999' } = {}) {
  const d = await get(POSTS),
    by = source && new Set(source.split(',')),
    l = d.posts.filter(p => p.at < before && (!filter || SHOW[filter](p)) && (!by || by.has(p.author)));
  if (l.length > limit || !d.next) return { posts: l.slice(0, limit), next: l.length > limit ? l[limit - 1].at : null };
  const r = await get(
    '/api/posts' + qs({ filter, source, limit: Math.max(1, limit - l.length), before: before < d.next ? before : d.next }),
  );
  return { posts: [...l, ...r.posts], next: r.next };
}
const mine = (id, fn) =>
  patch(POSTS, d => {
    const p = d.posts.find(x => x.id === id);
    if (p) fn(p);
  });
const flag = (id, what, key, on) =>
  toggle(`/api/posts/${encodeURIComponent(id)}/${what}`, on).then(r =>
    mine(id, p => {
      if (what === 'like' && p.liked !== on) p.likes += on ? 1 : -1;
      if (what === 'mark' && p.marked !== on && p.joins != null) p.joins += on ? 1 : -1;
      p[key] = on;
    }).then(() => r),
  );
const boot = fn => patch('/api/bootstrap', fn);
const talk = async id => {
  try {
    await syncTalks([id]);
  } catch {
    expire('threads');
  }
};

export const api = {
  // 帳號
  login: (id, password) => swap('/api/login', { id, password }),
  logout: () => swap('/api/logout'),
  bootstrap,
  fill,
  synced,
  savePrefs: prefs =>
    inOrder('prefs', () => write('PATCH', '/api/me', { prefs })).then(r =>
      boot(b => {
        if (b.me) b.me.prefs = { ...b.me.prefs, ...prefs };
      }).then(() => r),
    ),
  changePassword: (old, password) => write('POST', '/api/me/password', { old, password }),

  // 註冊與忘記密碼：先寄驗證碼，再帶驗證碼設定密碼
  registerCode: id => write('POST', '/api/register/code', { id }),
  register: o => swap('/api/register', o),
  forgot: id => write('POST', '/api/forgot', { id }),
  reset: (id, code, password) => swap('/api/reset', { id, code, password }),

  // 申請
  myRequests: () => get('/api/requests'),
  createRequest: o => write('POST', '/api/requests', o),
  cancelRequest: id => write('DELETE', '/api/requests/' + encodeURIComponent(id)),

  // 附件：直接把檔案內容送出（訪客填表單時要帶表單代號），回傳 { id, name, type, size, url }
  async upload(file, formId) {
    let r;
    try {
      r = await fetch('/api/media' + qs({ form: formId }), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) },
        body: file,
      });
    } catch {
      throw new ApiError(0, '上傳失敗，請檢查網路後再試一次');
    }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(r.status, data.error || '上傳失敗');
    return data;
  },

  // 公告
  posts,
  // 手上沒有的才向伺服器要。第一次打開要記一次「看過」
  post: async id => {
    const p = (await get(POSTS)).posts.find(x => x.id === id);
    if (!p) return get('/api/posts/' + encodeURIComponent(id));
    if (!p.viewed)
      write('PUT', `/api/posts/${encodeURIComponent(id)}/view`, undefined, true).then(
        () =>
          mine(id, x => {
            x.viewed = true;
          }),
        () => {},
      );
    return p;
  },
  createPost: p => write('POST', '/api/posts', p).then(r => putPost(r).then(() => r)),
  updatePost: (id, p) =>
    write('PATCH', '/api/posts/' + encodeURIComponent(id), p).then(({ told, ...r }) => putPost(r).then(() => ({ ...r, told }))),
  pullPost: (id, pulled = true, tell = '') =>
    write('PATCH', '/api/posts/' + encodeURIComponent(id), { pulled, tell }).then(r => (pulled ? cutPost(id) : syncPost(id)).then(() => r)),
  like: (id, on) => flag(id, 'like', 'liked', on),
  save: (id, on) => flag(id, 'save', 'saved', on),
  mark: (id, on) => flag(id, 'mark', 'marked', on),
  comment: (id, body) =>
    write('POST', `/api/posts/${encodeURIComponent(id)}/comments`, { body }).then(c =>
      mine(id, p => {
        p.commentList.push(c);
        p.comments++;
      }).then(() => c),
    ),
  deleteComment: id =>
    write('DELETE', '/api/comments/' + encodeURIComponent(id)).then(r =>
      mine(r.post, p => {
        p.commentList = p.commentList.filter(c => c.id !== id);
        p.comments = p.commentList.length;
      }).then(() => r),
    ),
  follow: (src, on) =>
    toggle('/api/follows/' + encodeURIComponent(src), on).then(r =>
      boot(b => {
        b.follows = on ? [...new Set([...b.follows, src])] : b.follows.filter(x => x !== src);
      }).then(() => r),
    ),

  // 訊息
  threads: () => get(TALKS),
  openThread: (to, postId) => write('POST', '/api/threads', { to, postId }).then(r => talk(r.id).then(() => r)),
  // 打開一段對話：有未讀的就告訴伺服器讀過了
  messages: async id => {
    const d = await get(TALKS),
      read = () =>
        patch(TALKS, x => {
          const t = x.threads.find(y => y.id === id);
          if (t) t.unread = 0;
        });
    if (!d.msgs[id]) {
      const r = await get(`/api/threads/${encodeURIComponent(id)}/messages`);
      await read();
      return r;
    }
    if (d.threads.find(t => t.id === id)?.unread) {
      await read();
      write('PUT', `/api/threads/${encodeURIComponent(id)}/read`, undefined, true).catch(() => {});
    }
    return d.msgs[id];
  },
  send: (id, m) => write('POST', `/api/threads/${encodeURIComponent(id)}/messages`, m).then(r => talk(id).then(() => r)),

  forward: (id, b) =>
    write('POST', `/api/threads/${encodeURIComponent(id)}/forward`, b).then(r => {
      expire('threads');
      return r;
    }),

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

  // 課程目錄：解開後由 catalog.js 留著，原文存在本地，重新整理時只確認版本
  courseEdits: () => get('/api/course-edits'),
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
  // 有名額限制的，每次打開都重新確認還剩多少
  form: async id => {
    const u = '/api/forms/' + encodeURIComponent(id),
      f = await get(u);
    if (f.mine || !(f.quota || Object.keys(f.used || {}).length)) return f;
    expire(u);
    return get(u);
  },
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
  staticData: name =>
    fetch(`/data/${name}.json`).then(r => {
      if (!r.ok) throw new ApiError(r.status, '資料沒有載入成功，請重新整理');
      return r.json();
    }),
};
