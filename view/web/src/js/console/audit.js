import { esc } from '../ui/dom.js';
import { mdhm } from '../ui/format.js';

const PAGE = 50;
const ACTION = {
  'system.setup': '建立第一個管理者',
  'auth.login': '登入',
  'auth.login_failed': '登入失敗',
  'auth.logout': '登出',
  'account.create': '新增帳號',
  'account.update': '修改帳號',
  'account.locked': '帳號鎖定',
  'account.password_changed': '修改密碼',
  'account.reset_password': '重設密碼',
  'announcement.create': '新增公告',
  'announcement.update': '修改公告',
  'announcement.status': '變更公告狀態',
  'announcement.hide': '下架公告',
  'announcement.delete': '刪除草稿',
  'courses.import_staged': '上傳課程資料',
  'courses.import_committed': '確認匯入',
  'courses.import_discarded': '放棄匯入',
  'courses.import_expired': '匯入暫存過期',
  'courses.rollback': '回復上一版',
  'courses.default_term': '設定預設學期',
  'courses.create': '加開課程',
  'courses.update': '修改課程',
  'courses.withdraw': '下架課程',
  'courses.restore': '恢復開課',
};

/** 細節：物件攤平成「鍵：值」，太長的截斷 */
function detailText(d) {
  if (d == null || d === '') return '';
  const text = typeof d === 'object' ? Object.entries(d).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}：${typeof v === 'object' ? JSON.stringify(v) : v}`).join('　') : String(d);
  return text.length > 240 ? text.slice(0, 240) + '…' : text;
}

/**
 * 異動紀錄（yggdrasil）：誰在什麼時候做了什麼。紀錄保存 400 天。
 * @param {any} c
 */
export function installAudit(c) {
  c.sections.push({
    id: 'log',
    title: '異動紀錄',
    roles: ['yggdrasil'],
    async load() {
      const r = await c.call('getAuditLog', { limit: PAGE });
      return { items: r.items || [], more: (r.items || []).length === PAGE };
    },
    render: d => `<section class="blk"><h2>異動紀錄</h2><p class="s13">帳號、公告與課程資料的每一次變更都會記下來，保存 400 天。學生和教職員在伺服器上沒有紀錄。</p>
${d.items.map(x => `<div class="r2 lrow"><span class="s12 num nw">${esc(mdhm(x.at))}</span><div class="grow"><span class="s13"><b>${esc(ACTION[x.action] || x.action)}</b>　${esc(x.actorName || '系統')}　${esc(x.target)}</span>${detailText(x.detail) ? `<span class="s12">${esc(detailText(x.detail))}</span>` : ''}</div></div>`).join('') || '<p class="s13 pad">還沒有紀錄。</p>'}
${d.more ? '<div class="acts"><button class="btn" data-act="logMore">載入更早的紀錄</button></div>' : ''}</section>`,
  });

  c.actions.logMore = async () => {
    const d = c.data;
    const last = d?.items?.at(-1);
    if (!last) return;
    const r = await c.run('getAuditLog', { limit: PAGE, before: last.id });
    if (!r) return;
    c.data = { items: d.items.concat(r.items || []), more: (r.items || []).length === PAGE };
    c.render();
  };
}
