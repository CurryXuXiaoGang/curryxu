# Verification: add-two-step-verification

## Implementation Evidence

范围：plan 的 Task 1 到 6（tasks.md 第 1 到 3 组与 5.1）。第 4 组（页面，Task 7–9）和第 6 组（协议正文，Task 10）**尚未实施**，sign-in-pages 与 legal-documents 的场景没有证据。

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
| arch.md §6、design.md（界面） | 页面未实施 | 待 Task 7–9 |
| 禁改路径 | `apps/home`、`apps/web`、协议正文、`openspec/specs/` 无改动 | 符合 |

### 没有证据或没验证的

- 旧版 App 的拼接写法没有在真机上试过（上线时 owner 验收）。
- `totp-reset.sh`、`secrets.sh totp-key` 只在假 AWS 上测过；两个脚本的线上权限见下一条。
- 线上权限（协调者 2026-12-27 告知，本会话未查 AWS）：owner 的 `curryxu` 用户现在附加着 `curryxu-com-deploy`；仓库里那份策略允许读写 `curryxu-com/*` 的密钥、跑任务和查日志，两个脚本要用的都有。控制台里的版本是否与仓库一致没有核对，**上线前由 owner 看一眼**。
- design.md 的 D17、D18、D19–D24 和固定窗口（D8）仍是「owner 未看过」，由协调者挑要紧的告知，不改成人确认。
- 代码登录与「关闭后又重新开启」重叠的竞态未堵（design.md D20）。
