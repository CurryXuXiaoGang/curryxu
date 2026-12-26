# Verification: add-support-mail-forwarding

## Implementation Evidence

时间：2026-12-26；commit `cc43826`（之后只有文档提交）。

| 命令 | 结果 |
|---|---|
| `make infra-check` | 退出码 0：Python 129 通过（跳过 1 个，是基类 `test_app.TemplateTest`）；node 49/49；脚本测试 281 通过、0 失败（1686 断言）；cfn-lint、bash -n、shellcheck 通过；actionlint 未安装，跳过 |
| `openspec validate add-support-mail-forwarding --strict` | valid |
| 只读查询 `describe-stacks curryxu-com-mail` | 栈不存在（没有部署任何东西） |

`make check`（含 `make test`、lint、typecheck、build）本机没跑，按任务要求推送后在 GitHub 上跑。

评审：每个 Task 一次独立评审，问题修完后复审或并入终审；整分支终审结论为「修一处后可合并」（收信桶落在日常身份权限内），已在 `cc43826` 修复。`cc43826` 本身由主会话看过改动并重跑检查，没有再派独立评审。

### Scenario → 测试

| Requirement | 测试 |
|---|---|
| 转发内容与回复对象、收件人固定、可疑邮件不转发、同一封信只转发一次、每小时转发上限、不形成邮件循环、异常邮件不丢信、失败可知且可找回 | `infra/tests/mail_forwarder.test.js` |
| 只收客服地址的来信、来信保存期限、不影响现有发信、发信权限、告警接线 | `infra/tests/test_mail.py` |
| 部署前的保护 | `infra/tests/mail_test.sh` |
| 手册 | `infra/tests/test_readme.py` |

### 基线自检

偏离 arch.md §1（Lambda、DynamoDB、多一个邮件使用方）待维护人批准；其余见 design.md 的 Baseline Compliance。

### 只能上线后验证

1. 真实转发一封信：`ses:Recipients` 条件是否把 `To: support@` 也算收件人（算的话每次发送 AccessDenied），以及 v2 发原始邮件的权限、运行时自带 SDK 的行为。
2. SES 建规则时试写桶、试调函数能否通过；`nodejs26.x` arm64 在本区域可用。
3. QQ 邮箱是否收进收件箱；中文主题、附件、回复地址是否正常。
4. 管理员身份检查在实际登录方式下的行为；区域里是否已有别的生效规则集。
5. 告警能否经现有主题发到邮箱；退信、投诉、拒发指标是否带 `mail-flow=forward`。
6. `support+x@` 能收、`hello@` 被拒、验证码照常送达。
7. 正常来信被判 GRAY 的频率。

## OpenSpec Verify

时间：2026-12-26；被检 commit `00adb71`（代码最后改动 `cc43826`）；**新上下文**：是，执行者没有参与实施，先按 specs 与代码自行判断，最后才核对上面的证据。

### 记分

| 维度 | 结果 |
|---|---|
| Completeness | 任务 6/6；12 条 ADDED 需求都有实现 |
| Correctness | 25 个 Scenario 都有对应测试；每小时上限的并发性质没有测试（W4） |
| Coherence | 代码与 design.md 的 D1–D25 一致；D10 的一句结论不成立（W2）；基线偏离未批准（W5） |

**CRITICAL 0 条，WARNING 5 条，SUGGESTION 5 条。** 合并前应处理 W1–W5。

### CRITICAL

无。

### WARNING

