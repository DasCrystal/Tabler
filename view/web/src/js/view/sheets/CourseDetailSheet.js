import { planButton } from '../components/common.js';
import { esc } from '../html.js';

/**
 * 課程詳細資料彈窗：課程摘要、課表備註、課程資訊三個分頁。
 * 課程資訊裡的班級、教師、教室可以點，點了直接用它搜尋。
 *
 * @typedef {object} CourseDetailData
 * @property {import('../../model/Course.js').Course} course
 * @property {string} tab 目前分頁 abs｜note｜info
 * @property {{id: string, loggedIn: boolean, inPlan: boolean}} action 標題列的加入課表按鈕
 */

const TABS = [['abs', '課程摘要'], ['note', '課表備註'], ['info', '課程資訊']];

/**
 * @param {import('../overlays/Sheet.js').SheetHost} host
 * @param {(name: string, params?: object) => void} emit
 * @param {CourseDetailData} d
 * @param {HTMLElement|null} opener
 */
export function openCourseDetail(host, emit, d, opener) {
  const c = d.course;
  const el = host.open({
    kind: 'detail', id: c.id, icon: 'doc', title: c.name, sub: `${c.type}　${c.className}　${c.teacher}`, opener,
    focus: '[aria-selected="true"]', act: planButton(d.action),
    body: `<div class="seg" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-ot="${k}" aria-selected="${d.tab === k}">${t}</button>`).join('')}</div><div class="otab-body" role="tabpanel" id="ot-body">${panel(c, d.tab)}</div>`,
  });
  el.addEventListener('click', e => {
    const target = /** @type {HTMLElement} */ (e.target);
    const k = /** @type {HTMLElement|null} */ (target.closest('[data-kw]'));
    if (k) {
      emit('course.search', { kw: k.dataset.kw });
      return;
    }
    const b = /** @type {HTMLElement|null} */ (target.closest('[data-ot]'));
    if (b) emit('course.tab', { id: c.id, tab: b.dataset.ot });
  });
}

/**
 * 切換分頁（由 Controller 記住目前分頁後呼叫）。
 * @param {import('../overlays/Sheet.js').SheetHost} host
 * @param {import('../../model/Course.js').Course} course
 * @param {string} tab
 */
export function showDetailTab(host, course, tab) {
  const el = host.element;
  if (!el || host.kind !== 'detail' || host.subjectId !== course.id) return;
  el.querySelectorAll('[data-ot]').forEach(x => x.setAttribute('aria-selected', String(/** @type {HTMLElement} */ (x).dataset.ot === tab)));
  el.querySelector('#ot-body').innerHTML = panel(course, tab);
}

/**
 * @param {import('../../model/Course.js').Course} c
 * @param {string} tab
 */
function panel(c, tab) {
  const lk = v => `<button class="lk" data-kw="${esc(v)}">${esc(v)}</button>`;
  if (tab === 'abs') return `<p class="otext">${esc(c.abstract || '此課程未提供摘要。')}</p>`;
  if (tab === 'note') return `<p class="otext">${esc(c.note || '此課程沒有課表備註。')}</p>`;
  return `<dl class="olist"><dt>英文名稱</dt><dd>${esc(c.englishName)}</dd><dt>科目代碼</dt><dd class="num">${esc(c.code)}</dd><dt>開課班級</dt><dd>${lk(c.className)}（班組 ${esc(c.group)}）</dd><dt>授課教師</dt><dd>${c.teachers.length ? c.teachers.map(lk).join('、') : '未定'}</dd><dt>上課週次</dt><dd>${esc(c.weeks)}，每週 ${esc(c.weeklyHours)} 小時</dd><dt>上課地點</dt><dd>${c.roomTokens.length ? c.roomTokens.map(lk).join('、') : '未定'}</dd></dl>`;
}
