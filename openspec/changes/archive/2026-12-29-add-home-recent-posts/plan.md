# Implementation Plan: add-home-recent-posts

Spec: openspec/changes/add-home-recent-posts/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

本次按协调者任务书：派出的 worker 自己按 TDD 写每个 Task，每个 Task 另派一个子代理评审（Agent 自定，见 design.md D15）。

## Global Constraints

- arch.md §2、§5：绿灯是 `make check` 与 `make e2e E2E_APP=home`。本机只跑相关用例，全量由协调者在 GitHub 上跑（任务书）。
- arch.md §3、§4：TypeScript strict，无 `any`；组件里不散落 `fetch`。外部调用设超时。
- arch.md §6：首屏 JS ≤ 150 KB（`pnpm build` 里的 check-size）。
- design.md 基线 §2、§4：只用现有令牌，格子 `radius-lg`、`surface-warm`；不写死颜色和像素字号。
- design.md 基线 §6、§7：超过 1 秒才显示骨架；键盘可达、焦点环完整；320px 无页面横向滚动。
- 不引新依赖；不改 `img-src`、隐私政策、blog 仓库。
- 测试不访问真实博客。

## Tasks

### Task 1: 安全策略放行博客来源
- OpenSpec tasks: 2.1
- Proves: home-page / 向博客取文章 / 请求的样子（策略不拦截）
- Files: `apps/home/edge/headers.json`、`apps/home/edge/viewer-request.js`、`infra/cfn/edge.yaml`（内联函数与响应头策略两处）、`apps/home/edge/edge.test.ts`
- Interfaces: 无
- RED: `edge.test.ts` 新增「connect-src 各处一致」：从 `headers.json`、404 响应头、`edge.yaml` 全部含 `connect-src` 的策略（跳过早报的 `sandbox` 策略，它没有 `connect-src`）取出指令，断言 `edge.yaml` 正好两处、四个值都等于 `'self' https://blog.curryxu.com`，且整条策略去掉该来源后与原策略逐字相同。现状缺来源，失败。
- GREEN: 三个文件里 `connect-src 'self'` 改为 `connect-src 'self' https://blog.curryxu.com`。
- Verify: `pnpm exec vitest run edge` 通过；`make infra-check` 通过。

### Task 2: 取文章与答复校验
- OpenSpec tasks: 2.2
- Proves: 向博客取文章 / 请求的样子、指向别处的地址；取不到文章时 / 博客报错、格式不对、八秒不答复
- Files: 新增 `apps/home/src/lib/blog-posts/index.ts`、`index.test.ts`
- Interfaces（Produces）:
  - `type Post = { title: string; summary: string; url: string; publishedAt: string }`
  - `class PostsError extends Error { reason: string }`，`reason` 取 `超时`、`网络或被拦`、`状态码 <n>`、`格式不对`
  - `loadRecentPosts(blogOrigin: string, signal?: AbortSignal): Promise<Post[]>`（最多 3 篇；调用方取消时原样抛出取消原因）
  - `shanghaiDate(iso: string): string`（YYYY-MM-DD）
- RED: 断言请求地址 `https://blog.curryxu.com/api/v1/posts?page_size=3`，init 只有 `credentials: 'omit'`、`cache: 'no-cache'`、`signal`（无 headers）；空列表得 `[]`；4 篇得前 3 篇且顺序不变；非 200、网页正文、不是对象、`items` 不是数组、缺 `title`/`summary`/`url`/`publishedAt`、空标题、日期解析不了、别处地址（`http:`、别的主机、带用户名、带端口、`javascript:`）各抛对应 `reason`；8000ms 抛 `超时`（含读正文阶段）、7999ms 不抛；`shanghaiDate('2026-12-27T17:30:00Z') === '2026-12-28'`。模块不存在，失败。
- GREEN: 手写 `fetch`，超时用 `AbortController` + `setTimeout`，读正文算在超时里；逐条校验全部条目后 `slice(0, 3)`。
- Verify: `pnpm exec vitest run blog-posts` 通过。

### Task 3: 端到端的缺省博客假答复
- OpenSpec tasks: 2.3
- Proves: 向博客取文章（测试里请求不出本机）
- Files: `apps/home/e2e/support/site-server.ts`、`site-server.test.ts`、`fixtures.ts`、新增 `blog-fixture.ts`
- Interfaces（Produces）:
  - `startSite({ port, api?, blog?, dist? })`：`blog.curryxu.com` 的 `/api/` 路径交给 `blog`，缺省是空列表假答复
  - `createFakeBlog(): FakeBlog`，`FakeBlog = { handle: Api; requests: { method: string; url: string; headers: IncomingHttpHeaders }[]; respond(reply: Reply): void; reset(): void }`
  - `type Reply = { items?: unknown[]; status?: number; raw?: { type: string; body: string }; delayMs?: number; hang?: boolean; cors?: boolean }`
  - Playwright fixture `blog: FakeBlog`，每个测试前 `reset()`
  - 假答复按线上行为只对 `Origin: https://curryxu.com` 回 `Access-Control-Allow-Origin`，带 `Vary: Origin`、`Cache-Control: no-cache`
- RED: `site-server.test.ts` 新增：缺省请求博客列表得 200 空列表与跨域头；别的来源没有跨域头。现状返回 HTML 占位页，失败。
- GREEN: 按上面接口实现。
- Verify: `pnpm exec vitest run e2e/support` 通过。

