# Verification: add-two-step-verification

## Implementation Evidence

本节前半是 Task 1 到 6（当时的记录）；Task 7 到 10 见后面的「Task 7–10」。

时间：2026-12-27 17:58 CST。代码最终提交 `e06ca4f`；下列命令在 `969537c`（其后只有文档提交）上重跑，经 `/tmp/curryxu-full-check.lock` 排队。

### 命令与结果（本机，969537c）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth lint` | exit 0 |
| `pnpm --dir apps/auth typecheck` | exit 0 |
| `pnpm --dir apps/auth exec vitest run` | 41 个文件、796 项通过，exit 0 |
| `pnpm --dir apps/auth build` | exit 0 |
| `docker build -t curryxu-auth:local apps/auth` | exit 0 |
| `make auth-image-check` | exit 0 |
| `make infra-check` | 脚本测试 399 通过 0 失败（3482 断言），exit 0；本机未装 actionlint，跳过 |
| `openspec validate add-two-step-verification --strict` | valid |

本机没有跑 `make check` 全量和 `make e2e`（按协调者要求由 GitHub 跑）。

### GitHub（草稿 PR 26，结果由协调者告知，本会话未自行查看）

| 提交 | 结果 |
|---|---|
| `129d59c`、`132f3c3` | 失败：`app.yaml` 缺 `AUTH_TOTP_KEY`；旧测试只允许一个 3 点任务。已由 `ab408dd`、`3098419` 修复 |
| `26c16d9` | `check`、`e2e` 通过；`security` 失败（测试假密码被 gitleaks 报出），已由 `52ae72c` 按单个字面量放行 |
| `e2ee72b` | 全部通过（run 52081569880） |
| `077fb69` | 全部通过（run 52085013981） |
| `ad8a957` | 全部通过（run 52087991079），含 Task 1–6 全部代码 |
| `969537c` 及之后 | 仅文档与证据，**结果未知** |

### TDD（先红后绿，均在 `apps/auth` 或仓库根目录）

| Task | RED | GREEN（当时） |
|---|---|---|
| 1 | 模块与列不存在：9 失败 / 53 通过 | 87/87；相关 6 个文件 161/161 |
| 2 | 模块不存在；接口 32 项得 404。修复轮 8 项得 200 而非 401 | 187/187；修复后 40/40 |
| 3 | 30 失败 / 28 通过（只凭密码即可登录、重放被接受） | 171/171 |
| 4 | 12 失败 / 76 通过。修复轮 1 失败 / 11 通过 | 789；修复后 790/790 |
| 5 | 脚本 9 项失败、集成 4/4 失败、README 2 项失败 | 794/794；五处修复后 796/796 |
| 6 | 纯文档，不适用；逐条对照由独立评审核对 | — |

### 评审

每个 Task 由独立子代理评审。Task 2（会话中途失效仍能改设置）、Task 4（续期与关闭并发时仍签出 `amr`）各有一条 Important，修复后复审通过。Task 1–6 整体终审：无 Critical；两条 Important 是记录缺失（design.md 决定、本文件），已补。

### Scenario → 测试（auth-service，路径相对 `apps/auth/test/`；测试名含场景名）

| Requirement / Scenario | 测试文件 |
|---|---|
| 开启两步验证：开启成功、密码错误或未确认、超过 10 分钟或已开启、清理未确认的密钥 | integration/totp-manage |
| 管理只给本人的网页会话：未登录、子站来源、只能操作自己 | integration/totp-manage |
| 开启后登录需要验证码：缺验证码、带正确验证码、密码错误不泄露 | integration/totp-login |
| 旧版 App：App 拼接登录、App 只给密码、网页拼接与未开启账号 | integration/totp-login |
| 同一个验证码只能用一次：重放、并发提交与时间偏差 | integration/totp-login、unit/totp |
| 试错次数限制：第 11 次、重置密码后恢复 | integration/totp-login |
| 恢复码：恢复码登录一次、换一组、恢复码不能用来换码 | integration/totp-login、totp-manage |
| 关闭两步验证：关闭成功、凭据不对 | integration/totp-session、totp-manage |
| 状态跟随会话：旧会话不掉线也不算通过、续期后保持、关闭后重开 | integration/totp-session |
| 重置密码与注销：重置后仍要验证码、注销删干净 | integration/totp-session |
| 密钥加密存放：库里看不到明文、缺密钥或密文被挪用 | integration/totp-manage、totp-login、unit/totp、unit/config |
| 操作记入日志：开启与关闭、试错 | integration/totp-manage、totp-login |
| 运维清除：找回账号、账号不存在 | integration/totp-reset、infra/tests/totp_reset_test.sh |
| 邮箱密码登录：四个场景 | integration/login |
| 连续输错锁定：第 5 次后锁定、4 次不锁、不带验证码的请求不能清零 | integration/login、totp-login |
| 访问令牌的格式：用公钥可校验、没有昵称的账号、两步验证声明 | integration/login、unit/keys、integration/totp-session、unit/access-token |
| 错误格式与语言：英文提示、无法解析的请求与内部错误 | integration/login、errors、totp-login |

