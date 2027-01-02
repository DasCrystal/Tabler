// 讀辦公室檔案：xlsx 和 ods 是裝著 XML 的 zip，xls 是舊版 Excel 的二進位格式。全部在瀏覽器完成。
const NS = 'urn:oasis:names:tc:opendocument:xmlns:';

export async function unzip(buf, bad) {
  const D = new DataView(buf),
    U = new Uint8Array(buf),
    dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && D.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(bad);
  const files = new Map();
  let p = D.getUint32(e + 16, true);
  for (let n = D.getUint16(e + 10, true); n--;) {
    const nl = D.getUint16(p + 28, true),
      name = dec.decode(U.subarray(p + 46, p + 46 + nl));
    files.set(name, {
      m: D.getUint16(p + 10, true),
      size: D.getUint32(p + 20, true),
      full: D.getUint32(p + 24, true),
      at: D.getUint32(p + 42, true),
    });
    p += 46 + nl + D.getUint16(p + 30, true) + D.getUint16(p + 32, true);
  }
  return async name => {
    const f = files.get(name);
    if (!f) return null;
    if (f.full > 6e7) throw new Error('檔案太大');
    const s = f.at + 30 + D.getUint16(f.at + 26, true) + D.getUint16(f.at + 28, true),
      raw = U.subarray(s, s + f.size);
    const data = new Blob([raw]).stream(),
      t = await new Response(f.m === 0 ? data : data.pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(t, 'application/xml');
  };
}

// ---------- ods ----------
// 回傳第一張工作表，每一格是 { t: 文字, red: 是不是紅字 }
export async function readODS(buf) {
  const xml = await unzip(buf, '這不是有效的 ods 檔'),
    doc = await xml('content.xml');
  if (!doc) throw new Error('這不是有效的 ods 檔');
  const all = (n, ns, t) => [...n.getElementsByTagNameNS(NS + ns, t)],
    at = (n, ns, a) => n.getAttributeNS(NS + ns, a);
  const styles = new Map(
    all(doc, 'style:1.0', 'style').map(s => [
      at(s, 'style:1.0', 'name'),
      [
        all(s, 'style:1.0', 'text-properties')[0]?.getAttributeNS(NS + 'xsl-fo-compatible:1.0', 'color') || '',
        at(s, 'style:1.0', 'parent-style-name'),
      ],
    ]),
  );
  const color = n => {
    for (let i = 0; n && i < 5; i++) {
      const [c, up] = styles.get(n) || [];
      if (c) return c.toLowerCase();
      n = up;
    }
    return '';
  };
  const isRed = c => /^#[c-f][0-9a-f][0-3][0-9a-f][0-3][0-9a-f]$/.test(c);
  const table = all(doc, 'table:1.0', 'table')[0];
  if (!table) return [];
  const out = [];
  for (const row of all(table, 'table:1.0', 'table-row')) {
    const cells = [];
    for (const c of row.children) {
      const n = Math.min(+at(c, 'table:1.0', 'number-columns-repeated') || 1, 100 - cells.length),
        ps = all(c, 'text:1.0', 'p'),
        t = ps
          .map(p => p.textContent)
          .join('\n')
          .trim();
      let red = false;
      if (t) {
        const spans = ps.flatMap(p => all(p, 'text:1.0', 'span')).filter(x => x.textContent.trim()),
          own = color(at(c, 'table:1.0', 'style-name'));
        red = spans.length ? spans.some(s => isRed(color(at(s, 'text:1.0', 'style-name')) || own)) : isRed(own);
      }
      for (let i = 0; i < n; i++) cells.push({ t, red });
    }
    const times = Math.min(+at(row, 'table:1.0', 'number-rows-repeated') || 1, cells.some(c => c.t) ? 100 : 1);
    for (let i = 0; i < times && out.length < 20000; i++) out.push(cells);
  }
  return out;
}

// ---------- xls（BIFF8）----------
// OLE 複合檔裡的 Workbook 串流
function workbook(buf) {
  const D = new DataView(buf),
    U = new Uint8Array(buf),
    u32 = p => D.getUint32(p, true),
    bad = () => new Error('這個 xls 檔讀不懂，請在 Excel 另存成 .xlsx');
  if (buf.byteLength < 512 || u32(0) !== 0xe011cfd0) throw bad();
  const ss = 1 << D.getUint16(30, true),
    at = n => (n + 1) * ss,
    difat = [];
  for (let i = 0; i < 109; i++) difat.push(u32(76 + i * 4));
  for (let s = u32(68), n = u32(72); n-- > 0 && s < 0xfffffffa; s = u32(at(s) + ss - 4))
    for (let i = 0; i < ss / 4 - 1; i++) difat.push(u32(at(s) + i * 4));
  const fat = [];
  for (const s of difat.slice(0, u32(44))) for (let i = 0; i < ss / 4; i++) fat.push(u32(at(s) + i * 4));
  const chain = (start, next) => {
    const o = [];
    for (let s = start; s < 0xfffffffa; s = next[s]) {
      if (o.length > next.length) throw bad();
      o.push(s);
    }
    return o;
  };
  const join = (list, size, src, off) => {
    const o = new Uint8Array(list.length * size);
    list.forEach((s, i) => o.set(src.subarray(off(s), off(s) + size), i * size));
    return o;
  };
  const big = start => join(chain(start, fat), ss, U, at),
    dir = big(u32(48)),
    V = new DataView(dir.buffer),
    entries = [];
  for (let p = 0; p + 128 <= dir.length; p += 128)
    entries.push({
      name: new TextDecoder('utf-16le').decode(dir.subarray(p, p + Math.max(0, V.getUint16(p + 64, true) - 2))),
      start: V.getUint32(p + 116, true),
      size: V.getUint32(p + 120, true),
    });
  const w = entries.find(e => e.name === 'Workbook');
  if (!w) throw bad();
  if (w.size >= u32(56)) return big(w.start).subarray(0, w.size);
  const mini = big(entries[0].start),
    mf = big(u32(60)),
    M = new DataView(mf.buffer),
    next = Array.from({ length: mf.length / 4 }, (_, i) => M.getUint32(i * 4, true));
  return join(chain(w.start, next), 64, mini, s => s * 64).subarray(0, w.size);
}
// 共用字串表，跨紀錄接續時，字串中間的新段落開頭會多一個「寬窄」旗標
function sst(parts) {
  let k = 0,
    p = 8;
  const out = [],
    count = new DataView(parts[0].buffer, parts[0].byteOffset).getUint32(4, true);
  const byte = () => {
    while (p >= parts[k].length) {
      k++;
      p = 0;
      if (!parts[k]) throw new Error('xls 的字串表不完整');
    }
    return parts[k][p++];
  };
  const u16 = () => byte() | (byte() << 8),
    u32 = () => u16() + u16() * 65536;
  while (out.length < count) {
    let n = u16(),
      f = byte();
    const runs = f & 8 ? u16() : 0,
      ext = f & 4 ? u32() : 0;
    let s = '';
    while (n--) {
      if (p >= parts[k].length) {
        k++;
        p = 0;
        f = byte();
      }
      s += String.fromCharCode(f & 1 ? u16() : byte());
    }
    for (let i = runs * 4 + ext; i--;) byte();
    out.push(s);
  }
  return out;
}
export function readXLS(buf) {
  const W = workbook(buf),
    D = new DataView(W.buffer, W.byteOffset, W.byteLength),
    u16 = p => D.getUint16(p, true);
  const rec = p =>
    p + 4 <= W.length ? { id: u16(p), data: W.subarray(p + 4, p + 4 + u16(p + 2)), next: p + 4 + u16(p + 2), at: p + 4 } : null;
  let strings = [],
    sheet = -1;
  for (let r = rec(0); r && r.id !== 0x0a; r = rec(r.next)) {
    if (r.id === 0x809 && u16(r.at) !== 0x600) throw new Error('這個 xls 版本太舊，請在 Excel 另存成 .xlsx');
    if (r.id === 0x2f) throw new Error('這個 xls 有密碼保護，請取消密碼後再匯入');
    if (r.id === 0x85 && sheet < 0) sheet = D.getUint32(r.at, true);
    if (r.id === 0xfc) {
      const parts = [r.data];
      for (let c = rec(r.next); c && c.id === 0x3c; c = rec(c.next)) parts.push(c.data);
      strings = sst(parts);
    }
  }
  if (sheet < 0) throw new Error('xls 裡沒有工作表');
  const rows = [],
    put = (r, c, v) => {
      (rows[r] ||= [])[c] = v;
    };
  const rk = p => {
    const x = D.getInt32(p, true);
    let v;
    if (x & 2) v = x >> 2;
    else {
      const f = new DataView(new ArrayBuffer(8));
      f.setInt32(4, x & ~3, true);
      v = f.getFloat64(0, true);
    }
    return String(x & 1 ? v / 100 : v);
  };
  const str = p => {
    const n = u16(p),
      wide = W[p + 2] & 1;
    return new TextDecoder(wide ? 'utf-16le' : 'latin1').decode(W.subarray(p + 3, p + 3 + n * (wide ? 2 : 1)));
  };
  let pending = null;
  for (let r = rec(sheet); r && r.id !== 0x0a; r = rec(r.next)) {
    const p = r.at;
    if (r.id === 0xfd) put(u16(p), u16(p + 2), strings[D.getUint32(p + 6, true)] ?? '');
    else if (r.id === 0x203) put(u16(p), u16(p + 2), String(D.getFloat64(p + 6, true)));
    else if (r.id === 0x27e) put(u16(p), u16(p + 2), rk(p + 6));
    else if (r.id === 0xbd) for (let c = u16(p + 2), q = p + 4; q + 6 <= r.next - 2; q += 6, c++) put(u16(p), c, rk(q + 2));
    else if (r.id === 0x204) put(u16(p), u16(p + 2), str(p + 6));
    else if (r.id === 0x06) {
      if (u16(p + 12) !== 0xffff) put(u16(p), u16(p + 2), String(D.getFloat64(p + 6, true)));
      else if (W[p + 6] === 0) pending = [u16(p), u16(p + 2)];
    } else if (r.id === 0x207 && pending) {
      put(...pending, str(p));
      pending = null;
    }
  }
  return Array.from(rows, r => Array.from(r || [], v => v ?? ''));
}
