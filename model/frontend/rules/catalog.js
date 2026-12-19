/**
 * 課程目錄：把後端給的課程資料表（listCourses）建成課程，並算出畫面與規則常用的欄位。
 *
 * 後端 Model 只提供存起來的欄位；系所名稱、學制、教師、時段、課表方塊、教室這些推導欄位都在這裡算。
 * 文字排序用 compareText（Unicode 碼位順序），和 Go 版的結果一樣。
 */

/** 一天最後一節 */
export const MAX_PERIOD = 14;

/**
 * 依 Unicode 碼位比較兩段文字（localeCompare 的順序會隨語系改變，這裡要固定）。
 * @returns {number} 負數：a 在前；正數：b 在前；0：相同
 */
export function compareText(a, b) {
  if (a === b) return 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    let x = a.charCodeAt(i);
    let y = b.charCodeAt(i);
    if (x === y) continue;
    // 補充平面的字用代理對（D800–DFFF）表示，碼位比 E000–FFFF 大：調整後才是碼位順序
    if (x >= 0xd800 && y >= 0xd800) {
      x = x >= 0xe000 ? x - 0x800 : x + 0x2000;
      y = y >= 0xe000 ? y - 0x800 : y + 0x2000;
    }
    return x < y ? -1 : 1;
  }
  return a.length < b.length ? -1 : 1;
}

/** 時段鍵「星期-節次」，例如 3-5 是週三第 5 節 */
export const slotKey = (day, period) => `${day}-${period}`;

/**
 * 把時段鍵拆回星期與節次。
 * @returns {{day: number, period: number} | null} 格式不對或超出範圍時為 null
 */
export function parseSlotKey(key) {
  const m = typeof key === 'string' ? /^(\d{1,2})-(\d{1,2})$/.exec(key) : null;
  if (!m) return null;
  const day = Number(m[1]);
  const period = Number(m[2]);
  if (day < 1 || day > 7 || period < 1 || period > MAX_PERIOD) return null;
  return { day, period };
}

/** 時段依星期、節次排序 */
export function compareSlots(a, b) {
  const x = parseSlotKey(a) || { day: 0, period: 0 };
  const y = parseSlotKey(b) || { day: 0, period: 0 };
  return x.day - y.day || x.period - y.period;
}

/** 節次整理成連續區段：[1, 2, 3, 5] → [[1, 3], [5, 5]] */
export function runs(periods) {
  const out = [];
  for (const p of [...new Set(periods)].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && p === last[1] + 1) last[1] = p;
    else out.push([p, p]);
  }
  return out;
}

/**
 * 代碼表：開課單位代碼前兩碼是系所、第 4 碼是學制。對照表來自後端的 getMeta。
 * @param {{departments?: {code: string, name: string}[], systemCodes?: {code: string, name: string}[]} | null} meta
 */
export function createCodes(meta) {
  const depts = new Map((meta?.departments || []).map(d => [d.code, d.name]));
  const systems = new Map((meta?.systemCodes || []).map(s => [s.code, s.name]));
  return {
    /** 由開課單位代碼取得系所名稱 */
    departmentName: code => (code.length >= 2 && depts.get(code.slice(0, 2))) || '系所 ' + code,
    /** 由開課單位代碼取得學制 */
    systemName: code => (code.length >= 4 && systems.get(code[3])) || '其他',
  };
}

const str = v => (v == null ? '' : String(v));
const int = v => {
  const n = typeof v === 'number' ? v : Number(str(v).trim());
  return Number.isFinite(n) ? Math.trunc(n) : 0;
};

/** 上課時間：節次由小到大、不重複（原系統一節課用兩間教室時會把節次寫兩次），教室去掉前後空白 */
function meeting(day, periods, room) {
  return {
    day: int(day),
    periods: [...new Set((Array.isArray(periods) ? periods : []).map(int))].sort((a, b) => a - b),
    room: str(room).trim(),
  };
}

const splitNames = s => s.split(/[、,，]/).map(x => x.trim()).filter(Boolean);

/**
 * 由存的欄位建立一門課，並算出推導欄位。
 * @param {object} r 存的欄位（id、name、deptCode、meetings 等，見定義檔的 Record）
 * @param {{term: string, withdrawn: boolean, rev: number}} state
 * @param {ReturnType<typeof createCodes>} codes
 */
