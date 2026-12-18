import { esc, lines, safeUrl } from '../ui/dom.js';
import { LEVEL, mdhm } from '../ui/format.js';
import { ic } from '../ui/icons.js';


/**
 * 公告河道：排序由後端依系級、截止日、追蹤等計算；已讀、追蹤、靜音只存在裝置。
 * @param {any} app
 */
export function installFeed(app) {
  const row = a => `<button class="r2 ann" data-act="ann" data-id="${a.id}"><span class="s12">${esc(a.posterName)}　${esc(a.category)}${a.priority ? `　<span class="b${a.priority === 2 ? ' bad' : ''}">${LEVEL[a.priority]}</span>` : ''}${a.read ? '' : '　未讀'}</span><span class="tt${a.read ? '' : ' unread'}">${esc(a.title)}</span>${a.reasons?.length ? `<span class="s12">${esc(a.reasons.join('、'))}</span>` : ''}</button>`;

  const def = {
    tone: 'var(--cB)',
    title: '公告',
    sub: d => (d ? (d.unread ? `${d.unread} 則未讀` : '都讀過了') : ''),
    async load() {
      const page = await app.call('getMyFeed', { limit: 20 });
      return { ...page, items: page.items || [] };
    },
    build: d => ({
      act: d.unread ? `<button class="btn sm" data-act="readall">${ic('check', 16)}全部標成已讀</button>` : '',
      body: `${d.items.map(row).join('') || '<p class="s13 pad">目前沒有給你的公告。</p>'}
${d.next ? '<button class="btn" data-act="feedmore">載入更多</button>' : d.items.length ? '<p class="end">沒有更多公告了</p>' : ''}
<p class="s12 pad">排序依你的系級、截止日與追蹤的單位；已讀、追蹤和靜音只記在這台裝置。${d.stale ? '目前離線，這是上次的資料。' : ''}</p>`,
    }),
  };

  app.pages.feed = () => app.open(def);

  app.actions.feedmore = async () => {
    const l = app.sheets.top();
    if (l?.def !== def || !l.data?.next) return;
    const page = await app.run('getMyFeed', { cursor: l.data.next, limit: 20 });
    if (!page) return;
    l.data = { ...l.data, items: l.data.items.concat(page.items || []), next: page.next };
    app.sheets.redraw();
  };
  app.actions.readall = async () => {
    if (await app.run('markRead', { all: true })) app.changed();
  };

  app.actions.ann = b => {
    const id = +b.dataset.id;
    app.open({
      full: false,
      icon: 'bell',
      tone: 'var(--cB)',
      title: '公告',
      load: async () => {
        const a = await app.call('openAnnouncement', { id });
        app.refreshHome();
        return a;
      },
      build: a => {
        const link = safeUrl(a.link);
        const when = [`${mdhm(a.publishAt)} 發布`, a.deadlineAt ? `${mdhm(a.deadlineAt)} 截止` : '', a.expiresAt ? `${mdhm(a.expiresAt)} 下架` : ''].filter(Boolean).join('　');
        return {
          title: a.title,
          sub: `${a.posterName}　${a.category}${a.priority ? '　' + LEVEL[a.priority] : ''}`,
          body: `<div class="r2 det"><p class="s13 num">${esc(when)}</p></div>
<div class="r2 det"><p>${lines(a.body)}</p>${link ? `<p><a class="lk" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${ic('link', 16)}打開相關連結</a></p>` : ''}</div>
<div class="acts"><button class="btn sm" data-act="follow" data-id="${a.posterId}" data-on="${a.followed}">${ic('bell', 16)}${a.followed ? '取消追蹤' : '追蹤'}${esc(a.posterName)}</button><button class="btn sm" data-act="mute" data-id="${a.posterId}" data-on="${a.muted}">${ic('bellOff', 16)}${a.muted ? '取消靜音' : '不再看到這個單位'}</button></div>`,
        };
      },
    });
  };

  const pref = key => async b => {
    const on = b.dataset.on !== 'true';
    const r = await app.run('setPosterPreference', { posterId: +b.dataset.id, [key]: on });
    if (!r) return;
    app.changed();
    app.toast(key === 'follow' ? (on ? '已追蹤，這個單位的公告會排前面' : '已取消追蹤') : on ? '已靜音，不會再看到這個單位的公告' : '已取消靜音');
  };
  app.actions.follow = pref('follow');
  app.actions.mute = pref('mute');
}
