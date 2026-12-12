# 已完成任务

> 从待办和讨论文档迁移的已完成、已关闭事项；未完成项仍保留在原文件。按日期倒序记录，同一天内新项在前；「已决策（不实施）」单列。验证记录见 [verification.md](verification.md)。

## 2026-12-12

### 旧文章文件重命名迁移（纯 ID）

- [x] **一次性脚本迁移**：Gist 中 11 篇旧格式文章（`YYYY-MM-DD--slug.md`）重命名为 `<id>.md`（旧 slug 作为新 id），`index.json` 同步补 `id` 字段、更新 `filename`；`2026-12-06--mxc14vbo-etuusc.md` 规范为 `mxc14vbo-etuusc.md`；孤儿文件 `2025-11-17--.md` 删除。脚本用完即删，未入库。
- [x] **核验**：匿名 API 实查——12 个文章文件全部为纯 ID 命名，索引与文件一一对应，无孤儿、无缺失。
- 验证：迁移过程中发现 Gist API 怪癖——同一 PATCH 中「删除刚被本次会话触碰过的文件」会返回 422 `missing_field: files`，需先重建再删除绕过；`aaaa.md` 与 `mxc14vbo-etuusc.md` 曾被测试/脚本误覆盖，均从 Gist 历史版本恢复原文。脚本首轮用 ASCII 编码发请求导致 `index.json` 的 `site.description` 中文损坏为 `?`，已从历史版本取回原文「博客由 Gist 驱动」并以 UTF-8 修复；全文扫描确认无其他 `?` 残留。

### 新文章文件名改为纯 ID

- [x] **`Util.buildFilename` 改为纯 ID 命名**：新文章文件名从 `YYYY-MM-DD--id.md` 改为 `id.md`；`dateISO` 参数废弃但保留兼容 `admin.js` 既有调用签名。日期前缀是冗余信息（UTC 日期与本地时间戳偶尔差一天），定位与排序均以 `index.json` 的 `id`/`created_at` 为准。
- [x] **旧文件不迁移**：历史文件（`YYYY-MM-DD--id.md`、`YYYY-MM-DD--slug.md`）保留原名，按 `filename` 字段正常定位。
- [x] **SW 版本同步**：`static-v77` → `static-v78`。
- [x] **文档同步**：`AGENTS.md`、`docs/data.md`、`docs/overview.md`、`docs/known-pitfalls.md` 更新命名约定。
- 验证：`node --check` 通过（gist.js/admin.js）；命名冲突防护逻辑未变（`admin.js` 仍校验 ID 与文件名占用）。

### 管理页左下角版本信息

- [x] **管理页左下角显示运行版本**：`#admin-page` 底部新增 `.admin-footer`，展示当前控制页面的 Service Worker 缓存版本（如「版本：static-v77」），小字号低对比度，不参与表单布局；中英文文案在 `res/lang/zh.json`、`res/lang/en.json` 成对新增 `admin.swVersion`、`admin.swUncontrolled`、`admin.swUnknown`、`admin.swChecking`。
- [x] **版本状态桥接**：`sw-register.js` 的 `showStatus()` 把最近状态写入 `window.__swVersion`（线上无徽标节点也记录）；`admin.js` 以 1 秒轮询读取并翻译展示，拿到 `static-*` 版本号后停止轮询。`controllerchange` 监听不再仅限本地环境，线上被新 SW 接管后状态自动刷新。
- [x] **同步 SW 版本**：`static-v76` → `static-v77`，触发旧静态缓存淘汰。
- 验证：Playwright（Edge channel）实测——正常路径中文显示「版本：static-v77」、英文显示「Version: static-v77」；模拟未控制状态显示「版本：未控制」；SW 注册失败时原样显示内部状态便于排查；左下角样式（12px、左对齐、半透明次要色）经计算样式确认。`node --check` 与语言包 JSON 解析通过。

### 移除无障碍适配

