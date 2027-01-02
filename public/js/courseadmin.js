// 課程資料管理（教學業務組）：課程匯入、修改單一課程、資料版本、異動紀錄；以及老師通知修課學生
import { api } from './api.js';
import { esc, ic, nf, clock, dayName, today, ymd } from './util.js';
import { $, toast, formDlg, ask } from './dlg.js';
import { CAT, BY, clash, short, verRows, baseRows } from './catalog.js';
import { onCourse, reloadCourses, openCatalog } from './course.js';
import { saveCSV } from './forms.js';
import { overviewHTML, termHTML, calHTML, onSchool } from './school.js';
import { COLS, readFile, toRows, compare, show, NAMES } from './import.js';
import { semOf } from './calfile.js';
import { loadCodes } from './codes.js';

const store = () => window.Alpine.store('s');
let tab = 'ov',
  kind = '異動',
  more = false,
  kw = '',
  imp = null,
  V = { versions: [], edited: [], logs: [] };
const H = {
  異動: ['課程', '班級', '原本', '改成'],
  新增: ['課程', '班級', '時間', '教師'],
  將下架: ['課程', '班級', '收藏', '排進課表'],
  錯誤: ['位置', '問題', '怎麼改'],
};

export async function openAdmin(r) {
  if (!store().can('course')) {
    $('#cad').innerHTML = '<p>這一頁給教學業務組和系統管理者管理學期與課程資料。</p>';
    return;
  }
  tab = ['ov', 'term', 'cal', 'imp', 'crs', 'ver', 'log'].includes(r.arg) ? r.arg : 'ov';
  onSchool(draw);
  try {
    [V] = await Promise.all([api.courseVersions(), openCatalog(), loadCodes()]);
    draw();
  } catch (e) {
    store().err(e);
  }
}
const reload = async () => {
  [V] = await Promise.all([api.courseVersions(), reloadCourses()]);
  draw();
};
const row = (a, h) => `<tr>${a.map((x, i) => `<td data-h="${h[i]}">${esc(x)}</td>`).join('')}</tr>`;
const table = (h, rows) =>
  `<div class="tw"><table class="adt"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => row(r, h)).join('')}</tbody></table></div>`;

function rowsOf(k) {
  const d = imp.d;
  if (k === '錯誤') return imp.errs;
  if (k === '新增') return d.add.map(r => [r[3], r[2], show(13, r[13]), r[12] || '教師未定']);
  if (k === '將下架') return d.gone.map(r => [r[3], r[2], `${imp.hit.fav[r[0]] || 0} 人`, `${imp.hit.plan[r[0]] || 0} 人`]);
  return d.chg.map(([r, i, a, b]) => [r[3], r[2], `${NAMES[i]} ${show(i, a)}`, `${NAMES[i]} ${show(i, b)}`]);
}
function impHTML() {
  const down = `<button class="btn" type="button" data-x="out">${ic('dl')}${CAT.length ? '下載目前的課程' : '下載空白範本'}</button>`;
  if (!imp)
    return `<div class="blk stack"><h2>匯入全校課表</h2><p>選擇教務系統匯出的全校課程檔，可以直接用教務系統的 xls，也可以是 xlsx、ods、csv 或 json。會先列出和目前資料的差別，確認後才會寫入。</p><div class="df"><label class="btn dk">${ic('folder')}選擇檔案<input class="vh" type="file" id="impF" accept=".xls,.xlsx,.ods,.csv,.json"></label>${down}</div><p class="s13">要有課號、課名、系所代碼、課別、學分、上課時間這幾欄。上課時間寫成「週二 1-2 @F906；週四 3-4 @G302」，或分成上課星期、上課節次、上課地點三欄。可以先下載${CAT.length ? '目前的課程，照著改' : '範本，照著填'}再匯入。</p></div>`;
  const { d } = imp,
    n = { 新增: d.add.length, 異動: d.chg.length, 將下架: d.gone.length, 錯誤: imp.errs.length },
    rows = rowsOf(kind),
    any = n.新增 + n.異動 + n.將下架;
  return `<div class="blk"><div class="bh"><h2>比對 ${esc(imp.name)}</h2><p class="s13">${(imp.rows.length + imp.errs.length).toLocaleString()} ${imp.sems?.length ? '門' : '列'}</p></div>${wrongSem()}<div class="dfs" role="group" aria-label="差異類型">${Object.keys(
    n,
  )
    .map(k => `<button type="button" data-df="${k}" aria-pressed="${k === kind}"><b class="num">${n[k]}</b><span>${k}</span></button>`)
    .join(
      '',
    )}</div>${rows.length ? table(H[kind], more ? rows.slice(0, 500) : rows.slice(0, 5)) : ''}${rows.length > 5 ? `<button class="btn" type="button" data-x="more">${more ? '收起' : rows.length > 500 ? '看前 500 筆' : `看全部 ${rows.length} 筆`}</button>` : ''}<p class="s13">${kind === '將下架' ? '匯入後會傳訊息通知已經收藏或排進課表的人。' : kind === '錯誤' ? (imp.errs.length ? '錯誤的列不會寫入，原本的課程會保留。' : '沒有錯誤。') : rows.length ? '其他課程和現有資料相同。' : '沒有這一類的改動。'}</p>
  <label class="chk"><input type="checkbox" id="impP" ${imp.partial ? 'checked' : ''}>檔案只有部分課程，沒列到的課不要下架</label>
  <div class="df"><button class="btn" type="button" data-x="drop">換一個檔案</button>${imp.errs.length ? '<button class="btn" type="button" data-x="errs">下載錯誤報表</button>' : ''}<button class="btn dk" type="button" data-x="imp" ${any ? '' : 'disabled'}>${any ? `匯入 ${imp.rows.length.toLocaleString()} ${imp.sems?.length ? '門' : '列'}` : '沒有要改的'}</button></div></div>`;
}
// 檔案是另一個學期的就提醒
function wrongSem() {
  const now = semOf(store().school.term),
    other = (imp.sems || []).map(semOf).filter(x => x && x !== now);
  return now && other.length
    ? `<p class="cl2" role="alert">這個檔案是 ${esc(other.join('、'))} 學期的課表，目前的學期是 ${esc(store().school.term)}。</p>`
    : '';
}
const crsHTML = () =>
  '<div class="blk stack"><h2>修改單一課程</h2><label class="field">' +
  ic('search') +
  `<span class="vh">查詢課程</span><input id="ckw" placeholder="輸入課名、班級、老師或課號" value="${esc(kw)}"></label><div id="cl"></div></div>`;