**W1 `ses:Recipients` 条件可能让每封转发都被拒**（`infra/cfn/mail.yaml:155-157`、`infra/mail/index.js:203,296`）
- 依据：SES 开发者指南「Identity and access management」写该键限制 "the recipient addresses, which include the To:, CC, and BCC addresses"。没有说明发原始邮件且另给 `Destination` 时，取邮件头还是实际投递地址。查不清。
- 触发与后果：若邮件头计入，`To: support@curryxu.com` 不在条件里，原样转发与短通知都 `AccessDenied`，一封也送不到。信仍在桶里，`errors` 与 `dropped` 告警会响。
- 建议：转发信与通知的 `To` 改写为 owner 邮箱（原 `To` 已保存在 `X-Original-To`），条件不用改。两种解释下收件人都只有 owner，也避免 owner「全部回复」时抄回 `support@`。改动：`createHandler` 的 `config` 增加 `forwardTo`（取 `env.FORWARD_TO`），`addresses.to` 用它，同步改测试。备选：条件列表加 `support@curryxu.com`，但会放宽「只发给固定收件人」。
- 处理结论：已修，`6c5c8f6`（2026-12-26）：转发信与短通知的 `To` 写 owner 邮箱（`config.forwardTo`），不再带 `X-Original-To`/`X-Original-Cc`，权限条件未动。真实发送仍未验证，上线后第一项测试是一次转发。

**W2 日常身份能把 owner 邮箱读出来**（`infra/mail.sh:9` 栈名；`infra/iam/curryxu-com-deploy.json` 第一条语句）
- 触发：日常身份对 `stack/curryxu-com-*` 有 `cloudformation:*ChangeSet`。取回模板，给 `AlertAlarm` 加 `AlarmDescription: !Ref ForwardTo`，参数 `UsePreviousValue`，建并执行变更集。告警更新用调用者权限（`cloudwatch:PutMetricAlarm`，已授权），再用 `cloudwatch:DescribeAlarms` 读出地址。`NoEcho` 不遮盖被模板引用到别处的值。按策略与文档推断，**未实测**。
- 后果：Agent 使用的日常身份可取得 owner 私人邮箱；design.md D10「能读它的只有账户里能读 IAM 或 Lambda 配置的身份」不成立。来信内容仍读不到。
- 建议：部署前把栈名改成不带 `curryxu-com-` 前缀（如 `support-mail`），与 D25 对桶的处理一致；资源名可不变。同时消除 Risks 里「日常身份能删本栈」一条。改 `mail.sh`、手册、design.md，并加断言：栈名不匹配日常策略的任何栈 ARN。
- 处理结论：已修，`6c5c8f6`（2026-12-26）：栈名改 `support-mail`，告警改 `support-mail-*`；模板测试断言栈名、告警名、桶名不匹配日常身份、权限边界、CI 角色的授权（写 `*` 的只读动作除外）；D10 的结论已改正。余下：日常身份仍能改删 MX 记录，改名解决不了，记在 design.md 风险。

**W3 扣下的信，手册给的命令找不到**（`infra/README.md`「查看没转发成的信」）
- 触发：`held_scan`、`held_dmarc`、`held_loop` 按设计不告警；手册只给了按 `MAIL_ALERT` 查和按已知编号查两条命令。
- 后果：正常来信被误判扣下时（例如信封发件人是 `postmaster`、垃圾扫描误判），owner 不知道编号，查不出有这封信；30 天后删除。
- 建议：加一条 `--filter-pattern '?held_scan ?held_dmarc ?held_loop'` 的查询，写明建议隔多久看一次；日志只留 14 天。`test_readme.py` 加断言。
- 处理结论：已修，`6c5c8f6`（2026-12-26）：手册加 `?held_scan ?held_dmarc ?held_loop` 查询，写明每周至少查一次、日志只留 14 天；`test_readme.py` 有断言。

