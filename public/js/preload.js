// preload.js：進站後把用得到的資料與圖片一次載完。已經在手上的不會重載，所以重新整理時幾乎不用再下載。
import { api } from './api.js';
import { openCatalog, myCourses } from './course.js';

const seen = new Set();
const store = () => window.Alpine.store('s');
export async function preload() {
  const s = store(),
    g = s.gen;
  if (!s.ready || s.off || document.hidden) return;
  await api.synced();
  const on = () => g === s.gen && !s.off;
  // 第一批：每個畫面都會用到的
  if (
    !on() ||
    !(await api.fill([
      '/api/posts?all=1',
      ...(s.me ? ['/api/threads?all=1', '/api/timetables', '/api/events', '/api/requests'] : []),
      '/api/forms',
      '/api/course-edits',
    ]))
  )
    return;
  if (navigator.connection?.saveData) return; // 手機開了省流量，內容等打開時再載
  // 第二批：每一份表單、每一門課的教材、管理頁
  const F = await api.forms(),
    form = id => '/api/forms/' + encodeURIComponent(id),
    list = [...new Set([...F.open, ...F.mine, ...F.filled.map(x => x.form)].map(f => form(f.id)))];
  F.mine.forEach(f => list.push(form(f.id) + '/responses'));
  if (s.can('root')) list.push('/api/admin/accounts', '/api/admin/requests', '/api/admin/audit');
  if (s.can('course')) list.push('/api/courses/versions');
  let mats = [];
  if (s.me && on()) {
    await openCatalog();
    const my = (await myCourses()).map(c => c.id),
      c = await api.materialCounts(my);
    mats = [...new Set([...my, ...c.notes])];
    list.push(...mats.map(id => '/api/materials?cls=' + encodeURIComponent(id)));
  }
  if (!on() || !(await api.fill(list))) return;
  // 圖片：公告和教材裡的，存進 Service Worker 的圖片快取
  const att = (await api.posts({ limit: 60 })).posts.flatMap(p => p.att || []);
  for (const id of mats) if (on()) att.push(...(await api.materials(id)).materials.flatMap(m => m.att || []));
  const urls = att
    .filter(a => a.url && a.type?.startsWith('image/') && !seen.has(a.url))
    .map(a => a.url)
    .slice(0, 80);
  await Promise.all(
    Array(3)
      .fill(0)
      .map(async () => {
        while (urls.length && on()) {
          const u = urls.shift();
          seen.add(u);
          await new Promise(ok => {
            const i = new Image();
            i.onload = i.onerror = ok;
            i.src = u;
          });
        }
      }),
  );
}
