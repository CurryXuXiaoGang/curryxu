# Verification: fix-agreement-hint

## Implementation Evidence

时间：2026-12-24（Asia/Shanghai）。验证所在提交：`8f403bb`（分支 `feature/fix-agreement-hint`，基于 `main` 的 `20a723e`；本节自身的提交不在被验证的范围内）。没有对 AWS 做任何调用，没有访问线上认证服务。

### 提交

| 提交 | 说明 |
|---|---|
| `9fff3a2` | docs(spec): plan fix-agreement-hint |
| `98fd059` | docs(spec): approve fix-agreement-hint（G1，owner 2026-12-23 全部接受 D1 至 D8） |
| `96af1d2` | Task 1：「获取验证码」未勾选时提示显示在按钮下方（含提交路径的最小接线，Ruling R1） |
| `ccae77b` | Task 2：提交路径提示留在勾选行，先后点击两个按钮、勾选后立即消失 |
| `88d0a3b` | Task 3：勾选框错误边框（`--danger`） |
| `ba645db` | Task 4：渲染后聚焦并滚动，尊重减少动效 |
| `3cf5dc4` | Task 4 修复：e2e 读 `scrollY` 前先等滚动发生 |
| `4a48041` | Task 5：键盘、对比度、320px 的 e2e 守卫 |
| `23ac98b` | 终审后修复：删除不可达的 `case 'agreed'`，整理注释，收紧样式守卫的正则 |
| `288427c` | 截图复核后修复：`scroll-margin-block`，使滚动后红框完整可见（e2e 先红：红框只有 81.7% 在视口内） |
| `8f403bb` | 测试命名：读屏与键盘两个 Scenario 各有一个以 Scenario 名命名的测试 |

代码与测试改动统计（`git diff --stat 20a723e..HEAD -- apps`）：10 个文件，+501 / −37（含测试）。生产代码只有 `RegisterForm.tsx`、`account-form.module.css`、`validation.ts`、`actions/send-code.ts` 四个文件；没有新增依赖。

### 命令与结果（均在 `8f403bb` 上运行）

| 命令 | 输出摘要 |
|---|---|
| `make check` | 退出码 0：`Contract check PASSED`；ruff `All checks passed!`、`48 files already formatted`；mypy `no issues found in 48 source files`；后端 `77 passed`；前端 vitest `Test Files 55 passed (55)`、`Tests 555 passed (555)`；eslint、prettier、`tsc --noEmit` 无输出；`docker build` 的 `curryxu-api:local`、`curryxu-web:local` 构建成功；`deploy-check`：`测试结果：通过 61 / 失败 0`、`deploy-check 通过` |
| `make e2e` | 退出码 0：`Running 157 tests using 1 worker`，`157 passed (51.4s)`（输出里的 `account_delete_failed` 日志来自既有的「注销失败」用例，是预期的） |
| `openspec validate fix-agreement-hint --strict` | `Change 'fix-agreement-hint' is valid` |
| `.sdd/scripts/check.sh` | `Totals: 5 passed, 0 failed`（当前规格与本 change）、`Totals: 9 passed, 0 failed`（已归档）、`规格校验全部通过` |
| `docker run --rm -v <worktree>:<worktree>:ro -v <主仓库>/.git:<主仓库>/.git:ro -w <worktree> zricethezav/gitleaks:v8.30.1 git . --config .gitleaks.toml --redact --no-banner`（与 `.github/workflows/ci.yml:92` 同一调用，本机没有 gitleaks） | `282 commits scanned.`、`no leaks found`（扫描到 `8f403bb`，不含本文件的提交） |

两次说明：
- 实施中途，控制器在 `apps/web/e2e/` 里临时放了一个截图用例，恰好被当时正在跑的 `make check` 的 prettier 步骤扫到，那次运行因此失败（`[warn] e2e/zz-agreement-screenshots.spec.ts`，`make: *** [lint] Error 1`）。这不是代码问题；文件已删除，之后的 `make check` 全部重跑并通过。截图用例用完即删，没有提交。
- 更早的几轮全量验证（`23ac98b`、`288427c`）都通过，但随后又有提交，以上表格只保留最终树 `8f403bb` 的结果。

