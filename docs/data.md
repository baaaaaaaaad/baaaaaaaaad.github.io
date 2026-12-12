# 数据读写

`res/js/gist.js` 是独立的 Gist 配置模块，基于 `Gist` 上的 `Util` 模块；`res/js/config.js` 是独立的配置文件。

- `CONFIG.GIST_ID`：当前使用的 Gist ID。
- `CONFIG.OWNER`：仓库所有者，非强制填写。
- `CONFIG.PAGE_SIZE`：首页默认每页显示文章数量，默认 10。
- `USE_MOCK_DATA`：位于 `res/js/gist.js` 顶部开关，当前为 `false`，所有读写走真实 GitHub API；本地调试可临时改为 `true`，读写会短路到内存 Mock 变量，刷新后丢失。
- 添加新文章时，Mock 模式不会持久化到 GitHub API（`getGist/getIndex/getPostFile/upsertPost/deletePost`）。

`index.json` 的结构如下：

```json
{
  "version": 1,
  "site": { "title": "...", "description": "...", "author": "..." },
  "posts": [
    {
      "id": "base36 编码的时间戳，如 20250101000000",
      "title": "...",
      "slug": "...",
      "filename": "id.md",
      "tags": ["..."],
      "summary": "...",
      "status": "published",
      "created_at": "ISO-8601",
      "updated_at": "ISO-8601"
    }
  ]
}
```

约定：

- 列表默认显示 `status === 'published'` 的文章，按 `created_at` 降序排列；PAT 权限允许通过管理面板筛选不同状态。
- Markdown 文件使用 YAML Front Matter 存储元数据，`index.json` 是元数据的汇总索引。
- 新文章文件名就是 `id.md`（2026-12-12 起不再加日期前缀，由 `Util.buildFilename` 生成），`id` 为基于当前时间生成的 Base36 编码（约 8 位）；历史上存在过的 `YYYY-MM-DD--id.md` 与旧格式 `YYYY-MM-DD--slug.md` 文件仍按 `filename` 字段正常定位，不受影响。
- 文章通过 `id` 唯一定位，URL 为 `post.html?id=...&slug=...`（slug 可选，仅用于可读性和兼容）。旧文章可用 `post.html?slug=...`。
- 未迁移的旧文章若没有 `id` 字段，可通过 slug 定位；新旧文章可混合，通过 `filename` 字段关联实际 Gist 文件名。
- `slug` 由 `res/js/gist.js` 的 `Util.slugify` 生成：转小写、去除特殊字符、空格替换为连字符。若未提供 slug，会从标题自动生成。
- 删除文章 = 在 Gist PATCH 请求中将该 Markdown 文件内容设为 `null`，并从 `index.json` 的 `posts` 数组中移除对应条目。

`sample-gist-files/` 目录下提供示例 `index.json` 和文章文件，仅供本地参考，无需手动上传到 Gist。

## 线上存储现状（2026-12-12 核验）

已通过 `GET /gists/:id` 对线上 Gist 实际核验：

- 全部文章存储在**同一个 Gist**（`res/js/config.js` 的 `CONFIG.GIST_ID`）中，每篇文章对应一个独立 `.md` 文件，外加一个 `index.json` 汇总索引；当时共 14 个文件（13 篇 `.md` + `index.json`）。
- 文件命名两代并存：`YYYY-MM-DD--id.md`（如 `2026-12-06--mxc14vbo-etuusc.md`，同一毫秒冲突时带追加后缀）与旧格式 `YYYY-MM-DD--slug.md`（如 `2025-08-17--test1.md`）；2026-12-12 起新文章改为纯 `id.md`，线上旧文件不迁移。
- 历史遗留：孤儿文件 `2025-11-17--.md`（slug 为空、不在 `index.json` 中）曾计划清理，截至 2026-12-12 仍在线上；删除走 Gist PATCH 将该文件置 `null` 即可，无需改动 `index.json`。
- 读写均只操作这一个 Gist：读匿名走 `raw_url`；写用单次 `PATCH /gists/:id` 同时提交文章文件与新版 `index.json`；删除把该文件内容设为 `null` 并同步更新索引。
- 规模边界：当前十几篇的体量远低于 Gist 限制，匿名读取也有会话缓存 + IndexedDB 缓存兜底；若未来文章数量大幅增长，需要关注匿名 GitHub API 限流与单文件体积限制，届时再评估拆分多个 Gist 或迁移到普通仓库。

