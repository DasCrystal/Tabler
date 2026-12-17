/**
 * PWA：離線快取與安裝。
 *
 * 只有建置後的 dist/index.html 帶有 <meta name="service-worker" content="sw.js">，
 * 直接用 src/ 開發時不註冊，免得快取蓋掉剛改的檔案。
 * claude.ai artifact 等沙箱環境會拒絕註冊，也只能用 http(s) 註冊，這些情況都安靜略過。
 */
export function registerServiceWorker() {
  try {
    const url = document.querySelector('meta[name="service-worker"]')?.getAttribute('content');
    if (url && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register(url).catch(() => {});
    }
  } catch {
    /* 沙箱環境 */
  }
}
