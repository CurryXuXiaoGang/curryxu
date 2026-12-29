# Verification: add-home-recent-posts

## Implementation Evidence

时间：2026-12-29。代码提交：78a2982（基线合并提交 2ee22cd，含 `add-ai-news-page` 0b436d4）。

| 命令 | 结果 |
|---|---|
| `pnpm exec vitest run`（apps/home） | 49 个文件通过、1 个跳过；1171 条通过、1 条跳过 |
| `pnpm lint`、`typecheck`、`format:check` | 通过 |
| 端到端构建里的首屏检查（带自媒体假数据） | 首屏 123140 B；`/news` 149548 B；上限 153600 B |
| 缺省 `pnpm build`（与发布脚本一致），78a2982 的代码 | 首屏 123321 B；`/news` 149728 B |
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

## OpenSpec Verify

时间：2026-12-29。被核对提交：02af911（相对 `origin/feature/add-ai-news-page` 0b436d4）。新上下文：是；核对者没有参与实现。owner 没有看过代码。只读核对，未改代码。

| 维度 | 结果 |
|---|---|
| 完整性 | 任务 10/10；ADDED 9 条、MODIFIED 2 条都有实现；REMOVED「最近的文章占位」已确认去掉 |
| 正确性 | 11 条要求有实现与测试；1 处偏离规格（W1） |
| 一致性 | 与 design.md 一致；偏离基线仍只有 D1（owner 选定） |

`openspec validate add-home-recent-posts --strict` 通过。PR 34 在 02af911 上的 `check`、`e2e`、`security` 全部成功（本机没跑的全量检查以此为证据）。

### CRITICAL

无。

### WARNING（均未处理，待协调者决定）

- **W1 `blob:`、`filesystem:` 地址能通过校验**（`apps/home/src/lib/blog-posts/index.ts` 的 `blogUrl`，只比了来源）。重现：假博客返回 `url: "blob:https://blog.curryxu.com/abc"` 或 `"filesystem:https://blog.curryxu.com/temporary/a"`，首页照样出格子，`href` 就是这个值；规格要求只指向 `https://blog.curryxu.com/` 下的地址，应按取不到处理。实际危害很小：点 `blob:` 那个，Chromium 拒绝打开（`Not allowed to load local resource`），停在首页。改法：另要求 `url.protocol === 'https:'`，加一条单元测试。
- **W2 与 `add-account-language` 改了同一条要求「主页不需要登录」**。两份增量都是整段 MODIFIED，后归档的会盖掉先归档的：本次加的是「本站 /api」（博客接口也在 `/api` 下），对方加的是语言保存例外和「界面语言相同时」。重现：对照两个 change 的 `specs/home-page/spec.md`（对方在 154ec3b）。处理：后归档的一方在归档前把两边的话合成一段。

### SUGGESTION（均未处理；前三条只在博客违反约定时出现）

- S1 标题全是空格能通过校验，格子没有可见标题。重现：`title: "   "`。
- S2 `publishedAt` 只要 `Date.parse` 认就接受。重现：`"0"` 显示 2000-01-01，`"Tue 5"` 显示 2001-05-01；不带时区的按访客本地时区理解；`"-000001-01-01T00:00:00Z"` 显示 `2-01-01`。可要求带时区的 ISO 8601。
- S3 请求跟随重定向。重现：博客回 302。指向其他网站时被安全策略拦下；指向 `curryxu.com` 或博客的别的路径时，浏览器会多发一次不带 Cookie 的 GET，随后被跨域检查拦下，页面显示占位。可加 `redirect: 'error'`。
- S4 上面 Implementation Evidence 里的 123140 B / 149548 B 是端到端构建（带自媒体假数据）的数。缺省 `pnpm build`（与发布脚本一致）是 `/` 123321 B、`/news` 149728 B。

### 动手试过的坏情况（临时检出里的一次性探针，已删）

| 情况 | 结果 |
|---|---|
| 200 但不是 JSON：文本、空、截断、`null`、数组、`items` 为 `null` 或对象 | 占位，一条「格式不对」 |
| JSON 正文但类型写 `text/html` | 按内容解析，正常显示 |
| 3 篇里混 1 条坏的；第 4 条是坏的 | 整体按取不到（D6） |
| 5 篇 | 显示 3 篇 |
| 201、204 | 占位，警告带状态码 |
| `javascript:`、`data:`、相对地址、`//`、仿冒域名、带用户名、`http:`、换端口 | 占位 |
| 标题 200 万字符、超长英文单词、组合字符 | 截断；页面无横向滚动 |
| 7.5 秒、7.9 秒答复；8.1 秒答复；头 5 秒到、正文 9 秒到 | 前两个显示文章；后两个超时占位 |
| 从后退缓存连续返回 5 次（成功与失败交替），又快速连续 4 次 | 每次重取一次，内容跟着最后一次答复；页面内计数每次失败正好一条警告 |
| 首次请求未到就离开再返回 | 无警告，返回后显示文章 |
| 请求中连切 3 次语言 | 只发一次请求，结果不丢 |
| 请求中站内跳到登录页；整页离开 | 无警告 |
| 高度：等待、骨架、0 篇、取不到、3 篇长英文、组合字符；中英文；320、375、768、1280px | 同宽度同语言下整段高度与「关于我」位置完全相同；格子内容没有被裁（224/224） |

