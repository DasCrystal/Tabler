"""與重構前逐步比對（行為一致性測試）。

  python3 tests/e2e/parity.py                 比對 src/（開發中的程式）
  python3 tests/e2e/parity.py --target dist   比對建置後的 dist/
  python3 tests/e2e/parity.py --only plan     只跑名稱含 plan 的情境
  python3 tests/e2e/parity.py --baseline HEAD~1   和其他版本比對（預設是重構前的版本）

同一組操作分別在「重構前」（git 歷史中的單檔版本）與「重構後」執行，每一步都比對：
頁面 HTML、導覽列、下拉選單、彈窗、訊息、焦點、捲動位置、背景配色、localStorage。
比對前把動作名稱換成新名稱、屬性排序、合併空白。

刻意修正的問題會造成預期中的差異，標在各步驟的 expect 裡，並列在報告最後。
"""
import argparse
import difflib
import json
import sys

from harness import (ROOT, baseline_selector, browser, extract_baseline, new_page, normalize_snapshot, serve,
                     SNAPSHOT_JS, tmpdir)

BASELINE_REF = '35e9fa2'  # 匯入重構前的大表哥原型


class Step:
    def __init__(self, label, run, wait=120, ignore=(), expect=None):
        self.label = label
        self.run = run          # run(page, T)；T 把新選擇器換成該版本的選擇器
        self.wait = wait
        self.ignore = set(ignore)  # 這一步不比對的欄位
        self.expect = expect    # 預期不同（修正的問題）：說明文字


def click(sel, label=None, **kw):
    return Step(label or f'點 {sel}', lambda p, T: p.click(T(sel)), **kw)


def nav(view, label=None, **kw):
    return click(f'#bar [data-act="nav.go"][data-v="{view}"]', label or f'導覽列：{view}', **kw)


def press(key, label=None, **kw):
    return Step(label or f'按 {key}', lambda p, T: p.keyboard.press(key), **kw)


def type_into(sel, text, label=None, **kw):
    def run(p, T):
        p.click(T(sel))
        p.keyboard.type(text, delay=20)
    return Step(label or f'在 {sel} 輸入「{text}」', run, wait=kw.pop('wait', 450), **kw)


def fill(sel, value, label=None, **kw):
    return Step(label or f'{sel} 填入「{value}」', lambda p, T: p.fill(T(sel), value), **kw)


def scroll(y, label=None, **kw):
    return Step(label or f'捲到 {y}', lambda p, T: p.evaluate(f'scrollTo(0,{y})'), wait=kw.pop('wait', 300), **kw)


def snap(label='畫面'):
    return Step(label, lambda p, T: None, wait=0)


def reload(label='重新整理（讀回存檔）', **kw):
    def run(p, T):
        p.reload()
        p.wait_for_selector('#main')
    return Step(label, run, wait=kw.pop('wait', 400), **kw)


def drag(src, dst, label=None, dy=0, **kw):
    """滑鼠拖曳：從 src 元素中心拖到 dst 元素中心（再往下 dy）。"""
    def run(p, T):
        a = p.locator(T(src)).first.bounding_box()
        b = p.locator(T(dst)).first.bounding_box()
        p.mouse.move(a['x'] + a['width'] / 2, a['y'] + 8)
        p.mouse.down()
        for i in range(1, 9):
            p.mouse.move(a['x'] + a['width'] / 2 + (b['x'] + b['width'] / 2 - a['x'] - a['width'] / 2) * i / 8,
                         a['y'] + 8 + (b['y'] + 8 + dy - a['y'] - 8) * i / 8)
        p.mouse.up()
    return Step(label or f'拖曳 {src} → {dst}', run, **kw)


DESKTOP = (1440, 900)
MOBILE = (390, 760)

