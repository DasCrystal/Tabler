/** 線條圖示（20×20，stroke 1.6）：沿用排版 C 的圖示，加上公告與管理用的幾個。 */
const P = {
  undo: '<path d="M7 4.5 3.5 8 7 11.5"/><path d="M4 8h8a4 4 0 0 1 0 8H8"/>',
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
  check: '<path d="M4 10.5 8 14.5 16 6"/>',
  swap: '<path d="M4 7h11l-3-3M16 13H5l3 3"/>',
  key: '<circle cx="7" cy="12" r="3.2"/><path d="M9.3 9.8 16 3.5M13.5 6l2 2"/>',
  logout: '<path d="M9 4H5a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 5 16h4M8 10h8.5M13.5 7l3 3-3 3"/>',
  login: '<path d="M11 4h4a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 16h-4M3.5 10h8.5M9 7l3 3-3 3"/>',
  trash: '<path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10.5h7.4L14.5 6"/>',
  sun: '<circle cx="10" cy="10" r="3.4"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"/>',
  list: '<path d="M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01"/>',
  back: '<path d="M12 4 6 10l6 6"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  board: '<rect x="3" y="3.5" width="4" height="13" rx="1.2"/><rect x="8" y="3.5" width="4" height="9" rx="1.2"/><rect x="13" y="3.5" width="4" height="11" rx="1.2"/>',
  bell: '<path d="M10 3.5a4.5 4.5 0 0 0-4.5 4.5v3.2L4 13.5h12l-1.5-2.3V8A4.5 4.5 0 0 0 10 3.5z"/><path d="M8.3 16a1.8 1.8 0 0 0 3.4 0"/>',
  bellOff: '<path d="M10 3.5a4.5 4.5 0 0 0-4.5 4.5v3.2L4 13.5h12l-1.5-2.3V8A4.5 4.5 0 0 0 10 3.5z"/><path d="M8.3 16a1.8 1.8 0 0 0 3.4 0M3.5 3.5l13 13"/>',
  pin: '<path d="M8 3h4l-.5 4 2.5 2.5v1.5H6V9.5L8.5 7z"/><path d="M10 11v6"/>',
  link: '<path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9"/><path d="M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9"/>',
  upload: '<path d="M10 13V4M6.5 7.5 10 4l3.5 3.5"/><path d="M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13"/>',
  edit: '<path d="M4 16h3l8.5-8.5-3-3L4 13z"/><path d="M11 6l3 3"/>',
  refresh: '<path d="M16 10a6 6 0 1 1-1.8-4.3"/><path d="M16 4v3.5h-3.5"/>',
};

/**
 * @param {keyof typeof P} name
 * @param {number} [size]
 * @param {boolean} [fill]
 */
export function ic(name, size = 20, fill = false) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
}
