/**
 * 彩蛋小遊戲的規則（Model）：亂數固定，結果可重現。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BeatGame, BreakoutGame, CatchGame, GAME_HINTS, GAMES, LensGame, MemoryGame, RoamGame, StackGame } from '../../src/js/model/games/index.js';
import { seededRandom } from './fixtures.js';

const FIELD = { width: 390, height: 700, top: 140 };

/** 記下遊戲回報的事件 */
function watch(game) {
  const events = [];
  game.subscribe(e => events.push(e.type));
  return events;
}

test('每一頁都有一款遊戲與玩法說明，跑一分鐘不出錯', () => {
  assert.deepEqual(Object.keys(GAMES).sort(), ['account', 'favs', 'folio', 'iclass', 'login', 'plan', 'query']);
  assert.deepEqual(Object.keys(GAME_HINTS).sort(), Object.keys(GAMES).sort());
  for (const [page, Game] of Object.entries(GAMES)) {
    const random = seededRandom(7);
    const game = new Game(FIELD, random);
    assert.equal(game.score, 0, page);
    for (let i = 0; i < 3600; i++) {
      const drag = i % 30 < 15 ? { x: random() * 20 - 10, y: random() * 20 - 10 } : null;
      game.update(1 / 60, drag);
      if (i % 45 === 0) game.tap(random() * FIELD.width, FIELD.top + random() * (FIELD.height - FIELD.top));
      if (i % 200 === 0) game.hold(i % 400 === 0);
    }
    assert.ok(Number.isInteger(game.score) && game.score >= 0, page);
  }
});

test('放大鏡找書：對準才得分並進入下一關，點錯扣 3 秒，時間到結束', () => {
  const game = new LensGame(FIELD, seededRandom(3));
  const events = watch(game);
  const book = game.items[game.target];
  game.lens.x = book.x + 200 > FIELD.width ? book.x - 200 : book.x + 200;
  const before = game.timeLeft;
  game.tap();
  assert.equal(game.timeLeft, before - 3);
  assert.equal(game.score, 0);

  game.lens.x = book.x;
  game.lens.y = book.y;
  game.tap();
  assert.equal(game.score, 1);
  assert.equal(game.level, 2);
  assert.equal(game.items.length, 16 + 2 * 5);

  game.update(game.timeLeft + 0.1, null);
  assert.ok(events.includes('end'));
});

test('疊資料夾：完全對齊寬度不變，偏一點變窄，完全沒疊到就結束', () => {
  const game = new StackGame(FIELD, seededRandom(1));
  const events = watch(game);
  const base = game.blocks[0];
  game.current.x = base.x + 3;
  game.tap();
  assert.equal(game.blocks[1].w, base.w, '差不到 6px 算完美');
  assert.equal(game.blocks[1].x, base.x);

  game.current.x = base.x + 40;
  game.tap();
  assert.equal(game.blocks[2].w, base.w - 40);
  assert.equal(game.score, 2);

  game.current.x = game.blocks[2].x + game.blocks[2].w;
  game.tap();
  assert.deepEqual(events.filter(e => e === 'end'), ['end']);
  assert.equal(game.blocks.length, 3);
});

test('翻牌配對：預覽時不能點，配對成功得分，配錯 1.1 秒後蓋回，全部配完進下一關', () => {
  const game = new MemoryGame(FIELD, seededRandom(5));
  const pairs = game.cards.length / 2;
  game.tap(game.cards[0].x, game.cards[0].y);
  assert.equal(game.selected.length, 0, '預覽中');
  game.update(game.preview + 0.01);

  const [a] = game.cards;
  const wrong = game.cards.find(c => c.name !== a.name);
  game.tap(a.x, a.y);
  game.tap(wrong.x, wrong.y);
  assert.equal(game.score, 0);
  game.update(1.2);
  assert.equal(a.want, 0);
  assert.equal(wrong.want, 0);

  for (const name of new Set(game.cards.map(c => c.name))) {
    for (const c of game.cards.filter(k => k.name === name)) game.tap(c.x, c.y);
  }
  assert.equal(game.score, pairs);
  game.update(0.5);
  assert.equal(game.level, 2);
  assert.equal(game.cards.length, (pairs + 1) * 2);
});

