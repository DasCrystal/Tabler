/**
 * 使用者資料的存取（Repository）：登入狀態、收藏、預選方案、聯絡信箱。
 *
 * 沿用重構前的儲存鍵與格式 { user: 's'|null, favs, plans, plan }，
 * 舊版存下的收藏與課表照樣讀得到；聯絡信箱是新增的欄位。
 */
export const USER_DATA_KEY = 'dabiaoge-proto-v4';

/**
 * @typedef {object} UserData
 * @property {boolean} loggedIn
 * @property {string[]|null} favs null 表示第一次使用
 * @property {Record<string, string[]>|null} plans
 * @property {string|null} plan
 * @property {string|null} email
 */

export class UserDataStore {
  #store;

  /** @param {import('../infra/storage.js').KeyValueStore} store */
  constructor(store) {
    this.#store = store;
  }

  /** @returns {UserData} */
  load() {
    const saved = this.#store.read(USER_DATA_KEY, null);
    if (!saved || typeof saved !== 'object') {
      return { loggedIn: true, favs: null, plans: null, plan: null, email: null };
    }
    return {
      loggedIn: saved.user !== null,
      favs: Array.isArray(saved.favs) ? saved.favs : [],
      plans: saved.plans && typeof saved.plans === 'object' ? saved.plans : null,
      plan: typeof saved.plan === 'string' ? saved.plan : null,
      email: typeof saved.email === 'string' ? saved.email : null,
    };
  }

  /**
   * @param {object} models
   * @param {import('./Session.js').Session} models.session
   * @param {import('./Favorites.js').Favorites} models.favorites
   * @param {import('./PlanBook.js').PlanBook} models.plans
   */
  save({ session, favorites, plans }) {
    const { plans: all, plan } = plans.toJSON();
    this.#store.write(USER_DATA_KEY, {
      user: session.isLoggedIn ? 's' : null,
      favs: favorites.ids(),
      plans: all,
      plan,
      email: session.email,
    });
  }

  /**
   * Model 一有變更就存檔。
   * @param {Parameters<UserDataStore['save']>[0]} models
   * @returns {() => void} 停止自動存檔
   */
  autoSave(models) {
    const save = () => this.save(models);
    const offs = [models.session, models.favorites, models.plans].map(m => m.subscribe(save));
    return () => offs.forEach(off => off());
  }
}
