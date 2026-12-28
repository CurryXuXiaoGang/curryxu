# Verification: add-home-recent-posts

## Implementation Evidence

时间：2026-12-29。代码提交：78a2982（基线合并提交 2ee22cd，含 `add-ai-news-page` 0b436d4）。

| 命令 | 结果 |
|---|---|
| `pnpm exec vitest run`（apps/home） | 49 个文件通过、1 个跳过；1171 条通过、1 条跳过 |
| `pnpm lint`、`typecheck`、`format:check` | 通过 |
| 构建里的首屏检查（`node scripts/check-size.mjs`） | 首屏 123140 B；`/news` 149548 B；上限 153600 B |
| `make infra-check`（策略改完时） | 通过；脚本用例 400 通过 0 失败；actionlint 未安装，跳过 |
| `playwright test posts.spec home.spec` | 86 通过、1 失败（失败的是不提交的排查探针） |
| `playwright test no-links` | 首轮通过，之后未再改到它覆盖的布局 |
| `playwright test posts-restore` | 2 通过 |

端到端在 `lockf` 锁内跑。首轮 100 条里 5 条失败：键盘聚焦没滚到第二格（实现缺陷，已修）、已登录内容对比没等博客答复（用例问题）、三栏宽度差 0.016px（用例比得过严，改为按像素取整比较）、两条返回用例页面没进后退缓存（换完整 Chromium 后通过）。

本机没跑全量 `make check` 与全部端到端，由协调者在 GitHub 上跑。端到端用例是实现之后写的，没有逐条先看失败；组件、单元和边缘测试是先失败后通过。

### Scenario → 测试

| 要求 | 测试 |
|---|---|
| 最近的文章列表 | `posts.spec.ts`（三篇、一两篇、手机左右滑、Tab）、`LatestPosts.test.tsx` |
| 文章格子内容 | `posts.spec.ts`（日期与链接、过长与空摘要、封面与标签文字） |
| 向博客取文章 | `posts.spec.ts`（请求的样子、切换语言、别处地址）、`blog-posts/index.test.ts`、`edge.test.ts` |
| 还没有文章、取不到文章时、等待博客时 | `LatestPosts.test.tsx`、`posts.spec.ts` |
| 文章区高度不变 | `posts.spec.ts`：5 种宽度 × 2 种外观，等待、骨架、0、1、3 篇、取不到；`/#about` 两种宽度 |
| 下线文章从首页消失 | `posts.spec.ts`（刷新）、`posts-restore.spec.ts`（返回） |
| 英文界面的文章、关于我 | `posts.spec.ts`、`LatestPosts.test.tsx` |
| 主页不需要登录 | `home.spec.ts`、`HomePage.test.tsx` |

### 基线自检

design.md 的 Baseline Compliance 表仍成立：只用现有令牌（`no-hardcoded-values.test.ts`）；两种外观与 375、1280px 的 axe 无 serious / critical，320、768、1024px 无横向溢出；无新依赖；偏离仍只有 D1（owner 选定）。
