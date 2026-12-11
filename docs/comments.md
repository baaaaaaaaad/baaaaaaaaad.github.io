# 评论功能方案

当前项目是纯静态 GitHub Pages，文章数据存于 GitHub Gist，浏览器直接访问 GitHub API，没有可供评论写入的自有后端。评论功能应优先使用独立的第三方评论服务，不能让访客使用站长 PAT，也不应直接把评论追加到 `index.json` 或文章 Markdown。

## 推荐方案：Giscus

优先考虑 [Giscus](https://giscus.app/)，使用 GitHub Discussions 保存评论：

- 用户通过 GitHub 账号登录后评论、回复、编辑、删除和使用表情；
- 不需要新增服务器、数据库或 PAT，前端只加载评论组件；
- 评论与 Gist 文章数据解耦，适合当前 GitHub Pages + Gist 架构；
- 建议单独创建公开的评论仓库，开启 Discussions 并安装 Giscus GitHub App，避免与博客代码仓库的议题混杂。

详情页在 `post.html` 正文下方加载 Giscus。新文章以永久 `id` 定位（URL 为 `post.html?id=...&slug=...`），使用 `specific` 映射、`data-term="post:<id>"`；接入代码将 `data-strict` 设为 `1`（配置页生成的脚本可能仍显示 `0`）。slug 仅用于可读描述，不参与评论关联。尚未迁移的旧文章仍通过 `post.html?slug=...` 阅读，暂不加载 Giscus，待旧文章迁移方案确定后再关联评论。

评论脚本加载失败时不阻塞正文显示，并给出可访问的错误提示；若脚本加载成功但 GitHub 或 Giscus iframe 内部出错，站点无法可靠检测这种跨域内部故障。加载期间显示「评论加载中」标题及三点弹跳动画（typing indicator 风格，`commentsDotBounce`），标题通过 `aria-live` 播报；iframe 触发 load 或加载失败/超时后标题整体隐藏（不再显示「评论」字样，评论组件自身承担语义），失败时显示错误提示。详情页初始主题按站点当前亮暗主题传入 Giscus，切换主题时通过 `postMessage` 同步 `dark` / `light`，不再依赖系统偏好。

## 备选方案

| 方案 | 登录方式 | 后端要求 | 适用情况 |
| --- | --- | --- | --- |
| **Utterances** | GitHub | 无 | 配置简单，但评论以 GitHub Issues 保存，管理和展示能力弱于 Discussions |
| **Waline** | GitHub、Google 等 | 需要部署服务和数据库 | 需要多种登录方式、评论审核或更强定制能力 |
| **Supabase/Firebase 自建** | 可自定义 | 托管后端 | 需要完全控制用户、评论、审核和数据模型，开发量较大 |

Gitalk 需要额外处理 GitHub OAuth 配置，不作为本项目的首选。若只需要 GitHub 登录和基础评论，Giscus 的接入成本最低；若未来需要多种登录方式，再评估 Waline 或 Supabase。

## 数据与安全注意事项

- 评论不会自动随 Gist 文章删除；删除文章后对应 Discussion 仍可能保留，必要时由管理员手动归档或删除。
- 不要把评论写入 `index.json` 或 Markdown，也不要把站长 PAT 暴露给访客。当前 `localStorage.gh_pat` 仅用于站长管理操作。
- Giscus 的仓库、分类及 ID 配置属于公开前端配置，不包含密钥；评论内容遵循 GitHub Discussions 的公开可见性和社区规则。
- 评论服务依赖 GitHub/Giscus 网络；离线或服务异常时，文章正文和上下篇导航仍应正常工作。
- 在受控页面验证不同 `id` 正确分串、标题/slug 编辑后关联不变、主题切换、登录和评论加载失败提示；Mock 文章不能代替真实评论服务验收。


## 操作步骤

接入步骤:
1. 创建一个公开 GitHub 仓库, 作为评论存储仓库
2. 在仓库 Settings 中启用 Discussions
3. 安装 Giscus GitHub App
    打开 Giscus 官方 GitHub App
    https://github.com/apps/giscus/installations/new/permissions?target_id=126932282
    选择需要授权的仓库
    这里通常会看到两个选项：
    All repositories：授权全部仓库。
    Only select repositories：只授权指定仓库。
    建议选择 Only select repositories。
4. 访问 Giscus 配置页面生成代码
    https://giscus.app/
5. 在 `post.js` 正文成功渲染后按当前文章 ID 动态插入 Script；不能把示例的 `post:<id>` 原样复制到静态页面。
Giscus 配置生成器


| 配置项 | 建议 |
| --- | --- |
| Language | Chinese |
| Repository | baaaaaaaaad/giscus |
| Page ↔ Discussions Mapping | Specific term（文章 `post:<id>`） |
| Discussion Category | General |
| Enable reactions | 开启 |
| Theme | 运行时按站点主题传入 `dark` / `light` |

以下代码只用于说明配置项；运行时由 `post.js` 将 `<id>` 换成真实 ID 并动态创建脚本，不要原样放进 `post.html`。评论仓库需要公开且已安装 Giscus App。

```
<script src="https://giscus.app/client.js"
        data-repo="baaaaaaaaad/giscus"
        data-repo-id="R_kgDOWI51uw"
        data-category="General"
        data-category-id="DIC_kwDOWI51u84DMzaJ"
        data-mapping="specific"
        data-term="post:<id>"
        data-strict="1"
        data-reactions-enabled="1"
        data-emit-metadata="0"
        data-input-position="bottom"
        data-theme="dark"
        data-lang="zh-CN"
        crossorigin="anonymous"
        async>
</script>
```
