"""建置：python3 build.py  →  dist/

把 src/ 複製成可直接部署的 dist/：

  dist/index.html                由 src/index.html 改寫（資源路徑換成有版本號的資料夾、預先載入模組與課程資料）
  dist/sw.js                     由 src/sw.js 範本填入版本與預先快取清單
  dist/manifest.json、icons/     原樣複製
  dist/assets/<版本>/css|js|data 樣式、程式（ES Modules）與課程資料

版本號取自 css、js、data 內容的雜湊；內容沒變，版本號就不變。
不需要 Node 或任何套件，只用 Python 標準函式庫。

選項：
  --out DIR   輸出到其他資料夾（測試用），預設為 dist
"""
import argparse
import hashlib
import json
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'
ASSET_DIRS = ('css', 'js', 'data')


def asset_files():
    """所有要放進 assets/<版本>/ 的檔案，依路徑排序（雜湊結果才固定）。"""
    files = []
    for d in ASSET_DIRS:
        files += sorted(p for p in (SRC / d).rglob('*') if p.is_file())
    return files


def version_of(files):
    h = hashlib.sha256()
    for p in files:
        h.update(p.relative_to(SRC).as_posix().encode())
        h.update(b'\0')
        h.update(p.read_bytes())
    return h.hexdigest()[:10]


def replace_once(text, old, new, what):
    if text.count(old) != 1:
        sys.exit(f'建置失敗：{what} 在範本中應該剛好出現一次')
    return text.replace(old, new)


def build(out):
    files = asset_files()
    version = version_of(files)
    base = f'assets/{version}'

    # 安全檢查：只清空專門的輸出資料夾，不能是專案本身、src 或它們的上層
    if out in (ROOT, SRC) or ROOT.is_relative_to(out) or out.is_relative_to(SRC):
        sys.exit(f'建置失敗：不能輸出到 {out}')
    if out.exists():
        shutil.rmtree(out)
    (out / base).mkdir(parents=True)

    # 樣式、程式、資料
    for p in files:
        dest = out / base / p.relative_to(SRC)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, dest)

    # 不帶版本號的檔案（網址要固定：安裝後的 PWA 靠它們）
    shutil.copytree(SRC / 'icons', out / 'icons')
    shutil.copyfile(SRC / 'manifest.json', out / 'manifest.json')

    # index.html：改成有版本號的路徑，並預先載入所有模組與課程資料（避免一層層 import 的等待）
    modules = [f'{base}/{p.relative_to(SRC).as_posix()}' for p in files if p.suffix == '.js']
    data = [f'{base}/{p.relative_to(SRC).as_posix()}' for p in files if p.suffix == '.json']
    html = (SRC / 'index.html').read_text(encoding='utf8')
    html = replace_once(html, 'href="css/app.css"', f'href="{base}/css/app.css"', '樣式連結')
    html = replace_once(html, 'src="js/main.js"', f'src="{base}/js/main.js"', '主程式')
    preload = ''.join(f'<link rel="modulepreload" href="{m}">\n' for m in modules)
    preload += ''.join(f'<link rel="preload" href="{d}" as="fetch" crossorigin>\n' for d in data)
    preload += '<meta name="service-worker" content="sw.js">\n'
    html = replace_once(html, '</head>', preload + '</head>', '</head>')
    (out / 'index.html').write_text(html, encoding='utf8')

    # sw.js：填入版本與預先快取清單
    icons = sorted(f'./icons/{p.name}' for p in (SRC / 'icons').iterdir() if p.is_file())
    precache = ['./', './manifest.json', *icons, *(f'./{base}/{p.relative_to(SRC).as_posix()}' for p in files)]
    sw = (SRC / 'sw.js').read_text(encoding='utf8')
    sw, n1 = re.subn(r"^const VERSION = .*// build:version$", f"const VERSION = 'dabiaoge-{version}';", sw, flags=re.M)
    sw, n2 = re.subn(r"^const PRECACHE = .*// build:precache$", 'const PRECACHE = ' + json.dumps(precache, ensure_ascii=False) + ';', sw, flags=re.M)
    if (n1, n2) != (1, 1):
        sys.exit('建置失敗：sw.js 範本缺少 build:version 或 build:precache 標記')
    sw = sw.replace('// 這是範本：python3 build.py 會填入版本與預先快取的檔案清單，輸出到 dist/sw.js（開發時不會註冊）。\n',
                    '// 由 build.py 產生，請改 src/sw.js。\n')
    (out / 'sw.js').write_text(sw, encoding='utf8')

    size = sum(p.stat().st_size for p in out.rglob('*') if p.is_file())
    print(f'版本 {version}：{len(files)} 個資源、{len(modules)} 個模組，共 {size / 1024:.0f} KB → {out}')
    return version


def main():
    ap = argparse.ArgumentParser(description='建置大表哥 → dist/')
    ap.add_argument('--out', default=str(ROOT / 'dist'), help='輸出資料夾（預設 dist）')
    args = ap.parse_args()
    build(pathlib.Path(args.out).resolve())


if __name__ == '__main__':
    main()
