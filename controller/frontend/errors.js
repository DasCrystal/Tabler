/**
 * Controller 的錯誤格式：後端走 HTTPS 回的錯誤、前端 Model 丟出的錯誤，
 * 以及連不上、太久沒回應，到了 View 都是同一種 ControllerError。
 * code 的種類見 controller/protocol/openapi.yaml 的 components.schemas.Error。
 */
export class ControllerError extends Error {
  /**
   * @param {{code: string, message: string, fields?: Record<string, string>, status?: number}} detail
   */
  constructor({ code, message, fields = {}, status = 0 }) {
    super(message);
    this.name = 'ControllerError';
    /** @type {string} */
    this.code = code;
    /** @type {Record<string, string>} 哪個欄位有什麼問題 */
    this.fields = fields;
    /** @type {number} HTTP 狀態碼；在 App 裡回答的操作為 0 */
    this.status = status;
  }

  toJSON() {
    const error = { code: this.code, message: this.message };
    if (Object.keys(this.fields).length) error.fields = this.fields;
    return { error };
  }
}

const STATUS = {
  invalid: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  unsupported: 415,
  locked: 423,
  internal: 500,
  unavailable: 503,
};

/** 前端 Model 丟出錯誤的捷徑：fail('invalid', '說明', { 欄位: '問題' }) */
export function fail(code, message, fields) {
  return new ControllerError({ code, message, fields, status: STATUS[code] || 0 });
}

/** 把任何例外轉成 ControllerError（程式錯誤一律當成 internal，不把細節給使用者看）。 */
export function asControllerError(e) {
  if (e instanceof ControllerError) return e;
  if (e && typeof e === 'object' && typeof e.code === 'string' && typeof e.message === 'string' && STATUS[e.code]) {
    return new ControllerError({ code: e.code, message: e.message, fields: e.fields || {}, status: e.status || STATUS[e.code] });
  }
  console.error(e);
  return new ControllerError({ code: 'internal', message: '程式出了點問題，請重新整理後再試一次', status: 500 });
}
