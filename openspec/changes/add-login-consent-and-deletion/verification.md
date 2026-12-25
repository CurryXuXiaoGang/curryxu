# Verification: add-login-consent-and-deletion

## Implementation Evidence

记录时间：2026-12-25（本机时间）｜最后的代码提交：`95ce908`

### 全量检查（`make check`，在 GitHub 上跑，草稿 PR #15）

推送与查看结果由协调者做；下表来自协调者的通知，本会话没有自己打开这些运行页面。

| 提交 | 覆盖 | 结果 | 运行 |
|---|---|---|---|
| f6817f7 | Task 2、3 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51797501172 |
| 34ea6c5 | Task 4 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51798155239 |
| 4cc9c99 | Task 5、合入 main | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51799021509 |
| 772f683 | Task 6、7 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51800161561 |
| feac5f3 | Task 8、9、10 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51801771348 |
| cffb44c、95ce908 及其后的文档提交 | 最终评审修复、测试竞态修复 | **还没有结果**（还没有通过） | — |

### 本机检查（提交 `95ce908`）

| 命令 | 退出码 | 摘要 |
|---|---|---|
| `pnpm --dir apps/auth test` | 0 | 34 个文件、528 个测试通过（在提交 95ce908 的内容上跑） |
| `pnpm --dir apps/auth lint` | 0 | ESLint、Prettier 通过 |
| `pnpm --dir apps/auth typecheck` | 0 | `tsc --noEmit` 通过 |
| `pnpm --dir apps/auth build` | 0 | 通过 |
| `openspec validate add-login-consent-and-deletion --strict` | 0 | valid，没有归档提示 |
| `.sdd/scripts/check.sh` | 0 | 13 项通过 |

本机按约定没有跑 `make check`、没有构建镜像。`make e2e` 本机未跑（本 change 无界面）。

在 `cffb44c` 上重跑全量时有 1 个失败：`verification-code.test.ts`「codes 清理失败不影响另外两项」，`purgeExpired` 应调 1 次、实为 2 次（527/528）。这条测试和被测代码来自 `add-login-service`，本 change 原来没有改过。原因：上一条用例手动触发定时任务后，只等到第一步删完就结束，剩下的步骤跑进下一条用例。用一个让残留任务在下一条用例装好监视器后才放行的临时探针复现出同样的失败；改为等整个任务跑完（`95ce908`，只改测试）后，同一探针下 24/24 通过，全量 528/528。

### Scenario → 测试（路径相对 `apps/auth/test/`，测试名包含 Scenario 名或 Requirement 名）

| Requirement | Scenario | 测试文件 |
|---|---|---|
| 网页确认新版协议 | 同意后可以续期、版本号不对、没有有效会话、同意不延长会话 | `integration/terms-agree.test.ts` |
| App 确认新版协议 | 同意后网页也视为已同意、令牌无效、版本号不对、重复同意 | `integration/legal-agree.test.ts`（令牌校验另有 `unit/access-token.test.ts`） |
| 注销账号 | App 注销、秘书网页注销、未同意新版协议也能注销、只删除自己、删除中途失败 | `integration/account-delete.test.ts` |
| 注销需要有效会话 | 只有访问令牌、会话已失效或账号已封禁 | `integration/account-delete.test.ts`（锁内重查另有 `account-delete-concurrency.test.ts`） |
| 注销与并发操作 | 同时注销两次、注销时正在续期、注销时正在登录 | `integration/account-delete-concurrency.test.ts` |
| 注销后重新注册 | 同一邮箱得到新编号、旧凭据无效 | `integration/account-delete.test.ts` |
| 注销通知不丢失 | 立即送达、接口上线前注销的补送到、重定向和超时算失败、重启后继续 | `integration/account-events.test.ts`、`unit/account-event-sender.test.ts` |
| 通知令牌与访问令牌互不通用 | 秘书能校验、事件令牌不能当访问令牌 | `unit/event-token.test.ts`、`integration/legal-agree.test.ts` |
| 通知送达后删除记录 | 送达后不留记录、送达前只留编号 | `integration/account-events.test.ts` |
| 通知长期失败可见 | 超过 1 小时、1 小时内不报 | `unit/stuck-log.test.ts`、`integration/account-events.test.ts` |
| 网页写请求的来源校验 | 博客不能注销账号、重新确认协议只接受自己的地址 | `integration/origin.test.ts`、`unit/origin.test.ts`、`integration/terms-agree.test.ts` |
| 跨域访问只开放给续期、退出与注销 | 注销接口对秘书开放对博客关闭 | `integration/origin.test.ts` |

两条改动需求里原有的 Scenario 仍由 `add-login-service` 的测试覆盖，包含在上面的 528 个里。

### 评审

- 10 个 Task 各做了一次任务评审（Task 1 只有合并与核对，没有代码评审）。
- 整分支最终评审（`e4c680b..feac5f3`）：没有 Critical；1 条 Important（注销与在途发码的风险没写进 design，已补）；小项一轮修完（`cffb44c`），复审全部确认。
- `95ce908`（只改一条测试）没有再做独立评审。

### 基线自检（对照分支起点 `e4c680b`）

| 条款 | 检查 | 结果 |
|---|---|---|
| SQL 只在 `*.repository.ts` | 在 `apps/auth/src` 搜 `.query(`、`createQueryBuilder`，排除 repository 与迁移 | 无命中 |
| 禁止 `any` | 在 `.ts` 里搜 `: any`、`as any`、`<any>` | 无命中 |
| 不改已应用的迁移、无新依赖 | `git diff --name-only` 看迁移、`package.json`、锁文件 | 只新增 `1766707200000-account-events.ts` |
| 不改 arch.md；约定只改一处 | `git diff --stat/--numstat` | `docs/baseline` 无改动；`login.md` 1 增 1 删 |
| 个人数据操作核对 `user_id` | 最终评审逐条看过 | 只有发件箱扫描领取不带（已批准）；删验证码按邮箱（该表没有用户编号） |
| 日志不含敏感信息 | 测试与最终评审 | 卡住日志逐字段挑选；发送失败只记状态码或错误代码 |
| 外部调用设超时 | `unit/account-event-sender.test.ts` | 5 秒 |

### 待办与注意

- 之后按协调者要求合入了 `origin/main`（`5b4e817`，含 `add-home-site`），合并提交 `44a5c4e`，无冲突。基线的变化都来自已归档的 `add-home-site`，不影响本 change 的设计，`x-baseline-rev` 更新为 `82cad19`。合并后本机重跑：`apps/auth` 34 个文件、528 个测试通过，typecheck、lint、`validate --strict`、`check.sh`（14 项）通过。上面的基线自检是合并前对照 `e4c680b` 做的。GitHub 全量检查还没有结果。
- 约定 §3 的改动要通知 mysecretary 和 blog。
