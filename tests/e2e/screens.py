"""畫面截圖比對：重構前與重構後在同樣的操作下截圖，逐像素比較。

  python3 tests/e2e/screens.py                    比對 src/
  python3 tests/e2e/screens.py --target dist      比對建置後的 dist/
  python3 tests/e2e/screens.py --out shots/       另存截圖（重構前、重構後各一張）
  python3 tests/e2e/screens.py --only 課表         只比對名稱含「課表」的畫面

行為比對（parity.py）看的是 HTML 與狀態，這裡確認畫出來的樣子也一樣（樣式、背景花紋、深色模式）。
"""
import argparse
import base64
import pathlib
import re
import sys

from harness import ROOT, baseline_selector, browser, extract_baseline, new_page, serve, tmpdir

DESKTOP = (1440, 900)
MOBILE = (390, 760)


def nav(view):
    return f'#bar [data-act="nav.go"][data-v="{view}"]'


# 名稱、大小、配色、操作（依序點擊的選擇器）
SHOTS = [
    ('查課-手機', MOBILE, 'light', []),
    ('查課-桌面', DESKTOP, 'light', []),
    ('查課-深色', MOBILE, 'dark', []),
    ('課表-桌面', DESKTOP, 'light', [nav('plan')]),
    ('課表-手機', MOBILE, 'light', [nav('plan')]),
    ('課表-深色', DESKTOP, 'dark', [nav('plan')]),
    ('最愛-手機', MOBILE, 'light', [nav('favs')]),
    ('iClass-桌面', DESKTOP, 'light', [nav('iclass')]),
    ('iClass-課程', MOBILE, 'dark', [nav('iclass'), '[data-act="iclass.open"] >> nth=0']),
    ('E-portfolio', MOBILE, 'light', [nav('folio')]),
    ('帳號-手機', MOBILE, 'light', [nav('account')]),
    ('登入-手機', MOBILE, 'light', [nav('account'), '[data-act="auth.logout"]']),
    ('詳細資料', DESKTOP, 'light', ['#rlist .cb:nth-child(1) [data-act="course.open"]']),
    ('下拉選單', DESKTOP, 'light', ['[data-act="query.select"][data-k="dept"]']),
    ('時段選擇器', MOBILE, 'light', ['[data-act="query.picker"]']),
]

DIFF_JS = """async ([a, b]) => {
  const load = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  if (ia.width !== ib.width || ia.height !== ib.height) return {diff: -1, total: 0};
  const c = document.createElement('canvas');
  c.width = ia.width; c.height = ia.height;
  const g = c.getContext('2d', {willReadFrequently: true});
  g.drawImage(ia, 0, 0);
  const da = g.getImageData(0, 0, c.width, c.height).data;
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(ib, 0, 0);
  const db = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) n++;
  return {diff: n, total: da.length / 4};
}"""


def shoot(b, url, size, scheme, steps, T):
    page = new_page(b, *size, scheme=scheme)
    page.set_default_timeout(5000)
    # 不載入 Google Fonts：網路字型何時載完不固定，會讓同一個畫面每次截圖的字形不同；兩邊都用系統字型才能逐像素比較
    page.context.route(re.compile(r'^https://fonts\.(googleapis|gstatic)\.com/'), lambda route: route.abort())
    page.goto(url)
    page.wait_for_selector('#main')
    page.wait_for_timeout(300)
    for sel in steps:
        page.click(T(sel))
        page.wait_for_timeout(250)
    page.mouse.move(0, 0)
    page.wait_for_timeout(1500)  # 等強調動畫與訊息結束
    png = page.screenshot()
    page.context.close()
    return png


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--target', choices=['src', 'dist'], default='src')
    ap.add_argument('--baseline', default='35e9fa2')
    ap.add_argument('--out', help='另存截圖的資料夾')
    ap.add_argument('--only', default='', help='只比對名稱含這段文字的畫面')
    args = ap.parse_args()
    out = pathlib.Path(args.out) if args.out else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    base_dir = extract_baseline(args.baseline, tmpdir())
    # 重構後的 <html> 加了 lang="zh-Hant"（瀏覽器會改用繁體中文的字形），重構前也加上，只比較重構本身
    index = base_dir / 'index.html'
    index.write_text(index.read_text(encoding='utf8').replace('<html>', '<html lang="zh-Hant">', 1), encoding='utf8')
    old_selector = baseline_selector(base_dir)
    bad = 0
    with serve(base_dir) as old_url, serve(ROOT / args.target) as new_url, browser() as b:
        cmp = b.new_page()
        for name, size, scheme, steps in SHOTS:
            if args.only and args.only not in name:
                continue
            a = shoot(b, old_url, size, scheme, steps, old_selector)
            n = shoot(b, new_url, size, scheme, steps, lambda s: s)
            if out:
                (out / f'{name}-重構前.png').write_bytes(a)
                (out / f'{name}-重構後.png').write_bytes(n)
            r = cmp.evaluate(DIFF_JS, ['data:image/png;base64,' + base64.b64encode(x).decode() for x in (a, n)])
            same = r['diff'] == 0
            bad += not same
            detail = '尺寸不同' if r['diff'] < 0 else f'{r["diff"]} 個像素不同（{r["diff"] / r["total"]:.2%}）'
            print(f'{"✓" if same else "✗"} {name}：' + ('完全相同' if same else detail))
    print('\n結果：' + ('全部相同' if not bad else f'{bad} 張不同'))
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
