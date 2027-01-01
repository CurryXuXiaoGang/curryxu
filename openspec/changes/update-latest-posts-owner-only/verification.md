# Verification

## Implementation Evidence

代码 commit：ea6f394（2027-01-01）。

| 命令（apps/home，除注明外） | 结果 |
|---|---|
| 实现前 `pnpm exec vitest run` | 20 failed / 1299 passed（实现子任务记录，失败原因符合预期） |
| `pnpm exec vitest run` | 1319 passed，1 skipped |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 退出码 0 |
| `pnpm build` | 通过；首屏 JS 125211 B、/news 151618 B（上限 153600 B） |
| `openspec validate update-latest-posts-owner-only --strict`（仓库根） | valid |
| `make e2e E2E_ARGS="e2e/posts.spec.ts e2e/posts-restore.spec.ts"`（仓库根） | 129 passed，1 skipped（实现子任务记录） |

任务评审（新上下文子代理，只读）：规格符合、质量通过，无 Critical / Important；两条 Minor（慢网超时风险、恢复用例只跑 Chromium）已记入 design.md 与本文件。

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 别人的文章不出现 | `blog-posts/index.test.ts`、`posts.spec.ts`「只列站长写的」 |
| 作者资料关着 | 同上 |
| 三篇、一篇或两篇、手机左右滑动 | `posts.spec.ts`「最近的文章列表」（现有） |
| 请求的样子、本语言为空时再请求一次、切换语言 | `posts.spec.ts`「向博客取文章」「切换语言换文章与等待」 |
| 另一种语言已经取到过、作者资料关着时切换语言 | `index.test.ts`、`LatestPosts.test.tsx` |
| 站长没有可列的文章 | `index.test.ts`、`posts.spec.ts` |
| 指向别处的地址 | `index.test.ts`、`posts.spec.ts`（现有） |

### 基线自检

arch.md §3：只改 `lib/` 的取文章模块；§4：类型检查与 lint 通过，8 秒超时保留；§5：单元、组件、端到端均有；§6：构建体积检查通过，无新依赖；§7：不带 Cookie（端到端「请求的样子」）。设计基线：组件与样式未改。

### 没有验证的

- 没跑 `make check` 和全量 `make e2e`（任务要求，推送后由 GitHub 跑）。
- 端到端用例写在实现之后，没有单独看过它们失败。
- `posts-restore.spec.ts` 按现有配置只跑 Chromium。
- 没对线上博客发请求；开关开、关的行为都按任务给出的接口事实用假博客模拟。
