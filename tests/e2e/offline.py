"""離線測試（PWA）：建置後的 dist/ 第一次開啟就把需要的檔案存進快取，斷線後重新整理仍可使用。

  python3 build.py && python3 tests/e2e/offline.py
"""
import sys

from harness import ROOT, browser, new_page, serve

DIST = ROOT / 'dist'


def main():
    index = DIST / 'index.html'
    if not index.exists() or 'name="service-worker"' not in index.read_text(encoding='utf8'):
        sys.exit('找不到建置後的 dist/，請先執行 python3 build.py')
    problems = []
    with serve(DIST) as url, browser() as b:
        page = new_page(b, 390, 760)
        page.set_default_timeout(10000)
        page.goto(url)
        page.wait_for_selector('#main')
        # Service Worker 安裝完成並接管頁面（activate 時 clients.claim）
        page.wait_for_function('navigator.serviceWorker.controller !== null')
        cached = page.evaluate("""async () => {
          const keys = await caches.keys();
          const c = await caches.open(keys.find(k => k.startsWith('dabiaoge-')));
          return {keys, urls: (await c.keys()).map(r => new URL(r.url).pathname)};
        }""")
        version = next((k for k in cached['keys'] if k.startswith('dabiaoge-')), None)
        print(f'快取：{version}，{len(cached["urls"])} 個檔案')
        for need in ('/', '/manifest.json'):
            if need not in cached['urls']:
                problems.append(f'快取缺少 {need}')
        if not any(u.endswith('/data/courses.json') for u in cached['urls']):
            problems.append('快取缺少課程資料')
        if not any(u.endswith('/js/main.js') for u in cached['urls']):
            problems.append('快取缺少主程式')

        # 第二次開啟（仍連網）：這次由 Service Worker 處理，字型等外部資源也會存進快取
        page.reload()
        page.wait_for_selector('#main')
        page.wait_for_timeout(500)

        # 斷線後重新整理
        page.context.set_offline(True)
        page.errors.clear()
        failed = []
        page.on('requestfailed', lambda r: failed.append(r.url))
        page.reload()
        page.wait_for_selector('#main')
        page.wait_for_timeout(500)
        total = page.locator('#rlist .cb').count()
        if total == 0:
            problems.append('斷線後查課結果是空的')
        page.click('#bar [data-act="nav.go"][data-v="plan"]')
        page.wait_for_timeout(300)
        if not page.locator('#main[data-page="plan"]').count():
            problems.append('斷線後無法切換到課表頁')
        fonts = [u for u in failed if 'fonts.googleapis.com' in u or 'fonts.gstatic.com' in u]
        if fonts:
            print(f'（字型沒有存進快取，可能是測試環境連不到 Google Fonts；離線時改用系統字型：{len(fonts)} 個）')
        others = [u for u in failed if u not in fonts]
        if others:
            problems.append(f'斷線後載入失敗：{others}')
        errors = [e for e in page.errors if not e.startswith('Failed to load resource')]
        if errors:
            problems.append(f'斷線後有錯誤訊息：{errors}')
        print(f'斷線後重新整理：查課結果 {total} 張卡片，課表頁{"失敗" if "斷線後無法切換到課表頁" in problems else "正常"}')
    for p in problems:
        print('✗ ' + p)
    print('結果：' + ('離線可用' if not problems else f'{len(problems)} 個問題'))
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
