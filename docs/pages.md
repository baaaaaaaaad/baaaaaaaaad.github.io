# 页面说明

- `index.html`：首页时钟、日期、今日进度，以及同页搜索、文章列表和管理面板。鼠标悬停日期文字时，浏览器原生提示会显示同一天的另一种语言（中文 ↔ 英文）。
- `post.html?id=...&slug=...`：新文章详情页，只有 ID 用于查找，slug 是可选的可读描述；未迁移旧文章暂用 `post.html?slug=...`。

两个页面都支持 `?lang=zh|en` 切换界面语言（默认中文），语言包在 `res/lang/`，由 `res/js/i18n.js` 统一管理。切换按钮只位于首页右下方向按钮组；详情页右上导航只保留主题按钮，语言跟随 `localStorage.lang` 与首页带入的 `?lang=`。文章正文不翻译。评论（Giscus）在两种语言下共用同一个 Discussion。

各页面 HTML 默认 `body.dark-mode`。详情页使用共享主题模块，读取并保存 `localStorage.theme`，单击按钮切换主题；首页默认暗色，不初始化共享主题按钮，也不读取已保存主题。详情页不复用雨景图片，改用纯 CSS 背景层：亮暗主题分别使用柔和的主题渐变，并叠加低透明度 SVG 噪点；详情页不加视频和雨声。

首页使用雨景视频作为背景，加载前及失败时兜底为主题底色加噪点；时钟、日期和今日进度区域使用深色背景及文字阴影增强对比度；方向按钮或方向键切换同页搜索、文章列表与管理面板，向上切换全屏。全屏时通过 `html:fullscreen` 放大时钟、缩小日期与今日进度，并同步放大中央暗角保证文字对比度。导航按钮透明、无边框，图标带阴影；右下导航图标为 20px、间距 2px，悬停/键盘焦点放大 1.12 倍、按下缩小，点击区域至少 44×44px。文章列表使用卡片和标签。

## 首页雨景背景与排查

首页的 `#rain-background` 默认静音、循环、内联播放，`preload="none"`；`res/js/index.js` 在页面 load 后的空闲时段再设置视频地址并调用 `play()`，优先加载其它资源。只有收到 `playing` 事件才显示视频。播放失败或加载前的兜底是 body 主题底色加噪点；页面隐藏时暂停。`sw.js` 跳过 `rain.mp4` 和 `rain.mp3`，离线时不能依赖其播放。

雨声是独立于静音视频的 `res/audio/rain.mp3`：音频元素使用 `preload="none"`，首页默认静音、不自动播放，只在用户点击导航按钮后播放；状态通过 `aria-label` 和 `aria-pressed` 表示。支持 Web Audio 时解码后使用循环 BufferSource，不支持时回退到循环音频元素；加载或播放失败会恢复按钮状态。音频不会随页面隐藏或切换面板自动暂停。

**排查背景不显示：** 请求成功不代表视频已解码或开始播放；`play()` 的错误目前被静默处理。检查浏览器自动播放策略、编码、页面隐藏和旧 Service Worker 缓存。

1. 在目标首页 DevTools 的 Console 执行：`const v = document.querySelector('#rain-background'); ({src: v.currentSrc, paused: v.paused, muted: v.muted, readyState: v.readyState, error: v.error?.message, playing: v.classList.contains('is-playing'), hidden: document.hidden})`。
2. 在未发生用户交互的刷新过程中观察 `play()` 的拒绝原因：`NotAllowedError` 指向自动播放策略；`NotSupportedError` 或媒体错误应检查实际响应内容、MIME 类型和浏览器支持的视频编码。直接在控制台手动调用 `play()` 可能受用户激活状态影响，不能单独证明自动播放策略。
3. 视频已设置 `muted`；若仍被拦截，检查目标浏览器策略，必要时评估用户交互后播放。若是编码问题则转换为兼容格式。修改静态资源后更新 `sw.js` 缓存版本，并确认浏览器加载到新版本。
