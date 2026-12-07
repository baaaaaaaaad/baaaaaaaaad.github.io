# 已知陷阱

- 页面入口已按页面拆分：`index.js`、`post.js` 各自只加载一次，`admin.js` 由首页管理面板动态导入。新增页面时不要把它们全部引入，否则会重复绑定事件。
- `res/js/index.js` 是 ES Module，顶层函数不会挂到 `window`；不要在 HTML 里用 `onclick="..."` 之类的内联写法，统一用 `addEventListener` 绑定。
- 首页文章、搜索和管理入口切换同页的面板；`togglePage` 维护视图、焦点与无障碍状态，不要误改为独立页面跳转。管理面板复用 `admin.js` 的 `initAdmin()`，编辑入口复用 `openEditor()`，初始化守卫避免重复绑定。
- 管理页保存依赖模块变量 `editingFilename`：`null` 表示新建，非空表示更新。不要再给 `#save` 额外设置 `onclick`，否则会重复写入。
- 点击文章列表「编辑」后先切到管理面板、回填并滚动到编辑器顶部、聚焦标题输入框；编辑器底部有重复保存按钮。管理页 Toast 绝对定位，避免移动端软键盘遮挡。
- 管理页更新文章时保留原 `created_at`（保存前读取最新索引取得）；不要退回为每次保存都使用当前时间。
- `post.html` 依赖本地 UMD 构建的 `marked` 与 `DOMPurify`（`res/js/vendor/`），渲染必须经过 `DOMPurify.sanitize`，不要绕过。`post.js` 已对 `typeof marked` / `typeof DOMPurify` 缺失给出明确提示。不要改回 CDN 引用。
- 详情页通过 `res/js/nav.js` 的 `renderNav(page)` 渲染到 `#site-nav`；必须先渲染再初始化主题按钮。首页不调用共享导航。主题切换按钮内 🌞/🌙 两个图标按当前主题切换显示（暗色显月亮、亮色显太阳），由 `body.dark-mode` 与 CSS 控制，不在 JS 中切换。左上角返回按钮使用 ⬅️ 图标：站内来源（`document.referrer` 同源）走 `history.back()` 返回上一页，否则回 `index.html`。
- 共享导航样式支持横排与响应式纵排；详情页窄屏回退横排。
- 详情页上一篇/下一篇使用「已发布 + `created_at` 升序」列表定位，不要退回为直接取 `index.json` 原始数组的 `±1`，否则草稿和手动排序会污染导航。
- 详情页渲染前会处理正文开头的 H1：与标题重复时移除，否则降级为 H2（`post.js` 的 `normalizeLeadingTitle`），避免一页出现两个 H1；正文其他位置的 H1 样式按 `article h1` 收敛。
- 详情页 `#navigation` 默认带 `hidden`，只有存在上一篇/下一篇时才移除；`#next-post` 需要 `margin-left: auto` 才能单独靠右。
- 首页方向按钮控制面板、管理面板和全屏；详情页的 `#theme-toggle` 由 `theme.js` 单击切换主题。
- 详情页不再包含 `.background-placeholder` / `.background-fallback`，亮暗背景由 `body.post-page::before` 的 CSS 渐变和噪点层提供；首页的同类节点与加载逻辑仍需保留。
- `theme.js` 的 `toggleFullscreen()` 使用 WebKit/MS 前缀做兼容，iOS Safari 与部分受限 WebView 不支持会静默跳过；不要依赖其返回值。
- 首页时钟变化的数字使用位移动画；页面隐藏时直接更新数字。
- 无障碍要求：不要删除全局 `:focus-visible` 规则。
- 首页使用 `<main>` + `.sr-only` 的 `<h1>`，文章列表区域使用 `<section>`；避免同一文档出现多个 `<main>`。
- 首页雨景视频的加载、播放和渐变兜底见「雨景背景与排查」；不要恢复已移除的椋鸟背景或按时间段切换背景的旧说明。
- 主题切换使用 `document.startViewTransition` + `html.theme-transitioning`；不支持或用户偏好减少动画时回退为直接切换。`--theme-x` / `--theme-y` 是圆形扩散的圆心，不要删除。
- 首页文章面板生成文章卡片，`#post-list.animate-in` 只用于首次加载和翻页；筛选输入时不要加该 class，否则每输入一个字符都会重播动画。

- 搜索引擎图标顺序保存在 `localStorage.searchEngineOrder`；搜索框有内容时禁止拖拽，这是有意行为。
- PAT 存在 `localStorage.gh_pat`，只用于 GitHub API 请求头，不得写入源码、示例、日志或提交记录。管理页初始化时若检测到已存 PAT，会自动把输入框 `disabled` + 灰化、隐藏眼睛按钮、提示 meta 改为「已在本地」；清除后恢复可编辑。
- `sw.js` 在根目录以最大 scope 注册，首次安装时预缓存 `STATIC_ASSETS` 中的固定列表；新增静态文件（CSS/JS/icon）时记得把路径加进去。部署更新时改 cache 名 `static-vN` 触发旧缓存淘汰。不要把 POST/PATCH 请求（API 写操作）放进缓存。
- `USE_MOCK_DATA = true` 时不会访问 GitHub，所有写操作只改内存，刷新后丢失；若线上"保存后刷新没了"或看到示例文章，先检查是不是被改成 `true`（当前默认 `false`）。
- 主题逻辑统一在 `res/js/theme.js`；不要再把 `applyTheme/setTheme/setupThemeToggle` 复制回 `index.js` 或 `admin.js`。新增需要主题切换的页面时从该模块导入。
- 不要提交任何 token、真实个人敏感信息；`.gitignore` 已忽略 `.vscode/`、`node_modules/`、`dist/`、`.vercel/`、`.old/`。
