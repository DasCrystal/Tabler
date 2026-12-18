import { esc } from '../ui/dom.js';
import { LEVEL, fromLocalInput, localInput, mdhm } from '../ui/format.js';
import { ic } from '../ui/icons.js';

const PAGE = 20;
const STATUS = [['', '全部'], ['draft', '草稿'], ['published', '已發布'], ['archived', '已收回'], ['hidden', '已下架']];
const STATUS_NAME = Object.fromEntries(STATUS.slice(1));
const ROLE_LABEL = { student: '學生', staff: '教職員' };

/** 改成某個狀態的按鈕文字（依目前狀態） */
function moveLabel(from, to) {
  if (to === 'published') return from === 'draft' ? '發布' : from === 'hidden' ? '恢復上架' : '重新發布';
  if (to === 'archived') return from === 'draft' ? '封存' : '收回';
  if (to === 'draft') return '改回草稿';
  if (to === 'hidden') return '下架';
  return to;
}

/** 對象的文字說明 */
export function audienceText(au, units = []) {
  const name = code => units.find(u => u.code === code)?.name || code;
  const parts = [];
  if (au?.roles?.length) parts.push(au.roles.map(r => ROLE_LABEL[r] || r).join('、'));
  if (au?.depts?.length) parts.push(au.depts.map(name).join('、'));
  if (au?.systems?.length) parts.push(au.systems.join('、'));
  if (au?.grades?.length) parts.push(au.grades.map(g => `${g} 年級`).join('、'));
  return parts.length ? parts.join('　') : '所有人';
}

/**
 * 公告（poster 與 yggdrasil）：清單、新增與修改、發布與收回；yggdrasil 另外可以下架與置頂。
 * 每則公告「能做什麼」由後端 Model 算好（next、canEdit、canDelete、canPin），這裡只照著顯示按鈕。
 * @param {any} c
 */
