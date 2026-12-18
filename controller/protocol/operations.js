// 這個檔案由 controller/protocol/openapi.yaml 產生，請不要手動修改。
// 重新產生：go generate ./controller/protocol
//
// model：backend 走 HTTPS；frontend 在 App 裡呼叫前端 Model。
// safe：不會改資料。offline：離線時可以回最近一次的結果。

export const operations = Object.freeze({
  getAnnouncement: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/announcements/{id}', safe: true, offline: true }), // 一則已發布的公告
  login: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/auth/login', safe: false, offline: false }), // yggdrasil 或 poster 登入；成功時設定 HttpOnly Cookie
  logout: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/auth/logout', safe: false, offline: false }), // 登出這個裝置
  getMe: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/auth/me', safe: true, offline: false }), // 目前登入的帳號
  changePassword: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/auth/password', safe: false, offline: false }), // 修改自己的密碼（會登出其他裝置）
  resetPassword: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/accounts/{id}/reset-password', safe: false, offline: false }), // 重設密碼：產生新的臨時密碼並登出那個帳號
  updateAccount: Object.freeze({ model: 'backend', method: 'PATCH', path: '/api/v1/console/accounts/{id}', safe: false, offline: false }), // 修改名稱、單位，或停用與啟用（停用要寫原因）
  listAccounts: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/console/accounts', safe: true, offline: false }), // 所有 yggdrasil 與 poster 帳號
  createAccount: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/accounts', safe: false, offline: false }), // 新增帳號，回傳只顯示一次的臨時密碼
  setAnnouncementStatus: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/announcements/{id}/status', safe: false, offline: false }), // 發布、收回、封存；yggdrasil 可以下架（要寫原因）與置頂
  deleteAnnouncement: Object.freeze({ model: 'backend', method: 'DELETE', path: '/api/v1/console/announcements/{id}', safe: false, offline: false }), // 刪除草稿
  updateAnnouncement: Object.freeze({ model: 'backend', method: 'PUT', path: '/api/v1/console/announcements/{id}', safe: false, offline: false }), // 修改自己的公告（rev 是讀到的版本，別人先改過會回 409）
  listConsoleAnnouncements: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/console/announcements', safe: true, offline: false }), // poster 看自己的公告；yggdrasil 看全部
  createAnnouncement: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/announcements', safe: false, offline: false }), // 新增公告；publish 為真時直接發布
  getAuditLog: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/console/audit-log', safe: true, offline: false }), // 異動紀錄（新的在前；before 往前翻頁）
  commitImport: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/imports/{id}/commit', safe: false, offline: false }), // 確認匯入，學期改用這一版（有錯誤列時要 skipErrors）
  discardImport: Object.freeze({ model: 'backend', method: 'DELETE', path: '/api/v1/console/imports/{id}', safe: false, offline: false }), // 放棄暫存的匯入
  setCourseWithdrawn: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/terms/{term}/courses/{id}/withdrawn', safe: false, offline: false }), // 下架或恢復一門課
  getAdminCourse: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/console/terms/{term}/courses/{id}', safe: true, offline: false }), // 一門課的資料（含已下架）
  updateCourse: Object.freeze({ model: 'backend', method: 'PUT', path: '/api/v1/console/terms/{term}/courses/{id}', safe: false, offline: false }), // 逐筆修改（rev 是讀到的版本）
  createCourse: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/terms/{term}/courses', safe: false, offline: false }), // 新增一門課（臨時加開）
  setDefaultTerm: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/terms/{term}/default', safe: false, offline: false }), // 設為預設學期（學生打開時看到的學期）
  stageImport: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/terms/{term}/imports', safe: false, offline: false }), // 上傳原系統的課程檔（JSON 或 CSV），回傳差異預覽；確認前不影響使用者
  rollbackTerm: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/console/terms/{term}/rollback', safe: false, offline: false }), // 回復到上一次匯入前（只能回一次）
  listVersions: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/console/terms/{term}/versions', safe: true, offline: false }), // 學期的匯入版本紀錄
  getFeed: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/feed', safe: true, offline: true }), // 公告河道（依讀者的系級、已讀、追蹤與靜音排序）
  getMeta: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/meta', safe: true, offline: true }), // 代碼表與各學期的資料版本
  listPosters: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/posters', safe: true, offline: true }), // 有發布公告的單位（讀者追蹤或靜音用）
  setup: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/setup', safe: false, offline: false }), // 系統還沒有 yggdrasil 時，用部署時設定的權杖建立第一個
  lookupCourses: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/terms/{term}/courses/lookup', safe: true, offline: true }), // 一次查多門課（收藏、課表），標出已在課表、衝堂與門檻
  getCourse: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/terms/{term}/courses/{id}', safe: true, offline: true }), // 一門課的完整資料與同名的其他班
  getCandidates: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/terms/{term}/plan/candidates', safe: true, offline: true }), // 空堂能修的課（slot），或同名課程的其他班（swap）
  evaluatePlan: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/terms/{term}/plan/evaluate', safe: true, offline: true }), // 檢查預選課表：衝堂、學分、畢業門檻、這週哪天還能補課
  searchCourses: Object.freeze({ model: 'backend', method: 'POST', path: '/api/v1/terms/{term}/search', safe: true, offline: true }), // 查課（關鍵字、課別、系所、年級、時段、不衝堂、適合我）
  listUnits: Object.freeze({ model: 'backend', method: 'GET', path: '/api/v1/terms/{term}/units', safe: true, offline: true }), // 這學期有開課的開課單位（使用者在裝置上選自己的系級用）
  openAnnouncement: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 打開一則公告（會標成已讀）
  getCourseForMe: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 課程詳細資料，加上對我的狀態（已在課表、衝堂、門檻、收藏）
  findCourses: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 查課；前端 Model 補上自己的課表與修課紀錄後呼叫 searchCourses
  toggleFavorite: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 收藏或取消收藏
  listFavorites: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 收藏的課與對我的狀態
  setPosterPreference: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 追蹤、取消追蹤、靜音或取消靜音一個單位
  getFeedPreferences: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 追蹤與靜音的單位
  markRead: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 標成已讀（ids 空白表示目前河道全部）
  getMyFeed: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 我的公告河道（帶自己的系級、已讀、追蹤與靜音呼叫 getFeed）
  getGraduation: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 畢業門檻：各類已修、這次預選、還差多少，以及能補、不會衝堂的課
  getHome: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 首頁需要的所有資料：今天的課、預選、待辦、這週哪天能補課、收藏、門檻、公告
  addToPlan: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 加入一門課
  getMyCandidates: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 空堂能修的課或換班的選擇（帶自己的課表與修課紀錄呼叫 getCandidates）
  removeFromPlan: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 移出一門課
  replaceInPlan: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 換班：把 from 換成 to，位置不變
  restorePlan: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 復原：把課表還原成之前的樣子
  getPlan: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 預選課表與檢查結果；離線時用上次的檢查結果，新加的課標為還沒檢查
  getPortfolio: Object.freeze({ model: 'frontend', safe: false, offline: false }), // e-profolio 學習歷程（示範資料）
  updateProfile: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 修改身分與系級
  getProfile: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 這台裝置上的使用者資料（身分、系級；示範時是林小安）
  resetLocalData: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 把課表、收藏、待辦、已讀還原成示範資料（不會動到學校帳密）
  removeSchoolAccount: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 刪除這台裝置上的學校帳密
  saveSchoolAccount: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 把學校帳密加密存在這台裝置（用通行金鑰的生物辨識，或這台裝置綁定的金鑰保護）
  verifySchoolAccount: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 驗證身分並確認存的帳密能解開（不回傳密碼）
  getSchoolAccount: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 學校單一簽入帳號的保存狀態（不回傳密碼）
  updateSettings: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 修改設定
  getSettings: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 外觀等設定
  toggleTodo: Object.freeze({ model: 'frontend', safe: false, offline: false }), // 待辦打勾或取消
  listTodos: Object.freeze({ model: 'frontend', safe: false, offline: false }), // iClass 待辦與課程公告（示範資料；打勾只記在這台裝置）
});
