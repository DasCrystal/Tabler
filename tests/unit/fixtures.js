/**
 * 測試共用：讀真正的課程資料、建立一組記憶體版本的 Model。
 */
import { readFileSync } from 'node:fs';
import { createMemoryStore } from '../../src/js/infra/storage.js';
import { CourseCatalog } from '../../src/js/model/CourseCatalog.js';
import { DEMO_ICLASS } from '../../src/js/model/demo/iclass.js';
import { DEMO_PORTFOLIO } from '../../src/js/model/demo/portfolio.js';
import { DEMO_REQUIREMENTS, DEMO_STUDENT, demoFavorites, demoPassedNames, demoPlans } from '../../src/js/model/demo/student.js';
import { EggScores } from '../../src/js/model/EggScores.js';
import { Favorites } from '../../src/js/model/Favorites.js';
import { GraduationAudit } from '../../src/js/model/GraduationAudit.js';
import { IClassFeed } from '../../src/js/model/IClassFeed.js';
import { PatternDirection } from '../../src/js/model/PatternDirection.js';
import { PlanBook } from '../../src/js/model/PlanBook.js';
import { PortfolioDirectory } from '../../src/js/model/PortfolioDirectory.js';
import { SearchCriteria } from '../../src/js/model/SearchCriteria.js';
import { Session } from '../../src/js/model/Session.js';
import { UiState } from '../../src/js/model/UiState.js';

export const ROWS = JSON.parse(readFileSync(new URL('../../src/data/courses.json', import.meta.url), 'utf8'));

let catalog;
/** 全校課程目錄（共用一份，唯讀） */
export function realCatalog() {
  catalog = catalog || new CourseCatalog(ROWS);
  return catalog;
}

/**
 * 一組和 main.js 相同的 Model，存檔用記憶體。
 * @param {{loggedIn?: boolean, plans?: Record<string, string[]>, favs?: string[], store?: any}} [o]
 */
export function makeModels({ loggedIn = true, plans, favs, store = createMemoryStore() } = {}) {
  const cat = realCatalog();
  const session = new Session(DEMO_STUDENT, { loggedIn });
  const passed = demoPassedNames(cat);
  return {
    catalog: cat,
    session,
    criteria: new SearchCriteria(),
    plans: new PlanBook(cat, { plans: plans ?? demoPlans(cat), active: '方案 A' }),
    favorites: new Favorites(cat, favs ?? demoFavorites(cat, passed)),
    audit: new GraduationAudit({ requirements: DEMO_REQUIREMENTS, passedCourseNames: passed, homeDeptCode: DEMO_STUDENT.deptCode, session }),
    ui: new UiState(),
    iclass: new IClassFeed(DEMO_ICLASS),
    portfolio: new PortfolioDirectory(DEMO_PORTFOLIO),
    pattern: new PatternDirection(store),
    eggScores: new EggScores(store),
    store,
  };
}

/** 找一門課（課名＋班級的一部分＋開課單位） */
export function course(name, cls = '', dept = '11140') {
  const c = realCatalog().all().find(x => x.name === name && x.className.includes(cls) && x.deptCode === dept);
  if (!c) throw new Error(`找不到 ${name} ${cls}`);
  return c;
}

/** 固定的亂數（測試遊戲用） */
export function seededRandom(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
