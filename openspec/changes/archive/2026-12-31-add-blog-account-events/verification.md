# Verification: add-blog-account-events

## Implementation Evidence

时间：2026-12-31 ｜ 实现提交：`e832476`，接到新 main 后为 `5fdbfc5`（下表在改基之前、提交前的同一份工作区上运行）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 文件、562 条通过 |
| `vitest run test/integration/{account-events,account-delete,account-delete-concurrency,nickname-sync,language,language-sync,legal-agree,totp-session}.test.ts`（排队锁） | 8 文件、143 条通过 |
| `pnpm --dir apps/home test` | 50 文件通过、1 跳过；1280 条通过、1 跳过 |
| `make e2e E2E_APP=home E2E_ARGS=e2e/account.spec.ts`（排队锁） | 22 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `openspec validate add-blog-account-events --strict` | 通过 |

未运行：`make check`（全量集成、构建、镜像检查、基础设施检查）和其余端到端。本机负载高，按任务要求交给 GitHub；结果见下面「GitHub 检查」。

改代码前的失败记录：单元 1 条失败（受众仍是秘书）；相关集成 4 个文件中 20 条失败（没有博客那条通知）；网页组件测试 2 条失败（旧文字）。「访问令牌拒收 blog-events」各条在改代码前就通过，现有校验本来就挡得住。端到端的新断言没有单独跑过改前的失败。

`apps/home` 全量测试有一次 `routes.test.tsx` 的 `/legal/terms` 用例失败（本机负载约 50）；单独重跑 18 条通过，之后全量重跑通过。

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 按目标发送账号事件：地址与受众、一边失败一边成功、一边超时、不认识的目标 | `account-events.test.ts` 同名用例 |
| 注销通知不丢失 | `account-events`「注销通知不丢失」各用例、`account-delete` |
| 通知令牌与访问令牌互不通用 | `event-token`、`access-token`、`nickname-sync`、`language-sync`、`legal-agree` |
| 通知送达后删除记录 | `account-events`「通知送达后删除记录」 |
| 通知长期失败可见（含只有博客卡住） | `account-events`、`stuck-log` |
| 注销与并发操作 | `account-delete-concurrency` |
| 注销账号需二次确认：说明写到博客的内容、手机宽度不溢出 | `AccountPage.test.tsx`、`account.spec.ts` 320px 四组 |

### 基线自检

- arch.md §3 分层：SQL 与写库仍在 `*.repository.ts`；`tokens/` 不依赖 `account-events/`。无新表、无迁移、无新依赖。
- arch.md §4：发送沿用 5 秒超时；「只有博客卡住」用例断言日志不含用户编号和令牌。
- design.md 界面基线：只换文字，样式未改；320 宽无横向溢出。
- 偏离：未用子代理执行（design.md D7，任务单要求）。

### 接到最新 main 之后

时间：2026-12-31 ｜ 基点：`origin/main` `743a17a`（含 V3.7 与主页最近的文章）｜ 运行时提交：`74fccb7`

`git rebase origin/main` 只有 `infra/README.md` 冲突，两段都保留、V3.7 在前，并改掉过时的说法。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 文件、572 条通过 |
| `pnpm --dir apps/home exec vitest run src/features/account src/app/routes.test.tsx` | 6 文件、170 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `openspec validate add-blog-account-events --strict` | 通过 |

集成和端到端改基后没有在本机重跑；GitHub 结果见下面「GitHub 检查」。

### GitHub 检查

PR 43，提交 `6168d4d2`（接最新 main 与收尾改动之前）：sdd-check 一项 `check`、ci 的 `check`、`e2e`（全量端到端，10 分 37 秒）、`security` 共 4 项全部通过（run `52924775860`、`52924775889`）。收尾提交推送后的结果以 PR 上的检查为准。

### 收尾（博客接收接口上线后）

时间：2026-12-31 ｜ `git merge origin/main`（`13e2a50`，含协议 V3.8），无冲突

**线上检查加博客账号事件接口**：改代码前 `bash infra/tests/run.sh smoke` 17 通过、2 失败；改后 19 通过、0 失败。