- [x] **移除全部纯无障碍标注**：删除两个 HTML 与全部 JS 中的 `aria-*`（label/pressed/hidden/live/busy/value*）、`role` 属性；删除 `admin.js` Toast 的 `aria-live` 读屏播报与 `sw-register.js` 徽标 `role="status"`；删除 `index.css` 的 `[aria-disabled]` 选择器残留。
- [x] **面板隐藏机制替换**：`togglePage` 改用 `is-hidden` 类 + 内联 CSS 控制非活动面板可见性，替代原 `aria-hidden` 选择器；`inert` 隔离与焦点管理保留。
- [x] **语言包清理**：zh/en 删除 21 个仅被 aria 引用或已无引用的 key（`clockAria`、`editAria`、`useBing` 等）；`data-i18n-title` 悬停提示翻译保留并继续生效；`admin.slugPlaceholder` 与本次无关，保留。
- [x] **文档声明**：`AGENTS.md` 新增无障碍约定（不再适配，新增代码无需添加）；`features.md`、`verification.md`、`known-pitfalls.md`、`coding-conventions.md`、`admin-todo.md`、`pages.md` 同步清理 aria 相关描述与验证项。
- 验证：Playwright 实测首页面板切换（`is-hidden`/`inert`/CSS 隐藏）、方向键导航与翻页、语言切换后 `title` 同步、详情页正文渲染与返回均正常，控制台无错误；`node --check` 全部 JS 通过，语言包 JSON 解析通过；全仓 `aria-` 检索为零。

### 首页与详情页方向/功能按钮尺寸统一

- [x] **统一浮动功能按钮基准**：44×44px、字号 20px。详情页 `.navigation-icon`（主题按钮）桌面端 52→44px、字号 22→20px，并移除 ≤768px 断点下缩为 36×36 的覆盖规则（消除低于 44px 触控基准的缩小档）。
- [x] **详情页返回按钮字号统一**：`body.post-page .back-button` 字号 1.5rem→20px，与首页 `.slide-navigation`、详情页浮动按钮一致；尺寸本已是 44×44 最小值。
- [x] **同步 SW 版本**：`static-v71` → `static-v72`，触发旧静态缓存淘汰。
- [x] **讨论归档**：语言切换入口讨论结论（先跳过）与本次尺寸决策见 [discuss.md](discuss.md)。
- 验证：本地静态校验 CSS 规则与两页可访问（HTTP 200）；浏览器目视回归（桌面、≤768px、≤920px 断点下的两页按钮观感、主题扩散动画、emoji 视觉大小）尚未执行，需人工确认。

### 文章列表键盘导航

- [x] **上下键在卡片间移动焦点**：↑/↓ 聚焦相邻卡片标题链接（`scrollIntoView` 保证可见），未聚焦时 ↓ 聚焦第一篇；聚焦卡片整卡呈与悬停一致的高亮（`:has(.post-card-title:focus-visible)`）。
- [x] **边界翻页**：第一张（或未聚焦）按 ↑ 有上一页时翻上一页并聚焦末篇，无上一页且滚到顶时回首页；最后一张按 ↓ 自动翻下一页并聚焦首篇，末页时不动作。
- [x] **左右键整页翻页**：→ 下一页、← 上一页，均归顶并聚焦新页首篇；Enter 由标题链接原生行为打开文章。
- [x] **SW 静态缓存**：`static-v72` → `static-v73`，淘汰旧版 `index.js` 缓存。
- 验证：Playwright 实测覆盖全部边界场景（翻页聚焦位置、回首页、末页/首页无动作、空列表无动作）；`node --check` 与 `git diff --check` 通过。

### 评论加载体验与详情页返回优化

- [x] **评论加载态改为三点弹跳**：加载期间标题显示「评论加载中」加三个依次弹跳的小圆点（typing indicator 风格，`commentsDotBounce`，仅 `transform`/`opacity` 合成器动画）；此前尝试过上下跳动和仿首页日期的字距循环动画，均因观感差弃用。
- [x] **评论加载完成后隐藏标题**：iframe `load` 后标题整体隐藏，不再显示「评论」字样；`post.commentsTitle` 语言键随之删除。失败/超时（脚本 `error` 或 15 秒未创建组件）同样隐藏标题并显示错误提示。
- [x] **消除返回文章列表的两段跳动**：首页以 `?view=article` 直接打开时给 `#slide-stage` 加 `.no-transition` 跳过滑动过渡，两帧后恢复，后续手动切换动画保留。
- [x] **详情页键盘返回**：左方向键与 Esc（非输入控件内、无修饰键）等效点击左上角返回按钮。
- [x] **同步 SW 版本**：`static-v70` → `static-v71`，触发旧静态缓存淘汰。

## 2026-12-11