### Task 4: 文章格子与排列、截断
- OpenSpec tasks: 3.1
- Proves: 最近的文章列表（三个场景）、文章格子内容（三个场景）、还没有文章（两个场景）、向博客取文章
- Files: `apps/home/src/features/home/LatestPosts.tsx`、新增 `LatestPosts.module.css`、`LatestPosts.test.tsx`、新增 `apps/home/e2e/posts.spec.ts`；按需改 `sections.module.css`（删 `.soon*`）、`HomePage.test.tsx`、`About.test.tsx`、`vitest.setup.ts`（单元测试不许真的访问博客）
- Interfaces: Consumes Task 2、Task 3
- RED: 组件测试：3 篇得 3 个链接格子（标题 h3、摘要、`<time>`、`href`）；1 篇得 1 个；空摘要无摘要行；`<b>x</b>` 原样、无 `img`；空列表两句（中、英）、无链接。端到端：1280px 三列等宽等高并排、1 篇宽度为三分之一栏；375px 左右滑、第二格露一部分、页面无横向滚动、Tab 依次可见；标题 2 行摘要 3 行省略且两格等高；请求只有一条 GET、无 Cookie、无 OPTIONS、无 CSP 违规；点击在当前标签页打开。
- GREEN: `ul` 列表；<768px 为 `flex` + `overflow-x: auto` + `scroll-snap`，`li` 宽 85%；≥768px 为 `repeat(3, minmax(0, 1fr))`。整格一个 `<a>`。高度令牌 `--card-height: calc(var(--space-12) * 4 + var(--space-8))`（224px）。链接下划线沿用基线：静止不加、悬停与键盘聚焦时加，须让 `no-hardcoded-values.test.ts` 把这个样式文件列进允许清单并满足其规则。
- Verify: `pnpm exec vitest run` 通过；`playwright test posts.spec.ts` 通过。

### Task 5: 骨架、失败占位、警告、固定高度
- OpenSpec tasks: 3.2
- Proves: 等待博客时（两个场景）、取不到文章时（五个场景）、文章区高度不变（两个场景）
- Files: `LatestPosts.tsx`、`LatestPosts.module.css`、`LatestPosts.test.tsx`、`posts.spec.ts`
- Interfaces: Consumes `PostsError.reason`
- RED: 组件测试（假时钟）：999ms 无骨架、1000ms 有 3 个骨架格；8000ms 出占位并只有一条 `console.warn('最近的文章没取到：超时')`；500、网页、网络错误各一条对应原因；空列表无警告；卸载不警告；StrictMode 下不多警告。端到端：`/#about` 处「关于我」离页顶距离在 等待、0、1、3、取不到 下相同，五种宽度（320、375、768、1024、1280）× 深浅两种外观；3 秒后到 3 篇时位置不变；被拦下时页面其他部分照常、无 `alert`、一条本页警告。320px 只要求 375 与 1280 按规格相等之外再记录结果。
- GREEN: 一个 `min-height: var(--card-height)` 的容器装下四种内容；占位框在其中居中；骨架用 `Delayed`。
- Verify: 同 Task 4。

### Task 6: 后退缓存重取与英文注明
- OpenSpec tasks: 3.3、3.4
- Proves: 下线文章从首页消失（三个场景）、英文界面的文章（两个场景）、向博客取文章 / 切换语言
- Files: `LatestPosts.tsx`、`LatestPosts.module.css`、`content.ts`、两个测试文件
- Interfaces: Consumes `useBackCacheRestore(onRestore)`、`useI18n().lang`（不自己判断语言）
- RED: 组件测试：`pageshow persisted` 重取，得到前旧内容还在，成功换新、失败换占位并警告；`persisted=false` 不重取；英文标题旁有 `Written in Chinese`、标题摘要 `lang="zh-CN"`、区块名仍是 `Latest posts`；中文页没有这句；切换语言不再请求。端到端：刷新与返回后下线文章消失；返回时重取失败换占位；英文页与切换语言。
- GREEN: 重取前取消上一次；`content.ts` 加 `chineseNote`（中文为空串）。
- Verify: 同 Task 4。

### Task 7: 整体验收与上线手册
- OpenSpec tasks: 4.1、4.2
- Proves: 主页不需要登录（两个场景）、关于我 / 英文内容与中文对应
- Files: `apps/home/e2e/home.spec.ts`、`posts.spec.ts`、`infra/README.md`
- Interfaces: Consumes `blog` fixture
- RED: `home.spec.ts` 的旧占位用例断言「不向博客发请求」，现在失败；改为规格里的新场景。「认证服务不可用」只统计本站 `/api`。英文汉字检查在有中文文章时排除文章标题与摘要。`posts.spec.ts` 加两种外观、320px 的 axe。
- GREEN: 改用例；`infra/README.md` 的「发布与回滚」下写本次顺序（先 `infra/edge.sh` 再发布静态页；会一起带上早报）与分辨「还没有文章」和「没取到」的步骤。
- Verify: `playwright test home.spec.ts posts.spec.ts` 与受影响的其他用例通过；`pnpm lint`、`typecheck`、`build` 通过。

## Review Focus

1. 文章标题或摘要是一长串没有空格的字母或网址：应在格子内换行并截断，不撑宽页面（Task 4 加用例）。
2. 返回时重取还没答复又按了一次返回，或第一次请求还挂着：旧请求的结果不得盖掉新的（Task 6 加用例）。
3. 访客用键盘在手机宽度上聚焦第三格：格子滚入视口且焦点环不被裁掉（Task 4 加用例）。
4. 博客返回 200 的 `null` 或数组：按格式不对处理，不让页面崩（Task 2 加用例）。
5. 切换语言时请求还在路上：不重发、不丢结果（Task 6 加用例）。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1 | 写本计划前已做（合入 `add-ai-news-page` 分支，核对记录在 design.md） |
| 2.1 | Task 1 |
| 2.2 | Task 2 |
| 2.3 | Task 3 |
| 3.1 | Task 4 |
| 3.2 | Task 5 |
| 3.3、3.4 | Task 6 |
| 4.1、4.2 | Task 7 |
