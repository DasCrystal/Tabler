"""端對端測試的共用工具：靜態伺服器、瀏覽器、畫面快照與正規化。

需要 Python 套件 playwright（pip install playwright）與 Chrome／Chromium。
Chrome 路徑可用環境變數 CHROME 指定；沒指定時找系統上的 Chrome，找不到才用 Playwright 自帶的 Chromium。
"""
import contextlib
import functools
import html.parser
import json
import http.server
import os
import pathlib
import subprocess
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[2]

# 重構前的動作名稱 → 重構後（View 送給 Controller 的動作）
ACTION_RENAMES = {
    'icgo': 'iclass.open', 'icback': 'iclass.all', 'view': 'nav.go', 'select': 'query.select',
    'picker': 'query.picker', 'open': 'course.open', 'fav': 'fav.toggle', 'add': 'plan.add',
    'remove': 'plan.remove', 'clearplan': 'plan.clear', 'slotfind': 'query.focusSlot',
    'clearslot': 'query.clearSlot', 'emptyslot': 'plan.emptySlot', 'plan': 'plan.select',
    'newplan': 'plan.duplicate', 'delplan': 'plan.delete', 'move': 'plan.move', 'mday': 'plan.day',
    'copy': 'plan.copy', 'favpend': 'fav.pend', 'favundo': 'fav.undo', 'favpurge': 'fav.confirmPurge',
    'favdel': 'fav.purge', 'alladd': 'fav.addAll', 'copyfav': 'fav.copy', 'epf': 'portfolio.open',
    'tologin': 'auth.showLogin', 'guest': 'auth.guest', 'logout': 'auth.logout',
}
NEW_TO_OLD = {v: k for k, v in ACTION_RENAMES.items()}


def to_old_selector(sel):
    """把用新動作名稱寫的選擇器換成重構前的名稱。"""
    for new, old in sorted(NEW_TO_OLD.items(), key=lambda kv: -len(kv[0])):
        sel = sel.replace(f'data-act="{new}"', f'data-act="{old}"')
    return sel


def extract_baseline(ref, dest):
    """從 git 歷史取出重構前的 dist/（單一 HTML 檔）。"""
    dest = pathlib.Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    files = subprocess.run(['git', '-C', str(ROOT), 'ls-tree', '-r', '--name-only', ref, 'dist/'],
                           check=True, capture_output=True, text=True).stdout.split()
    for name in files:
        out = dest / pathlib.Path(name).relative_to('dist')
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(subprocess.run(['git', '-C', str(ROOT), 'show', f'{ref}:{name}'], check=True, capture_output=True).stdout)
    return dest


def baseline_selector(base_dir):
    """比對對象用的選擇器轉換：重構前的單檔版本用舊的動作名稱，重構後的版本用新的。"""
    index = (pathlib.Path(base_dir) / 'index.html').read_text(encoding='utf8')
    return to_old_selector if 'data-act="view"' in index else (lambda s: s)


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


@contextlib.contextmanager
def serve(directory):
    """在背景用隨機埠提供靜態檔案，回傳網址。"""
    handler = functools.partial(_QuietHandler, directory=str(directory))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    try:
        yield f'http://127.0.0.1:{httpd.server_address[1]}/'
    finally:
        httpd.shutdown()
        httpd.server_close()


@contextlib.contextmanager
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        kw = {'args': ['--no-sandbox']}
        # 指定的 Chrome（環境變數 CHROME），或系統上的 Chrome／Chromium；都沒有才用 Playwright 自帶的
        candidates = [os.environ.get('CHROME'), '/usr/bin/google-chrome', '/opt/pw-browsers/chromium', '/usr/bin/chromium']
        chrome = next((c for c in candidates if c and pathlib.Path(c).exists()), None)
        if chrome:
            kw['executable_path'] = chrome
        b = p.chromium.launch(**kw)
        try:
            yield b
        finally:
            b.close()


def new_page(b, width, height, scheme='light', motion='reduce'):
    ctx = b.new_context(viewport={'width': width, 'height': height}, color_scheme=scheme, reduced_motion=motion)
    page = ctx.new_page()
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    page.on('console', lambda m: m.type in ('error', 'warning') and page.errors.append(m.text))
    return page