**两边真代码对令牌**（只在本机，临时脚本未提交）：发送方用本仓库编译出的 `loadKeys`、`EventTokenService`、`AccessTokenService`、`HttpAccountEventSender`；接收方用博客的 `app.main:create_app`（与其发布的 `5f38ed01` 同内容，只读），公钥由本机临时地址提供。

| 发送的令牌 | 结果 |
|---|---|
| 受众 `blog-events` | `{ ok: true }`（同一事件重发仍是 `{ ok: true }`） |
| 受众 `mysecretary-events` | `{ ok: false, httpStatus: 401 }` |
| 访问令牌 | `{ ok: false, httpStatus: 401 }` |
| 空令牌 | `{ ok: false, httpStatus: 401 }` |
| 不带 `Authorization` 头 | 401 |

这次没有验证博客清理数据本身（它现在没有要清理的数据），也没有连线上。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 文件、582 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `python -m unittest discover -s infra/tests` | 192 条通过（跳过 1） |
| `bash infra/tests/run.sh`（排队锁） | 脚本测试 305 通过、0 失败 |
| `bash -n`、`shellcheck --severity=warning`（与 `scripts/infra-check.sh` 同一批脚本） | 通过；本机没有 actionlint（本次没改工作流） |
| `openspec validate --all --strict` | 11 项通过 |

## OpenSpec Verify

时间：2026-12-31 15:26 ｜ 核对提交：`8edb894`（`origin/main` `743a17a` 之后的全部提交）｜ 新上下文：是，核对者没有参与实现

结论：CRITICAL 0、WARNING 2、SUGGESTION 2。检查过的项里没有严重问题；320 宽不溢出本次没有运行（见「没有验证」），所以不写「可直接归档」。按任务要求暂不归档：等博客接收接口上线、合并之前再归档。

| 维度 | 结果 |
|---|---|
| 完整性 | 任务 5/5；ADDED 与 MODIFIED 要求 8 条都有实现；主规格已有场景没有丢失 |
| 正确性 | 8/8 要求与代码一致；场景都有对应测试，其中「手机宽度不溢出」本次只读了用例、没有运行 |
| 一致性 | design.md D1–D8 照做；命名与分层符合现有写法 |

### 本次运行

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 第一次 572 条中 2 条失败（1 个文件，负载约 29，输出被截断、没记下用例名）；原样重跑 19 文件、572 条全部通过 |
| `vitest run test/integration/{account-events,account-delete,account-delete-concurrency,nickname-sync,language,language-sync,legal-agree,totp-session,origin,migration}.test.ts`（排队锁） | 10 文件、184 条通过 |
| `pnpm --dir apps/home exec vitest run src/features/account src/app/routes.test.tsx` | 6 文件、170 条通过 |
| `lint`、`typecheck`（apps/auth、apps/home） | 退出码 0 |
| `openspec validate add-blog-account-events --strict` | 通过 |

### 重点核对

1. 两条通知：`account-deletion.repository.ts` 在删账号的同一事务里一次插入两条，编号各自 `randomUUID()`；「删除中途失败」「提交时失败」用例断言账号还在、不记通知。
2. 地址和受众：`event-targets.ts` 与任务要求逐字一致；两种受众都不是 `curryxu`，访问令牌校验拒收（单元与集成都覆盖）。博客接收方是否拒收秘书受众在博客仓库，本次看不到。
3. 互不影响：各条独立发送、独立记失败；500、超时、404、不认识的目标（含 `constructor`）都有用例。同一批扫描要等最慢的一条（最多 5 秒）才开始下一批，不影响送达结果。
4. 日志：卡住日志逐字段挑选，带 `target`，没有用户编号、令牌、邮箱。
5. 发布过渡：见 SUGGESTION 1。
6. 注销提示：中文与 owner 批准的原文逐字相同（脚本比对），英文意思一致，与用户协议第八条第（四）款「没有先退出写作就注销账号的，删除全部文章和图片」一致。
7. 文档：地址、受众与代码一致；写明了接口上线前不合并、用 `release-all`。安全退回的办法有缺口，见 WARNING 1。
8. 线上政策：V3.7 中英文写的「用户编号保留到通知都送达、每一条送达后立即删除、重试到成功」与代码一致；前提见 WARNING 2。

