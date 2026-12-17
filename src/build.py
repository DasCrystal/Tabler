"""組裝單檔 HTML：python3 build.py  →  ../dist/index.html
讀 template.html，把 {{CSS}} {{DATA}} {{JS}} 換成 app.css / data.json / app.js。"""
import pathlib
d=pathlib.Path(__file__).parent
t=(d/'template.html').read_text(encoding='utf8')
out=(t.replace('{{CSS}}',(d/'app.css').read_text(encoding='utf8'),1)
      .replace('{{DATA}}',(d/'data.json').read_text(encoding='utf8'),1)
      .replace('{{JS}}',(d/'app.js').read_text(encoding='utf8'),1))
(d.parent/'dist'/'index.html').write_text(out,encoding='utf8'); print(len(out))
