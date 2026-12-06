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
