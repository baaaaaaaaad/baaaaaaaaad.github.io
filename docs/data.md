# 数据读写

`res/js/gist.js` 是唯一的 Gist 访问层，导出 `Gist` 与 `Util`；`res/js/config.js` 是唯一配置来源。

- `CONFIG.GIST_ID`：当前为真实 Gist ID。
- `CONFIG.OWNER`：仅展示用，不参与鉴权。
- `CONFIG.PAGE_SIZE`：列表分页大小，默认 10。
- `USE_MOCK_DATA`（`res/js/gist.js` 顶部）：**当前为 `false`**，所有读写走真实 GitHub API。本地调试时临时改为 `true`，刷新后 Mock 内存会重置——如果线上保存刷新后没了，先检查是不是被改成 `true`。
- 修改数据行为时，Mock 与真实 API 两条分支都要保持一致（`getGist/getIndex/getPostFile/upsertPost/deletePost`）。

`index.json` 的结构：

```json
{
  "version": 1,
  "site": { "title": "...", "description": "...", "author": "..." },
  "posts": [
    {
      "id": "base36毫秒时间戳",
      "title": "...",
      "slug": "...",
      "filename": "YYYY-MM-DD--id.md",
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

- 列表默认只展示 `status === 'published'` 的文章，按 `created_at` 倒序；配置 PAT 后可通过「显示草稿」开关混排草稿。
- Markdown 文件带 YAML Front Matter（冗余存储元数据），但 `index.json` 才是主数据源。
- 新文章首次保存时生成并检查 `id`（毫秒时间戳 Base36，约 8 位；同一毫秒连存时顺延 1ms）；草稿也有 ID，后续编辑复用。历史文章的旧格式 ID（时间戳-随机后缀）继续有效，不做批量改写。跨标签页/多写入者的并发冲突仍需单独处理。`slug` 从标题生成默认值，可修改、可重复、可为空，仅供链接可读描述。
- 新文章文件名由「UTC 日期 + ID」生成，更新时复用原文件名；文章按 `id` 查找，站内 URL 为 `post.html?id=...&slug=...`（slug 可省略），修改 slug 或标题不会使 ID 链接失效。Giscus 使用 `post:<id>` 关联。
- 未迁移的旧文章仍保留原文件名、按原 slug 查找，旧文章 slug 仍须唯一；暂不加载评论。具体迁移方式另议。
- 删除文章 = 在 Gist PATCH 请求中把该文件名设为 `null`，同时回写 `index.json`。
- `slug` 生成规则见 `res/js/gist.js` 的 `Util.slugify`：小写、保留中英文数字、空白转 `-`；新文章 slug 无需唯一，只有旧文章仍需保持非空且唯一。

示例数据见 `sample-gist-files/`，仅参考，不会自动上传到 Gist。
