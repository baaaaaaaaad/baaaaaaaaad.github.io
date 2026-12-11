# 文件结构与页面加载关系

## 实际文件结构

```text
.
├─ sw.js                       # Service Worker：静态资源 cache-first，HTML/Gist API network-first
├─ index.html                 # 首页
├─ res/
│  ├─ audio/rain.mp3          # 首页雨声
│  ├─ css/index.css           # 全站唯一样式表（主题变量 + 响应式 + 详情/管理页基础布局）
│  ├─ icon/                   # favicon 与搜索引擎图标
│  ├─ lang/                   # UI 语言包
│  │  ├─ zh.json             # 中文文案（默认）
│  │  └─ en.json             # 英文文案
│  ├─ video/rain.mp4          # 首页雨景背景视频
│  └─ js/
│     ├─ config.js            # 导出 CONFIG（GIST_ID / OWNER / SITE_* / PAGE_SIZE）
│     ├─ gist.js              # GitHub API 封装、Mock 数据、Gist、Util
│     ├─ cache.js             # IndexedDB 索引/正文缓存、LRU 淘汰与跨标签失效
│     ├─ i18n.js              # 语言初始化与取值（initI18n / t / getLang / getLocale / getGiscusLang）
│     ├─ index.js             # 首页入口：时钟、背景、搜索、文章列表（含编辑/删除入口）与面板切换
│     ├─ post.js              # 详情页入口：渲染 Markdown、元信息与上下篇导航
│     ├─ admin.js             # 管理模块：PAT 配置 + 新建/编辑（首页管理面板动态导入，含 openEditor）
│     ├─ refresh-feedback.js  # 首页文章列表的刷新按钮状态与刷新时间
│     ├─ theme.js             # 详情页主题切换模块
│     ├─ nav.js               # 详情页导航渲染器（ES Module，floating 变体）
│     ├─ sw-register.js       # 全站共用的 SW 注册脚本（经典脚本，defer）
│     └─ vendor/
│        ├─ marked.min.js     # Markdown 渲染器（本地 UMD 构建，暴露全局 marked）
│        └─ purify.min.js     # XSS 过滤器（本地 UMD 构建，暴露全局 DOMPurify）
├─ sample-gist-files/         # Gist 数据示例，仅参考，不会自动上传
└─ .gitignore
```

`config.js`、`gist.js` 与 `cache.js` 是各页面入口共享的数据模块；详情页使用 `theme.js`。`i18n.js` 被所有页面入口导入，必须在渲染界面之前 `await initI18n()`。修改数据行为时还需检查调用方和 Mock 分支。

页面加载关系：

- `index.html`：`res/css/index.css` + `type="module"` 的 `res/js/index.js` + `res/js/sw-register.js`（defer）；使用首页自身的面板导航，不初始化共享导航。首次进入管理面板时动态导入 `admin.js` 并调用 `initAdmin()`；编辑文章时文章列表再动态导入并调用 `openEditor()`。语言包 `res/lang/{zh,en}.json` 由 `i18n.js` 运行时 fetch。
- `post.html`：`res/css/index.css` + 本地 `res/js/vendor/marked.min.js` / `purify.min.js`（UMD，暴露全局 `marked` / `DOMPurify`）+ `type="module"` 的 `res/js/post.js` + `res/js/sw-register.js`（defer）。`post.js` 导入 `nav.js` 渲染 floating 导航（仅主题切换），左上角返回按钮跳转到带当前语言的首页文章列表，并在 DOM 就绪后从 `theme.js` 初始化主题。

不要再引用 `js/`、`css/` 或 `res/js/merged.js`，这些旧路径已经不存在。不要改回 CDN 加载 marked / DOMPurify。