安全：标题和摘要按纯文本渲染；`connect-src` 只多 `https://blog.curryxu.com`，`headers.json`、`viewer-request.js`、`edge.yaml` 两处逐字一致；发给博客的请求无 Cookie，`Referer` 只有 `https://curryxu.com/`；页面自己的警告只有原因类别，带查询参数打开首页时也不带出参数。

### 与 `add-account-language`（154ec3b）试合并

临时检出里合并，只有 `infra/README.md` 冲突（为构建取了对方一边）。`pnpm build`：`/` 124277 B，`/news` 150684 B，上限 153600 B，未超，余 2916 B。首页、博客接口、边缘、样式、外壳、语言相关单元测试 322 条与 `tsc` 通过。合并树没跑端到端。

### 没有验证到的

线上博客的跨域头、CloudFront 上的安全策略、Safari 与 Firefox。

结论：无 CRITICAL，可以归档；建议先改 W1，归档时按 W2 处理。

### 核对之后的修改（2026-12-29）

下面几处由**做上面核对的同一个会话**修改，所以它对这几处不再是「没参与」的。改完另派一个只读子代理评审（新上下文）。修改所在的提交就是写入本段的提交（父提交 d71b2ea）。处理决定由协调者给出。

| 条目 | 处理结论 |
|---|---|
| W1 | 已改：`blogUrl` 另要求 `https:` |
| W2 | 现在不改规格；合好的一段写在 design.md 的 Migration Plan，后归档的一方使用 |
| S1 | 已改：去掉首尾空白后为空按「格式不对」，显示仍用原文 |
| S2 | 不改：博客是自己的，日期由它的数据库给，不值得加规则 |
| S3 | 已改：`redirect: 'error'`，归到「网络或被拦」 |
| S4 | 已改：Implementation Evidence 注明两个数的来源，补缺省构建的数 |

先失败：单元测试 3 条（请求参数、空白标题、`blob:`），端到端 2 条（`blob:`、`filesystem:`）。Node 对 `filesystem:` 地址给出的来源是 `null`，它的单元测试改代码前就通过，守不住协议检查，由端到端那条守。

| 命令（改后） | 结果 |
|---|---|
| `vitest run src/lib/blog-posts src/features/home edge src/lib/config` | 168 通过 |
| `tsc --noEmit`、`pnpm lint`、`pnpm format:check` | 通过（评审后改过一处测试注释，对该目录重跑 37 条单元测试、eslint、prettier 通过） |
| `playwright test posts.spec posts-restore` | 41 通过，含「请求的样子」（无预检、无 Cookie、策略不拦） |
| 一次性探针：博客回 302（未提交） | 没有发出第二个请求，一条「网络或被拦」 |
| 缺省 `pnpm build` | 首屏 123340 B；`/news` 149748 B；上限 153600 B |

合并 `add-account-language` 后的大小没有重量；按改前的 150684 B 加本次增加的 20 B，`/news` 约 150704 B。

子代理评审：无 CRITICAL。WARNING 1 条，即上述 `filesystem:` 单元测试守不住（测试注释原来写错，已改）。SUGGESTION 2 条不改：「首尾空白原样保留」那条测试守的是显示用原文，不是空白检查；重定向归类与现有「网络错误」用例走同一分支。

## Baseline Compliance

2026-12-29，提交 02af911，同一次独立核对。

| 基线 | 核对 |
|---|---|
| arch.md §2 绿灯 | PR 34 的 `check`、`e2e` 成功 |
| arch.md §3、§4 | 取数在 `lib/`，组件里没有散落的 `fetch`；无 `any`；有超时 |
| arch.md §6 首屏 ≤ 150 KB | 通过，数字见上 |
| arch.md §7 | 无第三方；安全策略只多自家一个来源 |
| design.md §2、§4、§5 | 只用现有令牌，格子样式同自媒体方格 |
| design.md §6 | 1 秒后骨架；失败不提示、不能重试是已记录的偏离（D1，owner 选定） |
| design.md §7、§8 | 键盘可达、`lang="zh-CN"`、320px 无横向滚动（端到端用例在 CI 通过） |

## 合并 main fa0c428a 后的复核

时间：2026-12-29。合并提交 62d4678（`origin/main` fa0c428a 合入 c780c58，没有冲突，没有 rebase）。本次没有改代码，改的是规格增量、design.md 的上线步骤、`infra/README.md` 和本文件。

