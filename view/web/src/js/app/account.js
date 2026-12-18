import { esc } from '../ui/dom.js';
import { mdhm } from '../ui/format.js';
import { ic } from '../ui/icons.js';

const ROLES = [['student', '學生'], ['staff', '教職員'], ['', '不指定']];
const THEMES = [['system', '跟著系統'], ['light', '淺色'], ['dark', '深色']];

/**
 * 帳號頁：身分與系級、外觀、學校單一簽入帳號、公告的追蹤與靜音、還原示範資料。
 * 學生與教職員在伺服器上沒有帳號，這裡的東西都只存在這台裝置。
 * @param {any} app
 */
export function installAccount(app) {
  let form = null; // 編輯中的身分（還沒儲存）

  const def = {
    tone: 'var(--b2)',
    cols: true,
    title: '帳號',
    sub: d => (d ? [d.profile.name, d.profile.className].filter(Boolean).join('　') : ''),
    async load() {
      const [profile, settings, school, prefs, units] = await Promise.all([
        app.call('getProfile'),
        app.call('getSettings'),
        app.call('getSchoolAccount'),
        app.call('getFeedPreferences'),
        app.call('listUnits', { term: 'current' }).catch(() => ({ items: [] })),
      ]);
      return { profile, settings, school, prefs, units: units.items || [] };
    },
    build: d => ({ body: body(d) }),
  };

  function body(d) {
    const p = d.profile;
    const f = form || { role: p.role, dept: p.dept, grade: p.grade, name: p.name, className: p.className };
    const units = d.units.some(u => u.code === f.dept) || !f.dept ? d.units : [{ code: f.dept, name: `${p.deptName || '系所'}（${f.dept}）` }, ...d.units];
    const who = [p.deptName, p.className, p.studentId ? `學號 ${p.studentId}` : ''].filter(Boolean).join('　');
    return `<section class="blk"><div class="me2"><i>${ic('user', 28)}</i><div><b>${esc(p.name || '還沒設定名字')}</b><p class="s13">${esc(who || ROLES.find(r => r[0] === p.role)?.[1] || '')}</p></div></div>${p.demo ? '<p class="s12">這是示範身分。改成自己的系級後，修課紀錄要等學校系統串接才會有。</p>' : ''}</section>
<section class="blk"><h2>身分與系級</h2><p class="s13">只用來排公告、找適合你的課，存在這台裝置。</p>
<div class="seg" role="group" aria-label="身分">${ROLES.map(([k, t]) => `<button data-act="prole" data-v="${k}" aria-pressed="${f.role === k}">${t}</button>`).join('')}</div>
<label class="field"><span class="s13 nw">名字</span><input id="pname" value="${esc(f.name)}" maxlength="40" autocomplete="name"></label>
${f.role === 'student' ? `<label class="field"><span class="s13 nw">系所</span><select id="pdept"><option value="">選擇系所與學制</option>${units.map(u => `<option value="${esc(u.code)}"${u.code === f.dept ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
<label class="field"><span class="s13 nw">年級</span><select id="pgrade">${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}"${n === f.grade ? ' selected' : ''}>${n} 年級</option>`).join('')}</select></label>
<label class="field"><span class="s13 nw">班級</span><input id="pclass" value="${esc(f.className)}" maxlength="20" placeholder="例如 護四二Ａ"></label>` : ''}
<div class="acts"><button class="btn acc" data-act="psave">儲存</button></div></section>
<section class="blk"><h2>外觀</h2><div class="seg" role="group" aria-label="外觀">${THEMES.map(([k, t]) => `<button data-act="theme" data-v="${k}" aria-pressed="${d.settings.theme === k}">${t}</button>`).join('')}</div></section>
${schoolBlock(d.school)}
${prefsBlock(d.prefs)}
<section class="blk"><h2>示範資料</h2><p class="s13">預選課表、收藏、已讀和待辦打勾都存在這台裝置。想重新試一次可以還原（不會刪掉學校帳號）。</p><div class="acts"><button class="btn" data-act="reset">還原示範資料</button></div></section>
<section class="blk"><h2>校方帳號</h2><p class="s13">各處室發公告、系統管理者維護課程資料，請到管理頁登入。</p><div class="acts"><a class="btn" href="console.html">${ic('login', 18)}打開管理頁</a></div></section>`;
  }

  function schoolBlock(s) {
    const how = s.protection === 'passkey' ? '用通行金鑰保護：每次使用前要通過生物辨識或裝置密碼。' : '用這台裝置綁定、無法匯出的金鑰加密。這個瀏覽器不支援用生物辨識加密。';
    if (s.saved) {
      return `<section class="blk"><h2>學校帳號</h2><div class="r2 it"><div class="grow"><b>${esc(s.username)}</b><span class="s12">${esc(how)}</span><span class="s12 num">${esc(mdhm(s.savedAt))} 存的</span></div></div>
<div class="acts"><button class="btn" data-act="sverify">${ic('key', 16)}驗證一次</button><button class="btn" data-act="sremove">${ic('trash', 16)}從這台裝置刪除</button></div></section>`;
    }
    return `<section class="blk"><h2>學校帳號</h2><p class="s13">學校單一簽入的帳號密碼只會加密存在這台裝置，不會送到大表哥的伺服器。${s.passkeySupported ? '儲存時會請你用生物辨識或裝置密碼建立通行金鑰。' : '這個瀏覽器不支援用生物辨識加密，會改用這台裝置綁定的金鑰。'}</p>
<label class="field"><span class="s13 nw">帳號</span><input id="suser" autocomplete="username" maxlength="64" placeholder="學號或教職員編號"></label>
<label class="field"><span class="s13 nw">密碼</span><input id="spass" type="password" autocomplete="current-password" maxlength="128"></label>
<div class="acts"><button class="btn acc" data-act="ssave">${ic('key', 16)}加密存在這台裝置</button></div></section>`;
  }

  function prefsBlock(p) {
    const name = id => p.posters.find(x => x.id === id)?.name || `單位 ${id}`;
    const list = (ids, act, label) => ids.map(id => `<div class="r2 it"><div class="grow"><b>${esc(name(id))}</b></div><button class="btn sm" data-act="${act}" data-id="${id}" data-on="true">${label}</button></div>`).join('');
    if (!p.followed.length && !p.muted.length) return `<section class="blk"><h2>公告</h2><p class="s13">在公告裡可以追蹤或靜音發布單位，會列在這裡。</p></section>`;
    return `<section class="blk"><h2>公告</h2>${p.followed.length ? `<h3>追蹤的單位</h3>${list(p.followed, 'follow', '取消追蹤')}` : ''}${p.muted.length ? `<h3>靜音的單位</h3>${list(p.muted, 'mute', '取消靜音')}` : ''}</section>`;
  }

  const top = () => {
    const l = app.sheets.top();
    return l?.def === def ? l : null;
  };
  const readForm = () => {
    const l = top();
    const p = l?.data?.profile || {};
    const f = form || { role: p.role, dept: p.dept, grade: p.grade, name: p.name, className: p.className };
    const v = id => document.getElementById(id)?.value;
    return {
      ...f,
      name: v('pname') ?? f.name,
      dept: v('pdept') ?? f.dept,
      grade: v('pgrade') ? +v('pgrade') : f.grade,
      className: v('pclass') ?? f.className,
    };
  };

  app.pages.account = () => {
    form = null;
    app.open(def);
  };
  app.actions.prole = b => {
    form = { ...readForm(), role: b.dataset.v };
    if (form.role === 'student' && !form.grade) form.grade = 1;
    app.sheets.redraw();
  };
  app.actions.psave = async () => {
    const f = readForm();
    const input = { role: f.role, name: f.name, dept: f.role === 'student' ? f.dept : '', grade: f.role === 'student' ? f.grade : 0, className: f.role === 'student' ? f.className : '' };
    if (f.role === 'student' && !input.dept) return app.toast('請選擇系所與學制');
    if (!(await app.run('updateProfile', input))) return;
    form = null;
    app.changed();
    app.toast('已儲存');
  };
  app.actions.theme = async b => {
    const s = await app.run('updateSettings', { theme: b.dataset.v });
    if (!s) return;
    app.theme.set(s.theme);
    const l = top();
    if (l) app.load(l);
  };
  app.actions.reset = async () => {
    if (!(await app.run('resetLocalData'))) return;
    form = null;
    await app.loadFavs();
    app.changed();
    app.toast('已還原示範資料');
  };
  app.actions.ssave = async () => {
    const username = document.getElementById('suser')?.value || '';
    const password = document.getElementById('spass')?.value || '';
    const r = await app.run('saveSchoolAccount', { username, password });
    if (!r) return;
    app.changed();
    app.toast(r.protection === 'passkey' ? '已用通行金鑰加密保存' : '已加密保存在這台裝置');
  };
  app.actions.sverify = async () => {
    if (await app.run('verifySchoolAccount')) app.toast('驗證成功，存的帳號可以正常解開');
  };
  app.actions.sremove = async () => {
    if (!(await app.run('removeSchoolAccount'))) return;
    app.changed();
    app.toast('已從這台裝置刪除學校帳號');
  };
}