### 截图（Playwright，Chromium，375 × 480，浅色；拍于 `288427c`，其后只有测试改动）

- `.superpowers/reports/fix-agreement-hint-375x480-get-code.png`：没勾选点「获取验证码」后，提示在按钮行正下方，勾选框的红框完整，与提示同屏。
- `.superpowers/reports/fix-agreement-hint-375x480-submit.png`：没勾选点「注册并登录」后，勾选框红框完整，提示在其下方、按钮之上。

### Scenario → 测试覆盖表

| Scenario | 自动化测试 |
|---|---|
| 注册须同意协议 / 未勾选时请求验证码 | `RegisterForm.test.tsx` describe「注册须同意协议 / 未勾选时请求验证码」；`e2e/register.spec.ts`「注册须同意协议 / 未勾选时请求验证码」（提示上边缘与按钮行下边缘相距 0 至 40px、`main` 内只有一个 alert） |
| 注册须同意协议 / 未勾选时提交注册 | `RegisterForm.test.tsx` describe「注册须同意协议 / 未勾选时提交注册」 |
| 注册须同意协议 / 勾选框错误态的外观 | `e2e/register.spec.ts`「注册须同意协议 / 勾选框错误态的外观」（浅色与深色的边框与提示文字颜色）、「…（提交时边框不遮挡提示）」；`src/styles/form-style.test.ts` 样式守卫 |
| 注册须同意协议 / 勾选后错误态与提示消失 | `RegisterForm.test.tsx` describe「注册须同意协议 / 勾选后错误态与提示消失」 |
| 注册须同意协议 / 先后点击两个按钮时提示只在最后一处 | `RegisterForm.test.tsx` describe「注册须同意协议 / 先后点击两个按钮时提示只在最后一处」 |
| 注册须同意协议 / 注册成功后记录协议版本 | 既有：`e2e/register.spec.ts`「注册须同意协议 / 注册成功后记录协议版本」，`consent.test.ts`、`register.test.ts` |
| 注册须同意协议 / 记录失败不影响注册 | 既有：`actions/register.test.ts` describe、`actions/consent.test.ts` |
| 协议提示在小屏上可见 / 手机视口下请求验证码的提示可见 | `e2e/register.spec.ts` describe「协议提示在小屏上可见」下的「手机视口下请求验证码的提示可见」（375 × 480，先断言点击前复选框下边缘在视口之外；提示、复选框、红框都 `toBeInViewport({ ratio: 1 })`） |
| 协议提示在小屏上可见 / 手机视口下提交注册时复选框可见 | 同 describe 的「手机视口下提交注册时复选框可见」 |
| 协议提示在小屏上可见 / 减少动效偏好下滚动不带动画 | `RegisterForm.test.tsx` describe「协议提示在小屏上可见 / 减少动效偏好下滚动不带动画」（`behavior` 为 `auto` / `smooth`，调用时提示已在 DOM 中）；`e2e/register.spec.ts` 同 describe 的「减少动效偏好下滚动不带动画」 |
| 协议提示在小屏上可见 / 320px 宽度下错误态没有横向滚动条 | `e2e/responsive.spec.ts`「协议提示在小屏上可见 / 320px 宽度下错误态没有横向滚动条」 |
| 协议提示可被读屏读到 / 提示被读屏朗读并关联到复选框 | `RegisterForm.test.tsx` describe「协议提示可被读屏读到 / 提示被读屏朗读并关联到复选框」（两个按钮各一条）；`e2e/register.spec.ts`「未勾选时请求验证码」里的 `main` alert 计数 |
| 协议提示可被读屏读到 / 只用键盘处理未勾选的提示 | `e2e/keyboard.spec.ts`「协议提示可被读屏读到 / 只用键盘处理未勾选的提示」 |
| 协议提示可被读屏读到 / 浅色外观下错误态的对比度 | `e2e/a11y.spec.ts`「协议提示可被读屏读到 / 浅色外观下错误态的对比度」（axe，对比度规则已运行） |
| 协议提示可被读屏读到 / 深色外观下错误态的对比度 | `e2e/a11y.spec.ts`「协议提示可被读屏读到 / 深色外观下错误态的对比度」 |

