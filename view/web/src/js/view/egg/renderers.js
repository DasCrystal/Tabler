/**
 * 七款彩蛋遊戲的畫法。每個函式只讀遊戲狀態（Model 的公開欄位），不改動它。
 *
 * @typedef {import('./painter.js').Painter} Painter
 */

/**
 * 查課：放大鏡找書。靠近放大鏡的圖示會放大，書只在放大鏡下才看得出來。
 * @param {Painter} c
 * @param {import('../../model/games/LensGame.js').LensGame} s
 */
function drawLens(c, s) {
  const { x: lx, y: ly } = s.lens;
  s.items.forEach((it, i) => {
    const d = Math.hypot(it.x - lx, it.y - ly);
    const k = Math.max(0, 1 - d / s.radius);
    const base = 14 + it.z * 14;
    c.icon(k > 0 && i === s.target ? 'book' : 'doc', it.x, it.y, base * (1 + 1.7 * k), { a: 0.3 + 0.35 * it.z + 0.4 * k });
  });
  c.icon('search', lx + 4, ly + 4, 72, { a: 0.95 });
  for (let i = 0; i < Math.ceil(s.timeLeft / 2); i++) c.icon('clock', 18 + i * 17, c.top - 12, 15, { a: 0.8 });
  if (s.flash > 0) c.icon('x', lx, ly, 60 + s.flash * 40, { a: s.flash });
}

/**
 * 課表：透視車道。遠處的小、近處的大。
 * @param {Painter} c
 * @param {import('../../model/games/CatchGame.js').CatchGame} s
 */
function drawCatch(c, s) {
  const proj = (l, t) => {
    const k = 0.2 + 0.8 * t;
    return { x: c.W / 2 + l * s.laneWidth * k, y: c.top + 40 + (c.H * 0.84 - c.top - 40) * Math.pow(t, 1.5), s: 14 + 56 * t };
  };
  [...s.items].sort((a, b) => a.t - b.t).forEach(it => {
    const p = proj(it.l, it.t);
    c.icon(it.bad ? 'calMinus' : 'calPlus', p.x, p.y, p.s, { a: 0.35 + 0.65 * it.t });
  });
  const p = proj(s.lane, 1);
  if (s.shield > 0) c.icon('cal', p.x, p.y, 92, { a: 0.3 + 0.2 * Math.sin(s.shield * 18) });
  c.icon('cal', p.x, p.y, 62, { a: s.hit > 0 ? 0.4 : 1, rot: Math.sin(s.hit * 30) * 0.15 });
  c.lives(s.lives);
  if (s.cooldown <= 0) c.icon('check', 20, c.top - 12, 16, { a: 0.8 });
}

/**
 * 最愛：外圈縮向愛心。
 * @param {Painter} c
 * @param {import('../../model/games/BeatGame.js').BeatGame} s
 */
function drawBeat(c, s) {
  s.rings.forEach(r => {
    const ratio = 1 + 2.4 * Math.max(0, 1 - r.age / s.duration);
    c.icon('heart', r.x, r.y, 46, { fill: true, a: 0.85 });
    c.icon('heart', r.x, r.y, 46 * ratio, { a: 0.25 + 0.45 / ratio });
  });
  s.bursts.forEach(f => c.icon('heart', f.x, f.y, 46 + (1 - f.t / 0.5) * 70, { fill: true, a: f.t / 0.5 }));
  c.lives(s.lives);
}

/**
 * 帳號：由遠到近排序後畫，近的蓋住遠的。
 * @param {Painter} c
 * @param {import('../../model/games/RoamGame.js').RoamGame} s
 */
function drawRoam(c, s) {
  const p = s.player;
  const all = [...s.keys.map(k => ({ ...k, n: 'key' })), ...s.hazards.map(h => ({ ...h, n: 'x' })), { x: p.x, y: p.y, n: 'user' }].sort((a, b) => a.y - b.y);
  all.forEach(o => {
    const size = (o.n === 'user' ? 46 : 34) * s.perspective(o.y);
    c.icon(o.n, o.x, o.y, size, { a: o.n === 'user' && s.invincible > 0 ? 0.4 + 0.3 * Math.sin(s.invincible * 30) : 1 });
  });
  c.lives(s.lives);
  for (let i = 0; i < 5; i++) c.icon('clock', 18 + i * 17, c.top - 12, 15, { a: s.energy > (i + 0.5) / 5 ? 0.9 : 0.2 });
}

/**
 * iClass：翻牌。用水平縮放做出翻面。
 * @param {Painter} c
 * @param {import('../../model/games/MemoryGame.js').MemoryGame} s
 */
function drawMemory(c, s) {
  s.cards.forEach(k => {
    const sx = Math.abs(Math.cos(k.flip * Math.PI));
    const up = k.flip > 0.5;
    c.icon(up ? k.name : 'square', k.x, k.y, k.s * 0.72, { sx: Math.max(0.04, sx), a: k.matched ? 0.25 : up ? 1 : 0.7 });
  });
}

/**
 * e-profolio：疊起來的資料夾，鏡頭跟著往上。
 * @param {Painter} c
 * @param {import('../../model/games/StackGame.js').StackGame} s
 */
function drawStack(c, s) {
  const bh = s.blockHeight;
  s.blocks.forEach((b, i) => {
    const y = s.rowY(i) + s.camera;
    if (y > -60 && y < c.H + 60) c.rect('folder', b.x, y, b.w * 1.43, bh * 1.75, 0.45 + 0.55 * Math.min(1, (i + 1) / s.blocks.length));
  });
  c.rect('folder', s.current.x, s.rowY(s.blocks.length) + s.camera, s.current.w * 1.43, bh * 1.75, 0.9);
}

/**
 * 登入：磚塊、擋板、球。
 * @param {Painter} c
 * @param {import('../../model/games/BreakoutGame.js').BreakoutGame} s
 */
function drawBreakout(c, s) {
  s.bricks.forEach(b => {
    const k = 0.82 + b.r * 0.03;
    c.icon('doc', b.x, b.y, b.h * 1.15 * k, { a: 0.5 + 0.1 * Math.min(5, b.r) });
  });
  const pad = s.paddle;
  for (let i = 0; i < 4; i++) c.icon('swap', pad.x - pad.w / 2 + pad.w / 8 + i * pad.w / 4, s.paddleY, 28, { a: 0.95 });
  c.icon('clock', s.ball.x, s.ball.y, 22);
  c.lives(s.lives);
}

/** 每頁的遊戲畫法 */
export const RENDERERS = Object.freeze({
  query: drawLens,
  plan: drawCatch,
  favs: drawBeat,
  account: drawRoam,
  iclass: drawMemory,
  folio: drawStack,
  login: drawBreakout,
});
