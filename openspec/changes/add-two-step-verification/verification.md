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
| `f0fa32a`、`788092a`、`3cdd8bd` 及之后 | **还没通过**：终审后的两处修复、不稳定用例修复和本文件 |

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
