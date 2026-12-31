# 主页「最近的文章」按界面语言分开列 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。步骤用复选框跟踪。

Spec: openspec/changes/update-latest-posts-language/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 中文界面列中文文章、英文界面列英文文章；本语言没有时列另一种并注明；新旧博客接口都能用。

**Architecture:** 取文章模块负责请求、筛选、回退和 8 秒合计超时；组件按界面语言记结果、换列表。端到端先把文章用例搬上 WebKit。

**Tech Stack:** React 19、TypeScript、Vitest + Testing Library、Playwright。

## Global Constraints

- 「绿灯 = `make check` 通过。」（arch.md §2）`make check`、`make e2e` 用 `lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>` 排队；平时只跑主页的测试。
- 「`strict` 打开；禁止 `any`」「所有外部调用……必须设置超时」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」（设计基线 §2.1）
- 只改 `apps/home`；不改登录服务、数据库、云资源。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱、没修的弱点。
- 提交作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。不推送、不开 PR、不合并、不发布。

## Review Focus

1. 后退缓存恢复后、答复到达前切走又切回来：不能出现恢复前的旧文章（Task 3）。
2. 恢复时界面语言也变了（别的页面改过）：不能在新语言标题下显示旧列表（Task 3）。
3. `language` 是 `null`、`"EN"` 或数字：跳过该篇，不整体失败（Task 2）。
4. 第一次答复全是不认识的语言：当作一篇没有，再请求另一种（Task 2）。
5. 取失败后切走再切回来：仍是占位两句，不再请求、不多一条警告（Task 3）。

## Tasks

### Task 1: 文章端到端用例在 WebKit 上运行

- OpenSpec tasks: 1.1
- Proves: home-page / 最近的文章列表、向博客取文章（现有场景在 WebKit 上成立）
- Files:
  - Create: `apps/home/e2e/support/webkit.ts`
  - Modify: `apps/home/e2e/social-focus.spec.ts`（改用共用件）、`apps/home/e2e/posts.spec.ts`、`apps/home/playwright.config.ts`
- Interfaces: Produces `proxyToFakeSite(context: BrowserContext): Promise<void>`：`curryxu.com` 与 `blog.curryxu.com` 的请求带原方法、原请求头和对应的 `host` 转给本机假站点，状态码、响应头（含跨域头）、正文原样返回；其他域名掐掉；转发出错（假站点关闭时的悬挂请求）就掐掉该请求。
- 本任务只改测试设施，TDD 例外；验证方式是现有用例在两个浏览器通过。

- [ ] **Step 1:** webkit 项目的 `testMatch` 改为 `['social-focus.spec.ts', 'posts.spec.ts']`。
- [ ] **Step 2:** Run `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/posts.spec.ts"`；Expected：webkit 项目多数失败（连不到假站点）。
- [ ] **Step 3:** 写共用件；两个 spec 在 `browserName === 'webkit'` 时调用。`posts.spec.ts` 里：划动那条在 WebKit 上 `test.skip`（依赖 Chromium 调试协议）；逐个聚焦那条在 WebKit 上按 `Alt+Tab`。
- [ ] **Step 4:** Run `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/posts.spec.ts e2e/social-focus.spec.ts"`；Expected：两个项目全过。WebKit 上若有与本任务无关的真实差异，停下来报告。
- [ ] **Step 5:** Commit `test(home): 文章端到端用例也在 WebKit 上跑`

### Task 2: 取文章按语言

- OpenSpec tasks: 2.1、2.2
- Proves: 文章按界面语言列出、没有本语言文章时列另一种、向博客取文章、等待博客时 / 两次都慢、取不到文章时 / 第二条请求失败
- Files:
  - Modify: `apps/home/src/lib/blog-posts/index.ts`、`apps/home/src/lib/blog-posts/index.test.ts`
  - Modify: `apps/home/src/features/home/LatestPosts.tsx`（只改调用处，让类型通过）、`apps/home/src/features/home/HomePage.test.tsx`（请求地址）