### 基线自检（design.md 的 Baseline Compliance）

| 条款 | 依据 | 结论 |
|---|---|---|
| arch.md §1、§3 分层与 SQL | 非 repository、非迁移的改动源文件里查 SQL 语句：无 | 符合 |
| arch.md §3 `user_id` | 运维清除按邮箱摘要查账号；每天清理跨账号删未确认密钥 | 后者是偏离，owner 已批准（e1733），§3 已补例外 |
| arch.md §3 登记制 | 注销级联删除有测试；不导出 | 偏离，人已确认（e1706） |
| arch.md §3 迁移 | 只新增 `1766793600000-totp.ts`，只加表和可空列 | 符合 |
| arch.md §4 配置与日志、`any` | 日志断言测试；改动里 `any`、`console.` 均为 0 | 符合 |
| arch.md §5 测试 | 真实 PostgreSQL，不 mock 数据库 | 符合 |
| arch.md §7 密钥、依赖 | Secrets Manager；登录服务没有新依赖 | 符合 |
| arch.md §8 日志与回滚 | JSON 日志；回滚写在 infra/README.md | 符合 |
| arch.md §6、design.md（界面） | 见「Task 7–10」 | — |
| 禁改路径 | `apps/home`、`apps/web`、协议正文、`openspec/specs/` 无改动 | 符合 |

### 没有证据或没验证的

- 旧版 App 的拼接写法没有在真机上试过（上线时 owner 验收）。
- `totp-reset.sh`、`secrets.sh totp-key` 只在假 AWS 上测过；两个脚本的线上权限见下一条。
- 线上权限（协调者 2026-12-27 告知，本会话未查 AWS）：owner 的 `curryxu` 用户现在附加着 `curryxu-com-deploy`；仓库里那份策略允许读写 `curryxu-com/*` 的密钥、跑任务和查日志，两个脚本要用的都有。控制台里的版本是否与仓库一致没有核对，**上线前由 owner 看一眼**。
- design.md 的 D17、D18、D19–D24 和固定窗口（D8）仍是「owner 未看过」，由协调者挑要紧的告知，不改成人确认。
- 代码登录与「关闭后又重新开启」重叠的竞态未堵（design.md D20）。

### Task 7–10

时间：2026-12-28 01:50 CST。代码最终提交 `3cdd8bd`。

#### 命令与结果（本机，`3cdd8bd`，经 `/tmp/curryxu-full-check.lock` 排队）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth lint`、`typecheck`、`build` | exit 0 |
| `pnpm --dir apps/auth exec vitest run` | 41 个文件、806 项通过，exit 0 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | exit 0 |
| `pnpm --dir apps/home exec vitest run` | 40 个文件、703 项通过，exit 0 |
| `pnpm --dir apps/home build` | exit 0；首屏 JS 123224 B（上限 153600 B），二维码库单独分块 |
| `docker build apps/auth`、`make auth-image-check` | exit 0 |
| `make infra-check` | 通过，exit 0 |
| `make e2e E2E_APP=home` | 142 项通过，exit 0 |
| gitleaks v8.30.1（分支历史，599 个提交） | no leaks found |
| `openspec validate add-two-step-verification --strict` | valid |

本机没有跑 `make check` 全量和 `apps/web` 的端到端。

#### GitHub（草稿 PR 26，结果由协调者告知，本会话未自行查看）