### CRITICAL

无。

### WARNING

1. `infra/README.md` 的退回检查不可靠（design.md 的 Risks 只说旧版会发错，没给检查办法）：卡住日志要满 1 小时才有，不满 1 小时的待发博客通知查不出来，退回后会被发给秘书并删除。建议改成直接确认 `account_events` 里没有 `target = 'blog'` 的行，或按 SUGGESTION 1 分两步发布（退回到第一步的版本仍认目标）。处理：`infra/README.md` 的退回检查改为查登录库里 `target = 'blog'` 的行数为 0；写明退回期间注销的账号不会自动补给博客，以及人工对照的办法（未演练）。不分两步发布。
2. 「发布前已注销的不补发」依赖博客在本改动上线前还没有读者数据和受邀作者，发布顺序里没有写这个条件。若博客先开放点赞、评论或写作，期间注销的账号不会通知博客，与隐私政策「注销账号时，博客也会收到通知」不符。建议在发布顺序里写明「本改动上线后博客才开放这些功能」，或改为补发。博客的开放计划本次看不到，需 owner 确认。处理：`infra/README.md` 与 design.md 的发布顺序写明，博客里存账号编号的功能要等本改动上线后才打开（owner 在待办 150 看过，博客侧已通知）。

### SUGGESTION

1. 发布过渡「窗口很小、接受」说得过去：注销目标组排空 30 秒，新旧任务都在的时间很短；只有新任务写的博客通知在首发时被旧任务抢到（与首发的毫秒级竞争，或首发失败后 30 秒的重试）才会丢。Risks 只写了首发竞争，还应写上重试这条，以及排空前由旧任务处理的注销只记秘书那条。简单可靠的避免办法是分两步发布：先发只让派发器认 `target`、注销仍只写秘书的版本，再发写两条的版本；第一步不依赖博客接口。改 ECS 为先停后起也能避免，但登录服务会中断。处理：design.md 的 Risks 补上重试和排空前旧任务处理两种情况；接受，不分两步发布，因为第一次发布时博客还没有存账号的功能。
2. 「我的秘书」App 和网页版也能注销（`route-access.ts` 放行秘书来源），它们的确认说明在另一个仓库。建议通知那边补上博客内容会删除、作者要先退出写作。那边现在的文字本次没有看。处理：协调者已转给秘书仓库。

### 没有验证

- 320 宽不溢出和端到端 `account.spec.ts`、`make check`、其余集成与端到端：核对时分支未推送；之后已由 GitHub 跑过并通过，见「GitHub 检查」。
- 秘书端的注销说明：在别的仓库。博客接收接口：核对时未看，之后的联调见「收尾」。
- 实际滚动发布时的行为：按 `infra/cfn` 配置推断，没有演练。

## Baseline Compliance

| 条款 | 结果 | 依据 |
|---|---|---|
| arch.md §3 分层 | 符合 | 写库仍在 `*.repository.ts`，`tokens/` 不依赖 `account-events/` |
| arch.md §3 可观测 | 符合 | 卡住日志为结构化 JSON，不含用户编号、令牌、邮箱 |
| arch.md §4 代码与超时 | 符合 | `lint`、`typecheck` 通过；无 `any`；发送沿用 5 秒超时 |
| arch.md §5 测试 | 符合 | 集成测试连真实 PostgreSQL，测试名带 Requirement 或 Scenario |
| design.md 界面规范 | 部分核对 | 只换文字、样式未改；320 宽不溢出本次未运行 |

已批准的偏离：design.md D7（未用子代理执行）。

## Human Acceptance

- owner 2026-12-31 在待办 151 看过并同意注销提示的文字。
- owner 在待办 150 同意推送、开 PR，博客能接收通知且检查全过后合并并上线。
