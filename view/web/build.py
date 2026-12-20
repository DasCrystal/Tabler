"""建置前端：python3 view/web/build.py  →  view/web/dist/

View 的程式會直接 import Controller（controller/）與前端 Model（model/frontend/），
所以從每個頁面的進入點沿著 import 找出所有用到的模組，照「在專案裡的路徑」複製：

  dist/index.html、console.html    由 src/*.html 改寫（換成有版本號的路徑、預先載入所有模組）
  dist/assets/<版本>/<專案內路徑>   樣式與程式，例如 assets/<版本>/model/frontend/index.js
  dist/sw.js                       由 src/sw.js 範本填入版本與預先快取清單（只快取學生用的 App）
  dist/_headers                    Cloudflare 靜態資源的標頭（CSP 等，本機開發伺服器也會套用）
  dist/manifest.json、icons/       原樣複製

路徑保持和專案裡一樣，相對 import（../../../../model/frontend/index.js）不用改寫就能用。
沒被任何頁面用到的檔案（測試、工具）不會出現在 dist。
版本號取自所有資源的路徑與內容的雜湊；內容沒變，版本號就不變。
只用 Python 標準函式庫。

選項：
  --out DIR   輸出到其他資料夾（測試用），預設為 view/web/dist
"""
import argparse
import hashlib
import json
import pathlib
import re
import shutil
import sys

WEB = pathlib.Path(__file__).resolve().parent
ROOT = WEB.parents[1]
SRC = WEB / 'src'

# 學生用的 App 離線也要能打開；管理頁一定要連線，不預先快取
OFFLINE_PAGE = 'index.html'

HEADERS = """# 由 view/web/build.py 產生。Cloudflare Workers 靜態資源與本機開發伺服器都會套用。
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; style-src-elem 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
/console.html
  Cache-Control: no-store
/console
  Cache-Control: no-store
"""

STATIC_IMPORT = re.compile(r"""^[ \t]*(?:import|export)\b[^;'"]*?\bfrom\s*(['"])([^'"]+)\1""", re.M)
BARE_IMPORT = re.compile(r"""^[ \t]*import\s*(['"])([^'"]+)\1""", re.M)
BLOCK_COMMENT = re.compile(r'/\*.*?\*/', re.S)
LINE_COMMENT = re.compile(r'^[ \t]*//.*$', re.M)


def fail(msg):
    sys.exit(f'建置失敗：{msg}')


def rel(p):
    return p.relative_to(ROOT).as_posix()


def imports_of(path):
    """一個模組靜態 import 的檔案（絕對路徑）。不支援動態 import 與套件名稱。"""
    code = LINE_COMMENT.sub('', BLOCK_COMMENT.sub('', path.read_text(encoding='utf8')))
    if re.search(r'\bimport\s*\(', code):
        fail(f'{rel(path)} 用了動態 import()，建置不會跟著找，請改成靜態 import')
    found = []
    for m in [*STATIC_IMPORT.finditer(code), *BARE_IMPORT.finditer(code)]:
        spec = m.group(2)
        if not spec.startswith(('./', '../')):
            fail(f'{rel(path)} import 了「{spec}」：只能用相對路徑（./ 或 ../）')
        target = (path.parent / spec).resolve()
        if not target.is_relative_to(ROOT) or not target.is_file():
            fail(f'{rel(path)} import 的「{spec}」不存在或在專案外')
        found.append(target)
    return found


def module_graph(entry):
    """從進入點開始，所有會被載入的模組（依路徑排序）。"""
    seen, todo = set(), [entry]
    while todo:
        p = todo.pop()
        if p in seen:
            continue
        seen.add(p)
        todo += imports_of(p)
    return sorted(seen, key=rel)


def pages():
    """src/*.html 與它們的樣式、進入點：{頁面: (html 文字, [樣式路徑], 進入點路徑)}"""
    out = {}
    for html_path in sorted(SRC.glob('*.html')):
        html = html_path.read_text(encoding='utf8')
        css = re.findall(r'<link rel="stylesheet" href="(css/[^"]+)">', html)
        js = re.findall(r'<script type="module" src="(js/[^"]+)"></script>', html)
        if not css or len(js) != 1:
            fail(f'{html_path.name} 要有 css/ 樣式和剛好一個 js/ 進入點')
        out[html_path.name] = (html, [SRC / x for x in css], SRC / js[0])
    if OFFLINE_PAGE not in out:
        fail(f'找不到 src/{OFFLINE_PAGE}')
    return out