| 提交 | 结果 |
|---|---|
| `ef614e7`（Task 7） | 全部通过（run 52123255274） |
| `1305b80`（Task 10） | 全部通过 |
| `45e7bc0`（Task 8） | 全部通过 |
| `310d822`（Task 9） | 全部通过 |
| `959f170`（含 `f0fa32a`、`788092a`、`3cdd8bd`） | 全部通过，没有重跑（run 52147983358；2026-12-28 验证时补记） |

#### TDD

| 项 | RED | 之后 |
|---|---|---|
| Task 7 | 41 失败 / 602 通过（没有验证码框、接口方法不存在） | 643；修复轮 6 项先红，649 |
| Task 8 | 39 失败 / 20 通过（账号页没有两步验证） | 689；修复轮 10 项先红，699 |
| Task 9 | 只加测试：临时去掉验证码框标签，11 项里 8 项失败；控制台打印对象时旧记录器漏掉恢复码，改后失败 | 142 端到端 |
| Task 10 | 单元 15 失败 / 125 通过，集成 1 失败 / 13 通过 | 806 |
| 终审修复 | 4 项先红 | 703 |
| 不稳定用例 | 清除进程延迟 6 秒：旧用例 `expected 500 to be 200`，新用例通过；去掉互斥后新用例失败 | 806 |

不稳定用例是 `totp-reset.test.ts`「清除和登录并发」：登录停在插入会话处等清除进程启动，超过服务的 5 秒 `query_timeout` 就 500。只改了测试。

#### 评审

每个 Task 由独立子代理评审。Task 7（迟到的回复重开验证码框）、Task 8（结果不明时取消后显示旧状态）、Task 9（泄漏检查读不到对象内容）各有一条 Important，修复后复审通过；Task 10 通过。Task 7–10 整体终审：无 Critical，可以合并；一条 Important 是手册没写「不要单独回滚静态页」，已补，另修了会话过期时离开确认挡住跳转。

#### Scenario → 测试（路径相对 `apps/home/`）

| Requirement / Scenario | 测试 |
|---|---|
| 登录时输入验证码：两步登录、验证码错误、英文界面 | `src/features/sign-in/LoginPage.test.tsx`、`e2e/two-step.spec.ts` |
| 按要求重新做两步验证：旧会话、已通过、账号未开启 | `LoginPage.test.tsx`、`entry.test.ts`、`e2e/two-step.spec.ts` |
| 已登录时不再要求输密码：三个场景 | `LoginPage.test.tsx`、`entry.test.ts`、`ForgotPasswordPage.test.tsx`、`e2e/sign-in.spec.ts` |
| 账号页开启两步验证：开启、密码错误与刷新 | `src/features/account/TwoStepPanel.test.tsx`、`e2e/two-step.spec.ts` |
| 账号页关闭与换恢复码：关闭、快用完、未登录 | `TwoStepPanel.test.tsx`、`AccountPage.test.tsx`、`e2e/two-step.spec.ts` |
| 界面的安全与可访问性：不外泄、小屏与无障碍 | `e2e/two-step.spec.ts` |
| 载明两步验证的数据（四个场景）、写作后台读取登录标记 | `apps/auth/test/unit/legal-clauses.test.ts` |
| 正文版本号一致 | `apps/auth/test/unit/legal-content.test.ts`、`test/integration/terms-agree.test.ts` |

四份协议正文与 `drafts/` 逐字节一致（`cmp` 无输出）。

#### 基线自检

| 条款 | 依据 | 结论 |
|---|---|---|
| arch.md §4 `any`、组件内 `fetch`、控制台与存储 | 对 `846b6a7..3cdd8bd` 的新增行查找：`any` 0 处；`fetch`、`console.`、存储写入只出现在测试里 | 符合 |
| arch.md §6 首屏 JS ≤ 150 KB | 123224 B | 符合 |
| arch.md §7 依赖 | 只加 `qrcode-generator@2.0.4` | 符合 |
| design.md 令牌、320px、深浅色、axe | 新增样式里没有写死的颜色；端到端在 320px 浅深两色逐步检查 | 符合 |
| 协调者的禁改范围 | `apps/home/src/app`、`edge/`、`infra/cfn/edge.yaml`、`openspec/specs/`、`apps/web` 无改动 | 符合 |

#### 没有证据或没验证的

