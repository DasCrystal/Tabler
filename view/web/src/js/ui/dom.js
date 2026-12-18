/** HTML 跳脫：所有來自 Model 的文字都要經過這裡才放進畫面 */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 只允許 https 開頭的連結（公告的外部連結） */
export const safeUrl = u => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : '');

/** 純文字換行變 <br>（先跳脫） */
export const lines = s => esc(s).replace(/\r?\n/g, '<br>');
