# 待办

暂无待办；已完成事项见 [done.md](done.md)。

- 讨论下优化亮暗切换动画效果
- 讨论下优化首页文章列表的滚动体验,


关于移除全部减弱动画相关配置的讨论

先梳理当前涉及 prefers-reduced-motion 的位置，只有一处：
- res/css/index.css 的 @media (prefers-reduced-motion: reduce)，作用是禁用首页 .slide-navigation 按钮的 hover/active 位移动画。
主题切换动画走的是 document.startViewTransition，并没有在 CSS 里被这处媒体查询覆盖，所以即便移除该配置，主题动画本身不受影响。

我的建议：可以移除，但需要同步改一处 JS。
- 移除 CSS 里那段 @media (prefers-reduced-motion: reduce) 后，导航按钮的 hover/active 动画在所有用户下都生效。这些是轻量 transform，不会引发布局，体验上可以接受。
- 但主题扩散动画对「偏好减弱动画」的用户目前是直接切换（因为浏览器原生 view transition 在该偏好下会跳过动画），移除 CSS 配置不会改变这一点。
- 如果目标是「移除全部减弱动画相关配置」并让主题动画也对这类用户播放，需要在 theme.js 的 setTheme 里不再依赖浏览器自动跳过，而是显式走 startViewTransition。当前代码已经这样做了，所以无需额外改动。