**W4 每小时上限的并发条件没有测试守着**（`infra/mail/index.js:395-397`；`infra/tests/mail_forwarder.test.js:501-560`）
- 触发：把 `ver = :ver` 条件或首次写入的 `attribute_not_exists(pk)` 条件删掉，node 测试仍全绿。冲突用例的假表对 `window` 无条件抛错，与代码传了什么条件无关。
- 后果：以后改坏时，并发来信可超过 20 封而测试发现不了。当前代码经实测是对的（并发 10、50 次都没有超发）。
- 建议：加用例：假表每次调用先让出事件循环，`Promise.allSettled` 并发调 30 次 `takeSlot`，断言返回 `true` 的次数等于表里记录条数且不超过 20；另从 20 条边界起测一次。
- 处理结论：已修，`6c5c8f6`（2026-12-26）：假表每次调用先让出事件循环，加空表起与只剩一个名额两个并发用例。删掉 `ver = :ver` 时两个用例变红，删掉首次写入的 `attribute_not_exists(pk)` 时一个变红；在 `mktemp -d` 副本里做，工作区代码未改坏。

**W5 基线偏离没有批准记录**：见下面 Baseline Compliance。处理结论：owner 2026-12-26 批准（方案 G1、两处 arch.md §1 偏离、prod.md §3 登记 `support-mail`；部署未批准）。经协调方转达，已记入 design.md D28、D29。

### SUGGESTION

- S1 `index.js:197,216`：原样带过的头不重新折行，单行超过 998 字符（实测 3000 字符主题）大概率被 SES 拒收，只能收到短通知；超长时改走编码并折行。
- S2 `index.js:388-403`：名额写冲突没有退避；假表上并发 10 次只成功 5 次，其余抛错等 Lambda 重试，突发时可能进 `dropped`（有告警）。
- S3 `index.js:308`：发送失败放弃认领时名额不退，一封总被拒的信三次尝试占 3 个名额。
- S4 `index.js:258-264`：邮件头超过 64 KB 且转发标记排在 64 KB 之后时认不出，会发一封短通知（不会原样转发）。
- S5 `mail.sh:126`：启用规则集失败时只有 CLI 原文报错；此时 MX 已指向 SES、规则集未生效，来信会被退回。补一句提示重跑。

处理结论：S5 已修（`6c5c8f6`，启用失败时提示重跑并说明来信会被退回）；S1–S4 本次不改，各在 design.md 风险记一行。

### 改坏代码看测试（在 `mktemp -d` 副本里做，工作区未改）

| # | 改法 | 结果 |
|---|---|---|
| 1 | 收件人列表多加一个地址 | 红 |
| 2 | 扫描只扣 `FAIL`，不扣「无结论」 | 红 |
| 3 | 发送结果不明也放弃认领 | 红 |
| 4 | 名额记录去掉并发写条件（两处分别试） | **仍绿**（W4） |
| 5 | 不检查转发标记 | 红 |

另试两处：认领去掉条件写、部署脚本不拦别的规则集，测试都变红。

### 查过、没有问题

- 转发口子：实际收件人只来自 `FORWARD_TO`；输出头是白名单，带不进 `Bcc`、`Cc`、`X-SES-*`。
- 邮件头：自造样本（无 From、多 From、首行续行、头名后带空格、6 万个 `<`、大量 `=?`、4000 个 From 头、重复 `Content-*`）没有注入、崩溃或明显变慢。
- 不影响发信：模板只新增一条 MX，不含 SES 身份、DKIM、DMARC、SPF、A、AAAA。
- 首次部署（对照 AWS 文档，未演练）：桶策略与 Lambda 权限的 `SourceArn` 写法与 SES 文档一致；规则依赖二者、MX 依赖规则；`nodejs26.x` 在支持列表；ap-southeast-1 有收信端点；渲染后模板 33914 字节（上限 51200）；桶名 49 字符；DynamoDB 表达式里的 `ver` 不是保留字。首次失败后重跑 `mail.sh` 会先删 `ROLLBACK_COMPLETE` 的栈，新栈用新桶名，只需另行清理保留下来的旧桶。
- 日常身份读不到来信：桶名、函数角色、`/aws/lambda/curryxu-com-mail` 日志组都不在日常策略、权限边界、CI 角色的授权里。

### 本次运行的命令

