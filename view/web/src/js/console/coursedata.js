import { esc } from '../ui/dom.js';
import { DAYN, mdhm, runs } from '../ui/format.js';
import { ic } from '../ui/icons.js';

const MAX_FILE = 16 * 1024 * 1024;
const VERSION_STATUS = { staged: '暫存中，還沒確認', committed: '已匯入', discarded: '已放棄' };
const FIELD_NAME = {
  name: '課名', englishName: '英文課名', className: '班級', group: '組別', deptCode: '開課單位', grade: '年級', type: '類別', credits: '學分',
  enrolled: '修課人數', weeks: '週次', weeklyHours: '每週時數', teacher: '教師', meetings: '上課時間', note: '備註', abstract: '摘要', withdrawn: '下架',
};

/** 差異預覽裡的值 */
function show(v) {
  if (v == null || v === '') return '（空白）';
  if (Array.isArray(v) || typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/**
 * 課程資料（yggdrasil）：匯入原系統的修課資料表（先看差異再確認）、回復上一版、設定預設學期、逐筆修改與下架。
 * 學生查到的課都來自這裡，不再向學校伺服器要資料。
 * @param {any} c
 */
export function installCourseData(c) {
  let term = '';

  c.sections.push({
    id: 'course',
    title: '課程資料',
    roles: ['yggdrasil'],
    async load() {
      c.meta = await c.call('getMeta');
      if (!term || !c.meta.terms.some(t => t.term === term)) term = c.meta.defaultTerm;
      const v = await c.call('listVersions', { term });
      return { versions: v.versions || [], info: v.term };
    },
    render: d => {
      const t = d.info;
      const terms = c.meta.terms || [];
      const current = d.versions.find(v => v.id === t.currentVersion);
      const staged = d.versions.filter(v => v.status === 'staged');
      return `<section class="blk"><div class="bh"><h2>${esc(t.name)}</h2>${t.isDefault ? '<span class="s13">學生打開大表哥時看到這個學期</span>' : `<button class="btn" data-act="cdDefault">設為預設學期</button>`}</div>
${terms.length > 1 ? `<div class="seg" role="group" aria-label="學期">${terms.map(x => `<button data-act="cdTerm" data-v="${esc(x.term)}" aria-pressed="${x.term === term}">${esc(x.name)}</button>`).join('')}</div>` : ''}
<p class="s13">${current ? `目前是第 ${current.id} 版，${current.rowCount} 門課，${esc(mdhm(current.committedAt || current.createdAt))} 匯入。` : '還沒有匯入任何版本。'}資料最後更新 ${esc(mdhm(t.updatedAt))}。</p>
${t.previousVersion ? `<div class="acts"><button class="btn" data-act="cdRollback">${ic('undo', 16)}回復到上一版（第 ${t.previousVersion} 版）</button></div>` : ''}</section>

<section class="blk"><h2>匯入新版本</h2><p class="s13">上傳原系統輸出的修課資料表（JSON 或 CSV，最大 16 MB）。會先列出新增、修改、下架和有問題的列，確認後學生才會看到新資料；檔案裡沒有的課會標成已下架，不會從學生的課表消失。</p>
<label class="field"><span class="s13 nw">${ic('upload', 16)}選擇檔案</span><input type="file" accept=".json,.csv,application/json,text/csv" data-change="cdFile"></label>
${staged.map(v => `<div class="r2 crow"><div class="grow"><b>第 ${v.id} 版暫存中</b><span class="s12">${esc(v.source || '')}　${v.rowCount} 門課　${esc(mdhm(v.createdAt))} 上傳；沒確認的匯入一天後會自動放棄</span></div><div class="acts"><button class="btn sm" data-act="cdDiscard" data-id="${v.id}">放棄</button></div></div>`).join('')}</section>

<section class="blk"><h2>逐筆修改</h2><p class="s13">臨時改教室、改時間、停開或加開一門課。改完立刻生效，下次匯入時會被檔案的內容蓋過。</p>
<form class="row2" data-form="cdFind"><label class="field"><span class="s13 nw">開課代碼</span><input name="id" required autocomplete="off" spellcheck="false" placeholder="例如 111400049012A0"></label><button type="submit" class="btn">${ic('search', 16)}找課</button></form>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button class="btn" data-act="cdNew">${ic('plus', 16)}加開一門課</button></div></section>

<section class="blk"><h2>匯入紀錄</h2>${d.versions.map(v => `<div class="r2 crow"><div class="grow"><b>第 ${v.id} 版${v.id === t.currentVersion ? '（目前）' : v.id === t.previousVersion ? '（上一版）' : ''}</b><span class="s12">${esc(VERSION_STATUS[v.status] || v.status)}　${v.rowCount} 門課　${esc(v.source || '')}</span><span class="s12 num">${esc(mdhm(v.createdAt))} 上傳${v.committedAt ? `　${esc(mdhm(v.committedAt))} 確認` : ''}</span></div></div>`).join('') || '<p class="s13 pad">還沒有紀錄。</p>'}</section>`;
    },
  });

  const info = () => c.data?.info;
  const done = msg => {
    c.toast(msg);
    c.reload();
  };

  c.actions.cdTerm = b => {
    term = b.dataset.v;
    c.data = null;
    c.render();
    c.reload();
  };

  c.actions.cdDefault = async () => {
    const t = info();
    if (!t || !(await c.confirm({ title: '設為預設學期', text: `學生打開大表哥時改看「${t.name}」？已經存在裝置上的課表不受影響。`, ok: '設為預設' }))) return;
    if (await c.run('setDefaultTerm', { term: t.term })) done('已設為預設學期');
  };

  c.actions.cdRollback = async () => {
    const t = info();
    if (!t || !(await c.confirm({ title: '回復到上一版', text: `「${t.name}」改回第 ${t.previousVersion} 版的課程資料？這次匯入之後的逐筆修改也會一起回復，而且只能回復一次。`, ok: '回復', danger: true }))) return;
    if (await c.run('rollbackTerm', { term: t.term })) done('已回復到上一版');
  };

  c.actions.cdDiscard = async b => {
    if (!(await c.confirm({ title: '放棄這次匯入', text: `放棄第 ${b.dataset.id} 版的暫存？學生看到的資料不會變。`, ok: '放棄' }))) return;
    if ((await c.run('discardImport', { id: +b.dataset.id })) !== undefined) done('已放棄這次匯入');
  };

  // ---------- 匯入 ----------

  c.changes.cdFile = async input => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_FILE) return c.toast('檔案超過 16 MB');
    const t = info();
    const lower = file.name.toLowerCase();
    const format = lower.endsWith('.csv') ? 'csv' : lower.endsWith('.json') ? 'json' : '';
    c.toast('上傳中，正在比對差異…');
    const preview = await c.run('stageImport', { term: t.term, filename: file.name, format, body: await file.text() });
    if (!preview) return;
    c.reload();
    showPreview(preview, file.name);
  };

  function showPreview(p, filename) {
    const n = p.counts;
    const list = (title, rows, extra = () => '') => (rows?.length ? `<h3>${title}</h3>${rows.map(r => `<div class="r2"><b>${esc(r.name)}</b><span class="s12">${esc(r.id)}　${esc(r.className)}</span>${extra(r)}</div>`).join('')}` : '');
    const changes = r => `<span class="s12">${Object.entries(r.fields || {}).map(([k, [a, b]]) => `${esc(FIELD_NAME[k] || k)}：${esc(show(a))} → ${esc(show(b))}`).join('<br>')}</span>`;
    const more = (shown, total) => (total > (shown?.length || 0) ? `<p class="s12 pad">只列出前 ${shown.length} 筆，共 ${total} 筆。</p>` : '');
    const d = c.dialog({
      title: '確認匯入',
      sub: `${filename}　第 ${p.versionId} 版`,
      icon: 'upload',
      wide: true,
      body: `<form class="cf" data-form="cdCommit"><div class="kv nums"><span><span>新增</span><b class="num">${n.added}</b></span><span><span>修改</span><b class="num">${n.changed}</b></span><span><span>不變</span><b class="num">${n.unchanged}</b></span><span><span>將下架</span><b class="num">${n.removed}</b></span><span><span>有問題的列</span><b class="num${n.errors ? ' bad' : ''}">${n.errors}</b></span></div>
<p class="s13">確認後這個學期會有 ${p.total} 門課（含標成已下架的）。學生下次打開大表哥就會看到新資料；有需要可以回復到目前的版本。</p>
${p.errors?.length ? `<h3 class="bad">有問題的列</h3>${p.errors.map(e => `<div class="r2"><span class="s13">第 ${e.line} 列${e.id ? `（${esc(e.id)}）` : ''}：${esc(e.message)}</span></div>`).join('')}${more(p.errors, n.errors)}
<label class="chip"><input type="checkbox" name="skipErrors" value="1">略過這 ${n.errors} 列，其他照樣匯入</label>` : ''}
${list('新增', p.added)}${more(p.added, n.added)}
${list('修改', p.changed, changes)}${more(p.changed, n.changed)}
${list('將下架', p.removed)}${more(p.removed, n.removed)}
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">確認匯入</button><button type="button" class="btn" data-act="cdDrop">放棄這次匯入</button><button type="button" class="btn" data-sheet="close">先不要</button></div></form>`,
    });
    c.forms.cdCommit = async (fd, form) => {
      if (n.errors && !fd.get('skipErrors')) return c.showError(form, { message: `還有 ${n.errors} 列有問題：修正檔案後重新上傳，或勾選略過這些列` });
      try {
        await c.call('commitImport', { id: p.versionId, skipErrors: !!fd.get('skipErrors') });
        d.close(true);
        done('已匯入新版本');
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
    c.actions.cdDrop = async () => {
      if ((await c.run('discardImport', { id: p.versionId })) === undefined) return;
      d.close(false);
      done('已放棄這次匯入');
    };
  }

  // ---------- 逐筆修改 ----------

  c.forms.cdFind = async (fd, form) => {
    const id = String(fd.get('id')).trim();
    try {
      const r = await c.call('getAdminCourse', { term: info().term, id });
      editor(r.course);
    } catch (e) {
      if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
      c.showError(form.parentElement, e);
    }
  };
  c.actions.cdNew = () => editor(null);

  function meetingRow(m, periods) {
    const pOpt = sel => periods.map(p => `<option value="${p.n}"${p.n === sel ? ' selected' : ''}>${p.n}（${esc(p.start)}）</option>`).join('');
    return `<div class="mrow"><select name="mDay" aria-label="星期">${[1, 2, 3, 4, 5, 6, 7].map(d => `<option value="${d}"${d === m.day ? ' selected' : ''}>週${DAYN[d]}</option>`).join('')}</select>
<span class="s13">第</span><select name="mFrom" aria-label="從第幾節">${pOpt(m.from)}</select><span class="s13">到</span><select name="mTo" aria-label="到第幾節">${pOpt(m.to)}</select><span class="s13">節</span>
<input name="mRoom" value="${esc(m.room)}" maxlength="40" placeholder="教室" aria-label="教室"><button type="button" class="ib sm" data-act="cdRmMeet" aria-label="刪除這個時段">${ic('x', 18)}</button></div>`;
  }

  function editor(course) {
    const t = info();
    const periods = c.meta?.periods?.length ? c.meta.periods : Array.from({ length: 14 }, (_, i) => ({ n: i + 1, start: '' }));
    const types = c.meta?.types || [];
    const r = course || { id: '', name: '', englishName: '', className: '', group: '', deptCode: '', grade: 0, type: types[0] || '', credits: 0, enrolled: 0, weeks: '', weeklyHours: '', teacher: '', meetings: [], note: '', abstract: '' };
    const rows = (r.meetings || []).flatMap(m => runs(m.periods || []).map(([from, to]) => ({ day: m.day, from, to, room: m.room })));
    const text = (name, label, attrs = '') => `<label class="field"><span class="s13 nw">${label}</span><input name="${name}" value="${esc(r[name])}" ${attrs}></label>`;
    const d = c.dialog({
      title: course ? '修改課程' : '加開一門課',
      sub: course ? `${t.name}　${course.id}${course.withdrawn ? '　已下架' : ''}　第 ${course.rev} 版` : t.name,
      icon: 'edit',
      wide: true,
      body: `<form class="ed" data-form="cdSave">
${course ? '' : `${text('id', '開課代碼', 'required maxlength="20" autocomplete="off" spellcheck="false" autofocus')}<p class="s12 bad" data-err="id"></p>`}
${text('name', '課名', `required maxlength="80"${course ? ' autofocus' : ''}`)}<p class="s12 bad" data-err="name"></p>
${text('englishName', '英文課名', 'maxlength="160"')}
<div class="row3">${text('className', '班級', 'maxlength="20"')}${text('group', '組別', 'maxlength="10"')}${text('deptCode', '開課單位', 'required maxlength="5" autocapitalize="characters"')}</div><p class="s12 bad" data-err="deptCode"></p>
<div class="row3"><label class="field"><span class="s13 nw">類別</span><select name="type">${[...new Set([...types, r.type].filter(Boolean))].map(x => `<option${x === r.type ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
${text('grade', '年級', 'type="number" min="0" max="7"')}${text('credits', '學分', 'type="number" min="0" max="20"')}</div><p class="s12 bad" data-err="type"></p>
<div class="row3">${text('teacher', '教師', 'maxlength="120" placeholder="多位用頓號分開"')}${text('weeks', '週次', 'maxlength="20" placeholder="例如 全18週"')}${text('enrolled', '修課人數', 'type="number" min="0"')}</div>
<h3>上課時間</h3><div id="cdMeets">${rows.map(m => meetingRow(m, periods)).join('')}</div>
<div class="acts"><button type="button" class="btn sm" data-act="cdAddMeet">${ic('plus', 16)}加一個時段</button></div><p class="s12 bad" data-err="meetings"></p>
<label class="field top"><span class="s13 nw">修課限制</span><textarea name="note" maxlength="1000" rows="2">${esc(r.note)}</textarea></label>
<label class="field top"><span class="s13 nw">課程摘要</span><textarea name="abstract" maxlength="4000" rows="5">${esc(r.abstract)}</textarea></label>
<p class="s13 bad msg" role="alert"></p>
<div class="acts"><button type="submit" class="btn acc">${course ? '儲存' : '新增'}</button>${course ? `<button type="button" class="btn${course.withdrawn ? '' : ' danger'}" data-act="cdWithdraw">${course.withdrawn ? '恢復開課' : '下架（停開）'}</button>` : ''}<button type="button" class="btn" data-sheet="close">取消</button></div></form>`,
    });

    c.actions.cdAddMeet = () => document.getElementById('cdMeets')?.insertAdjacentHTML('beforeend', meetingRow({ day: 1, from: 1, to: 2, room: '' }, periods));
    c.actions.cdRmMeet = b => b.closest('.mrow')?.remove();

    c.forms.cdSave = async (fd, form) => {
      const days = fd.getAll('mDay').map(Number);
      const froms = fd.getAll('mFrom').map(Number);
      const tos = fd.getAll('mTo').map(Number);
      const rooms = fd.getAll('mRoom').map(s => String(s).trim());
      const meetings = days.map((day, i) => {
        const [a, b] = [Math.min(froms[i], tos[i]), Math.max(froms[i], tos[i])];
        return { day, periods: Array.from({ length: b - a + 1 }, (_, k) => a + k), room: rooms[i] };
      });
      const s = k => String(fd.get(k) ?? r[k] ?? '').trim();
      const record = {
        id: course ? course.id : s('id'),
        group: s('group'),
        className: s('className'),
        name: s('name'),
        englishName: s('englishName'),
        deptCode: s('deptCode').toUpperCase(),
        grade: +s('grade') || 0,
        type: s('type'),
        credits: +s('credits') || 0,
        enrolled: +s('enrolled') || 0,
        weeks: s('weeks'),
        weeklyHours: r.weeklyHours || '',
        teacher: s('teacher'),
        meetings,
        note: s('note'),
        abstract: s('abstract'),
      };
      try {
        const saved = course ? await c.call('updateCourse', { term: t.term, id: course.id, rev: course.rev, record }) : await c.call('createCourse', { ...record, term: t.term });
        d.close(true);
        await d.result;
        if (saved.warnings?.length) c.confirm({ title: '已儲存，但請留意', text: saved.warnings.join('\n'), ok: '知道了' });
        else c.toast(course ? '已儲存' : '已加開');
      } catch (e) {
        if (e.status === 401) return c.signedOut('登入已過期，請重新登入');
        c.showError(form, e);
      }
    };
    c.actions.cdWithdraw = async () => {
      if (!course) return;
      const r2 = await c.run('setCourseWithdrawn', { term: t.term, id: course.id, rev: course.rev, withdrawn: !course.withdrawn });
      if (!r2) return;
      d.close(true);
      c.toast(course.withdrawn ? '已恢復開課' : '已下架；已經排進課表的學生會看到「已停開」');
    };
  }
}