# ---------- 情境 ----------
SCENARIOS = [
    ('query-filters', DESKTOP, [
        snap('第一次開啟'),
        click('[data-act="query.select"][data-k="dept"]', '開啟系所選單'),
        click('.pop [role=option][data-v="健康事業管理系"] .ck', '勾選健管系（多選，選單不關）'),
        click('.pop [role=option][data-v="資訊管理系"] .ck', '再勾選資管系'),
        press('ArrowDown', '鍵盤往下'),
        press(' ', '空白鍵切換'),
        press('Escape', 'Esc 關閉'),
        click('[data-act="query.select"][data-k="dept"]', '再開系所選單'),
        click('[data-act="query.select"][data-k="dept"]', '再點一次入口＝關閉'),
        click('[data-act="query.select"][data-k="grade"]', '開啟年級選單'),
        click('.pop [role=option][data-v="__all"] .tx', '年級選全部'),
        click('[data-act="query.select"][data-k="sort"]', '開啟排序'),
        press('ArrowDown'), press('ArrowDown'), press('Enter', '選「上課時段」'),
        click('[data-act="query.select"][data-k="sort"]', '再開排序'),
        click('.pop [role=option][data-v="grad"]', '依門檻貢獻'),
        click('[data-act="query.select"][data-k="term"]', '學期選單（含說明）'),
        click('.pop [role=option][data-v="115-1"]', '選 115-1'),
        click('[data-act="query.select"][data-k="type"]', '課別'),
        click('.pop [role=option][data-v="專業選修"] .tx', '只看專業選修'),
        click('[data-act="query.select"][data-k="sys"]', '學制'),
        click('.pop [role=option][data-v="__all"] .ck', '學制全部（勾選）'),
        press('Escape'),
        reload(),
    ]),
    ('query-keyword', DESKTOP, [
        type_into('#kw', '護理', '搜尋「護理」（只更新結果，輸入框保留）'),
        type_into('#kw', '倫理', '繼續輸入'),
        Step('清空搜尋', lambda p, T: (p.fill('#kw', ''), p.dispatch_event('#kw', 'input')), wait=450),
        type_into('#kw', '1114', '用課號數字搜尋'),
        Step('清空', lambda p, T: (p.fill('#kw', ''), p.dispatch_event('#kw', 'input')), wait=450),
        type_into('#kw', 'B213', '用教室搜尋'),
        Step('清空', lambda p, T: (p.fill('#kw', ''), p.dispatch_event('#kw', 'input')), wait=450),
        type_into('#kw', 'zzzz', '沒有結果'),
    ]),
    ('query-more', DESKTOP, [
        click('[data-act="query.select"][data-k="grade"]'),
        click('.pop [role=option][data-v="__all"] .tx', '年級全部（結果較多）'),
        scroll(4000, '捲到底載入更多'),
        scroll(9000, '再載入'),
        scroll(20000, '再載入'),
        click('#rlist .cb:nth-child(3) [data-act="fav.toggle"]', '收藏（不重置載入段數）'),
    ]),
    ('query-picker', DESKTOP, [
        click('[data-act="query.picker"]', '開啟時段選擇器', ignore={'active'},
              expect='焦點：重構前落在關閉鈕（設定焦點時按鈕還沒畫出來），現在落在目前的條件'),
        click('[data-mode="pick"]', '指定時段'),
        click('.pc[data-k="1-1"]', '點週一第 1 節'),
        click('.pc[data-k="1-2"]', '點週一第 2 節'),
        click('.dh[data-day="3"]', '全選週三'),
        click('.dh[data-day="3"]', '再點取消週三'),
        drag('.pc[data-k="2-3"]', '.pc[data-k="4-6"]', '拖曳框選'),
        click('[data-pk="apply"]', '套用'),
        click('[data-act="query.picker"]', '再開（顯示上次的選取）', ignore={'active'}, expect='焦點同上'),
        click('[data-mode="free"]', '我的空堂'),
        click('[data-pk="apply"]', '套用空堂'),
        click('[data-act="query.picker"]', '再開', ignore={'active'}, expect='焦點同上'),
        click('[data-pk="clear"]', '清除'),
        click('[data-pk="apply"]', '套用（不限）'),
        click('[data-act="query.focusSlot"][data-d="1"][data-p="3"]', '迷你課表點空白格'),
        click('[data-act="query.clearSlot"]', '取消只看那一節'),
    ]),
    ('query-detail', DESKTOP, [
        click('#rlist .cb:nth-child(1) [data-act="course.open"]', '開啟詳細資料'),
        click('[data-ot="note"]', '課表備註'),
        click('[data-ot="info"]', '課程資訊'),
        click('.shade #sh-a [data-act="plan.add"]', '在彈窗加入課表（按鈕變移出）'),
        click('.shade #sh-a [data-act="plan.remove"]', '在彈窗移出'),
        press('Tab'), press('Tab'), press('Tab'), press('Tab'), press('Tab'), press('Shift+Tab', '焦點在彈窗內循環'),
        press('Escape', 'Esc 關閉，焦點回到按鈕'),
        click('#rlist .cb:nth-child(2) [data-act="course.open"]', '開另一門'),
        click('[data-ot="info"]'),
        click('.shade .lk >> nth=1', '點教師名稱 → 用它搜尋'),
        click('#rlist .cb:nth-child(1) [data-act="course.open"]'),
        Step('點背景關閉', lambda p, T: p.mouse.click(5, 5)),
    ]),
    ('query-cards', DESKTOP, [
        click('#rlist .cb:nth-child(1) [data-act="plan.add"]', '加入課表'),
        click('#rlist .cb:nth-child(1) [data-act="plan.remove"]', '移出課表'),
        click('#rlist .cb:nth-child(1) [data-act="fav.toggle"]', '收藏'),
        click('#rlist .cb:nth-child(1) [data-act="fav.toggle"]', '取消收藏'),
        click('#rlist .cb:nth-child(5) [data-act="plan.add"]', '加入衝堂的課（同科目另一班會被換掉）'),
        click('[data-act="nav.go"][data-v="plan"]:not(#bar *)', '迷你課表「開啟」'),
    ]),
    ('plan-desktop', DESKTOP, [
        nav('plan'),
        click('[data-act="plan.select"][data-v="方案 B"]', '切到方案 B'),
        click('[data-act="plan.duplicate"]', '複製成新方案'),
        click('[data-act="plan.delete"]', '刪除方案'),
        click('[data-act="plan.select"][data-v="方案 A"]'),
        click('.cblk >> nth=0', '點課表方塊：換班選單'),
        click('.cblk >> nth=0', '再點一次關閉'),
        click('.cblk >> nth=2', '另一個方塊'),
        click('.pop [data-to] >> nth=0', '換到其他班'),
        Step('鍵盤開換班選單', lambda p, T: (p.focus('.cblk >> nth=1'), p.keyboard.press('Enter'))),
        press('ArrowDown'), press('ArrowUp'), press('Escape'),
        click('.cblk >> nth=1'),
        click('.pop [data-rm]', '從課表移除'),
        click('.daycol[data-day="2"] .slot[data-p="3"]', '點空堂'),
        click('.shade [data-act="plan.add"] >> nth=0', '從空堂彈窗加入（彈窗關閉）'),
        click('[data-act="plan.copy"]', '複製課號', wait=300),
        click('[data-act="plan.clear"]', '清空方案'),
        reload(),
    ]),
    ('plan-drag', DESKTOP, [
        nav('plan'),
        drag('.cblk[data-blk] >> nth=0', '.daycol[data-day="3"] .slot[data-p="9"]', '拖到沒有開課的格子（放回原位）'),
        Step('拖到同科目其他班', lambda p, T: drag_to_alternative(p), wait=300),
    ]),
    ('plan-mobile', MOBILE, [
        nav('plan'),
        click('[data-act="plan.day"][data-v="2"]', '週二（沒有課）'),
        click('[data-act="plan.day"][data-v="4"]', '週四（衝堂）'),
        click('.tl [data-act="plan.move"] >> nth=0', '換班'),
        click('.pop [data-to] >> nth=0', '換到其他班'),
        click('.tl [data-act="plan.remove"] >> nth=0', '移除'),
        click('.tl [data-act="plan.emptySlot"] >> nth=0', '空堂找課'),
        press('Escape'),
        click('[data-act="plan.day"][data-v="5"]', '週五'),
        scroll(600),
        nav('plan', label='導覽列再點課表：捲回頂端', wait=900),
    ]),
    ('favs', MOBILE, [
        nav('favs'),
        click('[data-act="plan.add"] >> nth=0', '加入一門（加入鈕消失）'),
        click('[data-act="fav.addAll"]', '全部加入（還有不在課表的課）'),
        click('[data-act="fav.pend"] >> nth=0', '標待移除'),
        click('[data-act="fav.undo"] >> nth=0', '復原'),
        click('[data-act="fav.pend"] >> nth=0'),
        click('[data-act="fav.pend"] >> nth=0', '再標一門'),
        click('[data-act="fav.confirmPurge"]', '永久刪除（確認彈窗）'),
        click('.shade [data-close]:not([data-act])', '取消', expect='重構前「取消」按鈕沒有作用（彈窗不會關），現在會關閉'),
        press('Escape', '（重構前彈窗還開著，用 Esc 關閉，兩邊回到同一狀態）'),
        click('[data-act="fav.confirmPurge"]'),
        click('.shade [data-act="fav.purge"]', '確定移除'),
        click('[data-act="fav.addAll"]', '全部加入（都已在課表中）', ignore={'active'},
              expect='重構前沒有新加入也會重畫頁面，焦點掉到 body；現在不重畫，焦點留在按鈕上'),
        click('[data-act="fav.copy"]', '複製收藏課號', wait=300),
        click('[data-act="fav.pend"] >> nth=0'),
        click('[data-act="fav.confirmPurge"]'),
        click('.shade [data-act="fav.purge"]', '全部移除後'),
        reload(),
    ]),
    ('account', MOBILE, [
        nav('account'),
        fill('#em', 'not-an-email'),
        Step('送出信箱（瀏覽器檢查格式）', lambda p, T: p.click('form[data-form="email"] button')),
        fill('#em', 'xiaoan@mail.example'),
        Step('儲存信箱', lambda p, T: p.click('form[data-form="email"] button')),
        Step('修改密碼：空白', lambda p, T: p.click('form[data-form="pw"] button.full')),
        fill('#pw0', 'old-pass1'), fill('#pw1', 'short'),
        Step('新密碼太短', lambda p, T: p.click('form[data-form="pw"] button.full')),
        fill('#pw1', 'newpass123'), fill('#pw2', 'newpass124'),
        Step('兩次不一致', lambda p, T: p.click('form[data-form="pw"] button.full')),
        fill('#pw2', 'newpass123'),
        click('[data-eye="pw1"]', '顯示密碼'),
        click('[data-eye="pw1"]', '隱藏密碼'),
        Step('更新密碼', lambda p, T: p.click('form[data-form="pw"] button.full')),
        reload(expect='重構前聯絡信箱不會存檔，重新整理後回到預設；現在會記住'),
        nav('account', label='帳號頁的聯絡信箱', expect='重構前顯示預設信箱，現在顯示剛才儲存的信箱'),
        click('[data-act="auth.logout"]', '登出'),
        Step('登入：學號空白', lambda p, T: (p.fill('#uid', ''), p.click('form[data-form="login"] button.full'))),
        Step('登入：密碼空白', lambda p, T: (p.fill('#uid', '111123045'), p.fill('#upw', ''), p.click('form[data-form="login"] button.full'))),
        Step('登入', lambda p, T: (p.fill('#upw', 'x'), p.click('form[data-form="login"] button.full'))),
    ]),
    ('guest', MOBILE, [
        nav('account'),
        click('[data-act="auth.logout"]'),
        click('[data-act="auth.guest"]', '以訪客身分查課'),
        click('#rlist .cb:nth-child(1) [data-act="fav.toggle"]', '訪客收藏 → 提示登入'),
        click('#rlist .cb:nth-child(1) [data-act="auth.showLogin"]', '登入後加入 → 登入頁'),
        click('[data-act="auth.guest"]'),
        nav('plan', label='訪客開課表 → 登入表單'),
        nav('favs'),
        nav('account'),
        nav('iclass'),
        nav('query'),
        click('[data-act="query.picker"]', '時段選擇器（訪客不能選空堂）', ignore={'active'}, expect='焦點同 query-picker'),
        press('Escape'),
        reload(),
    ]),
    ('iclass-folio', MOBILE, [
        scroll(900, '查課頁往下捲'),
        nav('iclass', label='從導覽列換到 iClass',
            expect='重構前在「減少動態」設定下從導覽列換頁不會捲回頂端（停在原本的捲動位置），現在會'),
        click('[data-act="iclass.open"] >> nth=0', '進入一門課'),
        click('[data-act="iclass.all"]', '全部課程'),
        click('.ic4 [data-act="iclass.open"] >> nth=2', '從列表進入'),
        nav('iclass', label='導覽列再點 iClass：回到全部課程'),
        nav('folio'),
        click('[data-act="portfolio.open"][data-t="基本資料"]', '沒有對應頁面 → 提示'),
        click('[data-act="portfolio.open"][data-t="我的課表"]', '跳到課表'),
        nav('folio'),
        click('[data-act="portfolio.open"][data-t="基本資料修改"]', '跳到帳號'),
    ]),
    ('dark', MOBILE, [
        snap('深色：查課'),
        nav('plan'), nav('favs'), nav('iclass'), nav('folio'), nav('account'),
    ]),
    ('egg', MOBILE, [
        click('.phead .ico', '進入彩蛋', ignore={'hash'}),
        click('#egg-pause', '暫停', ignore={'hash'}),
        Step('點畫面繼續', lambda p, T: p.mouse.click(200, 500), ignore={'hash'}),
        press('Escape', 'Esc 離開'),
        nav('plan'),
        click('.phead .ico', '課表的彩蛋', ignore={'hash'}),
        click('.phead .ico', '再點圖示離開'),
    ]),
]

