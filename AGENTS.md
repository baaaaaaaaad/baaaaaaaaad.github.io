# AGENTS.md

Gist Blog（无后台）— GitHub Pages + Gist + GitHub API

本文件是仓库的唯一项目说明，同时作为编码代理的工作指南。

## 项目概览

纯静态、无后台的 Gist 博客，部署在 GitHub Pages（用户站点 `baaaaaaaaad.github.io`）。

- 托管：GitHub Pages，`main` 分支根目录直接发布，无构建步骤。
- 存储：GitHub Gist，`index.json` 保存文章元数据；新文章文件名即 `id.md`（2026-12-12 起），历史文件保留原名，均按 `filename` 字段定位。
- 读写：浏览器直接调用 GitHub API；读取匿名，写入需要 PAT（仅 `gist` 权限）。
- 技术栈：原生 HTML / CSS / JavaScript ES Modules（无框架、无包管理、无打包器、无测试）。
- 动效约定：本站不需要适配系统“减少动态效果”（`prefers-reduced-motion`）偏好；新增动画时无需为此添加特殊分支。
- 无障碍约定：本站不再适配无障碍（2026-12-12 起移除全部 `aria-*`、`role` 标注与读屏播报），新增代码无需添加无障碍属性；历史实现见 git。保留键盘焦点样式、面板 `inert` 隔离与方向键/Tab 导航等键盘可用性能力。

> 写操作需要 Personal Access Token（PAT），仅勾选 `gist` 权限。
> 切勿把 PAT 写进源码；管理页只把 PAT 存进当前浏览器的 `localStorage`，并提供一键清除。

## 快速开始

1. 在 https://gist.github.com/new 创建 **公开 Gist**，添加 `index.json` 文件：

   ```json
   {
     "version": 1,
     "site": { "title": "Blog For Navigation", "description": "博客由 Gist 驱动", "author": "yourname" },
     "posts": []
   }
   ```

   记下 **Gist ID**（URL 末尾的一长串）。

2. 打开 `res/js/config.js`，把 `GIST_ID`、`OWNER` 改为你的实际值。
3. 把本项目所有文件推送到你的 GitHub Pages 仓库（根目录或 `docs/`）。
4. 在仓库 Settings → Pages 启用 Pages，访问站点。
5. `res/js/gist.js` 顶部 `USE_MOCK_DATA` 决定是否走内存 Mock（默认 `false`，直接访问真实 Gist）。
   本地调试时可临时改为 `true`，所有读写都短路到内存变量，刷新后丢失。
6. 第一次发布：在首页通过左方向按钮或方向键连续三次进入管理面板，粘贴**仅 `gist` 权限**的 PAT，填好内容后点击「保存」。

## 本地预览

不要用 `file://` 直接打开，ES Modules 与 `fetch` 会被浏览器拦截。在仓库根目录起静态服务器：

```powershell
python -m http.server 8000
# 或
npx --yes serve .
```

然后访问 `http://localhost:8000/`。没有 install、build、lint、test 命令。

## 页面

- `index.html`：首页时钟、日期、今日进度，以及同页搜索、文章列表和管理面板。
- `post.html?id=...&slug=...`：新文章详情页（按永久 ID 定位）；旧文章暂用 `post.html?slug=...`。
- 详情页左上角返回按钮进入 `index.html?view=article&lang=...` 的文章列表，不恢复筛选、页码或滚动位置；浏览器返回键仍按历史记录导航。
- 两个页面都支持 `?lang=zh|en` 切换界面语言（默认中文）；只翻译 UI 文案，文章正文不翻译。语言包在 `res/lang/`，由 `res/js/i18n.js` 管理。切换入口仅首页右下语言按钮；详情页右上导航只保留主题按钮，语言跟随 `localStorage.lang` 与首页带入的 `?lang=`。

## 文档索引

完整文档已拆分到 `docs/` 下，按需查阅：

- [docs/overview.md](docs/overview.md) — 项目概览
- [docs/done.md](docs/done.md) — 已完成任务归档
- [docs/todo.md](docs/todo.md) — 当前待办（已完成项归档到 done.md）
- [docs/local-preview.md](docs/local-preview.md) — 本地预览
- [docs/pages.md](docs/pages.md) — 页面说明与首页雨景背景排查
- [docs/file-structure.md](docs/file-structure.md) — 文件结构与页面加载关系
- [docs/features.md](docs/features.md) — 功能清单与回归约定
- [docs/data.md](docs/data.md) — 数据读写（`index.json` 结构、约定）
- [docs/coding-conventions.md](docs/coding-conventions.md) — 编码约定
- [docs/security.md](docs/security.md) — 安全提示（PAT）
- [docs/migration.md](docs/migration.md) — 页面模板迁移待办
- [docs/admin-todo.md](docs/admin-todo.md) — 管理面板后续待办
- [docs/performance.md](docs/performance.md) — 性能与流畅度待办
- [docs/comments.md](docs/comments.md) — 评论功能方案（Giscus）
- [docs/extensions.md](docs/extensions.md) — 可选扩展与优化待办
- [docs/known-pitfalls.md](docs/known-pitfalls.md) — 已知陷阱
- [docs/verification.md](docs/verification.md) — 修改后的验证清单

## 安全提示

- PAT 权限**仅勾选 `gist`**；不要勾选 `repo` 或其他权限。
- PAT 只保存在浏览器本地（`localStorage.gh_pat`），可在管理页右上角随时清除。
- 切勿把 PAT 写入源码、示例、日志或提交记录。
