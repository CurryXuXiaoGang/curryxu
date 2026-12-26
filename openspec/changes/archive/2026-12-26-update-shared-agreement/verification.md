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

时间：2026-12-26 11:35（+08:00）。对象：提交 `f704956`。**新上下文：是**（独立会话，没有参与实施；先按 specs 和代码判断，最后才读上面的实施证据）。

全量检查：GitHub 上 `f704956` 的 `check`、`e2e`、`security` 全部通过，运行链接 <https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51887944436>（草稿 PR 18，`sdd-check` 也通过）。

对照的代码：秘书 `origin/split-login-service` `b411dba`（PR 122 当前头）、秘书 `main` `414e9a4`、博客 `main` `9065266`，都只读。没有运行 AWS 命令，部署状态只依据仓库配置和已有记录；DNS 用公开查询。

| 维度 | 结果 |
|---|---|
| 完整性 | 任务 8/8（1.3 的最后一项是 GitHub 全量检查，已通过，本次勾选）；delta 需求 20 条、Scenario 51 个都找到实现和测试 |
| 正确性 | 版本与同意链路符合 specs；正文有 1 处承诺与现状不符（C1） |
| 一致性 | 按 design 实现，未见偏离决定的代码 |

结论：**CRITICAL 1、WARNING 1、SUGGESTION 4**。代码可以合并；C1 不用改仓库代码，也不用换版本号，**转为发布前提，待 owner 决定**（处理见各条和「复核结论的处理」）。

### CRITICAL

**C1 `support@curryxu.com` 收不到邮件，四份正文却把它作为行使权利的唯一途径。** — 转为发布前提，待 owner 决定

- 位置：`apps/auth/src/legal/content/privacy.zh.html` 第五条（九）、第六条（二）、第八条，`privacy.en.html` 对应段落；`terms.zh.html`、`terms.en.html` 第二条（五）、第十三条。
- 证据：`dig MX curryxu.com` 经本机解析器、8.8.8.8、1.1.1.1 和 `+trace` 到权威服务器都没有 MX 记录（`NOERROR`、`ANSWER: 0`；同样的命令查 `amazon.com` 有结果）。根域名只有指向 CloudFront 的 A、AAAA，按邮件协议会退回投递到 A 记录，而 CloudFront 不收邮件。本机连 25 端口不通，但本机可能封出站 25，这一条不单独作数。
- 触发：用户按政策发邮件申请导出、更正昵称、撤回同意、投诉，或监护人举报未满 16 周岁。
- 后果：邮件被退回；“30天内答复”无法兑现。导出和改登录昵称没有别的办法。
- 说明：线上现行版本（`ce66e0b5`）也写着这个邮箱，是已有问题，不是本次引入；本次发布会让全部老用户重新同意带这条承诺的正文。
- 建议：发布前给 `curryxu.com` 配收信（在 Route 53 加指向邮件服务或转发服务的 MX 记录），从外部邮箱发一封实测能收到。
- 处理（2026-12-26，协调者）：这是线上已有的问题，代码没有错，不挡归档和合并，但挡发布。协调者正在问 owner：先发布、随后配收信，还是配好再发布。**尚无决定，这一条没有被接受。**

### WARNING

**W1 搬账号到秘书 PR 122 上线之间，旧秘书仍在收注册、改密和注销，这些变化不会带到登录库。** — 已处理（切换清单与手册）