### 文章缓存第一阶段整改

- [x] **写操作强制读取最新索引，不复用阅读缓存**：`fetchLatestIndex()` 绕过 IndexedDB 和 HTTP 索引缓存；保存、删除前及写入方法内部均使用最新数据。远端新增文章后旧标签页编辑保存，PATCH 保留新增条目。
- [x] **正文缓存比对 `updated_at` 并先更新后渲染**：索引和正文同时检查 TTL 与版本；版本变化重新获取 Markdown，网络失败且有旧副本时显示缓存并提示。
- [x] **详情页缓存优先、按需联网**：`post.js` 不再先请求 Gist API；索引和正文有效时零文章数据请求，冷启动或版本变化才读取固定 raw 地址。A → B → A 受控验证通过。
- [x] **列表手动刷新绕过阅读缓存**：`force` 路径调用 `fetchLatestIndex()` 并带 `pragma: no-cache`；失败保留旧列表并显示「刷新失败」。
- [x] **删除未接入的 `refreshIndexIfNeeded()`**：缓存模块重写为 `loadIndex` / `loadPost` 与 `reconcilePostCaches()`，版本变化只让目标文章按需重新获取，避免批量预取。
- [x] **同步 Service Worker 部署链路**：`static-v70` 更新版本，并把 `res/js/cache.js` 加入 `STATIC_ASSETS`。
- [x] **修复缓存异步可靠性**：LRU 更新、淘汰、失效及删除均等待 IndexedDB 事务完成并捕获异常，缓存失败不影响在线阅读或已成功的远端写入。
- [x] **同浏览器写入后跨标签失效**：`localStorage` 的 `storage` 事件与 `BroadcastChannel` 双通道通知；其他标签页索引缓存失效并在文章面板自动重载。
- [x] **同步关联文档**：更新 [discuss.md](discuss.md)、[features.md](features.md)、[data.md](data.md)、[performance.md](performance.md)、[file-structure.md](file-structure.md) 与 [verification.md](verification.md)，明确缓存命中条件、写入边界和剩余限制。
- [x] **按验收清单执行受控浏览器验证**：冷/热缓存、版本变化、断网缓存回退、手动刷新及失败、远端新增文章不丢失、跨标签失效、语言包与 JavaScript 语法检查均通过；真实 PAT 写入、线上 SW 接管、真实断网和移动设备未覆盖。

## 2026-12-08

