# Verification: fix-register-nickname

## Implementation Evidence

### 基本信息

- 时间：2026-12-23 21:38（+0800）
- 被验证的 commit：`e6d4c2b`（代码与测试的最后一个提交；下列全部命令都在这个提交上、工作区干净时由控制者亲自运行，不引用子 Agent 的自述）
- 分支 `feature/fix-register-nickname`，基线修订 `x-baseline-rev: 9dabdfc`（`git diff --quiet 9dabdfc HEAD -- docs/baseline docs/sdd/sdd-standard.md` 退出码 0，规划后基线没有变化）
- 实施方式：按 plan.md 的 5 个 Task，用 superpowers:subagent-driven-development（每个 Task 一个实现者、一个任务评审者，最后一次整分支评审加一次修复轮与范围评审），每个 Task 走 TDD；Task 5 由控制者亲自做
- 提交（`git log --oneline 406e80c..HEAD`）：
  - `69f3e76` docs(spec): plan fix-register-nickname
  - `9d0228d` docs(spec): approve fix-register-nickname
  - `82c47e4` fix(web): ask for a nickname on the register page and send it
  - `d105d89` fix(web): check the nickname's forbidden characters after trimming, like the service
  - `5207ce0` docs(spec): put the line separator inside the nickname in the long-and-newline scenario
  - `aed9902` fix(web): show the account service's nickname error under the nickname field
  - `737fb01` test(web): make the auth stub require and validate the nickname like the real service
  - `f11713c` test(web): fill the nickname in the register end-to-end flows
  - `7854e14` docs(deploy): mention the nickname in the manual account smoke steps
  - `e6d4c2b` test(web): close the final review's nickname retention gap and tidy the nickname tests

### 命令与结果

| 命令 | 结果 |
|---|---|
| 基线检查：`pnpm --dir apps/web exec vitest run`（动工前） | `Test Files 55 passed (55)`、`Tests 464 passed (464)` |
| `make check`（`e6d4c2b`，退出码 0） | `api-contract` 通过（`Contract check PASSED`）；ruff `All checks passed!`、`48 files already formatted`；eslint 与 `prettier --check` 无输出并 `All matched files use Prettier code style!`；mypy `Success: no issues found in 48 source files`；`tsc --noEmit` 无输出；pytest `77 passed`；Vitest `Test Files 55 passed (55)`、`Tests 526 passed (526)`；`pnpm build` 与两个 `docker build` 成功；`deploy-check` 通过（镜像检查 ①至⑦ 全部通过，`deploy/tests/run.sh` `通过 61 / 失败 0`） |
| `make e2e`（`e6d4c2b`，退出码 0） | `Running 148 tests using 1 worker`，`148 passed (48.9s)` |
| `docker run --rm -v <worktree> -v <主仓库>/.git ... zricethezav/gitleaks:v8.30.1 git . --config .gitleaks.toml --redact --no-banner`（与 CI 同一调用，本机没有 gitleaks，工作区是 worktree 所以挂载主仓库的 `.git`；扫描到 `e6d4c2b`，不含本文件的提交） | `263 commits scanned.`、`no leaks found` |
| 同一条 gitleaks 命令，在含本文件第一版的提交 `74c82ab` 之后重跑 | `264 commits scanned.`、`no leaks found`（不含记录这一行的提交） |
| `openspec validate fix-register-nickname --strict` | `Change 'fix-register-nickname' is valid` |
| `.sdd/scripts/check.sh` | `Totals: 5 passed, 0 failed (5 items)`（活动）、`Totals: 8 passed, 0 failed (8 items)`（归档）、`✓ 规格校验全部通过` |
| `git diff --stat 9d0228d..HEAD`（对照子 Agent 的自述核对改了哪些文件） | 22 个文件：`apps/web` 的 `e2e/`（5 个 spec）、`src/features/account/`、`src/lib/auth-api/`、`src/testing/auth-stub/`，加 `deploy/README.md` 一行，以及 plan.md、spec.md 的澄清各一处；没有 package 文件、样式文件、后端或 `openspec/specs/` 的改动 |

不访问 AWS：全部测试只用测试替身，没有任何 AWS 调用，也没有访问线上认证服务（arch.md §2）。

### TDD 的红灯证据（来自各 Task 实现者的报告；任务评审者逐个核对过报告里的 RED/GREEN 命令与输出，控制者本人完整读过 Task 1 的报告，其余以评审者的核对和最终树的绿灯为准，这些红灯数字属于子 Agent 自述，不当作最终证据）