- Interfaces:
  - Consumes: `type Lang = 'zh' | 'en'`（`../i18n`，只导入类型）
  - Produces: `type Post = { title: string; summary: string; url: string; publishedAt: string; language: Lang }`；`loadRecentPosts(blogOrigin: string, lang: Lang, signal?: AbortSignal): Promise<Post[]>`，返回的各篇语言相同，最多 3 篇；两种都没有返回 `[]`。

- [ ] **Step 1: RED**　现有用例补 `lang` 参数，地址改为 `…/api/v1/posts?language=zh&page_size=3`。新增（`urls` 为请求过的地址）：
  - 「文章按界面语言列出 / 混着两种语言」：`en`，答复 `[zh, en, zh]` → 只有那篇 `en`，请求 1 次。
  - 「先筛后取 3 篇」：`en`，答复 `zh` 1 篇加 `en` 4 篇 → 前 3 篇 `en`。
  - 「没有 language 算中文」：`zh`，答复无字段 → 各篇 `language === 'zh'`。
  - 「不认识的语言跳过」：`language` 为 `'ja'`、`null`、`'EN'`、`1` 的篇目（其中一篇地址在别处）→ 跳过且不抛错。
  - 「旧博客接口 / en」：答复无字段 → 返回这些 `zh`，请求 1 次。
  - 「本语言为空时再请求一次」：`en`，第一次 `[]`、第二次 `zh` → 地址依次 `language=en`、`language=zh`。
  - 「全是不认识的语言」→ 发第二次请求。
  - 「两种都没有」→ `[]`，请求恰好 2 次。
  - 「两次都慢」：假时钟，第一次 5000ms 后答 `[]`、第二次不答 → 7999ms 未结束，8000ms 抛 `PostsError('超时')`。
  - 「第二条请求失败」：500 → `reason === '状态码 500'`。
  - 「取消」：第二次请求途中 abort → 抛 signal 的原因，第二次请求的 signal 已中止。
- [ ] **Step 2:** Run `pnpm --dir apps/home exec vitest run src/lib/blog-posts`；Expected：新增用例与地址断言失败。
- [ ] **Step 3: GREEN**　一个计时器、一个 `AbortController` 包住两次请求。流程：请求 `lang` → 有本语言取前 3；否则用同一答复里的另一种取前 3；还没有才请求另一种并只取那种。`language` 缺省 `zh`，非 `zh`/`en` 在其他校验前跳过。
- [ ] **Step 4:** Run `pnpm --dir apps/home exec vitest run` 与 `pnpm --dir apps/home exec tsc --noEmit`；Expected：全过。
- [ ] **Step 5:** Commit `feat(home): 取文章时按界面语言筛选和回退`

### Task 3: 主页按语言显示、切换与恢复

- OpenSpec tasks: 3.1、3.2、3.3
- Proves: 没有本语言文章时列另一种、切换语言换文章、还没有文章、下线文章从首页消失、文章区高度不变、向博客取文章 / 切换语言
- Files:
  - Modify: `apps/home/src/features/home/LatestPosts.tsx`、`content.ts`、`LatestPosts.test.tsx`
  - Modify: `apps/home/e2e/support/fake-blog.ts`、`apps/home/e2e/posts.spec.ts`
  - Modify（仅当高度用例不过）: `apps/home/src/features/home/LatestPosts.module.css`
- Interfaces:
  - Consumes: Task 1 的 WebKit 设施、Task 2 的 `loadRecentPosts`
  - Produces: `content[lang].otherLanguageNote`（替换 `postsNote`）：zh `英文文章`，en `Written in Chinese`；`FakeBlog.respond(next: Reply | ((language: string | null) => Reply))`，函数收到请求里的 `language`。
- 状态约定：按界面语言记 `Post[]`，只活在组件里。成功结果为空或是另一种语言时，两种语言都记；失败只记当前语言为 `[]`。切语言中止在途请求。后退缓存恢复时清空记录并重取当前语言，屏幕上的内容另存、到新答复为止；一旦界面语言与它不同就丢掉。恢复的监听回调要稳定（屏幕内容经 ref 读），并用捕获阶段，赶在语言恢复之前。等待样子按语言重新计 1 秒。