- iPhone Safari 实机：验证码自动填充、键盘切换、复制密钥、「在验证器里打开」、切到验证器再回来页面是否被回收、扫二维码。
- 高对比度模式和 200% 字号下的二维码、恢复码排版只改了 CSS，没有看过。
- 政策一（十一）关于博客的三句在本仓库核对不了。
- V3.1 实际发布日期 2026-12-27 依据 GitHub 运行记录 52047600214；本机手工发布和线上接口没有查。
- 截图来自 Chromium 加假认证服务，不是 Safari。

#### 保留未改的小问题

编辑邮箱或密码后迟到的 429 被丢弃、迟到的成功仍登录；`mfa=1` 在注册和忘记密码链接上丢失；「修改密码」长按菜单打开可绕过停用；设置过期要先「取消」；假认证服务不模拟验证码重放（真实服务里刚用过的验证码要等下一个）；README 的回滚提示只有在登录服务退回两步验证之前的版本时成立。

## Human Acceptance

2026-12-28 owner 看过并同意上线（待办 88，问题在事件 e1989/e1990，回答在事件 e1992，协调者转达）。协调者问：「账号页和两步验证做成这样可以吗？可以的话，哪天上线？」owner 答：「可以，现在就上线」。`add-two-step-verification` 和 `update-account-page` 两个 change 都算。

- 给他看的：六张真实页面截图（电脑和手机的默认样子、改昵称、恢复码没保存时、登录填验证码时的求助说明、协议有更新）；聊天里另有一页成品图（十张，含深色和英文）和两页关键代码摘录（账号页五段、两步验证五段，各另有两段折叠）。给他看的是协调者摘的代码，不是整个 PR。
- 问题正文里逐条写明、因此算他看过的：
  - 和样图不一样的地方：按钮高一点；没有页脚；改昵称时原来的名字还显示在上面，保存成功才换（`update-account-page` D26）。
  - 恢复码没点「我已保存」之前，账号页的链接、改昵称、退出和注销都点不了；顶部菜单没有拦（`update-account-page` D22）。
  - 协议更新后还没同意时，网页上不能改昵称，在秘书里还能改（`update-account-page` D16、D28 第一条）。
  - 有人来信说验证器和恢复码都没有了，先用他的注册邮箱确认是本人，再替他清除（`update-account-page` D27）。
- 同意的范围：合并两个 PR（PR 26、PR 28）、当天按 `infra/README.md`「账号页改版这次的上线顺序」发布网页和登录服务。秘书的 PR 由秘书那边另外问他。
- 其余标着「owner 未看过」的决定（`update-account-page` 的 D20、D23、D24、D25 等，本 change 里同样标注的也是）没有逐条问，保持原样。
- 实施结果：分支 `39cf5e6` 的 GitHub 检查全部通过，没有重跑（[run 52190433711](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52190433711)）；`b032b82` 也全部通过（[run 52189125282](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52189125282)）。

以下为「上线后验收」。操作步骤见 `update-account-page` 的 `acceptance.md`「两步验证」一节。2026-12-28 的记录：

- owner 手边没有 iPhone，改用安卓手机做。问（待办 80，问题 e2052）：清单里的 7 步。答（事件 e2065）：7 步都做了，「都正常」。是整体回答，没有逐步写结果。
- 协调者查日志：09:30:49 `totp_enabled`；09:32、09:34 各一次 `totp_code_rejected`（用过或过期的验证码会这样，**没有核实是哪一种**）；没有报错。日志不证明恢复码登录和 App 拼接写法，这两项依据只有 owner 的回答。
- 后来补看：owner 2026-12-28 用 iPhone Safari 补看（待办 92，问题 e2070，回答 e2075），对 4 处整体回「都正常」。其中和两步验证有关的是登录页的键盘切换，以及页面没有左右晃动、文字不重叠。

- [x] 旧版 App：退出后用「密码后面直接接 6 位验证码」登录——安卓手机上做的（清单第 7 步）
- [ ] iPhone Safari：验证码自动填充、键盘切换、复制密钥、「在验证器里打开」、切到别的 App 回来页面是否被回收——部分已验收（iPhone 补看，待办 92）：键盘切换（验证码框是数字键盘，改用恢复码变字母键盘）。**还没看过**：验证码自动填充、复制密钥、「在验证器里打开」、切到别的 App 回来页面是否被回收

## OpenSpec Verify

时间：2026-12-28 02:36 CST。代码 `3cdd8bd`，文档 `959f170`。**新上下文，没有参与实现。**

### 结论

