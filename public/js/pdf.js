// 只為了讀行事曆 pdf：取出每段文字的位置和顏色，排回「年月、週次、日到六、備註」的格子。
// 支援 Excel、Word 這類軟體匯出的 pdf（有文字層、FlateDecode）；掃描成圖片的檔案讀不到。
const latin = new TextDecoder('latin1');
async function inflate(u8) {
  // 串流後面可能多一個換行，解壓器會抱怨，但內容已經出來了
  const r = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),
    parts = [];
  try {
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      parts.push(value);
    }
  } catch (e) {
    if (!parts.length) throw e;
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function objects(u8) {
  const s = latin.decode(u8),
    objs = new Map(),
    re = /(\d+)\s+0\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const from = re.lastIndex,
      st = s.indexOf('stream', from),
      end = s.indexOf('endobj', from);
    if (st >= 0 && st < end) {
      let a = st + 6;
      if (s[a] === '\r') a++;
      if (s[a] === '\n') a++;
      const dict = s.slice(from, st),
        len = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/),
        stop = len ? a + +len[1] : s.indexOf('endstream', a);
      objs.set(+m[1], { dict, raw: u8.subarray(a, stop) });
      re.lastIndex = stop;
    } else objs.set(+m[1], { dict: s.slice(from, end) });
  }
  const data = async o => (o?.raw ? latin.decode(/\/FlateDecode/.test(o.dict) ? await inflate(o.raw) : o.raw) : '');
  for (const o of [...objs.values()]) {
    if (!o.raw || !/\/Type\s*\/ObjStm/.test(o.dict)) continue;
    const t = await data(o),
      first = +o.dict.match(/\/First\s+(\d+)/)[1],
      head = t.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < head.length; i += 2)
      objs.set(head[i], { dict: t.slice(first + head[i + 1], i + 3 < head.length ? first + head[i + 3] : t.length) });
  }
  return { objs, data };
}
// 字典裡 /Key 的值：另一個物件的編號，或直接寫在裡面的 <<…>>
function sub(objs, dict, key) {
  const m = dict.match(new RegExp(`/${key}(?![A-Za-z0-9])\\s*`));
  if (!m) return '';
  const rest = dict.slice(m.index + m[0].length),
    ref = rest.match(/^(\d+)\s+0\s+R/);
  if (ref) return objs.get(+ref[1])?.dict || '';
  if (!rest.startsWith('<<')) return '';
  for (let i = 0, deep = 0; i < rest.length - 1; i++) {
    if (rest[i] === '<' && rest[i + 1] === '<') {
      deep++;
      i++;
    } else if (rest[i] === '>' && rest[i + 1] === '>') {
      i++;
      if (!--deep) return rest.slice(0, i + 1);
    }
  }
  return '';
}
const uni = h => String.fromCharCode(...(h.match(/.{4}/g) || []).map(x => parseInt(x, 16)));
function cmap(t) {
  const map = new Map();
  for (const b of t.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of b[1].matchAll(/<(\w+)>\s*<(\w+)>/g)) map.set(parseInt(m[1], 16), uni(m[2]));
  for (const b of t.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const m of b[1].matchAll(/<(\w+)>\s*<(\w+)>\s*(<\w+>|\[[^\]]*\])/g)) {
      const a = parseInt(m[1], 16),
        z = parseInt(m[2], 16),
        list = m[3].startsWith('[') ? [...m[3].matchAll(/<(\w+)>/g)].map(x => uni(x[1])) : null,
        start = uni(m[3].replace(/[<>]/g, ''));
      for (let c = a; c <= z && c - a < 5000; c++)
        map.set(c, list ? list[c - a] || '' : start.slice(0, -1) + String.fromCharCode(start.charCodeAt(start.length - 1) + c - a));
    }
  return map;
}
// 內容串流的記號：數字、名稱、字串、陣列、運算子
const TOKEN = /\((?:\\[\s\S]|[^\\)])*\)|<<|>>|<[0-9A-Fa-f\s]*>|\[|\]|\/[^\s/\[\]()<>]*|[-+]?\d*\.?\d+|[A-Za-z'"*]+/g;
function runs(content, fonts) {
  const out = [];
  let args = [],
    stack = [],
    g = { red: false },
    font = null,
    size = 0,
    tm = [1, 0, 0, 1, 0, 0],
    lm = tm,
    lead = 0,
    arr = null;
  const move = (x, y) => {
    lm = [lm[0], lm[1], lm[2], lm[3], lm[4] + x * lm[0] + y * lm[2], lm[5] + x * lm[1] + y * lm[3]];
    tm = lm;
  };
  const decode = s => {
    let bytes;
    if (s[0] === '<')
      bytes = (
        s
          .slice(1, -1)
          .replace(/\s/g, '')
          .match(/.{1,2}/g) || []
      ).map(h => parseInt(h.padEnd(2, '0'), 16));
    else
      bytes = [
        ...s
          .slice(1, -1)
          .replace(/\\([0-7]{1,3}|[\s\S])/g, (_, c) =>
            /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] ?? c),
          ),
      ].map(c => c.charCodeAt(0));
    let t = '';
    if (font?.wide) for (let i = 0; i + 1 < bytes.length; i += 2) t += font.map.get((bytes[i] << 8) | bytes[i + 1]) ?? '';
    else for (const b of bytes) t += font?.map.get(b) ?? String.fromCharCode(b);
    return t;
  };
  const show = parts => {
    const t = parts.map(decode).join(''),
      k = Math.hypot(tm[0], tm[1]) * size;
    if (!t.trim()) return;
    const w = [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.5), 0) * k;
    out.push({ t: t.trim(), x: tm[4], y: tm[5], w, size: k, red: g.red });
    tm = [tm[0], tm[1], tm[2], tm[3], tm[4] + w, tm[5]];
  };
  const red = v => v.length === 3 && v[0] > 0.75 && v[1] < 0.25 && v[2] < 0.25;
  for (const [tk] of content.matchAll(TOKEN)) {
    if (tk === '[') {
      arr = [];
      continue;
    }
    if (tk === ']') {
      args.push(arr || []);
      arr = null;
      continue;
    }
    if (tk[0] === '(' || (tk[0] === '<' && tk !== '<<') || tk[0] === '/' || /^[-+.\d]/.test(tk)) {
      const v = /^[-+.\d]/.test(tk) ? Number(tk) : tk;
      if (arr) {
        if (typeof v === 'string') arr.push(v);
      } else args.push(v);
      continue;
    }
    const n = args.filter(a => typeof a === 'number');
    if (tk === 'q') stack.push({ ...g });
    else if (tk === 'Q') g = stack.pop() || g;
    else if (tk === 'rg' || tk === 'sc' || tk === 'scn') g.red = red(n);
    else if (tk === 'g') g.red = false;
    else if (tk === 'k') g.red = n[0] < 0.25 && n[1] > 0.75 && n[2] > 0.75 && n[3] < 0.25;
    else if (tk === 'BT') tm = lm = [1, 0, 0, 1, 0, 0];
    else if (tk === 'Tf') {
      font = fonts.get(String(args[0]).slice(1));
      size = n[0];
    } else if (tk === 'Tm') tm = lm = n;
    else if (tk === 'Td' || tk === 'TD') {
      if (tk === 'TD') lead = -n[1];
      move(n[0], n[1]);
    } else if (tk === 'TL') lead = n[0];
    else if (tk === 'T*') move(0, -lead);
    else if (tk === 'Tj') show([args[args.length - 1]]);
    else if (tk === 'TJ') show(args[args.length - 1] || []);
    args = [];
  }
  return out;
}
// 把一頁的文字排成格子。欄的位置照「日一二三四五六」那一列量
function toGrid(list) {
  list.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const r of list) {
    const l = lines[lines.length - 1];
    if (l && l.y - r.y < 2) l.items.push(r);
    else lines.push({ y: r.y, items: [r] });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  let cols = null;
  const out = [];
  for (const l of lines) {
    const all = l.items.map(r => r.t).join(''),
      head = l.items.filter(r => r.t.length === 1 && '日一二三四五六'.includes(r.t)),
      from = head.findIndex(r => r.t === '日');
    if (/行事曆/.test(all)) {
      out.push([{ t: all, red: false }]);
      continue;
    }
    const cells = Array.from({ length: 10 }, () => ({ t: '', red: false }));
    const put = (i, r) => {
      const c = cells[i];
      c.t += r.t;
      c.red ||= r.red;
    };
    if (from >= 0 && head.length - from >= 7) {
      cols = head.slice(from, from + 7).map(r => r.x + r.w / 2);
      head.slice(from, from + 7).forEach((r, i) => put(2 + i, r));
      out.push(cells);
      continue;
    }
    if (!cols) continue;
    const step = (cols[6] - cols[0]) / 6;
    for (const r of l.items) {
      const mid = r.x + r.w / 2;
      if (r.x > cols[6] + step * 0.3 && mid > cols[6] + step * 0.45) put(9, r);
      else if (mid < cols[0] - step / 2) put(mid > cols[0] - step * 1.5 ? 1 : 0, r);
      else put(2 + Math.max(0, Math.min(6, Math.round((mid - cols[0]) / step))), r);
    }
    out.push(cells);
  }
  return out;
}
export async function readPDF(buf) {
  const u8 = new Uint8Array(buf);
  if (latin.decode(u8.subarray(0, 5)) !== '%PDF-') throw new Error('這不是有效的 pdf 檔');
  const { objs, data } = await objects(u8),
    root = [...objs.values()].find(o => /\/Type\s*\/Pages(?![A-Za-z])/.test(o.dict) && !/\/Parent/.test(o.dict));
  const pages = [],
    walk = (d, res, depth) => {
      const own = sub(objs, d, 'Resources') || res,
        kids = d.match(/\/Kids\s*\[([^\]]*)\]/);
      if (kids && depth < 20) for (const m of kids[1].matchAll(/(\d+)\s+0\s+R/g)) walk(objs.get(+m[1])?.dict || '', own, depth + 1);
      else if (pages.length < 20) pages.push({ d, res: own });
    };
  if (!root) throw new Error('這個 pdf 讀不懂，請改用 ods 檔');
  walk(root.dict, '', 0);
  const rows = [];
  for (const p of pages) {
    const fonts = new Map();
    for (const m of sub(objs, p.res, 'Font').matchAll(/\/([^\s/<>\[\]]+)\s+(\d+)\s+0\s+R/g)) {
      const f = objs.get(+m[2])?.dict || '',
        u = f.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
      fonts.set(m[1], { wide: /\/Type0/.test(f), map: u ? cmap(await data(objs.get(+u[1]))) : new Map() });
    }
    const c = p.d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+0\s+R)/)?.[1] || '';
    let text = '';
    for (const m of c.matchAll(/(\d+)\s+0\s+R/g)) {
      const o = objs.get(+m[1]);
      text += o?.raw ? await data(o) : '';
      if (!o?.raw) for (const n of (o?.dict || '').matchAll(/(\d+)\s+0\s+R/g)) text += await data(objs.get(+n[1]));
    }
    rows.push(...toGrid(runs(text, fonts)));
  }
  return rows;
}
