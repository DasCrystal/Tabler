/**
 * 把文字轉成可以安全放進 HTML 的字串。所有來自資料的文字都要經過這裡。
 * @param {unknown} s
 */
export const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
