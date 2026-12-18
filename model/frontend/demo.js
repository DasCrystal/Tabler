/**
 * 示範資料：第一次打開、或在帳號頁「還原示範資料」時使用。
 * 學生是護理系四技二年級的林小安；課程是 115-1 的真實資料（在後端資料庫），
 * 修課紀錄、iClass 待辦與學習歷程是虛構的。
 */

/** 示範課表與收藏屬於這個學期 */
export const DEMO_TERM = '1151';

export const DEMO_PROFILE = Object.freeze({
  role: 'student',
  name: '林小安',
  studentId: '111123045',
  dept: '11140',
  grade: 2,
  className: '護四二Ａ',
});

/** 修課紀錄：一年級的課都算修過 */
export const DEMO_RECORD = Object.freeze({
  passed: ['性別與健康照護', '英文一', '英語聽講練習一', '英文二', '英語聽講練習二', '進階英文', '高階英文', '人類發展學',
    '化學', '化學實驗', '心理學', '國文一', '國文一_外籍生基礎中文', '解剖學', '解剖學實驗', '資訊素養與網路運用',
    '藝術文化史', '關懷與溝通', '體育-基本運動素養'],
  requirements: [
    { category: '專業必修', have: 30, need: 84 },
    { category: '專業選修', have: 2, need: 16 },
    { category: '通識', have: 14, need: 30 },
    { category: '自由選修', have: 4, need: 10 },
  ],
});

/** 病理學、藥理學、基本護理學與實作（二Ａ）、身體評估與實作（二Ｂ，和基本護理學衝堂）、環境教育 */
export const DEMO_PLAN = Object.freeze(['111400049012A0', '111400050012A0', '111400394012A0', '111400303012B0', '111400021012A0']);

/** 流行病學、生死學、家庭與婚姻 */
export const DEMO_FAVORITES = Object.freeze(['11140003401330', '11140003901331', '11140028501332']);

/** iClass 待辦：days 是距離今天幾天截止 */
export const DEMO_TODOS = Object.freeze([
  { id: 't1', title: '個案報告 第 2 次繳交', course: '護理倫理學', kind: '作業', days: 1 },
  { id: 't2', title: '第 10 週線上測驗', course: '解剖生理學', kind: '測驗', days: 3 },
  { id: 't3', title: '健康促進方案計畫書', course: '健康促進概論', kind: '作業', days: 6 },
  { id: 't4', title: '實驗課安全須知回覆', course: '微生物及免疫學', kind: '討論', days: 9 },
  { id: 't5', title: '期末小組報告分工表', course: '護理學導論', kind: '作業', days: 12 },
  { id: 't6', title: '第 12 週課後問卷', course: '普通心理學', kind: '問卷', days: 15 },
]);

/** iClass 課程公告：days 是幾天前 */
export const DEMO_NOTICES = Object.freeze([
  { course: '解剖生理學', text: '第 11 週實驗課改到 G305', days: 1 },
  { course: '護理倫理學', text: '個案報告評分標準已上傳', days: 2 },
  { course: '普通心理學', text: '期末考範圍公告', days: 4 },
]);

export const DEMO_PORTFOLIO = Object.freeze({
  goals: [
    { title: '服務學習', have: 18, need: 36, unit: '小時' },
    { title: '護理技能檢核', have: 7, need: 12, unit: '項' },
    { title: '英文能力', have: 0, need: 1, unit: '項' },
  ],
  certificates: [
    { title: 'BLS 基本救命術', note: '115 年 3 月取得，118 年 3 月到期' },
    { title: 'CPR+AED 訓練證明', note: '114 年 10 月' },
  ],
  records: [
    { title: '社區長者健康篩檢志工', note: '服務學習　6 小時　11/30' },
    { title: '導師晤談', note: '學習輔導　11/12' },
  ],
});