| Task | 红灯（实现前） | 绿灯（实现后） |
|---|---|---|
| Task 1 A（规则） | `validation.test.ts`：20 failed / 18 passed，`validateNickname is not a function` | 38 passed |
| Task 1 B（请求） | `register.test.ts`、`client.test.ts`：2 failed（`expected undefined to be '小艾'`） | 46 passed |
| Task 1 C（注册页） | `RegisterForm.test.tsx`：11 failed，`Unable to find a label with the text of: 昵称` | `src/features/account`、`src/lib/auth-api` 285 passed；`make lint typecheck test` 退出码 0 |
| Task 1 修复轮 | 先改测试（U+2028 在中间；两端的 U+2028 被 `trim()` 去掉所以合格），再改代码 | 503 passed |
| Task 2 | `errors.test.ts`、`register.test.ts`、`RegisterForm.test.tsx` 共 7 条新用例失败 | 515 passed |
| Task 3 | `src/testing/auth-stub`：9 failed（缺昵称得到 201、昵称不修剪、顺序不对） | 44 passed |
| Task 4 | `make e2e E2E_ARGS="e2e/register.spec.ts"`：5 failed / 3 passed（页面提示「请输入昵称」） | register.spec.ts 14 passed；完整 `make e2e` 148 passed |

### Scenario → 测试覆盖表

测试名都含 Requirement 与 Scenario 名。「单元」是同目录的 Vitest，「e2e」是 `apps/web/e2e/` 的 Playwright。

| Requirement / Scenario | 证明它的测试 |
|---|---|
| 邮箱验证码注册并自动登录 / 注册成功并自动登录 | `actions/register.test.ts`「邮箱验证码注册并自动登录 / 注册成功并自动登录」；`e2e/register.spec.ts`「…/ 注册成功并自动登录」「…/ 注册成功后访问 /account 显示昵称」 |
| …/ 昵称首尾空白被去掉 | `actions/register.test.ts`「…/ 昵称首尾空白被去掉」；`e2e/register.spec.ts`「…/ 昵称首尾空白被去掉」 |
| …/ 昵称输入框位于验证码与密码之间 | `components/RegisterForm.test.tsx`「…/ 昵称输入框位于验证码与密码之间」（`input` 顺序、标签、`autocomplete`、无提示文字）；Tab 顺序用例 |
| …/ 验证码错误时不创建账号 | `actions/register.test.ts`、`RegisterForm.test.tsx`、`e2e/register.spec.ts`「…/ 验证码错误时不创建账号」「…/ 验证码错误后访问 /account 被引导到 /login」 |
| 发送注册验证码 / 昵称为空不影响获取验证码 | `RegisterForm.test.tsx`「发送注册验证码 / 昵称为空不影响获取验证码」 |
| 发送注册验证码 / 邮件发送失败时可立即重试（含昵称保留） | `RegisterForm.test.tsx`「发送注册验证码 / 邮件发送失败时可立即重试」（四个输入框保留，含昵称） |
| 发送注册验证码 / 其余四个 Scenario（既有） | `RegisterForm.test.tsx`、`actions/send-code.test.ts` 的既有用例，未改动且通过 |
| 注册输入校验 / 密码过短、密码缺少数字、密码超过 64 位、验证码不是 6 位数字、邮箱格式错误、多个问题只提示第一个 | `validation.test.ts`「注册输入校验」（既有用例补了合格昵称；「多个问题」补了昵称留空）；`RegisterForm.test.tsx`「注册输入校验 / 密码过短」 |
| 注册输入校验 / 昵称为空、昵称只有空格、昵称超过 20 个字符、恰好 20 个字符的昵称可以注册、表情按一个字符计算、昵称含换行类字符、昵称既含换行又超长时提示换行 | `validation.test.ts`「注册输入校验 / 昵称」（表驱动：空、全角空格与 NBSP、20 与 21 个汉字、20 与 21 个「😀」、U+2028、U+2029、U+0085、U+007F、`\n`、`\t`、两端的 U+2028 合格）；`actions/register.test.ts`「…/ 昵称内部空格保留」「…/ 昵称为空」「…/ 昵称含换行类字符」；`RegisterForm.test.tsx`「…/ 昵称为空」「…/ 昵称超过 20 个字符」；`e2e/register.spec.ts`「…/ 昵称为空」「…/ 昵称含换行类字符」「…/ 表情按一个字符计算」 |
| 注册输入校验 / 昵称先于密码检查 | `validation.test.ts`「注册输入校验 / validateRegister 含昵称」；`actions/register.test.ts`、`RegisterForm.test.tsx`「…/ 昵称先于密码检查」 |
| 认证服务异常时的表现 / 注册时认证服务返回服务端错误（含昵称保留） | `actions/register.test.ts`、`RegisterForm.test.tsx`「认证服务异常时的表现 / 注册时认证服务返回服务端错误」 |
| 认证服务拒绝昵称时就地提示 / 昵称被认证服务拒绝 | `lib/auth-api/errors.test.ts`（数组、字符串、英文、混有其他消息的数组都识别，`message` 为页面自己的文案，登录操作与其他 400 不带 `field`）；`actions/register.test.ts`（替身 400 数组）；`RegisterForm.test.tsx`（显示在昵称框下、聚焦、四个输入框保留）；`e2e/register.spec.ts`「认证服务拒绝昵称时就地提示 / 昵称被认证服务拒绝」（页面里没有「名字」二字） |
| 认证服务拒绝昵称时就地提示 / 改正昵称后重新提交 | `RegisterForm.test.tsx`（第二次调用 `registerAction`）；`e2e/register.spec.ts`「…/ 改正昵称后重新提交」 |
| 认证服务拒绝昵称时就地提示 / 其他原因的 400 不显示在昵称框下 | `errors.test.ts`、`register.test.ts`、`RegisterForm.test.tsx`；`e2e/register.spec.ts`「…/ 验证码错误时不创建账号」（昵称框无 `aria-invalid`） |
| 测试替身（非 Scenario） | `testing/auth-stub/server.test.ts`「认证服务替身契约 / 昵称规则与真实服务一致」；`cli.test.ts` 冒烟请求带昵称 |
| 其他注册 e2e 流程（非 Scenario） | `login.spec.ts`、`credentials.spec.ts`、`rate-limit-headers.spec.ts`、`keyboard.spec.ts` 里填写注册表单的步骤已补昵称，随 `make e2e` 通过 |