SCHEMES = {'dark': 'dark'}


SLOTS_JS = """() => [...document.querySelectorAll('.daycol .slot')].map(s => {
  const r = s.getBoundingClientRect();
  return {k: s.dataset.d + '-' + s.dataset.p, x: r.left + r.width / 2, y: r.top + r.height / 2};
}).filter(s => s.y > 0 && s.y < innerHeight)"""

OWN_START_JS = """i => {
  const b = document.querySelectorAll('.cblk')[i], r = b.getBoundingClientRect();
  const s = [...b.closest('.daycol').querySelectorAll('.slot')]
    .find(s => { const q = s.getBoundingClientRect(); return q.top + q.height / 2 > r.top; });
  return s ? s.dataset.d + '-' + s.dataset.p : '';
}"""

DROP_JS = "[...document.querySelectorAll('.slot.drop')].map(s => s.dataset.d + '-' + s.dataset.p)"


def drag_to_alternative(p):
    """拖曳第一個有其他班別的方塊，放到那個班別開始上課的格子（換班）。

    每個方塊只拖一次：拖曳中掃過每一格，看預覽（.slot.drop）是不是一段多節、而且不是自己原本的位置。
    找不到就移到畫面角落放開（不在任何格子上 = 什麼都不做）。
    """
    slots = p.evaluate(SLOTS_JS)
    for i in range(p.locator('.cblk').count()):
        own = p.evaluate(OWN_START_JS, i)
        a = p.locator('.cblk').nth(i).bounding_box()
        x0, y0 = a['x'] + a['width'] / 2, a['y'] + 8
        p.mouse.move(x0, y0)
        p.mouse.down()
        p.mouse.move(x0 + 12, y0 + 12)
        for s in slots:
            # 拖曳時判斷的點在游標上方 dy - 12（按下的位置距方塊頂端 8px），所以往上移 4px
            p.mouse.move(s['x'], s['y'] - 4)
            hit = p.evaluate(DROP_JS)
            if len(hit) > 1 and hit[0] != own:
                p.mouse.up()
                return
        p.mouse.move(3, 3)
        p.mouse.up()