function clist() {
  const w = nf(kw).split(/\s+/).filter(Boolean),
    l = CAT.filter(c => w.every(x => c.text.includes(x)));
  $('#cl').innerHTML =
    l
      .slice(0, kw ? 8 : 5)
      .map(
        c =>
          `<div class="sw"><div><span class="b">${esc(c.name)}　${esc(c.cls)}</span><span class="s13">${esc(c.time)}　${esc(c.room)}　${esc(short(c.teacher))}${V.edited.includes(c.id) ? '　改過' : ''}</span></div><button class="btn sm" type="button" data-ec="${c.id}">${ic('edit', 16)}修改</button></div>`,
      )
      .join('') +
    `<p class="s13">${kw ? '找到' : '全部'} ${l.length.toLocaleString()} 門${l.length > 8 ? '，輸入更多字可以縮小範圍。' : '。'}</p>`;
}
function verHTML() {
  const v = V.versions;
  if (!v.length) return '<div class="blk"><h2>資料版本</h2><p>還沒有匯入過課表。</p></div>';
  return `<div class="blk"><h2>${esc(store().school.term)} 課表的資料版本</h2><p class="s13">回復只會換掉課程資料，學生的收藏、課表和筆記，以及單獨修改過的課程，都會保留。</p>${v.map((x, i) => `<div class="sw"><div><span class="b">第 ${x.n} 版${x.at ? `　${clock(x.at)}` : ''}</span><span class="s13">${esc(x.title)}${x.by ? `　${esc(x.by)}` : ''}</span></div>${i ? `<button class="btn sm" type="button" data-vb="${x.n}">回復到這版</button>` : '<span class="b s13">使用中</span>'}</div>`).join('')}</div>`;
}
const logHTML = () =>
  `<div class="blk"><h2>異動紀錄</h2><p class="s13">學期設定、行事曆、匯入與課程的修改紀錄。帳號的紀錄在「帳號與身分」。</p>${
    V.logs.length
      ? table(
          ['時間', '操作者', '動作', '內容'],
          V.logs.map(l => [clock(l.at), l.actor, l.action, l.detail]),
        )
      : '<p>還沒有紀錄。</p>'
  }</div>`;