export function deriveCourse(r, { term, withdrawn, rev }, codes) {
  const meetings = (Array.isArray(r.meetings) ? r.meetings : []).map(m => meeting(m.day, m.periods, m.room));
  const c = {
    id: str(r.id),
    group: str(r.group),
    className: str(r.className),
    name: str(r.name),
    englishName: str(r.englishName),
    deptCode: str(r.deptCode),
    grade: int(r.grade),
    type: str(r.type),
    credits: int(r.credits),
    enrolled: int(r.enrolled),
    weeks: str(r.weeks),
    weeklyHours: str(r.weeklyHours),
    teacher: str(r.teacher),
    meetings,
    note: str(r.note),
    abstract: str(r.abstract),
    term,
    withdrawn: !!withdrawn,
    rev: int(rev),
    deptName: '',
    system: '',
    teachers: [],
    slots: [],
    segments: [],
    rooms: [],
  };
  c.deptName = codes.departmentName(c.deptCode);
  c.system = codes.systemName(c.deptCode);
  c.teachers = splitNames(c.teacher);
  const seenSlot = new Set();
  const seenRoom = new Set();
  for (const m of meetings) {
    for (const p of m.periods) {
      const k = slotKey(m.day, p);
      if (!seenSlot.has(k)) {
        seenSlot.add(k);
        c.slots.push(k);
      }
    }
    for (const [from, to] of runs(m.periods)) c.segments.push({ day: m.day, from, to, room: m.room });
    if (m.room && !seenRoom.has(m.room)) {
      seenRoom.add(m.room);
      c.rooms.push(m.room);
    }
  }
  return c;
}

/**
 * 由一門課的完整資料（getCourse 的 course）建立課程。
 * @param {object} stored
 * @param {ReturnType<typeof createCodes>} codes
 */
export function courseFromStored(stored, codes) {
  return deriveCourse(stored, { term: str(stored.term), withdrawn: stored.withdrawn === true, rev: stored.rev }, codes);
}

/**
 * 把後端的課程資料表建成課程目錄。課程的順序就是資料表的順序。
 * @param {{term: string, etag: string, columns: string[], rows: any[][]}} table listCourses 的回應
 * @param {ReturnType<typeof createCodes>} codes
 */
export function createCatalog(table, codes) {
  const at = name => {
    const i = table.columns.indexOf(name);
    return row => (i < 0 ? undefined : row[i]);
  };
  const f = Object.fromEntries(
    ['id', 'group', 'className', 'name', 'englishName', 'deptCode', 'grade', 'type', 'credits', 'enrolled', 'weeks', 'weeklyHours',
      'teacher', 'meetings', 'note', 'abstract', 'withdrawn', 'rev'].map(name => [name, at(name)]),
  );
  const term = str(table.term);
  const courses = (table.rows || []).map(row => {
    const r = {};
    for (const [name, get] of Object.entries(f)) r[name] = get(row);
    // 資料表裡的上課時間是 [[星期, [節次…], 教室], …]
    r.meetings = (Array.isArray(r.meetings) ? r.meetings : []).map(m => ({ day: m?.[0], periods: m?.[1], room: m?.[2] }));
    return deriveCourse(r, { term, withdrawn: int(r.withdrawn) === 1, rev: r.rev }, codes);
  });
  const byId = new Map(courses.map(c => [c.id, c]));
  return Object.freeze({
    term,
    etag: str(table.etag),
    /** 全部課程（含已停開）。不要修改。 */
    all: () => courses,
    /** 依開課代碼取得課程 */
    get: id => byId.get(id) || null,
    /** 同名課程的其他班（換班用），不含已停開與沒有上課時間的課 */
    alternatives: c => courses.filter(o => o.name === c.name && o.id !== c.id && !o.withdrawn && o.slots.length > 0),
  });
}

/** 是否為通識課（通識必修、通識選修） */
export const isGeneral = c => c.type.startsWith('通識');

/** 是否在這一天上課 */
export const meetsOn = (c, day) => c.meetings.some(m => m.day === day);

/** 兩門課共同佔用的時段（依 c 的時段順序） */
export const overlaps = (c, o) => c.slots.filter(k => o.slots.includes(k));

/** 兩門課是否有共同的時段 */
export const clash = (c, o) => c.slots.some(k => o.slots.includes(k));

/** 第一次上課的排序值（星期 × 100 + 最早節次），沒有上課時間排最後 */
export function firstMeetingOrder(c) {
  const m = c.meetings[0];
  if (!m || !m.periods.length) return 999;
  return m.day * 100 + Math.min(...m.periods);
}

const TEXT = Symbol('searchText');

/** 關鍵字比對用的文字（課名、英文課名、教師、班級、開課代碼、教室），算一次後記在課程上 */
export function searchText(c) {
  if (c[TEXT] === undefined) {
    const text = [c.name, c.englishName, c.teacher, c.className, c.id, c.rooms.join(' ')].join(' ').toLowerCase();
    Object.defineProperty(c, TEXT, { value: text });
  }
  return c[TEXT];
}
