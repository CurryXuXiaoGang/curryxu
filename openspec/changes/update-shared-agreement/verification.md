# Verification: update-shared-agreement

## Implementation Evidence

时间：2026-12-26。代码提交 `53cf695`（之后只改 README 和本 change 的记录）。本机在该提交上运行：

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth test` | 36 个文件、644 项通过 |
| `pnpm --dir apps/auth lint`、`typecheck`、`build` | 通过 |
| `pnpm --dir apps/home exec vitest run` | 31 个文件、512 项通过 |
| `pnpm --dir apps/home exec tsc --noEmit`、`eslint .`、`prettier --check .` | 通过 |
| `docker build -t curryxu-auth:local apps/auth`、`make auth-image-check` | 8 项通过 |
| `openspec validate update-shared-agreement --strict` | 通过 |

**全量检查 `make check`：还没通过**（由 GitHub 运行，分支尚未推送）。本机没有跑 api、web、`deploy-check`、`infra-check` 和 e2e。

### Scenario → 测试

| Requirement / Scenario | 测试 |
|---|---|
| 正文版本号一致、中英文结构一致、正文只用约定的标记 | `apps/auth/test/unit/legal-content.test.ts`；接口版本号在 `test/integration/legal.test.ts` |
| 旧版本号不再被接受 | `test/integration/register.test.ts` |
| 获取协议全文、查询协议当前版本 | `test/integration/legal.test.ts` |
| 其余内容类 Scenario | `test/unit/legal-clauses.test.ts`（用例名含 Requirement 与 Scenario 名） |
| Cookie 时长与实际一致 | `test/integration/legal.test.ts` |
| 换版本后：网页续期被拦、同意后恢复、App 续期照常 | `test/integration/terms-agree.test.ts`；分项另见 `session.test.ts`「网页未同意新版协议」 |
| 主页净化后显示完整、表格可横向滚动 | `apps/home/src/features/legal/documents.test.ts`；另在 375px 浏览器里核对过一次：表格容器可横向滚动，页面不横向滚动（未提交脚本） |
| 邮箱验证码注册（版本号引用常量） | `test/integration/register.test.ts` |

### 和草稿相比

四份正文只把 `2026-12-25`、`2026年12月25日`、`December 25, 2026` 换成占位，其余逐字相同（最终评审独立比对过）。读出的内容是 `2026-12-26` 版。

### 最终评审

2026-12-26，独立子代理（Opus）评审 `ce66e0b..53cf695`：无 Critical，代码与正文无缺陷，结论“修后可推”。处理：发布顺序与 README 措辞已改；证据记录即本文件；秘书旧验证码表见下。暂不处理的 Minor：`legal-clauses.test.ts` 里“同一句既否认又声称收集”的写法测不出；“不得声称 AI 内容标识、评论功能”规格场景没有给字符串，没有测试（正文里没有这类声称）。

## 发布前复核（tasks 3.1）

时间：2026-12-26。对照：本仓库 `origin/main` `ce66e0b`（本分支已合入）、秘书 `origin/main` `414e9a4`、PR 122 分支 `split-login-service` `17e6df6`（`5306676..17e6df6` 经 GitHub 比较接口读取，没有在秘书仓库 fetch）。该分支当天还在更新，发布前按最后的提交再看差别。没有运行 AWS 命令，部署状态只依据仓库配置和已有记录。

| 项 | 结论 | 依据 |
|---|---|---|
| 服务日志 14 天 | 一致 | `infra/cfn/base.yaml:171`；秘书 `deploy/cfn/app.yaml`、`ops.yaml` `RetentionInDays: 14`（`db-admin.yaml` 的 30 天是管理任务日志，不是服务日志） |
| 访问日志 30 天 | 一致 | 秘书 `deploy/cfn/base.yaml` `ExpirationInDays: 30`（共用 ALB）；CloudFront 访问日志未开（`infra/cfn/edge.yaml` 无 Logging） |
| 备份 7 天 | 一致 | 秘书 `deploy/cfn/base.yaml:184` `BackupRetentionPeriod: 7`（共用 RDS） |
| 登录会话 30 天、过期后每天清理 | 一致，清理已实现 | `apps/auth/src/sessions/session.service.ts` `SESSION_TTL_MS`；`codes/verification-code.service.ts` 每天 3 点 `sessions.purgeExpired()` |
| 验证码与发信时间记录超过 24 小时清理 | 登录服务一致；**秘书旧表不一致**（见下） | 同上，`RETENTION_MS` 24 小时 |
| Cookie 时长 900 秒、400 天 | 一致 | `apps/auth/src/sessions/cookies.ts`；测试见实现证据 |
| TLS 1.2 及以上 | 一致 | `infra/cfn/edge.yaml` `TLSv1.2_2021` |
| 注销通知送达后立即删行 | 一致 | `account-events/account-event.dispatcher.ts:82` 成功即 `remove` |
| 注销清除范围、保留的设置、订单匿名 | 一致 | 秘书 `users/account-purge.service.ts`（清昵称、秘书名字、头像、习惯文字，时区与作息等保留；订单只清苹果凭据） |
| 网页、App 可自助注销 | 一致 | PR 122 `web/src/api.ts` `deleteAccount`、`frontend/lib/services/api_service.dart` |
| 错误分诊脱敏已部署（公开 Issue 不含用户编号） | 一致 | 2026-12-25 18:59 上线，当时协调者查过 AWS 与公开 Issue；代码 `deploy/lambda/error-triage/redact.mjs` 仍在。今天没有重查线上 |
| 接收方：没有新增 | 一致 | 草稿依据的 `e34f599` 之后合入网页版插件（#123）、记录趋势图（#126）、会话保活（#124）：没有新的外部服务、数据表或保存期限；趋势图的文字摘要随查看结果发给 DeepSeek，属于已写明的“相关内容和记录” |
| AI 写内容最多 50 条记录、每日卡片带前 7 天 | 一致 | `recipe.provider.ts` `LIST_LIMIT = 50`、`subDays(today, 7)` |
| 飞书笔记：聊天里发前 200 字 | 一致 | `feishu-notes.provider.ts:66` `slice(0, 200)` |
| PR 122 网页改用登录 Cookie | 一致 | 令牌不再存浏览器本地存储（启动时删掉旧的），本地存储只剩语言、问候与测试模式记号；秘书不再发邮件，任务角色去掉 SES 权限 |

补看（同日，回报前）：分支又到 `b411dba`，与 `17e6df6` 的差别只有 `frontend/SETUP.md` 的联调说明，结论不变。

### 不一致项（要改的是秘书，不是正文）

PR 122 删掉了秘书的验证码服务和它的每日清理，但秘书库里的 `auth_verification_codes` 表（`backend/migrations/2026-11-30-email-password-login.sql`，含邮箱和验证码摘要）这一步没有删：迁移 `2026-12-27-login-split.sql` 和注销清除都不碰它。秘书计划在切换稳定后的下一个 PR 才删表（`openspec/changes/split-login-service/tasks.md` 7.5）。在那之前，切换时表里剩下的记录会留着，与隐私政策“超过 24 小时后在每天一次的清理中删除”和注销删除的说法不符。建议切换当天先清空该表（回退旧镜像时只影响未用完的验证码）。本 change 不改秘书仓库。

### 切换当天要再核对

0. 发布顺序（`infra/README.md`）：博客切换上线 → `db-split.sh step2` → `move-users` → 本协议 → 秘书 PR 122 → 新 App；触发发布前确认前三步已完成。合并后任何一次 `release-auth` / `release-all` 都会把新协议发出去。
1. PR 122 最后的提交号；只看它与 `17e6df6` 的差别，有没有新的接收方、数据表、浏览器存储、日志字段或保存期限。
2. 秘书 `origin/main` 是否还是 `414e9a4`；不是就看新增的提交。
3. 秘书旧库的 `auth_verification_codes` 已清空或删除。
4. 秘书旧库 `users` 表里的邮箱、密码摘要到秘书任务 7.5 才删（注销时会清）；确认 7.5 没有被忘掉。
5. 错误分诊函数仍是带脱敏的版本，公开 Issue 里扫不到用户编号。
6. 博客（`update-login-to-curryxu-com`）已先切换上线，否则“博客不需要登录”不成立。
7. 发布日期仍是当天；没发成就把 `LEGAL_VERSION` 改为实际发布日。
8. 部署后读线上两种语言的协议和版本号各核对一次。

## OpenSpec Verify

<!-- 由协调者另开会话做独立检查 -->

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch §2 绿灯 = `make check` | 见 Implementation Evidence | **未完成**：等 GitHub |
| arch §3 分层与目录；迁移不得改 | 只改 `legal/`、测试、README、一个主页测试；无迁移 | 符合 |
| arch §4 依赖锁定 | `package.json`、锁文件未变 | 符合 |
| arch §5 测试分层与可追溯 | 上表 | 符合 |
| arch §7 个人数据 | 只改披露；本仓库不新增收集。秘书旧验证码表见复核 | 符合（秘书侧一项待处理） |
| design.md 界面 | 不改界面与样式 | 不适用 |
| design.md §9 中英文间空格 | 沿用现行排版（design D4） | 偏离，owner 2026-12-25 批准 |
