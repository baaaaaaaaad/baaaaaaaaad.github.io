# 页面模板迁移待办

> 独立页面 `posts.html`、`search.html`、`admin.html` 已删除，其功能由首页同页搜索、文章列表和管理面板承担。`post.html` 保留在根目录作为可分享、可刷新、可收录的文章详情入口。`res/template/` 下的两个椋鸟演示页面（`bird.html`、`bird-background.html`）已于 2026-11-26 删除。迁移不提供鉴权。

`index.html` 是 GitHub Pages 首页入口，可保留为主入口。迁移不改变 PAT 和公开 Gist 的安全边界。

## 旧文章 ID 迁移方案

当前新文章使用永久 `id`，旧文章仍使用原有 `slug` 和文件名。为避免一次性改写生产 Gist，旧文章采用**按需懒迁移**，暂不批量执行：

1. 管理员第一次编辑并保存旧文章时，生成永久 `id`，写入 `index.json` 和 Markdown Front Matter。
2. 保留旧 Markdown 文件名和 `created_at`，不移动或重命名文件。
3. 新链接使用 `post.html?id=...&slug=...`；旧的 `post.html?slug=...` 继续可用。
4. 迁移后文章按 `id` 定位，修改标题或 slug 不再影响 ID 链接和 Giscus 关联。
5. 若旧 slug 仍需长期兼容，后续增加 `legacy_slugs`，详情页按历史 slug 查找后规范化到 ID URL；在此功能完成前不要删除旧 slug。
6. 只有需要评论的旧文章才迁移对应 Discussion：将原 Discussion 重新命名为 `post:<id>`，确认分类为 `General`，再用真实页面验证评论是否仍然关联。

批量迁移不是当前默认方案。执行前应先备份 `index.json` 与相关 Markdown，并在受控 Gist 验证；迁移期间不要把生产文章当作 Mock 数据验收。
