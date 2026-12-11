# 讨论记录

> 仅保留仍需讨论或后续跟踪的事项；已完成、已关闭事项归档到 [done.md](done.md)，当前行为见对应功能/数据文档。

## 待讨论

- 暂无。

## 已讨论（仅保留结论，详情见关联文档）

- **详情页语言切换入口**（2026-12-12）：候选过双击主题按钮、独立语言按钮、长按暗号三案；用户决定**先跳过**不实施，后续如再做推荐独立 `#language-toggle` 浮动按钮（复用 `res/js/i18n.js` 全局监听）。
- **首页与详情页方向/功能按钮尺寸统一**（2026-12-12）：已实施——浮动功能按钮统一基准 44×44px、字号 20px；详情页 `.navigation-icon` 桌面端 52→44px 且 ≤768px 不再缩小；`.back-button` 字号统一为 20px；SW 版本升至 `static-v72`。完成记录见 [done.md](done.md)。
- **文章缓存第一阶段**：已完成实现与受控验证；完成记录见 [done.md](done.md)「文章缓存第一阶段整改」，当前行为见 [features.md](features.md) 与 [data.md](data.md)，验收记录见 [verification.md](verification.md)。
- **中英文切换**：决策与实现要点见 [features.md](features.md)「中英文切换」、[coding-conventions.md](coding-conventions.md)「UI 文案国际化」，完成记录见 [done.md](done.md)。
- **详情页返回列表**：左上角固定返回带当前语言的文章列表，左方向键或 Esc 等效；以 `?view=article` 直接打开时跳过首页→列表滑动过渡。暂不恢复筛选、页码和滚动位置，浏览器返回键仍按历史记录导航。
- **`?lang=` 分享渠道**：已确认不需要额外分享链接；站内链路经 `Util.postUrl()` 已闭环，正文不翻译，不向搜索引擎声明双语版本。
