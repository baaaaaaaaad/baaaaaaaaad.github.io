# 项目概览

纯静态、无后台的 Gist 博客，部署在 GitHub Pages（用户站点 `baaaaaaaaad.github.io`）。

- 托管：GitHub Pages，`main` 分支根目录直接发布，无构建步骤。
- 存储：GitHub Gist，`index.json` 保存文章元数据，每篇文章一个 `.md` 文件（新文章为 `id.md`，历史文件保留原名）。
- 读写：浏览器直接调用 GitHub API；读取匿名，写入需要 PAT（仅 `gist` 权限）。
- 技术栈：原生 HTML / CSS / JavaScript ES Modules（无框架、无包管理、无打包器、无测试）。
- 页面语言与注释：页面注释与文档保持中文；UI 文本支持中英文切换，语言资源存放于 `res/lang/zh.json` 与 `res/lang/en.json`，默认中文。语言优先级为 `?lang=` 查询参数 > `localStorage.lang` > 默认 `zh`；`?lang=` 只影响本次浏览，偏好仅在显式切换时持久化，`<html lang>` 动态更新。

> 写操作需要 Personal Access Token（PAT），仅勾选 `gist` 权限。
> 切勿把 PAT 写进源码；管理页只把 PAT 存进当前浏览器的 `localStorage`，并提供一键清除。