- 位置：`infra/README.md:446` 的顺序（`move-users` → 本协议 → PR 122）；秘书 `deploy/docker/admin/db-split.js` 的 `moveUsers` 只搬一次；秘书 `main` `users.controller.ts` 的 `DELETE /users/me` 仍可用。
- 触发：这段时间里有人在旧 App 注销、注册或重置密码。本协议的发布要先跑 `make check`，这段时间因此不短。
- 后果：注销的账号在登录库里仍留着邮箱和密码摘要，还能在 curryxu.com 登录，与刚发布的“注销后清除三个站的个人数据”不符；新注册的账号没搬过来，切换后登录不了；改过的密码退回旧的。
- 建议：不改本仓库代码。在“切换当天要再核对”里加一项：PR 122 上线后核对 `move-users` 之后秘书库新增、注销、改密的账号并补处理；或在这段时间停掉旧秘书的入口。
- 处理（2026-12-26，协调者转达）：mysecretary-PM 已把「这段时间不注销、不改密码」写进切换清单（清单不在本仓库，这里没有核对原文）；现在只有 owner 一个账户。`infra/README.md` 那一段已补一句：秘书上线后核对 `move-users` 之后有没有新增、注销或改密码的账户（提交 `4d0f8e3`）。

### SUGGESTION

- **S1** 滚动发布时，在新任务上同意成功、紧接着续期落到旧任务会得到 401，`apps/home/src/features/sign-in/TermsConfirm.tsx:84` 回到登录表单；若再在旧任务上同意旧版，记录会被改回 `2026-12-23`，之后要再同意一次。旧任务退出后能自己恢复。下次换版本时可避开使用时段，不必为此改代码。**不改**：只发生在新旧任务并存的几分钟里，旧任务退出后自己恢复。
- **S2** 回滚到 `ce66e0b5` 后，已同意 `2026-12-26` 的账号在网页同意旧版会覆盖原来的版本和时间（`apps/auth/src/auth/user.repository.ts:59-69`），新版的同意记录就没有了。正文有错时优先改文字、换版本号向前发布。**不改**：只在回滚后才会出现，改它要动已经在线的旧版本代码路径，向前发布就能避开。
- **S3** `apps/auth/test/unit/legal-clauses.test.ts` 的保存期限数字只查表格；把 `privacy.zh.html` 第一条（八）正文改成“服务日志保留90天，访问日志保留180天”，644 项仍全过。可加一条对正文段落的断言。**已修**（提交 `5dbf8e0`）：新增中英文两个用例，断言第一条（八）段落里的 14 天和 30 天；在临时副本里分别把中、英文的 14 天改成 90 天、30 天改成 180 天，四次都是对应语言的用例失败（88 过、1 败），还原后 89 项全过。
- **S4** 正文写公开 Issue “不含邮箱、昵称和用户编号”。脱敏规则处理邮箱和日志里的用户编号（秘书 `deploy/lambda/error-triage/redact.mjs`），但用户自己写在反馈里的昵称或编号不会被去掉。正文已提醒“请不要在反馈里填写个人信息”；下次改文案时可写明指的是系统附带的信息。**不改**：正文已提醒不要在反馈里填个人信息，为这一句改正文就要换版本号、让所有人再同意一次。

### 行为核对（临时副本里实跑，新旧两版登录服务连同一个测试库、用同一把签名密钥）

| 场景 | 结果 |
|---|---|
| 旧版本账号在新版：网页登录、查会话、续期 | 200 `terms_required`；`terms_required`；401 且只清 `cx_access` |
| 旧版本账号：网页同意旧版号 / 当前版号 / 之后续期 | 400 / 200 / 200 |
| 旧版本账号：注销 | 200，账号删除 |
| App：登录、续期、确认旧版号 / 当前版号 | 200、200、400 / 200 |
| 并存期：旧版号提交到新任务、新版号提交到旧任务 | 400；网页重新取版本后自己恢复（`TermsConfirm.tsx:77-81`、`RegisterForm.tsx` 同样处理），App 每次确认都重新取版本 |
| 回滚到 `ce66e0b5`：已同意新版的账号 | 网页 `terms_required`，同意 `2026-12-23` 后续期 200；App 续期 200（App 本机记录与版本不同，会再确认一次）。不会卡住 |
| `LEGAL_VERSION = '2026-12-6'`；占位写成 `{{DATE_EM}}` | 两种都启动失败 |

### 测试能否发现错误（改坏后跑登录服务全部 644 项，改完还原）