## 文章文件命名约定

- **新文章**（2026-12-12 起）：`id.md`，`id` 为基于时间的 Base36 编码（如 `mxc14vbo.md`）；不加日期前缀，定位与排序均以 `index.json` 的 `id`/`created_at` 为准。
- **历史文件**：`YYYY-MM-DD--id.md`（如 `2026-12-06--mxc14vbo-etuusc.md`）与更早的 `YYYY-MM-DD--slug.md`（如 `2025-01-01--hello-world.md`）保留原名，通过 `filename` 字段定位，不做迁移。
- Markdown 文件必须包含 YAML Front Matter，格式如下：

```markdown
---
title: 文章标题
slug: 文章slug（用于旧格式 URL 兼容）
tags: [标签1, 标签2]
summary: 文章摘要
status: published/draft
created_at: ISO-8601 时间戳
updated_at: ISO-8601 时间戳
---

文章正文内容（支持 Markdown 语法，可使用 highlight.js 代码高亮）
```

## 数据读写流程

1. **读取**：浏览器匿名获取 `index.json` 与 Markdown 文件内容。
2. **写入/更新**：需要 PAT（仅 `gist` 权限），通过 Gist API 更新 `index.json` 和对应的 Markdown 文件。
3. **删除**：通过 Gist API 将 Markdown 文件内容设为 `null`，并从 `index.json` 的 `posts` 数组中移除。
4. **语言切换**：UI 文案通过 `res/js/i18n.js` 管理，文章正文不翻译；支持 `?lang=zh|en` 参数和 `localStorage.lang` 记住用户偏好。

## 阅读缓存

- `res/js/cache.js` 用 IndexedDB 的 `gist-blog-cache` 按 Gist ID 隔离缓存：索引 TTL 5 分钟、正文 TTL 24 小时；正文最多 20 篇且总计约 5 MB，按 `lastUsed` 淘汰。
- 阅读命中要求索引有效、正文有效且缓存的 `updatedAt` 等于索引中的 `updated_at`；版本变化会重新读取正文。缓存的是 Markdown 原文，显示时仍使用 `marked` 和 `DOMPurify`。
- 保存、删除和手动刷新调用 `fetchLatestIndex()`，绕过阅读缓存读取最新索引；写操作再通过 Gist API PATCH。写入成功后本页与其他标签页的索引缓存失效，目标正文缓存删除。
- 网络失败时，阅读路径可以显示最近一次索引或正文并提示；无可用副本则显示原错误。存储不可用时不影响在线阅读；直接修改 Gist 文件但不更新 `index.json` 的 `updated_at` 不会被版本校验发现。

## Gist 数据结构示例

```json
{
  "version": 1,
  "site": {
    "title": "Blog For Navigation",
    "description": "由 Gist 驱动的博客",
    "author": "yourname"
  },
  "posts": [
    {
      "id": "20250101000000",
      "title": "Hello, World",
      "slug": "hello-world",
      "filename": "2025-01-01--20250101000000.md",
      "tags": ["intro", "welcome"],
      "summary": "这是一篇绪言文章",
      "status": "published",
      "created_at": "2025-01-01T00:00:00Z",
      "updated_at": "2025-01-01T00:00:00Z"
    }
  ]
}
```

## 常见问题

- 新旧文章混合时，确保 `filename` 字段正确对应实际 Gist 文件名。
- `slug` 用于向后兼容旧的 `post.html?slug=...` URL 格式。
- `id`（Base36 时间戳）是文章的唯一标识符，用于 `post.html?id=...&slug=...` 格式。
- 文章状态 `status` 仅 `published` 会在列表中显示，`draft` 状态仅在管理面板可见。
