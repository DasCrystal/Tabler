/**
 * 課程資料來源：115 學年度第 1 學期全校修課資料表（每門課一列、16 個欄位）。
 *
 * 原型從靜態 JSON 讀取；正式版換成後端 API（依系所背景預載、比對資料版本 hash）時，
 * 只要換掉這個檔案，Model 與畫面都不用改。
 */

/**
 * @param {string|URL} url
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<any[][]>}
 */
export async function fetchCourseRows(url, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`課程資料讀取失敗（HTTP ${res.status}）`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error('課程資料格式不正確');
  return rows;
}
