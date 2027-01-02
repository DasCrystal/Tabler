alpine-csp.min.js：Alpine.js 3.17.6 的 CSP 版本（MIT 授權，https://alpinejs.dev/advanced/csp），取自 npm 套件 @alpinejs/csp 的 dist/cdn.min.js，直接放進專案，不需要套件管理器。
用 CSP 版本是因為網站的 Content-Security-Policy 不允許 'unsafe-eval'。HTML 裡的運算式只能用簡單的寫法：不能用箭頭函式、樣板字串、?.、分號接兩句，不能碰全域變數，也不能直接改元素的屬性。需要的話改寫成元件的方法，或用 js/app.js 開頭的 $now、x-prop、x-ic、x-md、x-render。