export function installAnnouncements(c) {
  const q = { status: '', poster: 0, offset: 0 };

  c.sections.push({
    id: 'ann',
    title: '公告',
    roles: ['poster', 'yggdrasil'],
    async load(prev) {
      const admin = c.me.role === 'yggdrasil';
      const [list, units, accounts] = await Promise.all([
        c.call('listConsoleAnnouncements', { status: q.status || undefined, poster: (admin && q.poster) || undefined, offset: q.offset, limit: PAGE }),
        prev?.units ? prev.units : c.call('listUnits', { term: 'current' }).then(r => r.items || []).catch(() => []),
        admin ? (prev?.posters ? prev.posters : c.call('listAccounts').then(r => r.items || [])) : null,
      ]);
      const posters = accounts ? accounts.filter(a => a.role === 'poster' || a.id === c.me.id) : null;
      return { list, units, posters };
    },
    render: d => {
      const items = d.list.items || [];
      const from = d.list.total ? q.offset + 1 : 0;
      const to = q.offset + items.length;
      return `<section class="blk"><div class="bh"><h2>公告</h2><button class="btn acc" data-act="annNew">${ic('plus', 16)}新增公告</button></div>
<p class="s13">發布後會依對象、截止日、緊急程度與學生的追蹤排進公告河道。已發布過的公告不能刪除，只能收回。</p>
<div class="bar2"><div class="seg" role="group" aria-label="狀態">${STATUS.map(([k, t]) => `<button data-act="annStatus" data-v="${k}" aria-pressed="${q.status === k}">${t}</button>`).join('')}</div>
${d.posters ? `<label class="field"><span class="s13 nw">發布單位</span><select data-change="annPoster"><option value="0">全部單位</option>${d.posters.map(p => `<option value="${p.id}"${p.id === q.poster ? ' selected' : ''}>${esc(p.displayName)}</option>`).join('')}</select></label>` : ''}</div>
${items.map(a => row(a, d.units)).join('') || '<p class="s13 pad">沒有符合的公告。</p>'}
${d.list.total > PAGE ? `<div class="pager"><button class="btn" data-act="annPage" data-v="-1"${q.offset ? '' : ' disabled'}>上一頁</button><span class="s13 num">第 ${from}–${to} 則，共 ${d.list.total} 則</span><button class="btn" data-act="annPage" data-v="1"${to < d.list.total ? '' : ' disabled'}>下一頁</button></div>` : d.list.total ? `<p class="s12 pad">共 ${d.list.total} 則</p>` : ''}</section>`;
    },
  });

  function row(a, units) {
    const when = [a.status === 'published' || a.status === 'archived' ? `${mdhm(a.publishAt)} 發布` : `預定 ${mdhm(a.publishAt)} 發布`, a.deadlineAt ? `${mdhm(a.deadlineAt)} 截止` : '', a.expiresAt ? `${mdhm(a.expiresAt)} 下架` : '', a.pinnedUntil ? `置頂到 ${mdhm(a.pinnedUntil)}` : ''].filter(Boolean).join('　');
    const moves = (a.next || []).map(to => `<button class="btn sm${to === 'hidden' ? ' danger' : to === 'published' ? ' acc' : ''}" data-act="annMove" data-id="${a.id}" data-v="${to}">${esc(moveLabel(a.status, to))}</button>`).join('');
    return `<div class="r2 crow"><div class="grow"><b>${esc(a.title)}</b>
<span class="s12">${esc(STATUS_NAME[a.status] || a.status)}　${esc(a.posterName)}　${esc(a.category)}${a.priority ? `　<span class="b${a.priority === 2 ? ' bad' : ''}">${LEVEL[a.priority]}</span>` : ''}</span>
<span class="s12 num">${esc(when)}</span><span class="s12">對象：${esc(audienceText(a.audience, units))}</span>
${a.status === 'hidden' && a.moderationReason ? `<span class="s12 bad">下架原因：${esc(a.moderationReason)}</span>` : ''}</div>
<div class="acts">${a.canEdit ? `<button class="btn sm" data-act="annEdit" data-id="${a.id}">${ic('edit', 16)}修改</button>` : ''}${moves}${a.canPin ? `<button class="btn sm" data-act="annPin" data-id="${a.id}">${ic('pin', 16)}${a.pinnedUntil ? '取消置頂' : '置頂'}</button>` : ''}${a.canDelete ? `<button class="btn sm" data-act="annDelete" data-id="${a.id}">${ic('trash', 16)}刪除</button>` : ''}</div></div>`;
  }

  const find = id => (c.data?.list?.items || []).find(a => a.id === +id);
  const done = msg => {
    c.toast(msg);
    c.reload();
  };

  c.actions.annStatus = b => {
    q.status = b.dataset.v;
    q.offset = 0;
    c.reload();
  };
  c.changes.annPoster = s => {
    q.poster = +s.value;
    q.offset = 0;
    c.reload();
  };
  c.actions.annPage = b => {
    q.offset = Math.max(0, q.offset + +b.dataset.v * PAGE);
    c.reload();
  };

  // ---------- 狀態、置頂、刪除 ----------

  c.actions.annMove = async b => {
    const a = find(b.dataset.id);
    if (!a) return;
    const to = b.dataset.v;
    const input = { id: a.id, rev: a.rev, status: to };
    if (to === 'hidden') {
      const d = c.dialog({
        title: '下架公告',
        sub: a.title,
        body: `<form class="cf" data-form="annHide"><p class="s13">下架後學生看不到，發布單位會看到原因，也不能自己重新上架。</p>
<label class="field"><span class="s13 nw">原因</span><textarea name="reason" maxlength="200" required autofocus placeholder="例如 內容有誤，請修正後通知管理者"></textarea></label>
<p class="s13 bad msg" role="alert"></p><div class="acts"><button type="submit" class="btn danger">下架</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
      });
      c.forms.annHide = async (fd, form) => {
        try {
          await c.call('setAnnouncementStatus', { ...input, reason: String(fd.get('reason')).trim() });
          d.close(true);
          done('已下架');
        } catch (e) {
          c.showError(form, e);
        }
      };
      return;
    }
    if (to === 'published' && a.status === 'draft' && !(await c.confirm({ title: '發布公告', text: `發布「${a.title}」？到了發布時間就會出現在符合對象的公告河道。`, ok: '發布' }))) return;
    if (await c.run('setAnnouncementStatus', input)) done(to === 'published' ? '已發布' : to === 'archived' ? '已收回' : '已改回草稿');
  };

  c.actions.annPin = async b => {
    const a = find(b.dataset.id);
    if (!a) return;
    if (a.pinnedUntil) {
      if (await c.run('setAnnouncementStatus', { id: a.id, rev: a.rev, pin: true, pinnedUntil: null })) done('已取消置頂');
      return;
    }
    const week = new Date(Date.now() + 7 * 86400000);
    const d = c.dialog({
      title: '置頂公告',
      sub: a.title,
      body: `<form class="cf" data-form="annPin"><p class="s13">置頂的公告會排在每個符合對象的學生河道最前面，最長 31 天。</p>
<label class="field"><span class="s13 nw">置頂到</span><input name="until" type="datetime-local" value="${localInput(week.toISOString())}" required autofocus></label>
<p class="s13 bad msg" role="alert"></p><div class="acts"><button type="submit" class="btn acc">置頂</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });
    c.forms.annPin = async (fd, form) => {
      try {
        await c.call('setAnnouncementStatus', { id: a.id, rev: a.rev, pin: true, pinnedUntil: fromLocalInput(String(fd.get('until'))) });
        d.close(true);
        done('已置頂');
      } catch (e) {
        c.showError(form, e);
      }
    };
  };

  c.actions.annDelete = async b => {
    const a = find(b.dataset.id);
    if (!a || !(await c.confirm({ title: '刪除草稿', text: `刪除「${a.title}」？刪除後不能復原。`, ok: '刪除', danger: true }))) return;
    if ((await c.run('deleteAnnouncement', { id: a.id, rev: a.rev })) !== undefined) done('已刪除草稿');
  };

  // ---------- 新增與修改 ----------

  c.actions.annNew = () => editor(null);
  c.actions.annEdit = b => {
    const a = find(b.dataset.id);
    if (a) editor(a);
  };

  function editor(a) {
    const cats = c.meta?.categories || [];
    const systems = c.meta?.systems || [];
    const units = c.data?.units || [];
    const au = a?.audience || {};
    const has = (list, v) => (list || []).includes(v);
    const chips = (name, options, selected) => options.map(([v, t]) => `<label class="chip"><input type="checkbox" name="${name}" value="${esc(v)}"${has(selected, v) ? ' checked' : ''}>${esc(t)}</label>`).join('');
    const deptChip = code => `<label class="chip"><input type="checkbox" name="depts" value="${esc(code)}" checked>${esc(units.find(u => u.code === code)?.name || code)}</label>`;
    const d = c.dialog({
      title: a ? '修改公告' : '新增公告',
      sub: a ? `${STATUS_NAME[a.status]}　第 ${a.rev} 版` : c.me.displayName,
      icon: 'edit',
      wide: true,
      body: `<form class="ed" data-form="annSave">
<label class="field"><span class="s13 nw">標題</span><input name="title" maxlength="80" required value="${esc(a?.title)}" autofocus></label><p class="s12 bad" data-err="title"></p>
<label class="field top"><span class="s13 nw">內容</span><textarea name="body" maxlength="4000" required rows="8">${esc(a?.body)}</textarea></label><p class="s12 bad" data-err="body"></p>
<label class="field"><span class="s13 nw">相關連結</span><input name="link" type="url" inputmode="url" placeholder="https://（可以空白）" value="${esc(a?.link)}"></label><p class="s12 bad" data-err="link"></p>
<div class="row2"><label class="field"><span class="s13 nw">分類</span><select name="category" required>${cats.map(k => `<option${k === a?.category ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>
<div class="seg" role="radiogroup" aria-label="緊急程度">${['一般', '重要', '緊急'].map((t, i) => `<label><input type="radio" name="priority" value="${i}"${(a?.priority || 0) === i ? ' checked' : ''}>${t}</label>`).join('')}</div></div><p class="s12 bad" data-err="category"></p>
<h3>對象</h3><p class="s12">都不選就是所有人。同一類選多個是「其中之一」，不同類之間要同時符合。</p>
<div class="chips" role="group" aria-label="身分">${chips('roles', [['student', '學生'], ['staff', '教職員']], au.roles)}</div>
<div class="chips" role="group" aria-label="年級">${chips('grades', [1, 2, 3, 4, 5, 6, 7].map(g => [String(g), `${g} 年級`]), (au.grades || []).map(String))}</div>
${systems.length ? `<div class="chips" role="group" aria-label="學制">${chips('systems', systems.map(s => [s, s]), au.systems)}</div>` : ''}
<div class="chips" id="annDepts" role="group" aria-label="系所">${(au.depts || []).map(deptChip).join('')}</div>
<div class="row2"><label class="field"><span class="s13 nw">加入系所</span><select id="annDeptPick"><option value="">選擇系所與學制</option>${units.map(u => `<option value="${esc(u.code)}">${esc(u.name)}</option>`).join('')}</select></label><button type="button" class="btn" data-act="annAddDept">${ic('plus', 16)}加入</button></div>
<p class="s12 bad" data-err="audience"></p>
<h3>時間</h3>
<div class="row3"><label class="field"><span class="s13 nw">發布</span><input name="publishAt" type="datetime-local" value="${localInput(a?.publishAt)}"></label>
<label class="field"><span class="s13 nw">截止</span><input name="deadlineAt" type="datetime-local" value="${localInput(a?.deadlineAt)}"></label>
<label class="field"><span class="s13 nw">下架</span><input name="expiresAt" type="datetime-local" value="${localInput(a?.expiresAt)}"></label></div>
<p class="s12">發布時間空白就是現在。截止是報名、繳交等期限，越接近排越前面；下架時間到了就不再出現。</p><p class="s12 bad" data-err="expiresAt"></p>
<p class="s13 bad msg" role="alert"></p>
<div class="acts">${a ? '<button type="submit" class="btn acc">儲存</button>' : '<button type="submit" class="btn acc" name="publish" value="1">發布</button><button type="submit" class="btn">存成草稿</button>'}<button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });

    c.forms.annSave = async (fd, form, submitter) => {
      const list = k => fd.getAll(k).map(String);
      const input = {
        title: String(fd.get('title')).trim(),
        body: String(fd.get('body')).trim(),
        link: String(fd.get('link') || '').trim(),
        category: String(fd.get('category')),
        priority: +fd.get('priority') || 0,
        audience: { roles: list('roles'), grades: list('grades').map(Number), systems: list('systems'), depts: [...new Set(list('depts'))] },
        publishAt: fromLocalInput(String(fd.get('publishAt') || '')),
        deadlineAt: fromLocalInput(String(fd.get('deadlineAt') || '')),
        expiresAt: fromLocalInput(String(fd.get('expiresAt') || '')),
      };
      try {
        if (a) await c.call('updateAnnouncement', { ...input, id: a.id, rev: a.rev });
        else await c.call('createAnnouncement', { ...input, publish: submitter?.name === 'publish' });
        d.close(true);
        done(a ? '已儲存' : submitter?.name === 'publish' ? '已發布' : '已存成草稿');
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
    c.actions.annAddDept = () => {
      const pick = document.getElementById('annDeptPick');
      const box = document.getElementById('annDepts');
      const code = pick?.value;
      if (!code || !box) return;
      const old = box.querySelector(`input[value="${CSS.escape(code)}"]`);
      if (old) old.checked = true;
      else box.insertAdjacentHTML('beforeend', deptChip(code));
      pick.value = '';
    };
  }
}