| 命令 | 结果 |
|---|---|
| `uv run --with pyyaml==6.0.5 python -m unittest discover -s infra/tests -p 'test_*.py'` | 129 通过，跳过 1 |
| `bash infra/tests/run.sh` | 281 通过，0 失败，1686 断言 |
| `node --test infra/tests/mail_forwarder.test.js` | 49/49 |
| `uvx cfn-lint==1.64.0 infra/cfn/mail.yaml` | 通过 |
| `openspec validate add-support-mail-forwarding --strict` | valid |

`make check`、`make e2e` 按要求没有在本机跑，以 GitHub 结果为准（本次未取得）。上面 Implementation Evidence 中的 Python 129、脚本 281/1686、node 49 与本次一致。

## Baseline Compliance

核对时间与 commit 同上。

| 基线条款 | 结论 |
|---|---|
| arch.md §1 服务选型：新增 Lambda、DynamoDB；SES 多一个使用方 | **偏离，design.md 已写明，但没有批准日期**（W5） |
| arch.md §1 后端语言：新增 JavaScript 的 Lambda，表里写「其余后端仍按上面的 Python 栈」，TypeScript 只用于登录服务 | **偏离，design.md 没有列出，也没有批准**（W5） |
| G1 门禁（sdd-standard） | D18 写明尚未批准，合并前需补（W5）；D1、D11 标「人确认」但没有日期 |
| arch.md §2 / §5 测试 | 符合：node 测试已接入 `make infra-check`；不访问真实 AWS |
| arch.md §4 编码 | 外部调用都设了超时；日志结构化且不含邮箱。`infra/mail/index.js` 不在任何 lint / 格式化范围内 |
| arch.md §7 密钥与权限 | 函数角色最小权限，桶私有、加密、仅 TLS。日常身份可取得收件邮箱（W2） |
| arch.md §8 告警 | 错误、丢弃、退信、投诉、拒发、应注意事件都有告警 |
| prod.md BR-9 | 符合：日志与抛出的错误不含邮箱、主题、正文 |
| prod.md BR-8、BR-11 | 30 天自动删除；每小时 20 封。超限时来信人看不到提示，design.md 按不适用处理 |
| prod.md §3 能力地图 | 符合：已登记 `support-mail` |
| docs/baseline/design.md | 不适用：没有界面 |

W5 需要的动作：owner 批准两处 arch.md §1 偏离并在 design.md 注明日期（语言偏离先补进 Decisions 与 Baseline Compliance），完成 G1。

处理结论（2026-12-26）：owner 已批准两处偏离与 G1，日期见 design.md。上表是核对时（修复前）的状态；W2 一项已由 `6c5c8f6` 修复。

## 修复后复查（W1–W4、S5）

- commit：`6c5c8f6`；时间 2026-12-26。
- 独立评审：一个新上下文的子 Agent 只看这次提交，重点 W1、W2。没有需要修改的问题。记录一条不改：`Content-*` 头原样带过，发件人自造的 `Content-X-To` 之类字段会留在转发信里，它不是收件人字段。
- `make infra-check`（本机，退出码 0）：Python 131 个（跳过 1，为基类），node 52/52，脚本 282 通过 0 失败（1690 断言）；`actionlint` 未安装，跳过。
- `openspec validate add-support-mail-forwarding --strict`：valid。
- `make check` 没有在本机跑。

## G2 验证评审

- owner 2026-12-26 在待办里同意「改好并且检查都通过后合并」（经协调方转达）。部署未批准。
- 协调方逐行看过 W1–W4、S5 的修改，没有问题。
- 最新一次 OpenSpec Verify：CRITICAL 0；W1–W5 均有处理结论；Baseline Compliance 的两处偏离已于 2026-12-26 批准。
- GitHub 全量检查：`00adb71` 的 `check`、`e2e`、`security` 全部通过（https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51941852639 ）。之后的提交以 PR 19 上最后一次检查为准。
- 尚未做：部署后的人工验收（一次真实转发），部署由 owner 用管理员身份执行。