### 合进来的内容

- `infra/cfn/edge.yaml`：相对 `main` 只多两处 `connect-src` 的 `https://blog.curryxu.com`（内联函数、响应头策略）；早报的函数、响应头和回源行为与 `main` 一致。
- `infra/README.md`：「最近的文章」一节里「早报会一起带上」已过时（早报已上线），改为现在的两步顺序和退回版本。

### 规格

`add-account-language` 已先归档。
- 「主页不需要登录」：归档进主规格的文字与 design.md 原先合好的版本只差本次的三处措辞（两处「本站」、一处「认证相关的」）。增量换成合好的版本，语言的部分原样保留。
- 「关于我」：增量与现在的主规格逐行比对，只多「博客文章的标题与摘要」。
- REMOVED「最近的文章占位」在主规格里仍是原文；ADDED 9 条与主规格没有重名。

### 检查

在 `lockf` 锁内跑。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run` | 1259 通过、1 跳过 |
| `pnpm lint`、`typecheck`、`format:check`（apps/home） | 通过 |
| `pnpm build`（与发布脚本一致） | 首屏 124389 B；`/news` 150796 B；上限 153600 B |
| `make infra-check` | 通过（脚本用例 304 通过 0 失败；actionlint 未安装，跳过） |
| `.sdd/scripts/check.sh` | 34 项通过、0 项失败 |
| `playwright test home.spec posts.spec posts-restore language.spec --project=chromium` 加临时探针 | 101 通过，其中探针 4 条 |

本机没跑全量 `make check` 与全部端到端。

### 语言来源改变后的走查

临时探针（假认证、假博客，跑完删掉，未提交）。每一步核对页面语言声明、区块标题、`Written in Chinese` 有无、3 个格子且标题为 `lang="zh-CN"`。

| 情况 | 结果 |
|---|---|
| 未登录，浏览器中文：中 → 英 → 中 | 只有英文时有注明；博客只请求一次 |
| 未登录，浏览器英文：英 → 中 → 英 | 同上 |
| 登录后点 English，刷新，再点「中文」，刷新 | 账号依次记下 en、zh；注明随语言出现和消失，刷新后保持；切换本身不请求博客 |
| 账号语言为英文、本机没记着、登录状态 2 秒后答复 | 先中文无注明，答复后英文有注明；博客只请求一次 |

### 给 owner 的截图

`.superpowers/screenshots/`（不进 git），浅色外观，缺省 `pnpm build` 的页面加假站点：`desktop-zh`、`desktop-en`（1280px）、`phone-zh`、`phone-en`（390px）、`desktop-zh-failed`、`phone-zh-failed`（博客返回 500）。文章是**测试数据**：本机访问博客接口连接被重置，取不到线上的真文章。

### 上线步骤

还没有上线。由协调者安排：
1. 运行 `infra/edge.sh`。
2. 发布静态页 `release-web`。登录服务不动。

退回：`rollback-web`，版本 `fa0c428a`。上线后按 `infra/README.md` 的「最近的文章」一节核对。

### GitHub 结果与线上博客

PR 34 在 0fde72d 上：`check`、`e2e`、`security`（运行 52437262035）和 `sdd-check`（运行 52437262046）全部通过，重跑 0 次。本机没跑的全量检查以此为证据。

博客那边 2026-12-29 只读查过（协调者转告，本机访问不到）：线上有 1 篇公开的文章，跨站读取只放行 `https://curryxu.com`。响应头没有从线上实际看到过，上线后要验。

## Human Acceptance

owner 2026-12-28 在待办 81 回答（事件 e2274）的四项：
1. 照样图做，新闻页合并后开始写代码。
2. 取不到时照样写「文章即将上线」。
3. 英文页照样列中文文章，注明是中文。
4. 手机上左右划，第二格露一点边。

2026-12-29 上线同意（待办 81）：
- 问（事件 e2485）：「首页「最近的文章」现在上线吗？同意的话，我就合并 PR 34、更新 AWS 上的网站设置、发布网页。」
- 答（事件 e2489）：「可以，现在就上线」。
- 给 owner 看过的：电脑和手机上只有 1 篇时、电脑上 3 篇时、手机英文页的截图，标题和摘要都是示例。
- 也告诉过 owner：博客现在只有 1 篇公开文章，会出现在首页。

## 上线后验收

还没有做。

- [ ] 用能访问线上的电脑打开首页，开着开发者工具刷新：控制台没有「最近的文章没取到」，博客请求为 200 或 304，首页出现那 1 篇公开文章
- [ ] 看实际响应头：首页的安全策略含 `https://blog.curryxu.com`，博客列表接口对 `https://curryxu.com` 放行跨域
- [ ] 以后有文章下线时，刷新首页确认消失
