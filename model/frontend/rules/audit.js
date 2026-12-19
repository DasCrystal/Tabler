/**
 * 畢業門檻：一門課計入哪一類、還差多少學分、這學期預選能補多少（UC-06、FR-GRD）。
 * 學生資料（系所、年級、已修課程、畢業條件）只存在使用者自己的裝置，不會送出去。
 */

/**
 * @typedef {{dept: string, grade: number, passed: string[], requirements: {category: string, have: number, need: number}[]}} Profile
 */

/**
 * 建立門檻計算。profile 為 null（訪客、教職員）時回傳 null。
 * @param {Profile | null} profile
 */
export function createAudit(profile) {
  if (!profile) return null;
  const dept = profile.dept || '';
  const grade = profile.grade;
  const passed = new Set(profile.passed || []);
  const requirements = profile.requirements || [];
  const home = dept.length >= 2 ? dept.slice(0, 2) : dept;

  const isPassed = c => passed.has(c.name);
  /** 通識課算通識，外系的課算自由選修，其餘依課別 */
  const categoryOf = c => (c.type.startsWith('通識') ? '通識' : !c.deptCode.startsWith(home) ? '自由選修' : c.type);

  /** 貢獻與排序值：尚缺越多越前面；修過的 -1、該類已修滿的 0 */
  function judge(c) {
    if (isPassed(c)) return { status: 'passed', category: '', need: 0, rank: -1 };
    const category = categoryOf(c);
    let need = 0;
    for (const r of requirements) if (r.category === category) need = r.need - r.have;
    if (need <= 0) return { status: 'complete', category, need: 0, rank: 0 };
    return { status: 'counts', category, need, rank: need };
  }

  return Object.freeze({
    isPassed,
    categoryOf,

    /** 一門課對門檻的貢獻（定義檔的 Contribution：沒有的欄位不出現） */
    contribution(c) {
      const j = judge(c);
      const out = { status: j.status };
      if (j.category) out.category = j.category;
      if (j.need) out.need = j.need;
      return out;
    },

    /** 排序用：尚缺越多越大 */
    rank: c => judge(c).rank,

    /** 各類門檻進度，含預選課表可計入的學分（同名課只算一次） */
    progress(planned) {
      return requirements.map(r => {
        const p = { category: r.category, have: r.have, add: 0, need: r.need };
        const seen = new Set();
        for (const c of planned) {
          if (!isPassed(c) && !seen.has(c.name) && categoryOf(c) === r.category) {
            seen.add(c.name);
            p.add += c.credits;
          }
        }
        return p;
      });
    },

    /** 「適合我」：本系本年級的課或通識選修，沒修過、有上課時間、沒停開 */
    isForMe(c) {
      if (isPassed(c) || !c.slots.length || c.withdrawn) return false;
      if (c.type === '通識選修') return true;
      return c.deptCode === dept && c.grade === grade;
    },
  });
}
