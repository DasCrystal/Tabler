/**
 * 代碼表與查詢選項（原系統的學期、系所、學制、年級、課別）。
 */

/** 目前資料的學期 */
export const TERM = '115-1';
export const TERM_NAME = '115 學年度第 1 學期';

/** 課程列表的更新日期（原型暫用建置日，正式版由資料表帶入） */
export const DATA_UPDATED = '2026/11/14';

/** 系所代碼前兩碼 → 系所名稱 */
export const DEPARTMENT_NAMES = Object.freeze({
  11: '護理系', 13: '高齡健康照護系', '1C': '助產及婦女健康照護系', '1D': '醫護教育暨數位學習系',
  20: '健康科技學院', 21: '健康事業管理系', 22: '資訊管理系', 23: '休閒產業與健康促進系', 24: '長期照護系',
  25: '語言治療與聽力學系', 31: '嬰幼兒保育系', 32: '運動保健系', 33: '生死與健康心理諮商系',
  41: '高齡健康照護系（技優）', 42: '人工智慧與健康大數據研究所（學士）', 43: '人工智慧與健康大數據研究所',
});

/** 系所代碼第 4 碼 → 學制 */
export const SYSTEM_NAMES = Object.freeze({
  1: '二專', 2: '二技', 3: '二技（三年制）', 4: '四技', 5: '學士後', 6: '碩士班', 7: '博士班', 8: '學位學程', 9: '學士後',
});

/** 查詢條件的選項（系所的選項由課程目錄提供） */
export const FILTER_OPTIONS = Object.freeze({
  term: Object.freeze([TERM]),
  sys: Object.freeze(['四技', '二技', '二技（三年制）', '二專', '學士後', '碩士班', '博士班', '學位學程']),
  grade: Object.freeze(['1 年級', '2 年級', '3 年級', '4 年級']),
  type: Object.freeze(['專業必修', '專業選修', '通識必修', '通識選修']),
});

/** 查詢條件的名稱 */
export const FILTER_LABELS = Object.freeze({ term: '學期', dept: '系所', sys: '學制', grade: '年級', type: '課別' });

/** 排序方式 */
export const SORT_OPTIONS = Object.freeze([
  ['name', '名稱'], ['grad', '門檻貢獻'], ['time', '上課時段'], ['count', '修課人數少'], ['credits', '學分多'],
]);
