#!/usr/bin/env python3
"""產生 public/img/icon-sea.svg：把北護圖示集鋪成可以無縫重複的一塊，當全站背景。
用法：python3 tools/icon-sea.py <圖示集的 svg 資料夾>（裡面有 outlined/ 和 filled/）"""
import random, re, sys
from pathlib import Path
src, out = Path(sys.argv[1]), Path(__file__).parent.parent / 'public/img/icon-sea.svg'
COLS, ROWS, CW, CH = 9, 8, 68, 58
W, H = COLS * CW, ROWS * CH
rnd = random.Random(1947)
names = sorted(p.stem for p in (src / 'outlined').glob('*.svg') if p.stem != 'plaque')
rnd.shuffle(names)
assert len(names) == COLS * ROWS, len(names)
inner = lambda kind, n: re.sub(r'<metadata>.*?</metadata>', '', re.search(r'<svg[^>]*>(.*)</svg>', (src / kind / f'{n}.svg').read_text(), re.S)[1], flags=re.S).strip()
line, fill = [], []
for k, n in enumerate(names):
    r, c = divmod(k, COLS)
    solid = (c + r * 2) % 5 == 0                     # 每五個有一個實心，平均散開
    x = c * CW + CW / 2 + (CW / 2 if r % 2 else 0) + rnd.uniform(-4, 4)
    y = r * CH + CH / 2 + (9 if c % 2 else -9) + rnd.uniform(-4, 4)
    s, a, body = rnd.uniform(1.35, 1.95), rnd.uniform(-20, 20), inner('filled' if solid else 'outlined', n)
    for dx in (0, -W, W):                            # 跨過左右邊界的畫兩次，接起來才完整
        for dy in (0, -H, H):
            if -34 < x + dx < W + 34 and -34 < y + dy < H + 34:
                (fill if solid else line).append(f'<g transform="translate({x + dx:.1f} {y + dy:.1f})rotate({a:.1f})scale({s:.2f})translate(-12 -12)">{body}</g>')
out.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><g fill="none" stroke="#000" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">{"".join(line)}</g><g>{"".join(fill)}</g></svg>\n')
print(out, out.stat().st_size)
