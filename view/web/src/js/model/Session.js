import { Observable } from '../core/Observable.js';

/**
 * @typedef {object} Student 學生學籍資料
 * @property {string} id 學號
 * @property {string} name
 * @property {string} dept 系所
 * @property {string} deptCode 系所代碼前兩碼
 * @property {string} sys 學制
 * @property {number} grade
 * @property {string} cls 班級
 * @property {string} email 預設聯絡信箱
 */

/** @typedef {{ok: true}|{ok: false, error: string}} Result */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * 登入狀態與個人帳號（UC-01 登入與管理個人帳號）。
 * 原型不連線學校帳號：任何密碼都會登入示範學生。
 */
export class Session extends Observable {
  /** @type {Student} */ #student;
  /** @type {Student|null} */ #user;
  #email;

  /**
   * @param {Student} student 示範學生
   * @param {{loggedIn?: boolean, email?: string}} [saved]
   */
  constructor(student, { loggedIn = true, email } = {}) {
    super();
    this.#student = student;
    this.#user = loggedIn ? student : null;
    this.#email = typeof email === 'string' && email ? email : student.email;
  }

  /** 示範學生（登入頁預先填好學號） */
  get student() {
    return this.#student;
  }

  /** 目前登入的學生；訪客為 null */
  get user() {
    return this.#user;
  }

  get isLoggedIn() {
    return this.#user !== null;
  }

  /** 聯絡信箱（課程異動通知寄到這裡） */
  get email() {
    return this.#email;
  }

  /**
   * @param {string} id 學號或教職員編號
   * @param {string} password
   * @returns {Result}
   */
  login(id, password) {
    if (!String(id).trim()) return { ok: false, error: '請輸入學號或教職員編號' };
    if (!password) return { ok: false, error: '請輸入密碼' };
    this.#user = this.#student;
    this.notify({ type: 'session' });
    return { ok: true };
  }

  /** 以訪客身分查課 */
  continueAsGuest() {
    this.#user = null;
    this.notify({ type: 'session' });
  }

  logout() {
    this.#user = null;
    this.notify({ type: 'session' });
  }

  /**
   * @param {string} value
   * @returns {Result}
   */
  updateEmail(value) {
    const email = String(value).trim();
    if (!EMAIL.test(email)) return { ok: false, error: '信箱格式不正確，例如 name@example.com' };
    this.#email = email;
    this.notify({ type: 'email' });
    return { ok: true };
  }

  /**
   * 檢查並修改密碼（原型不會真的變更）。新密碼至少 8 碼，含英文與數字。
   * @param {string} current
   * @param {string} next
   * @param {string} confirm
   * @returns {Result}
   */
  changePassword(current, next, confirm) {
    const error = !current ? '請輸入目前密碼'
      : next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next) ? '新密碼需至少 8 碼，並包含英文與數字'
        : next !== confirm ? '兩次輸入的新密碼不一致'
          : next === current ? '新密碼不能與目前密碼相同'
            : '';
    return error ? { ok: false, error } : { ok: true };
  }
}