# 畫面快照：頁面、導覽列、浮層、訊息、焦點、捲動位置、儲存資料
SNAPSHOT_JS = r"""() => {
  const q = s => [...document.querySelectorAll(s)].map(e => e.outerHTML);
  const a = document.activeElement;
  const describe = el => {
    if (!el || el === document.body) return 'body';
    const attrs = ['id', 'data-act', 'data-k', 'data-v', 'data-id', 'data-ot', 'data-mode', 'data-sc', 'data-pk', 'data-to', 'data-rm', 'role', 'data-blk']
      .filter(k => el.hasAttribute(k)).map(k => `${k}=${el.getAttribute(k)}`);
    return `${el.tagName.toLowerCase()}[${attrs.join(',')}]` + (el.closest('.pop') ? ' in pop' : el.closest('.shade') ? ' in sheet' : el.closest('#bar') ? ' in bar' : '');
  };
  const bg = document.getElementById('bg');
  const ls = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls[k] = localStorage.getItem(k); }
  return {
    root: document.getElementById('root').innerHTML,
    bar: document.getElementById('bar').outerHTML,
    pop: q('.pop'), sheet: q('.shade'), toast: q('.toast'), eggmsg: q('#egg-msg'),
    canvas: !!document.getElementById('egg'),
    active: describe(a),
    scrollY: Math.round(scrollY),
    htmlClass: [...document.documentElement.classList].sort().join(' '),
    htmlBg: document.documentElement.style.backgroundColor,
    theme: [...document.querySelectorAll('meta[name=theme-color]')].map(m => m.content).join(','),
    bg: bg ? `${bg.dataset.page}|${bg.dataset.icon}` : '',
    hash: location.hash,
    ls,
  };
}"""


class _Normalizer(html.parser.HTMLParser):
    """重新輸出 HTML：屬性排序、動作名稱換成新名稱、合併空白。"""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.out = []

    def _attrs(self, attrs):
        fixed = []
        for k, v in attrs:
            if k == 'data-act' and v in ACTION_RENAMES:
                v = ACTION_RENAMES[v]
            if k == 'class' and v is not None:
                v = ' '.join(sorted(v.split()))
            fixed.append((k, v))
        return ''.join(f' {k}' if v is None else f' {k}="{v}"' for k, v in sorted(fixed))

    def handle_starttag(self, tag, attrs):
        self.out.append(f'<{tag}{self._attrs(attrs)}>')

    def handle_startendtag(self, tag, attrs):
        self.out.append(f'<{tag}{self._attrs(attrs)}/>')

    def handle_endtag(self, tag):
        self.out.append(f'</{tag}>')

    def handle_data(self, data):
        t = ' '.join(data.split())
        if t:
            self.out.append(t)

    def handle_entityref(self, name):
        self.out.append(f'&{name};')

    def handle_charref(self, name):
        self.out.append(f'&#{name};')


def normalize_html(s):
    n = _Normalizer()
    n.feed(s or '')
    n.close()
    return '\n'.join(n.out)


def normalize_snapshot(snap):
    out = dict(snap)
    for k in ('root', 'bar'):
        out[k] = normalize_html(snap[k])
    for k in ('pop', 'sheet', 'toast', 'eggmsg'):
        out[k] = [normalize_html(x) for x in snap[k]]
    # 聯絡信箱是重構後新增的存檔欄位（重構前不存），比對其他欄位時拿掉
    ls = dict(snap['ls'])
    raw = ls.get('dabiaoge-proto-v4')
    if raw:
        try:
            data = json.loads(raw)
            out['email'] = data.pop('email', None)
            ls['dabiaoge-proto-v4'] = json.dumps(data, ensure_ascii=False, sort_keys=True)
        except ValueError:
            pass
    out['ls'] = ls
    out['active'] = snap['active']
    for old, new in ACTION_RENAMES.items():
        out['active'] = out['active'].replace(f'data-act={old},', f'data-act={new},').replace(f'data-act={old}]', f'data-act={new}]')
    return out


def tmpdir():
    return tempfile.mkdtemp(prefix='dabiaoge-')
