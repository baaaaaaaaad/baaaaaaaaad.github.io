# 编码约定

- 纯原生 JS，不引入框架、包管理器或打包流程；第三方库优先下载 UMD 构建到 `res/js/vendor/`，暴露全局变量后直接 `<script src>` 引用。**下载后必须验证文件内容**（Read 前几行确认有代码），不能只看文件存在——jsdelivr 等 CDN 偶尔返回 502 时 PowerShell 的 `Invoke-WebRequest` / `curl` 不会报错但会写 0 字节空文件，浏览器加载后全局变量 undefined，`post.js` 会触发「Markdown 渲染资源加载失败」提示。首选 unpkg.com 做下载源（`https://unpkg.com/<pkg>@<version>/<file>`）。
- 入口脚本使用 ES Modules；`nav.js` 也是 ES Module，由各页面入口导入并调用 `renderNav(page)`，不再通过独立 `<script>` 标签加载。
- 路径统一相对当前页面，静态资源放在 `res/` 下。
- 样式只改 `res/css/index.css`；使用已有 CSS 变量（`--bg-color`、`--text-color`、`--accent-color` 等）和 `clamp()` 响应式写法。
- 首页与详情/管理页的布局通过 `body.post-page` 和首页 `#admin-page` 隔离，不要破坏首页的 flex 居中布局。
- 页面默认 `body.dark-mode`；详情页通过 `res/js/theme.js` 读取并保存 `localStorage.theme`，缺省为暗色。首页目前不初始化该模块；不要误认为它们已共享主题。
- DOM 查询使用 `document.querySelector` 并保持空值判断；页面入口脚本只应操作本页存在的元素。
- 缩进：CSS 4 空格；JS 2 空格。
- 注释使用中文，不要为显而易见的代码新增注释。

## UI 文案国际化

- 只翻译界面文案，文章正文、标题、摘要、标签保持原文，不做机器翻译。
- 所有用户可见文案放在 `res/lang/zh.json` 与 `res/lang/en.json`，两边的键必须一一对应；新增键时两个文件同时补齐。
- 静态文案在 HTML 上加 `data-i18n`（文本）、`data-i18n-aria-label`、`data-i18n-title`、`data-i18n-placeholder`、`data-i18n-content`、`data-i18n-alt`；由 `initI18n()` 统一写入，不要手写 `textContent` 覆盖。
- 动态文案用 `t('section.key', { param })` 取值，`{param}` 会被替换；日期和时间用 `Intl.DateTimeFormat(getLocale(), ...)` 格式化，不要手写「年月日」「时:分」格式。
- 语言优先级：`?lang=zh|en` 查询参数 > `localStorage.lang` > 默认 `zh`。`?lang=` 只影响本次浏览，不写入 `localStorage`；偏好仅在用户显式点击切换按钮时持久化，避免分享链接覆盖接收者的语言设置。`initI18n()` 必须在渲染界面之前 `await`，否则首屏会出现中文残留。
- 顶层 `await` 会推迟模块执行，`DOMContentLoaded` 可能已经触发；绑定事件前要判断 `document.readyState`，不能只监听 `DOMContentLoaded`。
- 语言切换会整页刷新，详情页链接需带 `?lang=`，由 `Util.postUrl()` 统一拼接。