- [ ] **Step 1: RED（组件）**　改掉「切换语言不再请求」「请求还在路上时切换语言：不重发」「英文页的注明在等待时就在」三条。新增：
  - 「两种界面各列各的」：标题、`lang`（`zh-CN` / `en`），没有两句注明。
  - 「英文界面只有中文文章」→ `Written in Chinese`；「中文界面只有英文文章」→ `英文文章`。
  - 「旧博客接口」：两种界面各请求 1 次，只有英文界面有注明。
  - 「等待、0 篇、取不到没有注明」。
  - 「切过去再切回来」：切到没取过的语言时旧标题立即消失，999ms 无骨架、1000ms 有；切回来请求数不变。
  - 「马上切回来」：en 请求 `signal.aborted`，之后答复也不改变中文列表，`console.warn` 未调用。
  - 「回退结果记给两种语言」：en 回退到 zh 后切中文，不再请求。
  - 「失败后切回来不重试」：请求数与警告数不增。
  - 「返回后再切换语言」：两种都看过 → `pageshow(true)` → 切换时重新请求。
  - 「恢复后答复前切走再切回」：不出现恢复前的标题。
  - 「恢复时语言也变了」：存储里改成另一种语言后 `pageshow(true)`，旧标题不在。
- [ ] **Step 2:** Run `pnpm --dir apps/home exec vitest run src/features/home`；Expected：新增用例失败。
- [ ] **Step 3: RED（端到端）**　假博客支持按语言答复。`posts.spec.ts`：改「请求的样子」的地址与「切换语言」那条；「关于我 / 英文内容与中文对应」的汉字检查保留。新增：两种界面各列各的；两个方向的回退与注明；旧接口；两种都 0 篇（两条请求）；切过去再切回来（英文 `delayMs: 3000`）；两次都慢（第一次 `delayMs: 5000` 空、第二次 `hang`，从打开到占位在 7.5–10 秒之间）。高度用例对中英文各跑一遍，状态加「注明另一种语言」和「切换语言等待（点击后、骨架出现后各量一次）」。
- [ ] **Step 4:** Run `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/posts.spec.ts"`；Expected：新增用例失败。
- [ ] **Step 5: GREEN**　按状态约定实现；格子的 `lang` 取自 `post.language`；注明只在列表非空且语言不同于界面时渲染。高度用例不过时只改 `.head` 的样式，用现有令牌。
- [ ] **Step 6:** Run `pnpm --dir apps/home exec vitest run`，再 `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/posts.spec.ts e2e/posts-restore.spec.ts"`；Expected：两个浏览器全过。
- [ ] **Step 7:** Commit `feat(home): 最近的文章按界面语言分开列`

### Task 4: 截图与整体核对

- OpenSpec tasks: 4.1、4.2
- Proves: 文章区高度不变；全部需求的回归
- Files: Create（不提交）`.superpowers/shots/update-latest-posts-language/`、临时的 `apps/home/e2e/zz-shots.spec.ts`
- Interfaces: Consumes Task 3 的假博客
- 本任务不改功能代码，TDD 例外。

- [ ] **Step 1:** 临时用例截 375 与 1280 × 浅色与深色 × 中英文共 8 张（英文界面用回退状态，带注明）；逐张看，然后删掉临时用例，`git status` 里没有它。
- [ ] **Step 2:** Run `pnpm --dir apps/home lint`、`format:check`、`typecheck`、`build`；Expected：退出码 0。
- [ ] **Step 3:** Run `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e` 与 `… make check`；Expected：通过。失败逐条点名。
- [ ] **Step 4:** 把命令、结果摘要、commit、Scenario → 测试覆盖表、基线自检写进 `verification.md`，勾选 tasks.md；Commit `docs(spec): 记录 update-latest-posts-language 的实施证据`

## tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 2.1、2.2 | 2 |
| 3.1、3.2、3.3 | 3 |
| 4.1、4.2 | 4 |
