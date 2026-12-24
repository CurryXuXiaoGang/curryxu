# Verification: add-password-reset

## Implementation Evidence

日期 2026-12-24。被验证的树：`e7dc275`（分支 `feature/add-password-reset`；这之后只有本文件与 tasks.md 的文档提交，代码没有变化）。执行方式：`superpowers:subagent-driven-development`，每个 Task 由独立实现者子代理做、独立评审者子代理评审；最后一轮整分支评审（opus）结论「With fixes」，修复一条后范围内复审通过。以下全部命令由控制器在最终树上重新运行，子代理的自述不作为证据。

### 命令与结果

| 命令 | 结果 |
|---|---|
| `make check` | exit 0。`api-contract` 通过（Contract check PASSED）；ruff、eslint、prettier、mypy、`tsc --noEmit` 无问题；pytest 77 passed；Vitest 59 个文件、698 个用例全部通过（起点 55 个文件、555 个用例）；`next build`、两个镜像构建、`deploy-check` 通过（61 通过 / 0 失败） |
| `make e2e` | exit 0。Playwright 201 passed（1.1 分钟），含 axe 检查；本 change 新增与补充的用例都在其中（`e2e/forgot-password.spec.ts` 29 条，另在 a11y、credentials、cross-site、keyboard、rate-limit-headers、register、resilience、responsive 里补了用例） |
| `docker run --rm -v <worktree>:<worktree>:ro -v <主仓库>/.git:<主仓库>/.git:ro -w <worktree> zricethezav/gitleaks:v8.30.1 git . --config .gitleaks.toml --redact --no-banner`（与 `.github/workflows/ci.yml:92` 同一调用，本机没有 gitleaks 二进制） | `325 commits scanned.`、`no leaks found` |
| `openspec validate add-password-reset --strict` | `Change 'add-password-reset' is valid` |
| `.sdd/scripts/check.sh` | schema 通过；`validate --all --strict` 5 项通过；`validate --archived` 10 项通过；`✓ 规格校验全部通过` |
| 起点对照：`make check`（`c4b2064`，实施前） | exit 0，pytest 77 passed，Vitest 55 个文件 / 555 个用例 |

四张 Playwright 截图（一次性脚本拍摄，脚本未提交）在本地 `.superpowers/reports/`（git 忽略）：`add-password-reset-01-login-forgot-link.png`、`add-password-reset-02-forgot-light.png`、`add-password-reset-03-forgot-375-code-prompt.png`、`add-password-reset-04-login-after-reset.png`。

### 提交

基线小改动 `e36e294`（prod.md §3 `account` 行补「重置密码」）；规划 `00a24b1`；G1 批准 `c4b2064`；实现 `e3acd83`（Task 1）、`65ab52d`（2）、`0add358`（3）、`945e89e` 与 `d519c64`（4）、`95e1360` 与 `0a835ff`（5）、`391d0d8` 与 `64f2a34`（6）、`a3ddf1a` 与 `3472297`（7）、`8e31a7d`（8）、`bcce9bf`（9）、`e7dc275`（最终评审修复）；规格措辞澄清 `a801f51`；其余 `docs(spec): tick …` 提交只勾选 tasks.md。

### TDD 证据（RED → GREEN，取自各 Task 报告，原始输出在每个子代理的报告里）