| 维度 | 状态 |
|---|---|
| 完整性 | tasks 15/15；25 条需求（ADDED / MODIFIED）都找到实现；没有 REMOVED / RENAMED |
| 正确性 | 68 个场景（auth-service 45、legal-documents 7、sign-in-pages 16）都有实现；3 处证明偏弱（S3） |
| 一致性 | design.md D1–D29 与代码一致；没有发现未批准的基线偏离 |

**CRITICAL 0，WARNING 1，SUGGESTION 4。** 没有跳过的检查项。没有 CRITICAL，1 条 WARNING 待 owner 决定。

### 本次重跑（本机，经 `/tmp/curryxu-full-check.lock` 排队）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run` | 41 个文件、806 项通过，exit 0 |
| `pnpm --dir apps/home exec vitest run` | 40 个文件、703 项通过，exit 0 |
| `pnpm --dir apps/home build` | exit 0；首屏 JS 123224 B（上限 153600 B），二维码库单独分块 20.56 kB |
| `make e2e E2E_APP=home` | 143 项通过，exit 0（其中 1 项是本次临时探针，跑完已删） |
| `make infra-check` | 脚本测试 400 通过、0 失败；infra-check 通过，exit 0；actionlint 未安装，跳过 |
| `openspec validate add-two-step-verification --strict` | valid |
| 四份协议正文与 `drafts/` 做 `cmp` | 一致 |

另写过临时探针（登录服务 7 项，对真实 PostgreSQL；端到端 1 项），跑完已删，没有改任何代码。GitHub 结果由协调者告知，本会话未自行查看。

### CRITICAL

无。

### WARNING

- **W1** 有一条安全问题，已单独报告。

### SUGGESTION

- **S1 锁定前能多试一次。** 登录按邮箱排队（`apps/auth/src/auth/auth.service.ts` 的 `logins`），管理接口按账号编号排队（`apps/auth/src/totp/totp.service.ts` 的 `attempts`），两队互不相让。重现：同时发 15 个错验证码登录和 15 个错验证码的关闭请求，结果 3 个 401、3 个 400，之后才锁定，即锁定前比对了 6 次而不是规格的 5 次。24 小时 10 次的上限不受影响（计数 6）。只有同时握有网页会话和密码的人能走到管理接口，实际影响很小。可让两处按账号共用一个队列。
- **S2 丢了验证器时，恢复码的用法页面没说清。** 用恢复码登录会用掉一个，之后要关闭还得再用一个；换一组只认验证器。重现：只剩 1 个恢复码且验证器丢了，登录成功后既不能关闭也不能换码，重置密码也不解除，只能运维清除。符合规格。另外，24 小时上限的 429 提示没说重置密码可解除。建议在关闭画面或恢复码说明里补一句，可并入 `update-account-page`。
- **S3 三处测试证明偏弱。** ①「密码错误与刷新」的“在恢复码页刷新”：仓库里只测了从后退缓存回来（`TwoStepPanel.test.tsx`），没测刷新；本次临时端到端验过，刷新后状态为已开启、恢复码不再显示。②「缺密钥或密文被挪用」的“乙提交验证码不通过”：只在单元层证明密文解不开（`unit/totp.test.ts`），没有走接口。③ 登录页用恢复码完成登录没有测试（只测了切换键盘）；本次临时端到端验过可以登录。
- **S4 密钥会出现在「在验证器里打开」链接里。** `TwoStepSecrets.tsx` 的 `otpauth://` 链接带密钥和邮箱，点它会交给系统里登记的 App（D28 已写明，Agent 自定）。它不是本页地址，也不进服务器请求。iPhone Safari 会不会在别处记下这个链接：**没有证实**。

### 场景与测试

逐条读了测试体，不只对名字。上面「Scenario → 测试」两张表的对应关系成立，断言的就是场景说的事（含响应体、Cookie、库里状态、日志内容）。例外只有 S3。说明两点：
- sign-in-pages 的组件测试和端到端都接假认证服务。页面与真实登录服务没有联调过；本次只对读了接口形状（`guards.ts` 与 controller 返回值、`edge.yaml` 放行 `/api/*` 的 POST），没发现不一致。
- `design.md` D20 的竞态（带码登录与“关闭后又重新开启”重叠）没有测试，是已记录的接受项。

### 能不能绕过（逐条试过）

