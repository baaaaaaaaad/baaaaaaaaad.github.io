# 可选扩展

- ~~**使用 GitHub OAuth 替代 PAT 粘贴**~~ ❌ 当前架构不可行：GitHub 已移除 Device Flow（2021）；PKCE / Authorization Code 流程的 client_secret 不能放纯静态前端；GitHub Pages 无后端做 token 交换。保留 PAT 方案。
- ~~**增加 Service Worker 做离线缓存**~~ ✅ 已实现：根目录 `sw.js` + `res/js/sw-register.js` 全站共同注册。缓存策略——静态资源（HTML/CSS/JS/vendor/icon）cache-first；导航请求与 Gist API network-first（失败时回退缓存）。每次部署改 cache 名 `static-vN` 触发更新。
- **在 `index.json` 里保留关键词字段做更快的前端搜索** — 当前 `applyFilter` 已用 `${title} ${summary} ${tags}` 拼接 + `toLowerCase().includes()`，几十篇文章下 1ms 级完成，暂无瓶颈。文章超过 200 篇时再考虑。
- ~~**将 `marked` / `DOMPurify` 下载到本地避免依赖 CDN**~~ ✅ 已完成：下载 UMD 构建到 `res/js/vendor/marked.min.js` + `purify.min.js`，`post.html` 改本地路径。暴露全局 `marked` / `DOMPurify`，`post.js` 检查 `typeof` 的守卫仍然生效。

## 优化待办（按优先级，逐项实施）

> 2026-11-26 整理，按建议实施顺序排列；每项完成后验证并确认再进入下一项。

- [x] **重构：管理面板移除文章表格，编辑/删除移入文章列表（配置 PAT 时显示），草稿开关 + 编辑跳转**（2026-11-26）。
- [x] **文章列表编辑/删除样式**：卡片右上角放编辑/删除与草稿徽标（有 PAT 时），底部标签下显示「创建/更新」时间（到分钟，编辑过才显示更新）。
- [ ] **草稿展示优化（管理员视角）**：有 PAT 时如何更自然展示草稿——可选分组（已发布/草稿）、混排强化样式或分段标签；默认可见性、草稿卡片样式（虚边框/半透明）与分页策略待定。
- [x] **P1 索引去冗余**：`admin.js` 保存时不要把正文 `body` 写入 `index.json` 条目，只存元数据，并清理历史冗余正文；不影响正文与编辑功能。
- [x] **P2 管理表格注入风险**：`renderTable` 由 `innerHTML` 改为 DOM API / `textContent`，错误提示同理，消除索引字段注入。
- [x] **P3 会话内复用 Gist 响应**：`getGist()` 结果内存缓存（短 TTL），管理/写操作复用，减少 `GET /gists/:id` 重复请求与匿名限流压力。
- [x] **P4 写路径健壮性**：`upsertPost`/`deletePost` 读取索引走 `ensureOK`，并复用调用方已获取的 gist/index。
- [x] **P5 slug 唯一性校验**：新建时校验重名，编辑时排除自身。
- [x] **P6 搜索图标 `target="_blank"` 补 `rel="noopener noreferrer"`**（index.html 三个 `<a>`）。
- [x] **P7 详情页 vendor 脚本加 `defer`**：`post.html` 的 marked/purify 不阻塞 HTML 解析。
- [x] **P8 背景媒体降开销**：静态图压缩，视频/音频延迟到空闲时段加载；`rain.mp4`/`rain.mp3` 压缩/降码率仍为待评估项。
- [x] **P9 SW 预缓存 `post.html` 壳页面**：解除注释并纳入 `STATIC_ASSETS`。
- [x] **P10 SW 动态缓存**：只缓存成功响应、动态缓存设容量上限；API 保持 network-first（评估后认为 SWR 仍打 API、省不了配额）。
- [x] **P11 排序容错**：`created_at` 缺失/非法时的兜底排序。
- [x] **P12 死资产清理**：已删除 `res/icon/capitalism.svg`、`res/template/bird.html`、`res/template/bird-background.html`。
- [ ] **P13 时钟每秒动画开销**：实测有掉帧再优化（低优先级）— 已决定跳过，暂不处理。
- [ ] **P14 SEO/分享元数据**：`post.html` 补 OG 与初始 title（产品取舍）— 已决定跳过。
