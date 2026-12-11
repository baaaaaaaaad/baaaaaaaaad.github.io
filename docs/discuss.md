# 讨论记录

> 仅保留仍需讨论或后续跟踪的事项；已完成、已关闭事项归档到 [done.md](done.md)，当前行为见对应功能/数据文档。

## 待讨论

- 暂无。

## 已讨论（仅保留结论，详情见关联文档）

- **文章缓存第一阶段**：已完成实现与受控验证；完成记录见 [done.md](done.md)「文章缓存第一阶段整改」，当前行为见 [features.md](features.md) 与 [data.md](data.md)，验收记录见 [verification.md](verification.md)。
- **中英文切换**：决策与实现要点见 [features.md](features.md)「中英文切换」、[coding-conventions.md](coding-conventions.md)「UI 文案国际化」，完成记录见 [done.md](done.md)。
- **详情页返回列表**：左上角固定返回带当前语言的文章列表，左方向键或 Esc 等效；以 `?view=article` 直接打开时跳过首页→列表滑动过渡。暂不恢复筛选、页码和滚动位置，浏览器返回键仍按历史记录导航。
- **`?lang=` 分享渠道**：已确认不需要额外分享链接；站内链路经 `Util.postUrl()` 已闭环，正文不翻译，不向搜索引擎声明双语版本。