### 截图（协调者要求，存在被忽略的 `.superpowers/reports/`，不进仓库）

用一个临时 Playwright 用例（用后已删除，工作区干净）、浅色外观、640 × 820 视口、与 `make e2e` 同一套站点与替身截取：

- `fix-register-nickname-register-light.png`：注册页，含「昵称」框，位于验证码与密码之间，没有提示文字。
- `fix-register-nickname-nickname-error.png`：昵称框下出现「昵称最多 20 个字符」，框获得焦点。
- `fix-register-nickname-nickname-error-from-service.png`：替身以 400 数组消息拒绝昵称，框下显示页面自己的「昵称需要 1 到 20 个字符，不能包含换行」，边框为错误色。

### 过程中的决定与偏差

- **G1 之后的改动**：owner 2026-12-23 的答复把 D6 改为显示页面自己的文案，并接受 D1 至 D9；已写进 design.md、spec、tasks、plan，提交 `9d0228d`。
- **规格澄清**（提交 `5207ce0`）：规划里的测试用例「21 个汉字 + 末尾的 U+2028 → 提示换行」与服务端语义冲突——服务端先 `trim()` 再检查，`trim()` 会去掉两端的 U+2028，所以两端的 U+2028 是合格的。实现者最初为通过该用例改成检查未修剪的值，控制者裁定以服务端语义为准：规格场景与 plan 改为 U+2028 位于第 10 与第 11 个汉字之间，并加「两端的 U+2028 合格」用例，由 `d105d89` 修正代码。行为意图没有变。
- **测试里的不可见字符**写成 `String.fromCodePoint(0x....)`：创作工具会把 `\u` 转义改成不可见的字面字符。
- **整分支评审的发现**：1 条 Important（`RegisterForm.test.tsx`「邮件发送失败时可立即重试」没有断言昵称保留，Task 1 评审漏看）已在 `e6d4c2b` 修复，4 条 Minor 一并处理；修复轮的范围评审结论为全部解决。
- Task 1 到 Task 4 之间 `make e2e` 按计划为红，Task 4 之后恢复；上表是最终树的结果。

### 基线自检（design.md 的 Baseline Compliance 表）

| 基线条款 | 自检 | 结论 |
|---|---|---|
| arch.md §1 技术栈 | `git diff --stat` 没有 package.json、锁文件的改动 | 符合 |
| arch.md §2 绿灯与测试不访问线上服务 | `make check`、`make e2e` 退出码 0；测试只用替身 | 符合 |
| arch.md §3 前端结构、接口约定 | 改动在 `features/account/`、`lib/auth-api/`；`components/form/TextField` 原样复用；`make api-contract` 无差异 | 符合 |
| arch.md §4 TypeScript、日志 | `tsc --noEmit`、`eslint` 通过；代码审阅：新代码没有日志调用，昵称与请求体不写日志 | 符合 |
| arch.md §5 测试分层与可追溯 | 见 Scenario → 测试覆盖表 | 符合 |
| arch.md §7 账号与会话 | `registerAction` 先做来源校验的顺序未变；令牌与 Cookie 处理没有改动 | 符合 |
| arch.md §8 发布 | 没有部署，也没有调用 AWS；发布由 owner 决定 | 符合 |
| arch.md §9 工具链排除目录 | 没有新增目录与工具；临时截图用例已删除 | 符合 |
| docs/baseline/design.md §2、§5、§6、§7、§9 | 没有新增 CSS，`no-hardcoded-values` 契约测试在 `make check` 的 Vitest 里通过；截图可见带边框、显式标签、错误就地显示；`a11y.spec.ts` 对 /register 的 axe 检查在 `make e2e` 里通过；文案取自 App 与 owner 指定 | 符合 |
| prod.md §4 BR-8、BR-9、BR-10 | 昵称只发给「我的秘书」，博客不存不记日志；失败时用户看到原因并可重试 | 符合 |

## OpenSpec Verify
<!-- 每次运行 /openspec-verify-change 追加一个小节：时间、commit、是否新上下文、CRITICAL / WARNING / SUGGESTION 逐条与处理结论 -->

## Baseline Compliance
<!-- verify 阶段对照适用基线的核对结果：| 基线条款 | 证据 | 结论 | -->

## Human Acceptance
<!-- 关键功能必填：验收人、时间、步骤、结论 -->