| 路 | 结果 |
|---|---|
| 网页 / App 只给密码；`code` 为 null、空格 | 401 `mfaRequired`，没有令牌 |
| `code` 传数组、数字 | 400 |
| 邮箱换大小写、加空格 | 仍要验证码 |
| App 拼接错误验证码；`X-Client: APP` 拼接 | 401，前者计两层次数，后者按网页处理 |
| 同邮箱重新注册 | 发码 409 |
| 开启前的旧会话续期（App、网页） | 成功但没有 `amr` |
| 旧会话调 setup、disable、recovery-codes | 409 / 400 / 400，没有验证码做不了 |
| 重置密码 | 两步验证保留，旧会话全删；与带码登录并发后库里 0 个会话 |
| 同时发 30 个错验证码登录 | 只比对 5 次，其余 429 |
| 登录与管理接口混发 | 见 S1 |
| 一个验证码同时用于登录、App 拼接、关闭、换码 | 只有 1 个成功 |
| 一个恢复码同时用于登录、关闭、再登录 | 只有 1 个生效 |
| 换码与旧恢复码登录并发；换码后用旧码 | 换码前到的成功一次，之后旧码一律 401 |
| 错满 10 次后用正确验证码、恢复码、App 拼接 | 都是 429 |
| 重新取密钥清零次数 | 不清零（测试 `totp-manage`） |

没有找到只凭密码拿到已开启账号的会话或带 `amr` 令牌的路。

### 会不会把本人锁在外面

| 路 | 走完的状态 | 证据 |
|---|---|---|
| 恢复码登录 | 进得去，会话带 `amr`，剩余少 1 | `totp-login`、`totp-session`、临时端到端 |
| 恢复码关闭 | 回到只凭密码；所有会话清掉通过标记 | `totp-manage`、`two-step.spec` |
| 加密密钥丢失或改错 | 验证码全部失败，恢复码仍能登录和关闭 | `totp-login`「换了加密密钥」 |
| 重置密码 | 解除 15 分钟锁定和 24 小时计数；两步验证仍在 | `totp-login`「重置密码后恢复」 |
| 运维清除 | 密钥、恢复码、会话全删，锁定解除，只凭密码登录；其他账号不变；邮箱不存在时非零退出 | `totp-reset.test.ts`、`infra/tests/totp_reset_test.sh`；脚本在真实 AWS 上没跑过 |
| 没开启的账号（网页、旧版 App） | 响应和令牌与以前相同；仅两处内部差别：末 6 位是数字的 App 登录多算一次密码摘要，建会话多查一次 `user_totp` | 既有测试 + `auth.service.ts` 差异 |

另见 W1、S2。

### 秘密有没有漏出去

- 登录服务日志：只有事件名和账号编号。临时改名一张表和一列制造 500、发坏 JSON 后，日志里没有邮箱、密码、密钥、恢复码。
- 错误响应：固定文案，不含内部细节。
- 浏览器：新增源码没有写本地存储、`console`、直接 `fetch`；端到端查了地址、localStorage、sessionStorage、cookie、IndexedDB、控制台。链接见 S4。
- AWS 任务参数：只有邮箱的 SHA-256（`totp-reset.sh`）；密钥经 Secrets Manager 注入，`secrets.sh` 只经临时文件传值。

### 隐私政策与代码

中英文逐条对照 `migrations/1766793600000-totp.ts`、`totp.repository.ts`、`totp.service.ts`、`infra/cfn`：保存的字段、用途、删除时机（关闭、注销级联、运维清除、换码、超过 24 小时的未确认密钥、关闭时清 `mfa_at`）、备份 7 天（`shared.yaml`）、日志 14 天（`base.yaml`）、日志内容、加密和摘要、`cx_access` 标记，都一致。
- 「连续输错密码（开启两步验证的账号还包括…）」一句不够准，已知，由 `update-account-page` 改（e1906），不计。
- 博客读取 `cx_access` 的三句在本仓库核对不了：**没有证实**。

### 上线和退回（手册命令只读代码核对，没有运行）

