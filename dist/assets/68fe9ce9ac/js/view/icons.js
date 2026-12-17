/**
 * 線條圖示（20 × 20 座標）。畫面、背景花紋與彩蛋遊戲共用。
 */
export const ICON_PATHS = Object.freeze({
  undo: '<path d="M7 4.5 3.5 8 7 11.5"/><path d="M4 8h8a4 4 0 0 1 0 8H8"/>',
  eye: '<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/>',
  eyeOff: '<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/><path d="M3.5 3.5l13 13"/>',
  square: '<rect x="3.5" y="3.5" width="13" height="13" rx="3"/>',
  crown: '<path d="M3 7l3.5 3L10 4l3.5 6L17 7l-1.5 9h-11z"/>',
  pause: '<path d="M7 4.5v11M13 4.5v11"/>',
  play: '<path d="M6.5 4.5v11l9-5.5z"/>',
  search: '<circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/>',
  cal: '<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M7 12h2M11 12h2M7 14.5h2"/>',
  heart: '<path d="M10 16.5s-6-3.7-6-8.1A3.4 3.4 0 0 1 10 6.3a3.4 3.4 0 0 1 6 2.1c0 4.4-6 8.1-6 8.1z"/>',
  user: '<circle cx="10" cy="7" r="3.2"/><path d="M4 17c.8-3.2 3.2-4.8 6-4.8s5.2 1.6 6 4.8"/>',
  book: '<path d="M3 5.5c2.5-1 4.5-1 7 .5 2.5-1.5 4.5-1.5 7-.5v10c-2.5-1-4.5-1-7 .5-2.5-1.5-4.5-1.5-7-.5z"/><path d="M10 6v10"/>',
  folder: '<path d="M3 6.5a1.5 1.5 0 0 1 1.5-1.5h3.2l1.6 1.8h6.2A1.5 1.5 0 0 1 17 8.3V15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15z"/><path d="M7 11.5h6"/>',
  x: '<path d="M5 5l10 10M15 5 5 15"/>',
  doc: '<path d="M5.5 2.8h6l3 3v11.4h-9z"/><path d="M11.5 2.8v3h3M8 10h5M8 13h5"/>',
  calPlus: '<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M10 10.5v4.5M7.75 12.75h4.5"/>',
  calMinus: '<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M7.75 12.75h4.5"/>',
  copy: '<rect x="7" y="7" width="10" height="10" rx="1.6"/><path d="M13 4.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h.5"/>',
  check: '<path d="M4 10.5 8 14.5 16 6"/>',
  swap: '<path d="M4 7h11l-3-3M16 13H5l3 3"/>',
  clock: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4.3l2.8 1.7"/>',
  layers: '<path d="M10 3 17 7l-7 4-7-4z"/><path d="M3 10.5l7 4 7-4M3 14l7 4 7-4"/>',
  sort: '<path d="M6 4v12M3.5 13.5 6 16l2.5-2.5M14 16V4M11.5 6.5 14 4l2.5 2.5"/>',
  login: '<path d="M11 4h4a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 16h-4M3.5 10h8.5M9 7l3 3-3 3"/>',
  logout: '<path d="M9 4H5a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 5 16h4M8 10h8.5M13.5 7l3 3-3 3"/>',
  trash: '<path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10.5h7.4L14.5 6"/>',
  mail: '<rect x="3" y="5" width="14" height="10" rx="1.5"/><path d="M3.5 6 10 11l6.5-5"/>',
  key: '<circle cx="7" cy="12" r="3.2"/><path d="M9.3 9.8 16 3.5M13.5 6l2 2"/>',
});

/**
 * 內嵌 SVG 圖示。
 * @param {string} name
 * @param {number} [size]
 * @param {boolean} [fill] 實心
 */
export const ic = (name, size = 20, fill = false) => `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name]}</svg>`;

/** 下拉選單的小三角形 */
export const TRI = '<svg class="tri" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3h8L5 8z" fill="currentColor"/></svg>';

/** 各頁的標題與圖示 */
export const PAGE_META = Object.freeze({
  query: ['查課', 'search'],
  plan: ['預選課表', 'cal'],
  favs: ['我的最愛', 'heart'],
  account: ['我的帳號', 'user'],
  iclass: ['iClass', 'book'],
  folio: ['e-profolio', 'folder'],
  login: ['登入', 'login'],
});

/** 底部導覽列的短名稱 */
export const NAV_LABELS = Object.freeze({
  query: '查課', plan: '課表', favs: '最愛', iclass: 'iClass', folio: 'e-profolio', account: '帳號',
});