def version_of(files):
    h = hashlib.sha256()
    for p in files:
        h.update(rel(p).encode())
        h.update(b'\0')
        h.update(p.read_bytes())
    return h.hexdigest()[:10]


def replace_once(text, old, new, what):
    if text.count(old) != 1:
        fail(f'{what} 應該剛好出現一次')
    return text.replace(old, new)


def build(out):
    # 安全檢查：只清空專門的輸出資料夾，不能是專案本身、src 或它們的上層
    if out in (ROOT, WEB, SRC) or WEB.is_relative_to(out) or out.is_relative_to(SRC):
        fail(f'不能輸出到 {out}')

    found = pages()
    graphs = {name: module_graph(entry) for name, (_, _, entry) in found.items()}
    files = sorted({p for name, (_, css, _) in found.items() for p in [*css, *graphs[name]]}, key=rel)
    version = version_of(files)
    base = f'assets/{version}'
    url = lambda p: f'{base}/{rel(p)}'

    if out.exists():
        shutil.rmtree(out)
    (out / base).mkdir(parents=True)
    for p in files:
        dest = out / base / rel(p)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, dest)

    # 不帶版本號的檔案（網址要固定：安裝後的 PWA 靠它們）
    shutil.copytree(SRC / 'icons', out / 'icons')
    shutil.copyfile(SRC / 'manifest.json', out / 'manifest.json')
    (out / '_headers').write_text(HEADERS, encoding='utf8')

    for name, (html, css, entry) in found.items():
        for sheet in css:
            html = replace_once(html, f'href="{sheet.relative_to(SRC).as_posix()}"', f'href="{url(sheet)}"', f'{name} 的樣式連結')
        html = replace_once(html, f'src="{entry.relative_to(SRC).as_posix()}"', f'src="{url(entry)}"', f'{name} 的進入點')
        # 一次列出所有模組，瀏覽器不用一層層 import 才發現下一個檔案
        extra = ''.join(f'<link rel="modulepreload" href="{url(m)}">\n' for m in graphs[name] if m != entry)
        if name == OFFLINE_PAGE:
            extra += '<meta name="service-worker" content="sw.js">\n'
        html = replace_once(html, '</head>', extra + '</head>', f'{name} 的 </head>')
        (out / name).write_text(html, encoding='utf8')

    # sw.js：填入版本與預先快取清單
    _, css, _ = found[OFFLINE_PAGE]
    icons = sorted(f'./icons/{p.name}' for p in (SRC / 'icons').iterdir() if p.is_file())
    precache = ['./', './manifest.json', *icons, *(f'./{url(p)}' for p in [*css, *graphs[OFFLINE_PAGE]])]
    sw = (SRC / 'sw.js').read_text(encoding='utf8')
    sw, n1 = re.subn(r"^const VERSION = .*// build:version$", f"const VERSION = 'dabiaoge-{version}';", sw, flags=re.M)
    sw, n2 = re.subn(r"^const PRECACHE = .*// build:precache$", 'const PRECACHE = ' + json.dumps(precache, ensure_ascii=False) + ';', sw, flags=re.M)
    if (n1, n2) != (1, 1):
        fail('sw.js 範本缺少 build:version 或 build:precache 標記')
    sw = re.sub(r'^// 這是範本：.*\n', '// 由 view/web/build.py 產生，請改 view/web/src/sw.js。\n', sw, count=1, flags=re.M)
    (out / 'sw.js').write_text(sw, encoding='utf8')

    size = sum(p.stat().st_size for p in out.rglob('*') if p.is_file())
    mods = {m for g in graphs.values() for m in g}
    print(f'版本 {version}：{len(found)} 個頁面、{len(mods)} 個模組，共 {size / 1024:.0f} KB → {out}')
    return version


def main():
    ap = argparse.ArgumentParser(description='建置大表哥前端 → view/web/dist/')
    ap.add_argument('--out', default=str(WEB / 'dist'), help='輸出資料夾（預設 view/web/dist）')
    args = ap.parse_args()
    build(pathlib.Path(args.out).resolve())


if __name__ == '__main__':
    main()