| Task | RED | GREEN |
|---|---|---|
| 1 客户端 | 10 个新用例失败（1 个请求体用途恒为 register，9 个 `api.resetPassword is not a function`），37 个既有通过 | 47/47 |
| 2 替身 | 13 个失败 / 45 通过（重置路由 404、重置用途对已注册邮箱返回 409 等） | 59/59 |
| 3 校验与验证码去空白 | 26 个失败（新函数未导出；注册校验与动作不去空白） | 99/99；`e2e/register.spec.ts` 21/21 |
| 4 入口与页面骨架 | 导入失败、找不到链接与页面 | 32 个新 Vitest 用例；e2e forgot-password 6/6、login 11/11、keyboard 11/11 |
| 4 修复轮 | 评审 Important（页面绕过索引导入） | 16 个相关用例、eslint、tsc、`make check` |
| 5 发码 | 模块不存在、按钮未接线 | Vitest 26/26、e2e 13/13、register 21/21 |
| 5 修复轮 | 新用例 1 failed / 17 passed（倒计时结束后状态播报未清空） | 18/18、e2e 13/13 |
| 6 重置与回登录页 | **没有保留原始 RED 终端输出**（实现者上下文溢出）；以五项变异检查代替并记录在报告里 | 692 个单元用例、e2e forgot-password 25/25、login 11/11；第二个提交 `64f2a34` 去掉了「为了测试 mock 而加的 null 守卫」 |
| 7 横切 e2e | TDD 例外（计划已写明）：行为已由 Task 1、5、6 实现，用例一次通过；替代验证为三项变异检查（去掉 `resetPassword` 的限流头、关闭来源校验、让替身对重置恒返回 200），各自使对应用例失败，已还原 | e2e 全量 191/191（当时） |
| 8 滚动入视野 | 组件用例 `scrollIntoView` 未被调用；e2e 的发码与更严的提交用例在没有滚动代码时失败（含 `按钮在视口下沿时` 这条） | 38 个组件用例（含 7 条新增）、e2e 29/29 |
| 9 a11y 回归 | TDD 例外：一次通过；替代验证为三项变异检查（新密码输入框与标签的关联、表单 `min-width: 400px`、按钮挪到验证码输入框之前），各自使对应用例失败，已还原 | e2e 201/201 |

### Scenario → 测试（按 Requirement 汇总；每个 Scenario 的名称都出现在下列测试的名称里，已用程序逐个核对 72 条 Scenario）

