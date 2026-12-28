# Verification: add-wechat-channels

## Implementation Evidence

时间：2026-12-28。代码最后一个提交 `1eb716d`，本机结果在 `5651b56`（其后只有文档）上取得。本机只跑定向检查（design.md D18），全量检查与整套端到端在 GitHub 上跑。

### 本机

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 44 个文件、830 条通过 |
| `pnpm --dir apps/home typecheck` / `lint` / `format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 JS 127612 B，上限 153600 B（改动前 `b5e0a9a` 为 127456 B，多 156 B） |
| `make e2e E2E_APP=home E2E_ARGS="e2e/social.spec.ts e2e/home.spec.ts"` | 82 条通过 |
| `openspec validate add-wechat-channels --strict` | 通过（认证清单并入后） |

端到端、构建和单元测试用 `lockf -k -t 3600 /tmp/curryxu-full-check.lock` 排队。

### TDD

每个 Task 先看到失败再实现：公众号图哈希 1 条失败；小红书链接与英文名 2 条失败；视频号端到端 16 条、单元 7 条失败；认证清单 2 条失败（条数 8 对 9）。认证清单的「紧挨着」断言没有单独见过失败（先停在条数断言上），评审按代码确认放错位置会失败。

### 评审

每个 Task 由没参与实现的子 Agent 评审，之后整个分支再评审一次。

- Task 3：视频号缺 375px 不断行用例（规格点名，plan 只写了 320），`aabb4b1` 补上并复审通过。
- 整个分支：视频号图标与 owner 原图不像（plan 给的路径像「∞」），`1eb716d` 重画并复审通过。
- 留着没改的小项：`social.test.tsx` 里「英文界面的平台名」新用例只查两个微信按钮（`rednote` 与顺序由相邻用例覆盖）；只配视频号的用例断言绕弯、没打开弹窗；`social.module.css`、`About.test.tsx`、`home.spec.ts` 里几处注释只提公众号；CSP 端到端只打开公众号弹窗。

### 和规划不一样的地方

- 图标路径与线宽按 owner 原图重画，不用 plan 里的路径；圆、颜色、`viewBox` 不变。
- `e2e/home.spec.ts` 图标颜色断言放宽到接受 `fill="none"` 加十六进制 `stroke`。
- 不断行端到端多了视频号 375px。
- 中途并入认证清单一项（design.md D19、D20，tasks 5.1）。

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 自媒体入口 / 只显示配置了的平台、一个都没配置 | `social.test.tsx` 同名；`no-links.spec.ts` |
| 自媒体入口 / 英文界面的平台名 | `social.test.tsx`「英文界面的平台名」两处 |
| 公众号二维码 / 打开与关闭、说明里带名字、没有名字、没有二维码 | `social.test.tsx`、`social.spec.ts` 同名 |
| 公众号二维码 / 视频号的弹窗 | `social.test.tsx`、`social.spec.ts` 同名 |
| 线上的自媒体平台 / 九个平台与各自的地址 | `social.test.tsx` 同名 |
| 线上的自媒体平台 / 两个二维码可扫 | `social.test.tsx` 核对 SHA-256 与 720×720；扫码见 Human Acceptance |
| 弹窗里的公众号名字不断行 / 两个场景 | `social.spec.ts`：两个弹窗 320px、375px 中英文，及放大字号 |
| 关于我 / 中文内容、英文内容与中文对应 | `About.test.tsx` |

### 基线自检（按 design.md 的 Baseline Compliance）

| 条款 | 依据 | 结论 |
|---|---|---|
| design.md §1、§7 动效与可访问性 | 端到端的键盘、减少动态效果、axe 用例通过 | 符合 |
| design.md §2 令牌 | 样式表未改 | 符合 |
| design.md §5 图片 | 「图标按需加载」端到端通过 | 符合 |
| design.md §8 320px | 不断行与不溢出用例通过 | 符合 |
| design.md §9 文案 | 新文案中英文成对 | 符合 |
| arch.md §2 绿灯 | 本机定向检查通过；`make check` 见下方 GitHub | 待 GitHub |
| arch.md §4 TypeScript / React | `typecheck`、`lint` 通过；没加依赖 | 符合 |
| arch.md §6 首屏 JS | 127612 B ≤ 153600 B | 符合 |
| arch.md §7 隐私 | 同源图片；两张 PNG 只有图像数据块 | 符合 |
| arch.md §8 发布与回滚 | 尚未发布 | 不适用 |

### 页面截图

`.superpowers/screenshots/`（不进 git）：390 与 1280，中英文。`row-*` 与 `row-end-*`（这一排的开头与末尾，浅深色）、`dialog-channels-*`、`dialog-wechat-*`（中文浅深、英文浅色）、`certs-*`、`icon-compare.png`。图标为 36×36，与相邻图标一致。手机上英文 `WeChat Channels` 折成两行，没有溢出。

### GitHub

PR 32（草稿）。

| 提交 | 结果 |
|---|---|
| `803c868` | `sdd-check`、`check`、`security` 通过；`e2e` 失败：178 条通过、2 条失败，都在 `apps/home/e2e/account.spec.ts`（「账号页布局与可访问性：电脑与手机」「账号页的协议状态 / 需要重新确认」） |
| `867cf9b` | `sdd-check`、`check`、`e2e`、`security` 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52245298427 （`sdd-check` 是运行 52245298349） |

那两条与本 change 无关：换视口后立刻量位置，偶尔量在换版式之前。`867cf9b` 是从另一分支 cherry-pick 的测试修复（原提交 `0ede29a`，只改 `account.spec.ts`），不属于本 change 的内容；本机 `make e2e E2E_APP=home E2E_ARGS="e2e/account.spec.ts"` 22 条通过。

## OpenSpec Verify

时间：2026-12-28 15:14（+08:00）。核对的提交：`867cf9b`（本 change 的代码与 `803c868` 相同，多出的只是上面那处测试修复）。新上下文，没有参与实现；没有用子 Agent。

### 结果

| 维度 | 状态 |
|---|---|
| Completeness | 任务 7/7（4.1 在本次核对末尾随 GitHub 结果勾选）；ADDED、MODIFIED 共 5 个需求都有实现，REMOVED 1 个已确认 |
| Correctness | 5/5 需求、15/15 Scenario 有实现和自动化用例；两个「二维码可扫」里扫码那一步靠人工，还没做 |
| Coherence | design.md D1–D15、D18–D20 与代码一致；D16、D17（发布与真机清单）尚未执行 |

### 问题与处理

**CRITICAL**

| # | 问题 | 处理 |
|---|---|---|
| C1 | 核对开始时任务 4.1 未完成，`867cf9b` 的 GitHub 检查还没有结果 | 已解决：四项全部通过，4.1 已勾选 |

**WARNING**

| # | 问题 | 处理 |
|---|---|---|
| W1 | 原有问题，不是本次引入：这一排在移动时，点**重复份**的二维码方格（第 2 至 4 份，占四分之三），关掉弹窗后焦点带着焦点环回到第一份，这一排停住并变成静止布局，点一下别处才恢复。现在视频号和公众号两格都会这样。`owner-checklist.md` 原来写的「关掉弹窗后，这一排还在动、还能划」可能因此判为不通过；另外手指划过之后本来就要点「继续」才动 | 原有问题，另开 change 修。本次不改代码；清单那一项改为「关掉弹窗后，还能用手指划动这一排」 |

W1 的重现：打开 `/`，等这一排移动一段，点一个重复份的「微信公众号」，再点「关闭」。在 Chromium 里鼠标和触屏都能重现，`main`（线上 `785603be`）的构建结果相同。现有端到端「鼠标点重复的方格，关闭后这一排照常滚动」能过，是因为它先点过「暂停」「继续」。Safari、Firefox、微信内置浏览器没有试，**没有证实**。

**SUGGESTION**

| # | 问题 | 处理 |
|---|---|---|
| S1 | 「英文界面的平台名」没有一条用例完整走它的 GIVEN / THEN，靠几条用例合起来证明（改错英文名或顺序都会变红） | 接受：几条用例合起来已覆盖，改错会变红 |
| S2 | `social.module.css`、`About.test.tsx`、`home.spec.ts` 里几处注释只提公众号；CSP 端到端只打开公众号弹窗（本次在线上构建里打开视频号弹窗，控制台没有 CSP 错误） | 接受：只是注释措辞和同一组件的重复覆盖，不影响行为 |
| S3 | Migration Plan 第 1 步没写合并前要把 PR 从草稿改为可评审 | 已补：合并前先 `gh pr ready` |

### 核对过什么

**Scenario 与用例。** 读了每条用例的断言。另在仓库外的副本上故意改坏 13 处（替代文字互换、两张图互换、焦点总回公众号、焦点回最后一份、标题固定、两个弹窗一起开、英文名两种改错、顺序对调、小红书换回旧域名、加回 Reddit、视频号没名字、认证放错行），`social.test.tsx` 与 `About.test.tsx` 每一处都有用例失败。本机重跑：主页单元 830 条通过；`social.spec.ts`、`home.spec.ts`、`no-links.spec.ts` 端到端 84 条通过；`openspec validate --strict` 通过。

**线上构建**（`VITE_SOCIAL_FIXTURE=` 下 `pnpm build`，首屏 JS 127612 B）：

- 中英文都是 9 个平台，顺序与配置一致；7 个地址逐字一致；脚本里没有 `rednote.com`、`example.com/`、假图片名。
- 两张发布图与源文件 SHA-256 相同（公众号 `dad47e6e…`，视频号 `b60cf37e…`），720×720，只有 `IHDR`、`IDAT`、`IEND`；看图确认四周白边、没有海报内容。打开弹窗前不请求。

**两个弹窗**（线上构建，Chromium）：中英文 × 浅深色 × 1280、320、375px 与 320px 根字号 200%，各按「视频号、公众号、视频号、视频号、公众号、公众号、视频号」用回车或空格打开，用 Esc 或关闭按钮关掉。每次只开一个，标题、替代文字、图片都是自己的，没有横向溢出，焦点回自己的方格。移动中点两个平台的重复份（320、1280px），打开的图和焦点归属正确。没有发现串图。

**原来的动作。** 自动移动、暂停、悬停、键盘、划动、划完点按、按需加载由上面的端到端覆盖；另试了划动后依次点视频号、公众号。循环接缝在 320 至 3000px 下，平移距离与半段宽度一致。一圈由 80 秒变为 90 秒，每格仍是 5 秒。关闭后是否继续移动见 W1。

**规格改动。** 逐段比对新旧需求：MODIFIED 的 4 个需求原有 Scenario 都在；「线上的自媒体账号」的要求和 2 个场景都进了「线上的自媒体平台」，差别只是加视频号、8 改 9、小红书换域名。归档前主规格仍是旧内容，属正常。

**上线与退回**（只读代码和 GitHub 记录，没有执行发布或退回）：`origin/main` 是 `785603be`；最近一次发布记录显示该版本已发布、线上检查通过，所以线上与退回目标一致。`release-web` 要求版本号等于远端 `main` 当前提交前 8 位；`rollback-web` 从 `releases/785603be/` 取回入口文件，`assets/` 从不删除。步骤走得通，缺的一步见 S3。

**扫码。** 公众号的码由协调者用机器读过，是同一个号；视频号的码机器读不了，owner 在预览图上看过并整体回「都行」，没有实际扫过，上线后请 owner 扫。小红书新链接 owner 点开确认是本人（e2178）。

## Baseline Compliance

| 条款 | 证据 | 结论 |
|---|---|---|
| docs/baseline/design.md §1、§7 动效与可访问性 | 端到端的暂停、悬停、键盘、减少动态效果、axe 用例通过；二维码有 `alt`，图标是空 `alt`；原生 dialog | 符合（W1 是原有行为） |
| design.md §2 令牌 | 样式表没有改动；新颜色只在图标 SVG 内，同现有图标；深色对比度用例通过 | 符合 |
| design.md §5 图片 | 图标按需加载用例通过；二维码打开才请求，样式固定宽高比 | 符合 |
| design.md §8 320px 与浏览器 | 320px 与根字号 200% 无横向溢出；只在 Chromium 里试过 | 符合；其他浏览器没有证实 |
| design.md §9 文案 | 两条新短文案中英文成对 | 符合 |
| docs/baseline/arch.md §2 绿灯 | 本机定向检查通过；`867cf9b` 的 GitHub 检查全部通过 | 符合 |
| arch.md §4 TypeScript | diff 里没有 `any`，没有新依赖；`typecheck`、`lint` 结果见 Implementation Evidence（本次没有重跑） | 符合 |
| arch.md §5 可追溯 | 用例名带 Scenario 名；扫码部分人工（design.md D4） | 符合 |
| arch.md §6 首屏 JS ≤ 150 KB | 127612 B | 符合 |
| arch.md §7 隐私 | 同源图片；PNG 无元数据块；没有第三方脚本 | 符合 |
| arch.md §8 发布与回滚 | 手动触发，尚未发布 | 不适用 |
| prod.md §8 AC-6 | 「没有二维码」「图标取不到」用例通过 | 符合 |

没有发现未批准的偏离。

### 结论

没有未解决的 CRITICAL；1 个 WARNING（原有问题），3 个 SUGGESTION。可以合并。协调者已定各项处理（见上表），在同一分支归档；真机清单列为上线后验收。

## Human Acceptance

时间：2026-12-28。

**问 owner 的问题**（待办 99，e2170）：「这样行吗？视频号扫得进吗？做好并检查通过以后，直接合并并发布网页吗？」附四张图：首页这一排、视频号弹窗、公众号弹窗、请扫的那张视频号码。

**答复**（e2175）：「都行，检查通过就直接上线」。这是整体回答，没有逐条写；视频号的码是否实际扫过，答复里没有说。

**聊天里另外加的三件**：

- 小红书换中国版链接；链接点开后回「对的」（e2178）。
- 英文页写 rednote。
- 认证加 Azure AI Engineer Associate，放在 Azure 数据基础上面。

**他看到的是什么**：预览图。没有给他看过真实页面的截图和代码。

**认证年份**：问过，还没回；先不写年份上线，以后补。

**同意的范围**：归档、合并 PR 32、只发布网页。不含登录服务。

**上线后验收**：`owner-checklist.md` 的各项，发布后请 owner 在手机上试，现在都没有勾。
