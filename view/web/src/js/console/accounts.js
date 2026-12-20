import { esc } from '../ui/dom.js';
import { mdhm } from '../ui/format.js';
import { ic } from '../ui/icons.js';
import { ROLE_NAME } from './labels.js';

/**
 * 帳號（yggdrasil）：新增 poster 與 yggdrasil、修改名稱與單位、停用、重設密碼。
 * 學生和教職員沒有伺服器帳號，不會出現在這裡。
 * @param {any} c
 */
export function installAccounts(c) {
  c.sections.push({
    id: 'acc',
    title: '帳號',
    roles: ['yggdrasil'],
    async load(prev) {
      const [list, units] = await Promise.all([
        c.call('listAccounts'),
        prev?.units ? prev.units : c.call('listUnits', { term: 'current' }).then(r => r.items || []).catch(() => []),
      ]);
      return { items: list.items || [], units };
    },
    render: d => {
      const now = Date.now();
      const rows = d.items.map(a => {
        const locked = a.lockedUntil && new Date(a.lockedUntil).getTime() > now;
        const state = [a.status === 'disabled' ? `<span class="bad b">已停用</span>${a.statusReason ? `：${esc(a.statusReason)}` : ''}` : '使用中', locked ? `<span class="bad">登入失敗太多次，鎖定到 ${esc(mdhm(a.lockedUntil))}</span>` : '', a.mustChangePassword ? '還沒改掉臨時密碼' : ''].filter(Boolean).join('　');
        const self = a.id === c.me.id;
        return `<div class="r2 crow"><div class="grow"><b>${esc(a.displayName)}${self ? '（你）' : ''}</b><span class="s12">${esc(a.username)}　${esc(ROLE_NAME[a.role] || a.role)}${a.dept ? `　單位代碼 ${esc(a.dept)}` : ''}</span>
<span class="s12">${state}</span><span class="s12 num">${a.lastLoginAt ? `${esc(mdhm(a.lastLoginAt))} 最後登入` : '還沒登入過'}</span></div>
<div class="acts"><button class="btn sm" data-act="accEdit" data-id="${a.id}">${ic('edit', 16)}修改</button>${self ? '' : `${a.status === 'disabled' ? `<button class="btn sm" data-act="accEnable" data-id="${a.id}">啟用</button>` : `<button class="btn sm danger" data-act="accDisable" data-id="${a.id}">停用</button>`}<button class="btn sm" data-act="accReset" data-id="${a.id}">${ic('key', 16)}重設密碼</button>`}</div></div>`;
      }).join('');
      return `<section class="blk"><div class="bh"><h2>帳號</h2><button class="btn acc" data-act="accNew">${ic('plus', 16)}新增帳號</button></div>
<p class="s13">poster 是各處室、系所發公告用的帳號；yggdrasil 是系統管理者。新帳號會拿到一組臨時密碼，第一次登入要自己改掉。</p>
${rows || '<p class="s13 pad">還沒有帳號。</p>'}</section>
<datalist id="unitCodes">${d.units.map(u => `<option value="${esc(u.code)}">${esc(u.name)}</option>`).join('')}</datalist>`;
    },
  });

  const find = id => (c.data?.items || []).find(a => a.id === +id);

  /** 臨時密碼只顯示這一次 */
  function showTemp(title, r) {
    const d = c.dialog({
      title,
      sub: `${r.account.displayName}（${r.account.username}）`,
      icon: 'key',
      body: `<div class="cf"><p class="s13">臨時密碼只會顯示這一次，關掉後就看不到了。請當面或用安全的方式交給對方；對方第一次登入時要改成自己的密碼。</p>
<div class="r2 tmp"><code class="num" id="tempPw">${esc(r.tempPassword)}</code><button class="btn sm" data-act="accCopy">複製</button></div>
<div class="acts"><button class="btn acc" data-sheet="close">已經交給對方</button></div></div>`,
    });
    c.actions.accCopy = async () => {
      try {
        await navigator.clipboard.writeText(r.tempPassword);
        c.toast('已複製');
      } catch {
        c.toast('沒辦法複製，請手動選取');
      }
    };
    return d.result;
  }

  c.actions.accNew = () => {
    const d = c.dialog({
      title: '新增帳號',
      icon: 'user',
      body: `<form class="cf" data-form="accCreate">
<label class="field"><span class="s13 nw">帳號</span><input name="username" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="32" required autofocus placeholder="例如 registrar"></label>
<p class="s12" data-err="username">3–32 個字元：英文小寫、數字、點、底線或連字號。</p>
<label class="field"><span class="s13 nw">名稱</span><input name="displayName" maxlength="40" required placeholder="例如 教務處"></label><p class="s12 bad" data-err="displayName"></p>
<div class="seg" role="radiogroup" aria-label="帳號種類"><label><input type="radio" name="role" value="poster" checked>公告帳號（poster）</label><label><input type="radio" name="role" value="yggdrasil">系統管理者（yggdrasil）</label></div>
<label class="field"><span class="s13 nw">單位代碼</span><input name="dept" list="unitCodes" maxlength="5" autocapitalize="characters" placeholder="可以空白，2 碼或 5 碼"></label>
<p class="s12" data-err="dept">系所的公告帳號填系所代碼，方便之後依單位整理。</p>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">新增</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });
    c.forms.accCreate = async (fd, form) => {
      try {
        const r = await c.call('createAccount', { username: String(fd.get('username')).trim(), displayName: String(fd.get('displayName')).trim(), role: String(fd.get('role')), dept: String(fd.get('dept') || '').trim() });
        d.close(true);
        await d.result;
        c.reload();
        showTemp('帳號已建立', r);
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
  };

  c.actions.accEdit = b => {
    const a = find(b.dataset.id);
    if (!a) return;
    const d = c.dialog({
      title: '修改帳號',
      sub: a.username,
      icon: 'user',
      body: `<form class="cf" data-form="accSave">
<label class="field"><span class="s13 nw">名稱</span><input name="displayName" maxlength="40" required value="${esc(a.displayName)}" autofocus></label><p class="s12 bad" data-err="displayName"></p>
<label class="field"><span class="s13 nw">單位代碼</span><input name="dept" list="unitCodes" maxlength="5" autocapitalize="characters" value="${esc(a.dept)}" placeholder="可以空白，2 碼或 5 碼"></label><p class="s12 bad" data-err="dept"></p>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">儲存</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });
    c.forms.accSave = async (fd, form) => {
      try {
        await c.call('updateAccount', { id: a.id, displayName: String(fd.get('displayName')).trim(), dept: String(fd.get('dept') || '').trim() });
        d.close(true);
        c.toast('已儲存');
        c.reload();
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
  };

  c.actions.accDisable = b => {
    const a = find(b.dataset.id);
    if (!a) return;
    const d = c.dialog({
      title: '停用帳號',
      sub: `${a.displayName}（${a.username}）`,
      icon: 'user',
      body: `<form class="cf" data-form="accOff"><p class="s13">停用後這個帳號在所有裝置上都會被登出，也不能再登入；已發布的公告不受影響。</p>
<label class="field"><span class="s13 nw">原因</span><textarea name="reason" maxlength="200" required autofocus placeholder="例如 承辦人離職"></textarea></label>
<p class="s13 bad msg" role="alert"></p><div class="acts"><button type="submit" class="btn danger">停用</button><button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });
    c.forms.accOff = async (fd, form) => {
      try {
        // 單位代碼要一起帶：修改帳號會用送來的單位代碼覆蓋
        await c.call('updateAccount', { id: a.id, dept: a.dept || '', status: 'disabled', reason: String(fd.get('reason')).trim() });
        d.close(true);
        c.toast('已停用');
        c.reload();
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
  };

  c.actions.accEnable = async b => {
    const a = find(b.dataset.id);
    if (!a || !(await c.confirm({ title: '啟用帳號', text: `讓 ${a.displayName}（${a.username}）可以再登入？`, ok: '啟用' }))) return;
    if (await c.run('updateAccount', { id: a.id, dept: a.dept || '', status: 'active' })) {
      c.toast('已啟用');
      c.reload();
    }
  };

  c.actions.accReset = async b => {
    const a = find(b.dataset.id);
    if (!a || !(await c.confirm({ title: '重設密碼', text: `幫 ${a.displayName}（${a.username}）產生新的臨時密碼？舊密碼會失效，所有裝置都會被登出，也會解除登入鎖定。`, ok: '重設' }))) return;
    const r = await c.run('resetPassword', { id: a.id });
    if (!r) return;
    c.reload();
    showTemp('已重設密碼', r);
  };
}