先红后绿的证据（各 Task 报告，保存在 git 忽略的 `.superpowers/sdd/plan/` 下，要点如下）：Task 1 组件 2 个用例先红（找不到 `#agreement-hint`）、e2e 先红（`main` 内 alert 数为 0）；Task 2 清除类用例先红 2 个；Task 3 样式守卫与外观 e2e 先红（颜色不符）；Task 4 组件 4 个用例先红（`scrollIntoView` 未被调用、`focus` 未带 `preventScroll`），其 e2e 为回归守卫，按 design.md D8 预期实现前就通过；复核后修复的红框裁切 e2e 先红（`ratio` 0.8173828125）后绿。Task 5 与读屏、键盘命名测试是对已实现行为的回归守卫（plan.md 已写明例外）。

### 基线自检（design.md Baseline Compliance 逐行，在最终树上）

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §1 技术栈 | `git diff 20a723e..HEAD --stat` 无 `package.json`、`pnpm-lock.yaml`、`uv.lock` 变化 | 符合 |
| arch.md §2 绿灯 | 上表 `make check`、`make e2e` 退出码 0 | 符合 |
| arch.md §3 前端结构 | 改动在 `features/account/`，复用 `components/form/FormAlert`，未改共享组件；无 `fetch` | 符合 |
| arch.md §3 接口约定、OpenAPI | `make check` 的 `Contract check PASSED` | 符合 |
| arch.md §4 TypeScript | `tsc --noEmit`、`eslint .`（含 `jsx-a11y`、`react-hooks`）无输出；终审确认无 `any`；注释按「为什么」整理（唯一遗留：新键盘用例里 `// code input`、`// get-code button` 两行，与该文件既有风格一致） | 符合，一处细小遗留 |
| arch.md §4 日志与脱敏 | 没有新增日志 | 符合 |
| arch.md §5 测试分层与可追溯 | 见上表；15 个 Scenario 都有名称含 Requirement 或 Scenario 的自动化测试 | 符合 |
| arch.md §7、§8、§9、§10 | 令牌与 Cookie 逻辑未动；发布与回滚见 Workflow follow-up；没有新增目录；无迁移、契约、基础设施、成本、依赖变化 | 符合 |
| design.md §2 令牌 | `src/styles` 契约测试（`no-hardcoded-values`、`tokens`、`form-style`）在 `make check` 中通过；只用 `--danger`、`--radius-md`、`--space-*` | 符合 |
| design.md §2.4 对比度 | `e2e/a11y.spec.ts` 浅色与深色错误态 axe 通过（对比度规则已运行） | 符合 |
| design.md §5 输入框、提示条 | 错误边框用 `danger`，提示用图标加文字的提示条，`aria-describedby` 与 `aria-invalid` 关联，就地显示 | 符合 |
| design.md §6、§7 | 键盘用例通过、焦点环不被覆盖（错误态用边框，不用 outline）、alert 通知读屏、`prefers-reduced-motion` 有组件与 e2e 用例、状态不只靠颜色（图标加文字） | 符合 |
| design.md §8 响应式 | 320px 无横向滚动条（e2e 通过）；375 × 480 视口内可见（e2e 通过，截图复核） | 符合 |
| design.md §9 文案 | 文案未变，收敛为 `AGREEMENT_REQUIRED_MESSAGE` | 符合 |
| prod.md §4 BR-8、BR-9 | 没有新增个人数据与日志 | 符合 |
| prod.md §8 AC-1 至 AC-6 | 不适用，理由见 design.md | 不适用 |

没有偏离基线。

## OpenSpec Verify

待在新上下文中运行 `/openspec-verify-change fix-agreement-hint` 后追加。

## Baseline Compliance

待 verify 阶段对照适用基线核对后填写（上面的「基线自检」是实施阶段的自检，不替代它）。

## Human Acceptance

待 owner 发布后在 iOS Safari 真机上复测：不勾选点「获取验证码」，提示在按钮下方、勾选框标红并在屏幕内；再点「注册并登录」同样标红并可见。自动化只能在 Chromium 上验证（design.md D8），真机结果由 owner 填写验收人、时间、步骤、结论。
