import { fail } from '../../controller/frontend/errors.js';
import { DEMO_NOTICES, DEMO_PORTFOLIO, DEMO_TODOS } from './demo.js';
import { addDays, isoDate } from './context.js';

const ROLES = ['', 'student', 'staff'];
const THEMES = ['system', 'light', 'dark'];

/**
 * 只在裝置上的資料：身分與系級、iClass 待辦、學習歷程、設定、學校帳密、還原示範資料。
 *
 * @param {ReturnType<import('./context.js').createContext>} ctx
 * @param {ReturnType<import('./vault.js').createVault> | null} vault
 */
export function deviceOperations(ctx, vault) {
  const withDeptName = async p => {
    let deptName = '';
    try {
      const m = await ctx.meta();
      deptName = (m.departments || []).find(d => d.code === p.dept.slice(0, 2))?.name || '';
    } catch {
      /* 離線也能看身分 */
    }
    return { ...p, deptName };
  };
  const todos = () => {
    const done = ctx.store.get('todos', { done: [] }).done || [];
    const today = ctx.now();
    return DEMO_TODOS.map(t => ({ id: t.id, title: t.title, course: t.course, kind: t.kind, due: isoDate(addDays(today, t.days)), done: done.includes(t.id) }));
  };
  const needVault = () => {
    if (!vault) throw fail('unavailable', '這個瀏覽器不能安全地保存密碼');
    return vault;
  };
  const vaultCall = async fn => {
    try {
      return await fn();
    } catch (e) {
      if (e && typeof e.code === 'string') throw fail(e.code, e.message);
      throw e;
    }
  };

  return {
    async getProfile() {
      return withDeptName(ctx.profile());
    },

    async updateProfile(input = {}) {
      const p = ctx.profile();
      const next = { ...p };
      const errors = {};
      if ('name' in input) {
        next.name = String(input.name ?? '').trim();
        if (next.name.length > 40) errors.name = '名字最多 40 個字';
      }
      if ('role' in input) {
        next.role = input.role;
        if (!ROLES.includes(next.role)) errors.role = '身分要是學生、教職員或不指定';
      }
      if ('dept' in input) {
        next.dept = String(input.dept ?? '').trim().toUpperCase();
        if (next.dept && !/^[0-9A-Z]{5}$/.test(next.dept)) errors.dept = '系所要從清單選';
      }
      if ('grade' in input) {
        next.grade = input.grade;
        if (!Number.isInteger(next.grade) || next.grade < 0 || next.grade > 7) errors.grade = '年級要是 1 到 7';
      }
      if ('className' in input) {
        next.className = String(input.className ?? '').trim();
        if (next.className.length > 20) errors.className = '班級最多 20 個字';
      }
      if (Object.keys(errors).length) throw fail('invalid', Object.values(errors)[0], errors);
      if (next.role !== 'student') next.studentId = '';
      // 換了系級或身分，示範的修課紀錄就不適用了
      const changed = next.role !== p.role || next.dept !== p.dept || next.grade !== p.grade;
      if (p.demo && changed) ctx.store.set('record', { passed: [], requirements: [] });
      const demo = p.demo && !changed;
      const { deptName, ...save } = next;
      ctx.store.set('profile', { ...save, demo });
      return withDeptName({ ...save, demo });
    },

    async listTodos() {
      const all = todos().sort((a, b) => a.due.localeCompare(b.due));
      const today = ctx.now();
      return {
        open: all.filter(t => !t.done),
        done: all.filter(t => t.done),
        notices: DEMO_NOTICES.map(n => ({ course: n.course, text: n.text, date: isoDate(addDays(today, -n.days)) })),
      };
    },

    async toggleTodo({ id }) {
      if (!DEMO_TODOS.some(t => t.id === id)) throw fail('invalid', '沒有這項待辦', { id: '沒有這項待辦' });
      const done = ctx.store.get('todos', { done: [] }).done || [];
      const on = !done.includes(id);
      ctx.store.set('todos', { done: on ? [...done, id] : done.filter(x => x !== id) });
      return { done: on };
    },

    async getPortfolio() {
      return structuredClone(DEMO_PORTFOLIO);
    },

    async getSettings() {
      const s = ctx.store.get('settings', {});
      return { theme: THEMES.includes(s.theme) ? s.theme : 'system' };
    },

    async updateSettings({ theme } = {}) {
      if (theme !== undefined && !THEMES.includes(theme)) throw fail('invalid', '外觀要是跟著系統、淺色或深色', { theme: '不正確' });
      const s = { ...ctx.store.get('settings', {}), ...(theme ? { theme } : {}) };
      ctx.store.set('settings', s);
      return { theme: THEMES.includes(s.theme) ? s.theme : 'system' };
    },

    async getSchoolAccount() {
      if (!vault) return { saved: false, passkeySupported: false };
      return vault.status();
    },

    async saveSchoolAccount({ username, password } = {}) {
      const errors = {};
      const u = typeof username === 'string' ? username.trim() : '';
      if (!u || u.length > 64) errors.username = '請輸入學校的帳號（學號或教職員編號）';
      if (typeof password !== 'string' || !password || password.length > 128) errors.password = '請輸入學校的密碼';
      if (Object.keys(errors).length) throw fail('invalid', Object.values(errors)[0], errors);
      return vaultCall(() => needVault().save(u, password));
    },

    async verifySchoolAccount() {
      const v = needVault();
      await vaultCall(() => v.open());
      return v.status();
    },

    async removeSchoolAccount() {
      if (!vault) return { saved: false, passkeySupported: false };
      return vaultCall(() => vault.remove());
    },

    /** 課表、收藏、待辦、已讀、身分還原成示範資料；學校帳密與外觀設定不動 */
    async resetLocalData() {
      for (const k of ctx.store.keys()) {
        if (/^(plan|unchecked|evaluation|favorites):/.test(k) || ['profile', 'record', 'feed', 'todos'].includes(k)) ctx.store.remove(k);
      }
      return { reset: true };
    },
  };
}