test('接課表：壞東西扣命，護盾擋下；護盾有冷卻；沒命就結束', () => {
  const game = new CatchGame(FIELD, seededRandom(2));
  const events = watch(game);
  game.spawn = 99;
  game.items = [{ l: 0, t: 0.99, bad: true }];
  game.update(0.1, null);
  assert.equal(game.lives, 2);

  game.tap();
  assert.equal(game.shield, 1.2);
  game.items = [{ l: 0, t: 0.99, bad: true }];
  game.update(0.1, null);
  assert.equal(game.lives, 2, '護盾擋下');
  game.update(1.2, null);
  game.tap();
  assert.equal(game.shield, 0, '冷卻中不能再開');

  game.items = [{ l: 0, t: 0.99, bad: false }];
  game.update(0.1, null);
  assert.equal(game.score, 1);
  game.items = [{ l: 0, t: 0.99, bad: true }, { l: 0, t: 0.99, bad: true }];
  game.update(0.1, null);
  assert.equal(game.lives, 0);
  assert.ok(events.includes('end'));
});

test('愛心節拍：圈剛好縮到時點擊得分，點錯扣一條命，漏掉也扣命', () => {
  const game = new BeatGame(FIELD, seededRandom(4));
  game.update(0.01);
  assert.equal(game.rings.length, 1);
  game.rings[0].age = game.duration;
  game.tap();
  assert.equal(game.score, 1);
  assert.equal(game.rings.length, 0);

  game.next = 0;
  game.update(0.01);
  game.tap();
  assert.equal(game.lives, 2, '太早');
  assert.equal(game.rings.length, 0, '點錯的圈消失');
  game.next = 99;
  game.update(0.01);
  assert.equal(game.lives, 2, '點錯只扣一條命');

  game.next = 0;
  game.update(0.01);
  game.next = 99;
  game.update(game.duration * 1.2);
  assert.equal(game.lives, 1, '漏掉的圈扣一條命');
});

test('漫遊吃鑰匙：吃完進下一關；長按放慢會消耗能量', () => {
  const game = new RoamGame(FIELD, seededRandom(6));
  game.hazards = [];
  const count = game.keys.length;
  for (const k of [...game.keys]) {
    game.player.x = k.x;
    game.player.y = k.y;
    game.hazards = [];
    game.update(0.001, null);
  }
  assert.equal(game.score, count);
  assert.equal(game.level, 2);

  game.hold(true);
  game.hazards = [];
  game.update(1, null);
  assert.ok(game.energy < 1);
  game.hold(false);
  game.update(1, null);
  assert.ok(game.energy > 0.5);
});

test('打磚塊：點一下發球，打到磚塊得分，漏接扣命，三次結束', () => {
  const game = new BreakoutGame(FIELD, seededRandom(8));
  const events = watch(game);
  game.update(0.016, { x: 30, y: 0 });
  assert.equal(game.ball.stuck, true);
  assert.equal(game.ball.x, game.paddle.x);
  game.tap();
  assert.equal(game.ball.stuck, false);
  const brick = game.bricks[0];
  Object.assign(game.ball, { x: brick.x, y: brick.y + brick.h / 2 + 6, vx: 0, vy: -10 });
  game.update(0.001, null);
  assert.equal(game.score, 1);
  assert.ok(!game.bricks.includes(brick));

  for (let i = 0; i < 3; i++) {
    game.tap();
    Object.assign(game.ball, { x: 5, y: FIELD.height + 30, vx: 0, vy: 10 });
    game.update(0.001, null);
  }
  assert.equal(game.lives, 0);
  assert.deepEqual(events.filter(e => e === 'end'), ['end']);
});
