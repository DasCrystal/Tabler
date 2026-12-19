import { esc, lines } from '../ui/dom.js';
import { statusOf, teacherOf, timeText, roomsText } from '../ui/format.js';
import { ic } from '../ui/icons.js';

/** 加入或移出課表的按鈕 */
export function addBtn(c, inPlan, sm = true) {
  return inPlan
    ? `<button class="btn ${sm ? 'sm' : ''}" data-act="rm" data-id="${esc(c.id)}" data-name="${esc(c.name)}">${ic('calMinus', 16)}移出課表</button>`
    : `<button class="btn acc ${sm ? 'sm' : ''}" data-act="add" data-id="${esc(c.id)}">${ic('calPlus', 16)}加入課表</button>`;
}

/** 收藏按鈕 */
export function favBtn(c, on, cls = 'ib sm') {
  return `<button class="${cls}" data-act="fav" data-id="${esc(c.id)}" aria-pressed="${!!on}" aria-label="${on ? '取消收藏' : '收藏'} ${esc(c.name)}">${ic('heart', 20, !!on)}</button>`;
}

/**
 * 清單裡的一門課（查課、最愛）。
 * @param {{course: any, inPlan: boolean, conflictNames?: string[], contribution?: any}} it
 * @param {Set<string>} favs 收藏的課程代碼
 */
export function courseRow(it, favs, extra = '') {
  const c = it.course;
  const st = statusOf(it);
  return `<div class="r2"><div class="it"><div class="grow"><button class="nm" data-act="detail" data-id="${esc(c.id)}">${esc(c.name)}</button><span class="s12">${esc(c.className)}　${esc(teacherOf(c))}　<span class="nw">${c.credits} 學分</span>${c.withdrawn ? '　<b class="bad">已停開</b>' : ''}</span><span class="s12 num">${esc(timeText(c))}　${esc(roomsText(c))}</span>${st.t ? `<span class="s12 ${st.k}">${esc(st.t)}</span>` : ''}</div>${favBtn(c, favs.has(c.id))}</div><div class="acts">${extra}${addBtn(c, it.inPlan)}</div></div>`;
}

/**
 * 課程詳細資料、加入／移出、收藏：各頁共用。
 * @param {any} app
 */
export function installCourses(app) {
  /** 目前收藏的課程代碼（畫面標愛心用；收藏清單本身在前端 Model） */
  app.favs = new Set();
  app.loadFavs = async () => {
    try {
      const r = await app.call('listFavorites');
      app.favs = new Set((r.items || []).map(x => x.course.id).concat(r.missing || []));
    } catch {
      /* 離線：沿用目前的 */
    }
    return app.favs;
  };
  app.loadFavs();

  app.openCourse = id => app.open({
    full: false,
    icon: 'doc',
    title: '課程資料',
    load: () => app.call('getCourseForMe', { id }),
    build: d => {
      const c = d.course;
      const st = statusOf(d);
      const alts = (d.alternatives || []).filter(o => o.segments?.length).slice(0, 6);
      return {
        title: c.name,
        sub: c.englishName,
        act: favBtn(c, d.favorite, 'ib') + addBtn(c, d.inPlan),
        body: `<div class="r2"><div class="kv"><span><span>時間</span><span class="num">${esc(timeText(c))}</span></span><span><span>教室</span><span>${esc(roomsText(c))}</span></span><span><span>學分</span><span class="num">${c.credits}</span></span><span><span>修課</span><span class="num">${c.enrolled} 人</span></span></div></div>
<div class="r2 det"><p>${esc(c.type)}　${esc(c.className)}　${esc(c.weeks)}</p><p>授課教師：${esc((c.teachers || []).join('、') || '未定')}</p>${st.t ? `<p class="${st.k}">${esc(st.t)}</p>` : ''}${c.withdrawn ? '<p class="bad b">這門課已停開</p>' : ''}${d.stale ? '<p class="s12">目前離線，這是上次下載的資料。</p>' : ''}</div>
<div class="r2 det"><h3>課程摘要</h3><p>${lines(c.abstract || '暫無摘要')}</p></div>
${c.note ? `<div class="r2 det"><h3>修課限制</h3><p>${lines(c.note.replace(/^修課限制：/, ''))}</p></div>` : ''}
${alts.length ? `<div class="r2 det"><h3>同名課程的其他班</h3>${alts.map(o => `<p class="it"><span class="grow s13">${esc(o.className)}　${esc(timeText(o))}</span><button class="btn sm" data-act="detail" data-id="${esc(o.id)}">看這班</button></p>`).join('')}</div>` : ''}`,
      };
    },
  });

  app.actions.detail = b => app.openCourse(b.dataset.id);

  app.actions.add = async b => {
    const r = await app.run('addToPlan', { id: b.dataset.id });
    if (!r) return;
    app.changed();
    const name = r.course?.name || '這門課';
    const msg = r.offline && !r.course ? `已加入 ${name}，連上網路後再檢查衝堂` : r.conflictNames?.length ? `已加入 ${name}，與 ${r.conflictNames[0]} 衝堂` : `已加入 ${name}`;
    app.toast(msg, () => app.restore(r.previous));
  };

  app.actions.rm = async b => {
    const r = await app.run('removeFromPlan', { id: b.dataset.id });
    if (!r) return;
    app.changed();
    app.toast(`已移出 ${b.dataset.name || '這門課'}`, () => app.restore(r.previous));
  };

  app.restore = async ids => {
    if (await app.run('restorePlan', { ids })) app.changed();
  };

  app.actions.fav = async b => {
    const r = await app.run('toggleFavorite', { id: b.dataset.id });
    if (!r) return;
    if (r.favorite) app.favs.add(b.dataset.id);
    else app.favs.delete(b.dataset.id);
    app.changed();
    app.toast(r.favorite ? `已收藏 ${r.name || '這門課'}` : `已取消收藏 ${r.name || '這門課'}`);
  };
}