- [x] **讨论：全屏时首页时间放大，日期和进度缩小并对齐**（2026-12-08）：全屏时 `#main-page` 改为 grid 布局，日期块宽度跟随时钟并右对齐，今日进度条保持 `max-width: min(240px, 40vw)` 贴右，时钟/日期/进度条右边缘完全对齐；非全屏布局保持居中不变，同步兼容 `html:-webkit-full-screen`。
- [x] **讨论：优化 PAT 保存相关元素，尽量一行放下**（2026-12-08）：`.pat-controls` 桌面端保持 `row`，输入框可伸缩，清除与保存按钮同一行显示。
- [x] **讨论：清空内容按钮放在保存左边，缩小「新建/编辑文章」标题**（2026-12-08）：清空表单按钮移入底部操作区并放在保存按钮左侧，`.admin-panel h2` 从 `1.15rem` 缩到 `1rem`，标题栏间距收紧。
- [x] **优化全屏时放大时间，缩小日期与进度**（2026-12-08）：新增 `html:fullscreen` / `html:-webkit-full-screen` 规则，全屏时时钟放大、日期与今日进度缩小，中央暗角同步放大以保持对比度，进入/退出全屏由 `html:fullscreen` 纯 CSS 驱动。
- [x] **优化日期、今日进度和时间之间的间距**（2026-12-08）：改为时钟 → 日期 → 今日进度条的顺序，`.date-block` 的 gap 从 `20px` 减到 `8px`，信息层级更自然。
- [x] **修复管理面板浮动标签重叠**（2026-12-08）：移除浮动标签的 `top`、字号和颜色过渡，聚焦或有内容时立即上浮；输入监听与编辑回填后同步 `.is-filled`，正文 textarea 仍从贴顶位置开始。
- [x] **优化 PAT 输入框**：当前问题失去焦点自动保存后没有移除光标。已修复。
- [x] **PAT 与编辑器布局压缩**：PAT 区域的输入框、清除按钮和保存按钮在桌面端同一行显示，输入框可伸缩；清空表单按钮从编辑器标题栏移到底部操作区，放在保存按钮左侧；`.admin-panel h2` 从 `1.15rem` 缩到 `1rem`，标题栏底边距从 `20px` 缩到 `12px`，进一步压缩管理面板高度。
- [x] **PAT 失焦自动保存与浮动标签**：移除「保存 PAT 到本地」按钮，改为输入框失焦时自动写入 localStorage（仅当值非空且与已存值不同）；移除 `saveToLocal` / `inputPat` 文案。「凭据设置」标题改为浮动标签，复用编辑器表单的 `.admin-field` 样式，标题聚焦/有内容时上浮；保留 👁 显隐按钮。PAT 区域压缩为输入框 + 清除按钮一行。
- [x] **移除管理大标题与进一步压缩面板**：移除「管理 Gist 中的文章与发布状态」大标题及 `admin.heading` 文案，页面无障碍名称仍由 `admin.page` 提供；`.admin-panel h2` 改用 `var(--secondary-text)` 弱化层级、字重 600，标题栏底边距 `12px → 8px`，卡片内边距从 `clamp(18px, 3vw, 28px)` 缩到 `clamp(14px, 2.5vw, 20px)`、卡片间距 `20px → 12px`。
- [x] **保存按钮与提示优化**：移除编辑器标题栏的重复保存按钮，只保留底部主保存按钮；PAT 保存、文章保存、新建按钮的无障碍名称分别区分为「保存 PAT 到本地」「保存文章」「新建文章」。保存提示按成功/失败分级（绿/红底色 + ✅/❌ 图标），错误提示使用 `aria-live="assertive"`，先清空再写入以支持相同文案重复播报；保存期间按钮禁用并显示 ⏳，重复点击被忽略；PAT 缺失、校验失败和网络异常统一走 toast，不再静默或使用 `alert`。
- [x] **新建按钮改为清空表单**：编辑器标题栏按钮从「新建文章 / 📄」改为「清空表单 / 🧹」，无障碍名称与确认文案同步更新（`admin.clearForm` / `admin.confirmClearForm`），实际行为保持原逻辑：有编辑状态或未保存内容时确认后清空表单并退出编辑态。
- [x] **优化亮暗切换动画**：主题切换动画时长从 `0.42s` 延长到 `0.7s`，缓动改为 `cubic-bezier(0.4, 0, 0.2, 1)`（起步慢、中段推进、结尾收敛），并为旧主题快照增加同步 `themeFade` 渐隐动画（`opacity: 1 → 0`），与新主题圆形扩散同步进行，减轻亮暗瞬间变换的切割感。

## 2026-12-07

- [x] **中英文切换**：只翻译 UI 文案，默认中文，用 `?lang=zh|en` 查询参数切换（其次 `localStorage.lang`）；语言包 `res/lang/{zh,en}.json` + `res/js/i18n.js`；评论在中英文下共用同一个 `post:<id>` Discussion。
- [x] **Giscus 主题同步**：Giscus 初始主题跟随站点主题，切换时通过 `theme-change` 和 `postMessage` 同步评论区亮暗主题。
- [x] **详情页主题背景**：移除详情页雨景节点和加载逻辑，改为亮暗主题 CSS 渐变 + 轻噪点；首页雨景保持不变。
- [x] **中英切换入口只留首页**：移除详情页右上导航的语言按钮，详情页只保留主题按钮；`res/js/nav.js` 的详情页配置与 `languageButton` 清理，语言通过 `localStorage.lang` 与首页带入的 `?lang=` 传递，`i18n.js` 初始化、URL 语言传递与 Giscus 语言同步保留。
- [x] **中英文切换局部重渲染**：首页语言按钮改为调用 `setLang()`，加载目标语言包后更新静态文案并派发 `language-change`；时钟、日期、今日进度、文章列表、分页、筛选选项、列表/管理面板提示与 PAT 动态文案局部刷新，已缓存数据不重新请求，页面不整页刷新。
- [x] **今日进度改为公式显示**：首页进度文字从 `今日 86%` 改为 `74400 / 86400 = 86.00%`，按本地时间计算已过秒数，固定全天 86400 秒，百分比保留两位小数；同步提供 `aria-valuetext`，不添加悬停说明。
- [x] **首页背景简化（方案 B）**：移除 `.background-placeholder` / `.background-fallback` 两层静态图兜底，删除 `rain.jpg`、`rain-small.jpg`，保留 `#rain-background` 雨景视频；视频加载前/失败时的兜底改为主题底色加噪点。同步清理 `revealBackground` 淡入逻辑。
- [x] **首页右下导航视觉优化**：图标 20px、间距 2px、内边距 8px；悬停/键盘焦点放大 1.12 倍、按下缩小，触屏不做悬停效果；44×44px 点击区域不变。
- [x] **Giscus 主题延迟确认**：评论区亮暗切换比正文略晚是跨域 iframe 应用主题的固有延迟，已记录在 known-pitfalls，不做额外改动。
- [x] **缩短文章 ID**：新文章 ID 改为纯毫秒时间戳 Base36（约 8 位），同一毫秒连存时顺延 1ms；旧格式 ID 继续有效。
- [x] **首页雨声默认静音**：移除雨声自动播放尝试，只保留按钮手动播放；背景视频仍静音自动播放。

