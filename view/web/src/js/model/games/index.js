import { BeatGame } from './BeatGame.js';
import { BreakoutGame } from './BreakoutGame.js';
import { CatchGame } from './CatchGame.js';
import { LensGame } from './LensGame.js';
import { MemoryGame } from './MemoryGame.js';
import { RoamGame } from './RoamGame.js';
import { StackGame } from './StackGame.js';

/** 每頁一款遊戲 */
export const GAMES = Object.freeze({
  query: LensGame,
  plan: CatchGame,
  favs: BeatGame,
  account: RoamGame,
  iclass: MemoryGame,
  folio: StackGame,
  login: BreakoutGame,
});

/** 副標題的一句玩法說明 */
export const GAME_HINTS = Object.freeze({
  query: '滑動帶著放大鏡移動，找到書後點一下它',
  plan: '左右滑動帶著課表移動，點一下開護盾',
  favs: '圈縮到愛心大小時點一下',
  account: '滑動帶著人移動吃鑰匙，原地長按放慢危險',
  iclass: '點兩張牌，找出相同圖示',
  folio: '點一下放下資料夾，越疊越高',
  login: '左右滑動帶著擋板移動，點一下發球',
});

export { BeatGame, BreakoutGame, CatchGame, LensGame, MemoryGame, RoamGame, StackGame };
