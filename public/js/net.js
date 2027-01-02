// net.js：送出請求、進度條與錯誤。只給 api.js 和 cache.js 用。
// 超過 0.3 秒還沒回來，頂端顯示進度條。一次操作常接連發好幾個請求：
// 整串只出現一條，往前走到底一次，中間的空檔不收起來重畫。
let waiting = 0,
  showT = 0,
  endT = 0,
  goneT = 0;
const root = () => document.documentElement.dataset;
function busy(d) {
  waiting += d;
  if (waiting) {
    clearTimeout(endT);
    endT = 0;
    if (root().busy === 'done') {
      clearTimeout(goneT);
      delete root().busy;
    }
    if (!root().busy && !showT)
      showT = setTimeout(() => {
        showT = 0;
        root().busy = 'on';
      }, 300);
    return;
  }
  endT = setTimeout(() => {
    // 0.15 秒內沒有下一個請求，才算整串做完
    clearTimeout(showT);
    showT = 0;
    if (root().busy) {
      root().busy = 'done';
      goneT = setTimeout(() => delete root().busy, 350);
    }
  }, 150);
}
export async function call(method, path, body, { tag, wait, tab, quiet } = {}) {
  if (!quiet) busy(1);
  try {
    return await send(method, path, body, tag, wait, tab);
  } finally {
    if (!quiet) busy(-1);
  }
}
// tag 是手上那份的版本；wait 是最多等幾毫秒，手上有舊資料可以頂著用時才設；tab 是哪個分頁改的；quiet 不顯示進度條
async function send(method, path, body, tag, wait, tab) {
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (body !== undefined) {
    opt.headers['content-type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  if (tag) opt.headers['if-none-match'] = tag;
  if (tab) opt.headers['x-tab'] = tab;
  let r, text, data, stop;
  if (wait) {
    const c = new AbortController();
    opt.signal = c.signal;
    stop = setTimeout(() => c.abort(), wait);
  } // 只限制多久內要有回應，內容大、傳得慢不算
  try {
    r = await fetch(path, opt).finally(() => clearTimeout(stop));
    text = await r.text();
  } catch {
    throw new ApiError(0, '連不上伺服器，請檢查網路後再試一次');
  }
  if (r.status === 304) return { same: true };
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (!r.ok || !data) throw new ApiError(r.status, data?.error || '發生錯誤，請再試一次');
  return { data, text, tag: r.headers.get('etag') };
}
export class ApiError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}