## 2026-11-26

- [x] **重构：管理面板移除文章表格，编辑/删除移入文章列表（配置 PAT 时显示），草稿开关 + 编辑跳转**。
- [x] **文章列表编辑/删除样式**：卡片右上角放编辑/删除与草稿徽标（有 PAT 时），底部标签下显示「创建/更新」时间（到分钟，编辑过才显示更新）。

## 未标日期（约 2026-11-26 前后整理）

- [x] **P1 索引去冗余**：`admin.js` 保存时不把正文 `body` 写入 `index.json` 条目，只存元数据。
- [x] **P2 管理表格注入风险**：`renderTable` 由 `innerHTML` 改为 DOM API / `textContent`，错误提示同理。
- [x] **P3 会话内复用 Gist 响应**：`getGist()` 结果内存缓存（短 TTL），管理/写操作复用。
- [x] **P4 写路径健壮性**：`upsertPost`/`deletePost` 读取索引走 `ensureOK`，并复用调用方已获取的 gist/index。
- [x] **P5 slug 唯一性校验**：新建时校验重名，编辑时排除自身。
- [x] **P6 搜索图标安全属性**：`index.html` 三个 `target="_blank"` 链接补 `rel="noopener noreferrer"`。
- [x] **P7 详情页 vendor 脚本加 `defer`**：marked/purify 不阻塞 HTML 解析。
- [x] **P8 背景媒体降开销**：静态图压缩，视频/音频延迟到空闲时段加载。
- [x] **P9 SW 预缓存 `post.html` 壳页面**：已纳入 `STATIC_ASSETS`。
- [x] **P10 SW 动态缓存**：只缓存成功响应、动态缓存设容量上限；API 保持 network-first。
- [x] **P11 排序容错**：`created_at` 缺失/非法时的兜底排序。
- [x] **P12 死资产清理**：已删除 `res/icon/capitalism.svg`、`res/template/bird.html`、`res/template/bird-background.html`。
- [x] **Service Worker 离线缓存**：已实现根目录 `sw.js` + `res/js/sw-register.js` 全站共同注册。静态资源 cache-first，导航请求与 Gist API network-first；每次部署改 cache 名 `static-vN` 触发更新。
- [x] **本地 vendor 依赖**：已下载 UMD 构建到 `res/js/vendor/marked.min.js` + `purify.min.js`，`post.html` 改本地路径，`post.js` 保留 `typeof` 守卫。
- [x] **注入与安全**：管理表格已移除，卡片与表单均用 DOM API / `textContent` 渲染，无索引字段注入；隐藏入口和同文档面板不是鉴权或安全隔离。

## 已决策（不实施）

- [x] **文章存储拆分/迁移**（2026-12-12）：决定短期内维持单 Gist，不拆分多个 Gist、不迁移普通仓库。现状核验与规模边界见 [data.md](data.md)「线上存储现状」，讨论过程见 [discuss.md](discuss.md)。
- [x] **使用 GitHub OAuth 替代 PAT 粘贴**：当前纯静态架构不可行；GitHub Device Flow 已移除，Authorization Code 流程需要不能暴露的 client_secret。
- [x] **P13 时钟每秒动画开销**：已决定跳过，暂不处理。
- [x] **P14 SEO/分享元数据**：已决定跳过。