function draw() {
  $('#cad').innerHTML = `<div class="seg" role="group" aria-label="管理項目">${[
    ['ov', '總覽'],
    ['term', '學期設定'],
    ['cal', '行事曆'],
    ['imp', '課表匯入'],
    ['crs', '課程'],
    ['ver', '資料版本'],
    ['log', '異動紀錄'],
  ]
    .map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${t}</button>`)
    .join(
      '',
    )}</div><div class="stack">${{ ov: () => overviewHTML(V.versions), term: termHTML, cal: calHTML, imp: impHTML, crs: crsHTML, ver: verHTML, log: logHTML }[tab]()}</div>`;
  if (tab === 'crs') clist();
}

async function pick(f) {
  try {
    const t = toRows(await readFile(f));
    if (!t.rows.length && !t.errs.length) return toast('檔案裡沒有課程');
    imp = { name: f.name, ...t, partial: t.rows.length < verRows().length / 2 };
    await diff();
  } catch (e) {
    toast(e.message);
  }
}
async function diff() {
  const d = compare(imp, baseRows(), verRows(), imp.partial || false),
    ids = d.gone.map(r => r[0]);
  imp.d = d;
  imp.hit = ids.length && ids.length <= 500 ? await api.courseImpact(ids) : { fav: {}, plan: {} };
  kind = ['異動', '新增', '將下架', '錯誤'].find(k => rowsOf(k).length) || '異動';
  more = false;
  draw();
}
function doImport() {
  const { d } = imp,
    sum = o => Object.values(o).reduce((a, b) => a + b, 0),
    f = sum(imp.hit.fav),
    p = sum(imp.hit.plan),
    courses = new Set(d.chg.map(c => c[0][0])).size;
  const text = `新增 ${d.add.length}、異動 ${courses}、下架 ${d.gone.length}`;
  ask(
    `匯入 ${imp.rows.length.toLocaleString()} ${imp.sems?.length ? '門' : '列'}？`,
    [
      `新增 ${d.add.length} 門、異動 ${courses} 門、下架 ${d.gone.length} 門${imp.errs.length ? `，略過 ${imp.errs.length} 列錯誤` : ''}。`,
      ...(f + p ? [`下架的課有 ${f} 人次收藏、${p} 人次排進課表，會用訊息通知他們。`] : []),
      '匯入後可以從「資料版本」回復。',
    ],
    '確認匯入',
    async () => {
      await api.addCourseVersion({
        data: d.data,
        title: `匯入 ${imp.name}，${text}`,
        gone: d.gone.slice(0, 500).map(r => r[0]),
        tell:
          f + p
            ? `你收藏或排進課表的課程已經下架：\n\n${d.gone
                .filter(r => imp.hit.fav[r[0]] || imp.hit.plan[r[0]])
                .slice(0, 20)
                .map(r => `- ${r[3]}（${r[2]}）`)
                .join('\n')}\n\n請到課表換成其他班。`
            : '',
      });
      imp = null;
      await afterVersion('已匯入');
    },
  );
}
async function afterVersion(t) {
  tab = 'ver';
  history.replaceState(history.state, '', '#courseadmin/ver');
  await reload();
  const n = V.versions[0].n;
  toast(`${t}，現在是第 ${n} 版`, async () => {
    try {
      await api.dropCourseVersion(n);
      await reload();
      toast('已復原');
    } catch (e) {
      toast(e.message);
    }
  });
}

// 修改一門課的教室或備註：先確認影響，再存
function editCourse(id) {
  const c = BY.get(id);
  formDlg(
    `修改${c.name}　${c.cls}`,
    [
      ['room', '教室', c.room === '另行公布' ? '' : c.room],
      ['note', '課表備註', c.note, 'area'],
      ['why', '修改原因（會記在異動紀錄）', ''],
    ],
    '下一步',
    v => {
      const was = { room: c.room === '另行公布' ? '' : c.room, note: c.note || '' },
        set = {};
      for (const k of ['room', 'note']) if (v[k].trim() !== was[k].trim()) set[k] = v[k].trim();
      const ks = Object.keys(set);
      if (!ks.length) {
        toast('沒有改動');
        return false;
      }
      const T = k => (k === 'room' ? '教室' : '備註'),
        hit = set.room && CAT.find(o => o !== c && o.seg.some(s => s.room === set.room) && clash(o, c));
      return () =>
        ask(
          `確認修改${c.name}`,
          [
            `${c.cls}，${c.time}`,
            ...ks.map(k => `${T(k)}：${was[k] || '（空白）'} 改成 ${set[k] || '（空白）'}`),
            ...(hit ? [`注意：${set.room} 這個時段已經有${hit.name}（${hit.cls}）。`] : []),
            `${c.people} 位修課學生的課表會自動更新。`,
          ],
          '確認修改',
          async () => {
            const text = `${c.name} ${c.cls}：${ks.map(k => (k === 'room' ? `教室 ${was.room || '空白'} 改為 ${set.room || '空白'}` : '備註')).join('、')}${v.why.trim() ? `，${v.why.trim()}` : ''}`,
              { old } = await api.editCourse(id, { set, text });
            const again = () => (store().route.page === 'courseadmin' ? reload() : reloadCourses());
            await again();
            toast('已修改', async () => {
              try {
                await api.editCourse(id, { set: old, only: true, text: `復原 ${c.name} ${c.cls}` });
                await again();
                toast('已復原');
              } catch (e) {
                toast(e.message);
              }
            });
          },
        );
    },
  );
}
// 老師、助教通知修課學生
function notifyClass(id) {
  const c = BY.get(id);
  formDlg(
    `通知${c.cls}的學生`,
    [
      ['t', '事由', '停課', 'sel', ['停課', '調課', '換教室', '作業與考試', '其他'].map(x => [x, x])],
      ['d', '哪一天', '', 'date'],
      ['m', '內容', '', 'area'],
    ],
    '傳給修課學生',
    async v => {
      if (!v.m.trim()) {
        toast('請寫下要通知的內容');
        return false;
      }
      const { sent } = await api.notifyClass(id, `**${c.name}** ${v.t}${v.d ? `，${dayName(v.d)}` : ''}\n\n${v.m.trim()}`);
      toast(sent ? `已傳給${c.cls} ${sent} 位學生` : '目前還沒有學生把這班排進課表，沒有傳出去');
    },
    '會傳給首頁課表排了這一班的學生。停課、調課仍要送調課單，核准後課表才會改。',
  );
}
onCourse({ notify: notifyClass, edit: editCourse });

document.addEventListener('click', e => {
  const b = e.target.closest?.('#cad button');
  if (!b) return;
  const d = b.dataset;
  if (d.t) {
    tab = d.t;
    history.replaceState(history.state, '', '#courseadmin/' + tab);
    draw();
    return $(`#cad [data-t=${tab}]`).focus();
  }
  if (d.df) {
    kind = d.df;
    more = false;
    draw();
    return $(`#cad [data-df="${kind}"]`).focus();
  }
  if (d.ec) return editCourse(d.ec);
  if (d.x === 'more') {
    more = !more;
    draw();
    $('#cad [data-x=more]').focus();
  }
  if (d.x === 'drop') {
    imp = null;
    draw();
  }
  if (d.x === 'errs') saveCSV('匯入錯誤報表.csv', [H.錯誤, ...imp.errs]);
  if (d.x === 'out' && !CAT.length)
    return saveCSV('北護NOW_課表範本.csv', [
      COLS.map(c => c[1]),
      COLS.map(
        ([i]) =>
          ({
            0: '範例-這一列不會匯入',
            2: '護四二A',
            3: '病理學',
            5: '11140',
            6: '2',
            7: '專業必修',
            8: '2',
            9: '50',
            12: '王老師',
            13: '週一 1-2 @G302',
          })[i] || '',
      ),
    ]);
  if (d.x === 'out')
    saveCSV(`課程_${store().school.term}_${ymd(new Date())}.csv`, [
      COLS.map(c => c[1]),
      ...verRows().map(r => COLS.map(([i]) => (i === 13 ? show(13, r[13]).replace('未排時間', '') : i === 0 ? r[0] : r[i]))),
    ]);
  if (d.x === 'imp') doImport();
  if (d.vb != null) {
    const n = +d.vb,
      ed = V.edited.map(x => BY.get(x)?.name).filter(Boolean);
    ask(
      `回復到第 ${n} 版？`,
      [
        '課程資料會換成那一版的內容，並另外存成新的一版。',
        '學生的收藏、課表和筆記都會保留。',
        ed.length ? `單獨修改過的 ${ed.length} 門課（${ed.slice(0, 3).join('、')}）會保留修改後的內容。` : '目前沒有單獨修改過的課程。',
      ],
      '確認回復',
      async () => {
        await api.addCourseVersion({ from: n });
        await afterVersion('已回復');
      },
    );
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'ckw') {
    kw = e.target.value.trim();
    clist();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'impF' && e.target.files[0]) pick(e.target.files[0]);
  if (e.target.id === 'impP') {
    imp.partial = e.target.checked;
    diff().catch(x => toast(x.message));
  }
});