def pretty(v):
    if isinstance(v, str):
        return v.splitlines()
    return json.dumps(v, ensure_ascii=False, indent=1, sort_keys=True).splitlines()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--target', choices=['src', 'dist'], default='src')
    ap.add_argument('--baseline', default=BASELINE_REF, help='重構前版本的 git commit')
    ap.add_argument('--only', default='', help='只跑名稱含這段文字的情境')
    ap.add_argument('-v', '--verbose', action='store_true')
    args = ap.parse_args()

    base_dir = extract_baseline(args.baseline, tmpdir())
    old_selector = baseline_selector(base_dir)
    new_dir = ROOT / args.target
    failed = 0
    expected = []
    with serve(base_dir) as old_url, serve(new_dir) as new_url, browser() as b:
        for name, size, steps in SCENARIOS:
            if args.only and args.only not in name:
                continue
            scheme = SCHEMES.get(name, 'light')
            results = {}
            for kind, url in (('old', old_url), ('new', new_url)):
                results[kind] = run_one(b, url, old_selector if kind == 'old' else (lambda s: s), size, steps, scheme)
            (old_shots, old_errs), (new_shots, new_errs) = results['old'], results['new']
            bad_steps = 0
            for i, st in enumerate(steps):
                o, n = old_shots[i], new_shots[i]
                if 'error' in n:  # 情境本身寫錯（重構後點不到）也算失敗，不能因為兩邊都失敗就算一致
                    bad_steps += 1
                    print(f'✗ {name} › {i + 1}. {st.label}：重構後無法執行：{n["error"]}')
                    continue
                if args.verbose:
                    print(f'  {name} › {i + 1}. {st.label}｜訊息：{n.get("toast") or "—"}')
                keys = sorted((set(o) | set(n)) - {'email'})
                diffs = [k for k in keys if k not in st.ignore and o.get(k) != n.get(k)]
                if st.expect:
                    expected.append(f'{name} › {st.label}：{st.expect}')
                if diffs and not st.expect:
                    bad_steps += 1
                    print(f'✗ {name} › {i + 1}. {st.label}：{", ".join(diffs)} 不同')
                    for k in diffs:
                        d = list(difflib.unified_diff(pretty(o.get(k)), pretty(n.get(k)), '重構前', '重構後', n=2, lineterm=''))
                        print('\n'.join('    ' + x for x in d[:60]))
                elif diffs and args.verbose:
                    print(f'～ {name} › {i + 1}. {st.label}：預期不同（{", ".join(diffs)}）')
            if new_errs:
                bad_steps += 1
                print(f'✗ {name}：重構後有錯誤訊息：{new_errs}')
            if old_errs and args.verbose:
                print(f'  （重構前的錯誤訊息：{old_errs}）')
            print(f'{"✓" if not bad_steps else "✗"} {name}：{len(steps)} 步' + (f'，{bad_steps} 步不同' if bad_steps else '，全部一致'))
            failed += bad_steps
    if expected:
        print('\n預期中的差異（修正的問題）：')
        for e in dict.fromkeys(expected):
            print('  - ' + e)
    print('\n結果：' + ('全部一致' if not failed else f'{failed} 處不同'))
    sys.exit(1 if failed else 0)


def run_one(b, url, T, size, steps, scheme):
    """T：把情境裡的選擇器換成這個版本用的寫法。"""
    page = new_page(b, *size, scheme=scheme)
    page.set_default_timeout(5000)  # 點不到的元素不必等 30 秒
    page.goto(url)
    page.wait_for_selector('#main')
    page.wait_for_timeout(300)
    shots = []
    for st in steps:
        try:
            st.run(page, T)
        except Exception as e:  # 一邊點得到、另一邊點不到也是差異
            shots.append({'error': f'{type(e).__name__}: {str(e).splitlines()[0]}'})
            continue
        if st.wait:
            page.wait_for_timeout(st.wait)
        shots.append(normalize_snapshot(page.evaluate(SNAPSHOT_JS)))
    errs = list(page.errors)
    page.context.close()
    return shots, errs


if __name__ == '__main__':
    main()