| 改坏处 | 结果 |
|---|---|
| 注册接受任意协议版本 | 3 项失败 |
| 网页与 App 同意接口接受任意版本 | 6 项失败 |
| 网页续期不看协议版本 | 6 项失败 |
| 占位没换干净也不报错 | 1 项失败 |
| 隐私政策保存期限表的服务日志改成 90 天 | 1 项失败 |

另外：主页净化白名单去掉 `td`，`documents.test.ts` 有 4 项失败。

### 正文与草稿、与代码

- 四份正文与 `drafts/` 逐行比对，差别只有版本行、生效日期和隐私政策附则里的发布日期。
- 保存期限（14、30、7 天）、每天清理、Cookie 名字与时长、TLS、注销清除范围与保留项、通知重试与送达后删行、接收方与所在地、飞书与自建插件发送的内容，逐条与代码和部署配置一致；例外是 C1，以及已知的秘书旧验证码表（已安排切换当天清空）。
- 主页：四份正文经净化后在 375px 宽的 Chromium 里渲染，页面标题各 1 个、正文开头没有重复标题，隐私政策 4 张表在各自容器里，超宽的能横向滚动，页面不横向滚动，没有残留占位或标签符号。

### 本机复跑与上面实施证据的核对

`pnpm --dir apps/auth test` 36 个文件、644 项通过；`apps/home` 的 Vitest 31 个文件、512 项通过，与记录一致。秘书和博客的提交号与记录一致。`docker build`、`auth-image-check`、lint、类型检查没有在本机重跑，以 GitHub 结果为准。

### 复核结论的处理（2026-12-26，verify 之后）

- **G2**：owner 2026-12-26 同意合并（共用协议由协调者推送、检查通过后合并），也同意搬完账号后由协调者发布。由协调者转达。
- **门禁偏离**：`gate-archive` 要求最新一次 verify 的 CRITICAL 为 0，这里仍记 1（C1）。协调者 2026-12-26 判定 C1 不挡归档和合并、只挡发布，并要求归档；计数不改。
- **发布前提**：C1（收信）待 owner 决定。
- **verify 之后的改动**：`5dbf8e0`（测试）、`4d0f8e3`（README 一句）。本机在 `4d0f8e3` 上：`pnpm --dir apps/auth test` 36 个文件、646 项通过，`lint`、`typecheck` 通过，`infra/tests/test_readme.py` 8 项通过。GitHub 上的全量检查跑的是 `f704956`，这两个提交还没有在 GitHub 上跑过。

## Baseline Compliance

2026-12-26 独立检查复核，对象 `f704956`。

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch §2 绿灯 = `make check` | GitHub 运行 51887944436：`check`、`e2e`、`security` 通过 | 符合 |
| arch §3 分层与目录；迁移不得改 | 只改 `legal/`、测试、README、一个主页测试；无迁移 | 符合 |
| arch §4 编码规范、依赖锁定 | 注释只写原因；`package.json`、锁文件未变 | 符合 |
| arch §5 测试分层与可追溯 | 单元读正文、集成连容器里的 PostgreSQL；用例名含 Requirement 与 Scenario | 符合 |
| arch §7 安全与个人数据 | 只改披露，本仓库不新增收集、不引入第三方脚本 | 符合 |
| arch §10 影响清单 | 见 proposal.md | 符合 |
| prod §4 BR-8、AC-5 导出与删除 | 无导出功能，正文写发邮件办理 | 偏离，owner 2026-12-25 批准（design.md）；所依赖的邮箱目前收不到信（C1） |
| prod §4 BR-9 日志不含敏感信息 | 本仓库日志代码未改 | 符合 |
| prod §9 不做商业化 | 协议含点数充值与退款 | 偏离，owner 2026-12-25 批准（design.md） |
| design.md 界面 | 不改界面与样式；375px 渲染核对过 | 不适用 |
| design.md §9 中英文间空格 | 沿用现行排版（design D4） | 偏离，owner 2026-12-25 批准（design.md） |

没有发现未注明批准日期的偏离。
