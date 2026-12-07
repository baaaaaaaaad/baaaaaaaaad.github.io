# 讨论记录

## 中英文切换

已确认的决策：

- **范围**：只翻译界面文案，文章正文、标题、摘要、标签保持原文，不做机器翻译。
- **默认语言**：中文（`zh`）。
- **URL 约定**：用查询参数 `?lang=zh` / `?lang=en` 表达当前语言，便于分享链接。优先级为 `?lang=` > `localStorage.lang` > 默认 `zh`。分享链接里的 `?lang=` 只影响本次浏览，不写入接收者的 `localStorage`；偏好仅在显式点击切换按钮时持久化。
- **评论**：Giscus 在中英文下共用同一个 `post:<id>` Discussion，只切换组件自身的界面语言。
- **切换方式**：整页刷新，不做客户端动态重渲染（静态架构下最简单可靠）。

实现要点见 [coding-conventions.md](coding-conventions.md) 的「UI 文案国际化」与 [features.md](features.md) 的「中英文切换」。

## 待讨论

- 是否为文章正文增加语言标记（Front Matter 里加 `lang`），以便同一篇文章显示多语言版本。
- ~~是否把 `?lang=` 链接到导航/上一篇/下一篇以外的分享渠道~~ 已确认不需要：站内链路经 `Util.postUrl()` 已闭环，地址栏分享由 `history.replaceState` 自动带上 `?lang=`；正文不翻译，不向搜索引擎声明双语版本。
