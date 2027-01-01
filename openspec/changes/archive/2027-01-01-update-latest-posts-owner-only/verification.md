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

## OpenSpec Verify

时间 2027-01-01；核对的 commit 8c1f66f（代码 ea6f394），对比 origin/main；新上下文（没有参与实现的会话）。

| 维度 | 结果 |
|---|---|
| Completeness | 2/2 任务，2 条 MODIFIED 需求 |
| Correctness | 2/2 需求有实现，全部场景有处理与测试 |
| Coherence | D1–D6 与实现一致；D7 是流程决定 |

### 证据

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run` | 1319 passed，1 skipped |
| `pnpm lint`、`typecheck`、`format:check`（apps/home） | 退出码 0 |
| `make e2e E2E_ARGS="e2e/posts.spec.ts e2e/posts-restore.spec.ts"` | 129 passed，1 skipped |
| `blog-posts/index.ts` 换回 origin/main 后跑取文章、最近的文章、主页三个测试文件 | 20 条失败 |
| 同上，`make e2e E2E_ARGS="e2e/posts.spec.ts --project=chromium --grep 只列站长写的\|向博客取文章\|按界面语言\|切换语言"` | 16 failed，2 passed |
| 恢复后重跑那三个测试文件、`pnpm build` | 113 passed；构建与体积检查通过；工作区干净 |

### 博客代码对照（只读，blog main 5709cc9f）

- `list_posts`：开关关着时带 `author=` 返回空列表，各项 `author` 为 null；页面再不带条件取一遍，列出最近 3 篇。
- 开关开着时 `author=curry` 按主页地址做存在性匹配；站长有文章时只发带条件的请求（本语言有则 1 次，否则 2 次），不会拿到别人的。
- 退出写作：main 上还没有；未合并分支 add-author-data-rights 的署名是 `handle: null`、开关关着也保留，页面会跳过。

### 相对主规格 home-page 的行为变化

| 项 | 变化 | 是否必要 |
|---|---|---|
| 请求地址 | 多 `author=curry` | 必要 |
| 列哪些 | 只列站长写的（作者为空的也算） | 必要（需求本身） |
| 请求次数 | 开关开着不变；关着时每种界面语言的首次取从 1–2 次变 3–4 次 | 必要（两种状态都要能用） |
| 8 秒总时限 | 时限不变，现在由更多次串行请求共用 | 接受（design Risks） |
| 切换语言 | 开关关着时会重发已发过的带条件请求 | 非必要，见 W1 |
| 语言优先与回退、失败文案与警告、不带 Cookie 与请求头、下线消失、卡片 | 无变化 | — |

### CRITICAL

无。

### WARNING

- W1：开关关着时切换语言，第一遍会把这次打开里发过的 `author=curry` 请求再发一遍（例如中文切英文发 `curry:en`、`curry:zh`、`en` 三条，原先 1 条），与主规格「切换语言换文章」的「已经得到结果的语言 MUST NOT 再请求」在 `curry:zh` 上不一致（`blog-posts/index.ts` 的 `pass`；`index.test.ts`「本语言有文章就不用手里的顶替」的请求列表可见）。页面显示正确，只多请求，博客打开开关后消失。处理结论：不在核对里改代码；手里的列表没有署名时可以整个跳过第一遍，留给协调者决定。

### SUGGESTION

- S1：「向博客取文章」写的是复用「站长署名」的列表，实现里不带条件的那遍也复用没署名的列表（行为与原先一致），规格可补一句。处理结论：记录。
- S2：开关关着时页面分不出作者：博客开放写作后若再关开关，别人的文章会出现；匿名文章会被跳过且不补足 3 篇。处理结论：博客保持开关打开（design Risks 已记前半）。
- S3：`infra/README.md` 新增的请求说明插在「两种情况页面一样」之前，「两种情况」指代变远。处理结论：记录。

### 没有验证的

- 没跑 `make check` 和全量 `make e2e`。
- 没对线上博客发请求，两种开关状态用假博客模拟。
- `posts-restore.spec.ts` 只跑 Chromium；还原源码的 e2e 只跑 Chromium 的相关分组。

## Baseline Compliance

| 基线条款 | 核对结果 |
|---|---|
| arch.md §3 目录 | 源码只改 `lib/blog-posts` |
| arch.md §4 编码 | lint、类型检查通过；无 `any`；请求仍有 8 秒超时 |
| arch.md §5 测试 | 单元、组件、端到端都有 |
| arch.md §6、§7 | 依赖无变化，体积检查通过；不带 Cookie |
| design.md（界面） | 组件与样式未改 |