- 迁移重复跑：第二次 `runMigrations()` 返回空（`migration.test.ts`）。
- 缺 `AUTH_TOTP_KEY`：进程非零退出并写变量名（`config.test.ts`）；手册说的“迁移已跑、服务留旧版”与 `release-auth.sh` 顺序一致。`secrets.sh totp-key` 已有合格值不覆盖。
- 只发了网页、登录服务还是旧的：登录、注册照常（`parseSession` 缺字段按 false，`client.test.ts`）；账号页两步验证一块显示“暂时查不到两步验证的状态”。
- 只发了登录服务：旧网页多出的字段忽略，还没人能从页面开启；协议换版本，网页账号要重新同意。
- 登录服务退回旧版：两步验证不生效，只凭密码可登录，令牌没有 `amr`；账号页那一块显示查不到。向前发布后恢复；账号注销靠外键级联删两步验证数据。
- 单独退回网页：已开启的人网页登不上，手册已写不要这么做。
- 运维清除用的任务定义给齐了 `totp-reset.js` 要的数据库变量；`curryxu-com-deploy.json` 有 RunTask、PassRole、日志权限。控制台里的版本是否一致：**没有证实**（上线前 owner 看）。

### 记一条，不算问题

`infra/README.md` 的「两步验证 · 上线步骤」第 2 步和「前提」段仍按先登录服务后静态页、`release-all` 写，由 `update-account-page` 改；两处都要改。

### 上线前和上线后

- `LEGAL_VERSION` 现为 `2026-12-28`，发布日不是这天就要先改（`legal.service.ts`、`infra/README.md`）。
- **待上线后验收**：旧版 App 拼接写法、iPhone Safari（自动填充、键盘切换、复制密钥、「在验证器里打开」、切 App 回来页面是否被回收）。不算未通过。
- 高对比度、200% 字号下的排版没有看过：**没有证实**。

## Baseline Compliance

核对者：同上（新上下文）。

| 条款 | 证据 | 结论 |
|---|---|---|
| arch.md §1 技术栈 | NestJS + TypeORM、Vite + React | 符合 |
| arch.md §3 分层与 SQL | 读 `totp/`：SQL 只在 `totp.repository.ts`，controller → service → repository；`totp-reset.ts` 也经 repository | 符合 |
| arch.md §3 个人数据操作带 `user_id` | `TotpRepository` 读写都带 `user_id`。例外：清理未确认密钥（跨账号）；运维清除按邮箱摘要查 `users`（账号表不适用） | 清理一项是偏离，**已批准**（e1733），arch.md §3 v1.5 只列这一个操作 |
| arch.md §3 登记制（导出与注销） | 外键级联删除，`totp-session`「注销删干净」；不导出 | 偏离，**已批准**（e1706） |
| arch.md §3 数据库约定、迁移 | snake_case、timestamptz、`created_at`/`updated_at`；只加两张表和一个可空列 | 符合 |
| arch.md §4 配置与日志、类型 | `config.ts` 启动校验、只记变量名；源码新增行无 `any`、`console` | 符合 |
| arch.md §5 测试 | 真实 PostgreSQL；端到端含 axe；本次重跑见上表 | 符合 |
| arch.md §6 首屏 JS ≤ 150 KB | 123224 B | 符合 |
| arch.md §7 安全与依赖 | 密钥在 Secrets Manager，AES-256-GCM 带账号编号；只加 `qrcode-generator` 2.0.4（MIT，按需加载）；没开新的跨域；写接口查 `Origin`、按 IP 限流 | 符合。“作者必须开启”由博客靠 `amr` 强制，不在本 change |
| arch.md §8 日志与回滚 | 结构化 JSON 事件；回滚写在 `infra/README.md` | 符合 |
| design.md §2 令牌 | 新增 CSS 没有写死的十六进制或 rgb 色值 | 符合 |
| design.md §5 组件 | 沿用表单组件；每个画面一个主要按钮；输入框有 `label` | 符合 |
| design.md §6 状态 | 加载超 1 秒才提示；失败就地提示加重试、保留输入；关闭两步验证要密码加验证码 | 符合 |
| design.md §7 可访问性 | axe 0 项 serious/critical（320px 浅深两色各步）；只用键盘全流程且焦点环可见；错误用 alert；文字按钮高 48px | 符合 |
| design.md §8 响应式 | 320px 每步无横向滚动 | 符合 |
| design.md §9 文案 | 中英文齐；无感叹号和表情 | 符合 |
| design.md §10 放大到 200% | 没有看过 | **没有证实** |
| prod.md §8 AC-1、AC-2、AC-5 | 未登录 401 / 跳登录页、只能操作自己、注销删除 | 符合；导出见上面的偏离 |

没有发现没批准的偏离。
