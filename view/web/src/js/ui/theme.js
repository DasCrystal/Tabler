/** 外觀：跟著系統、淺色或深色。實際套用的結果寫在 <html data-eff>，樣式依它切換。 */
export function createTheme(root = document.documentElement) {
  const mq = matchMedia('(prefers-color-scheme: dark)');
  let pref = 'system';
  const apply = () => {
    const eff = pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref;
    root.dataset.eff = eff;
    root.style.setProperty('color-scheme', eff);
    for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = eff === 'dark' ? '#0e110f' : '#eceee8';
  };
  mq.addEventListener?.('change', apply);
  return {
    set(value) {
      pref = value || 'system';
      apply();
    },
    get: () => pref,
  };
}