| Requirement | Scenario | 测试（相对 `apps/web`） |
|---|---|---|
| 登录页提供忘记密码入口 | 登录页有忘记密码入口、入口保留来源页、不合法的 next 不被带到重置页 | `src/features/account/components/LoginForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 忘记密码页的内容与访问 | 访客看到的重置表单、返回登录保留来源页、已登录用户访问重置页（含无 next） | `src/app/forgot-password/page.test.tsx`、`src/features/account/components/ResetPasswordForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 发送重置密码验证码 | 发送成功后进入冷却、邮箱格式错误、请求过于频繁、每小时发送次数用尽、邮件发送失败时可立即重试 | `src/features/account/actions/send-reset-code.test.ts`、`ResetPasswordForm.test.tsx`、`src/features/account/validation.test.ts`、`e2e/forgot-password.spec.ts` |
| 重置密码输入校验 | 验证码不是 6 位数字、新密码过短、缺少数字、超过 64 位、邮箱格式错误时提交、多个问题只提示第一个、恰好 8 位、恰好 64 位 | `validation.test.ts`、`ResetPasswordForm.test.tsx`、`src/features/account/actions/reset-password.test.ts` |
| 验证码前后的空白被去掉 | 注册页与重置页的前后空白被去掉、验证码中间的空白不合格、只有空白的验证码不合格 | `validation.test.ts`、`src/features/account/actions/register.test.ts`、`reset-password.test.ts`、`e2e/register.spec.ts`、`e2e/forgot-password.spec.ts` |
| 用验证码重置密码 | 提交的内容、新密码首尾空格原样提交、验证码错误时不改变登录态、连续点击只发一次重置请求 | `src/lib/auth-api/client.test.ts`、`reset-password.test.ts`、`ResetPasswordForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 重置成功后回到登录页 | 重置成功后回到登录页并提示、新密码生效且旧密码失效、重置成功后保留来源页、地址不含 reset=1 时不显示重置提示 | `src/testing/auth-stub/server.test.ts`、`src/app/login/page.test.tsx`、`LoginForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 重置流程不泄露邮箱是否已注册 | 未注册邮箱发送验证码的表现与已注册邮箱相同、未注册邮箱重置失败的提示与验证码错误相同、已注册邮箱发送验证码也不出现已注册提示 | `send-reset-code.test.ts`、`reset-password.test.ts`、`ResetPasswordForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 重置页的提示就近显示并在小屏可见 | 获取验证码的提示紧邻按钮所在行、重置失败的提示紧邻重置按钮、手机视口下获取验证码的提示可见、手机视口下重置失败时提示与按钮可见（另有「按钮在视口下沿时」的加严用例）、减少动效偏好下滚动不带动画 | `ResetPasswordForm.test.tsx`、`e2e/forgot-password.spec.ts` |
| 重置页的可访问性与外观 | 浅色、深色外观下的对比度、重置成功提示在两种外观下的对比度、320px 宽度下没有横向滚动条、只用键盘完成重置 | `e2e/a11y.spec.ts`、`e2e/responsive.spec.ts`、`e2e/keyboard.spec.ts` |
| 跨站写请求被拒绝（MODIFIED） | 跨站重置密码请求（既有三条不变） | `e2e/cross-site.spec.ts`、`reset-password.test.ts` |
| 认证请求来源限流（MODIFIED） | 发送重置验证码与重置密码同样带上、重置页发送验证码超出限额时的提示、重置页提交超出限额时的提示（既有七条不变；「没有配置服务密钥时两项都不带」由 `client.test.ts` 里名为「没有配置服务密钥时两个头都没有」的既有用例证明） | `e2e/rate-limit-headers.spec.ts`、`client.test.ts` |
| 认证服务异常时的表现（MODIFIED） | 重置时认证服务返回服务端错误、发送重置验证码时认证服务不可达（既有四条不变） | `e2e/resilience.spec.ts` |
| 凭据不外泄（MODIFIED） | 重置密码的日志不含凭据、重置密码的地址栏不含凭据、页面与脚本里没有服务密钥（含 /forgot-password）（既有用例不变） | `reset-password.test.ts`（日志探针）、`e2e/credentials.spec.ts` |

### 基线自检（design.md 的 Baseline Compliance）

| 基线条款 | 自检方式与结果 |
|---|---|
| arch.md §1 不新增依赖 | `git diff 402327d HEAD -- apps/web/package.json apps/web/pnpm-lock.yaml apps/api deploy` 为空 ✓ |
| arch.md §2 绿灯、测试不访问外部 | `make check`、`make e2e` exit 0；所有用例用测试替身 ✓ |
| arch.md §3 前端结构、接口契约 | ESLint 边界规则与 `api-contract`（Contract check PASSED）在 `make check` 里通过 ✓ |
| arch.md §4 TypeScript、日志脱敏 | `tsc --noEmit` strict 与 eslint 通过；`reset-password.test.ts` 的日志探针证明新密码、验证码、服务密钥不出现在日志；两个新动作没有日志调用 ✓ |
| arch.md §5 可追溯 | 上表：72 条 Scenario 都有名称出现在测试名里的自动化测试 ✓ |
| arch.md §7 账号 | 跨站（`cross-site.spec.ts`）、来源限流头（`rate-limit-headers.spec.ts`）、会话 Cookie 不变 ✓ |
| arch.md §8、§9、§10 | 未发布；未新增目录与工具；无迁移、契约、设施、成本、队列、依赖变化 ✓ |
| design 基线 §2 令牌、§2.4 对比度 | `src/styles` 契约测试（no-hardcoded-values 等）在 `make check` 里通过；`e2e/a11y.spec.ts` 的 axe 检查通过（浅色与深色，含错误态与 `/login?reset=1`）✓ |
| design 基线 §5、§6、§7 | 键盘、焦点环、label 与错误关联、live region、`prefers-reduced-motion`：`e2e/keyboard.spec.ts`、组件用例与 e2e 覆盖 ✓ |
| design 基线 §8 响应式 | 320px 无横向滚动条（`e2e/responsive.spec.ts`）；375 × 320 视口提示与按钮同屏（`e2e/forgot-password.spec.ts`）✓ |
| design 基线 §9 文案 | 人工核对：简体中文、无感叹号与表情符号、「6 位」「64 位」数字前后有空格；发码提示按 D7 ✓ |
| prod.md §3 | `account` 行补「重置密码」（`e36e294`，基线小改动，维护人 owner 在 G1 接受）✓ |
| prod.md §4 BR-9、BR-10、BR-11；§8 AC | 站点不存邮箱、密码、验证码；失败时输入保留且可重试；用量上限由「我的秘书」实施；AC-3 由失败场景覆盖 ✓ |

### 实施阶段的裁决与偏差（全部已写入 `.superpowers/sdd/plan/progress.md` 的账本，这里列出供评审）

1. **规格措辞澄清（`a801f51`，行为不变）**：成功提示「如果该邮箱已注册，…」本身含「该邮箱已注册」五个字，而两条 Scenario 写的是「页面上没有『该邮箱已注册』」，自相矛盾。以 owner 已确认的 D7 文案为准，把 Scenario 改成「没有注册页那句独立的『该邮箱已注册』提示（成功提示除外）」，e2e 用 `main [role="alert"]` 范围断言。
2. **D6 视口假设实测（一次性探针，已删除）**：发码行下边缘在文档 y ≈ 365.3（估算 350–380），文档高 617，需要滚动 53 像素才能把按钮放到距视口下沿 8 像素，没有滚动代码时提示下沿 375.8 > 320，用例能先红，假设成立。偏差：提交场景在「页面滚到最底部」的前置下，提示（183.8–227.3）和按钮（247.3–299.3）因页面底部约 84 像素内边距本来就在 320 的视口内，规格字面的 GIVEN 在没有滚动代码时也会通过。裁决：不改规格，另加一条更严的用例「手机视口下重置失败时提示与按钮可见（按钮在视口下沿时）」，其前置把「重置密码」按钮下边缘放到距视口下沿 8 像素，该用例在没有滚动代码时先红。建议后续用 `/openspec-update-change` 把该 Scenario 的 GIVEN 收紧。
3. **Task 6 的 RED 证据缺失**：见上表；用五项变异检查代替，并补做了 e2e 与单元证据。
4. **Task 7、9 为 TDD 例外**：计划已写明，替代验证见上表。
5. **Task 10 由控制器自己做**，不派子代理；`finishing-a-development-branch` 未运行（不 push、不开 PR、不归档，verify 在新会话做）；SDD 工作区没有删除，因为各 Task 报告里保留着 RED/GREEN 原始输出。

### 已知缺口与延后的小项（最终评审已逐项分诊，除第 1 项外都决定保留）

1. （已修复，`e7dc275`）发码提示的 e2e 定位器依赖精确的「40 秒后重发」，滚动耗时较长时可能与倒计时竞争。
2. `handleSendCode` 没有捕获「浏览器到 Next.js 服务器的 Server Action 调用本身被拒绝」（按钮静默恢复可点）；注册页与登录页有同样的模式，属于已知缺口。
3. `noValidate` 只加在重置表单上（注册与登录表单没有），浏览器原生邮箱提示与自定义内联提示不一致。
4. `.forgotEntry` 样式类被「返回登录」链接复用，名字不准；`handleSubmit` 里重复计算了一次 `normalizeCode(code)`；两个滚动 effect 里重复读取 `matchMedia`；键盘 e2e 没有单独断言邮箱输入框的焦点环；没有成功提示后滚动的组件用例；`stubSetPassword` 对未注册邮箱静默不做事；`resetPasswordSample` 导出了但测试里写的是字面量。
5. 视觉观察（截图）：「忘记密码？」与「返回登录」链接紧贴在按钮下方，间距比表单字段之间小；沿用了登录页「去注册」一行的做法，没有改。

## OpenSpec Verify
<!-- 每次运行 /openspec-verify-change 追加一个小节：时间、commit、是否新上下文、CRITICAL / WARNING / SUGGESTION 逐条与处理结论 -->

## Baseline Compliance
<!-- verify 阶段对照适用基线的核对结果：| 基线条款 | 证据 | 结论 | -->

## Human Acceptance
<!-- 关键功能必填：验收人、时间、步骤、结论 -->
