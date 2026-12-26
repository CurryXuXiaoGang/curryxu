# Implementation Plan: add-support-mail-forwarding

Spec: openspec/changes/add-support-mail-forwarding/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** `support@curryxu.com` 能收信并安全地转发给 owner。
**Architecture:** design.md「路径」与 D1–D25（各 Task 的取值以它为准）。
**Tech Stack:** Node.js 26（CommonJS，内置 `node:test`）、CloudFormation、bash 3.2、Python unittest。

## Global Constraints
- 「测试**不得访问真实的 AWS 资源、外部服务与 AI**」（arch.md §5 前）
- 「所有外部调用（HTTP、AI、邮件）**必须设置超时**」（arch.md §4）
- 「日志用结构化 JSON……**不记录密码、令牌、手机号、证件号与完整请求体**」；本 change 另不记邮箱、主题、正文（spec）
- 「注释只写「为什么」，不解释「是什么」」（arch.md §4）
- 「测试名包含 Requirement 或 Scenario 的名称」（sdd-standard §4）
- 不加 npm 依赖；命令里不用 `rm`（脚本内部清理临时目录照现有写法除外）；不运行会改 AWS 的命令。
- owner 邮箱不进仓库、日志、输出；测试只用 `owner@example.com` 之类的假地址。

## Tasks

### Task 1: 转发程序
- OpenSpec tasks: 1.1、1.2
- Proves: support-mail / 转发内容与回复对象、收件人固定、可疑邮件不转发、同一封信只转发一次、每小时转发上限、不形成邮件循环、异常邮件不丢信、失败可知且可找回（全部 Scenario）
- Files: Create `infra/mail/index.js`、`infra/tests/mail_forwarder.test.js`
- Interfaces:
  - `buildForward(raw: Buffer, {from, to: 'support@curryxu.com'}) -> Buffer`
  - `createHandler(deps, config) -> async (event) => void`
  - `deps.getMail(key, range?) -> {body: Buffer, size: number}`（size 是整个对象大小；range 为 `'bytes=0-65535'`）
  - `deps.send(raw: Buffer) -> void`，失败时抛带 `name`、`$metadata.httpStatusCode` 的错误
  - `deps.state.claim(id) -> null | 'claimed' | 'sent' | 'held'`（null 表示认领成功；否则是已有状态）
  - `deps.state.mark(id, status)`、`deps.state.release(id)`、`deps.state.takeSlot(now: ms) -> boolean`
  - `deps.log(object)`、`deps.now() -> ms`
  - `config = {bucket, fromAddress: 'forwarder@curryxu.com', maxBytes: 10485760}`
  - `exports.handler`：真实依赖（惰性 `require` `@aws-sdk/client-s3`、`client-sesv2`、`client-dynamodb`），环境变量 `BUCKET`、`TABLE`、`FORWARD_TO`、`FROM_ADDRESS`、`CONFIG_SET`、`MAX_PER_HOUR`、`MAX_FORWARD_BYTES`；S3 键 `inbound/<messageId>`
  - `createState(client, commands, table, maxPerHour)`：DynamoDB 低层接口（键 `pk`：`msg#<id>` 或 `window`；`window` 存 `sent`（毫秒列表）与 `ver`，条件写，冲突最多重试 5 次后抛错；`ttl` = 30 天后的秒）
- 行为取值：
  - 只处理 `receipt.recipients` 含 `support@curryxu.com`（不分大小写，`support+标签@` 视同客服地址）的事件，其余告警 `recipient_mismatch`
  - 扣下：`spamVerdict`/`virusVerdict` 不是 `PASS`（值为 `FAIL` 时不告警，其他值告警 `verdict_unknown`）；`dmarcVerdict` 为 `FAIL` 且 `dmarcPolicy` 为 `reject`；原信带 `X-Curryxu-Forwarded`；From 里有 `forwarder@curryxu.com` 或 `support@curryxu.com`（带 `+标签` 同样算）；`mail.source` 为空、`<>`、本地部分为 `mailer-daemon`/`postmaster`；`Auto-Submitted` 以 `auto-replied` 开头
  - 超过 `takeSlot` 上限：告警 `rate_limited`，状态记 `held`
  - 超过 `maxBytes`：只读前 64 KB，发通知（告警 `notice`）
  - 发送错误：名字含 `Throttl`/`TooManyRequests`/`LimitExceeded` 或 429 → `release` 后抛；其他 4xx → 改发通知，通知也得到明确 4xx 则 `release` 后抛；其余（超时、5xx）→ 保留认领并抛
  - 认领返回 `claimed` → 告警 `unconfirmed`，不发；`sent`/`held` → 只记日志
  - 读原信失败 → `release` 后抛
  - 告警行：`log({alert: 'MAIL_ALERT', reason, messageId})`；任何日志只有 `messageId`、判定、原因代号、错误 `name`，不记 `message`
  - 输出头：`From`（`"名字 (地址) 经 support"` 的 UTF-8 encoded-word，地址为 `fromAddress`）、`To: support@curryxu.com`、`Reply-To`（仅当首个地址是合法 ASCII 邮箱）、`Subject`（ASCII 原样，否则按 UTF-8、GB18030 解码后重新编码；缺省「(无主题)」）、原样带过 `Date`、`In-Reply-To`、`References`、`MIME-Version`、`Content-*`；原 `To`/`Cc` 改名 `X-Original-To`/`X-Original-Cc`；`X-Curryxu-Forwarded: 1`；其余全部丢弃。发件人生成值去掉控制字符，无 `From` 显示「未知发件人」，多个显示「多个发件人」
- RED: 样本邮件自造（函数拼接）；每个 Scenario 一个以其名命名的用例，另加下面 Review Focus 的用例。首次运行因 `Cannot find module` 失败。
- GREEN: 按上面接口实现。
- Verify: `node --test infra/tests/mail_forwarder.test.js`，全部通过；提交 `feat(infra): 客服来信转发程序`。

### Task 2: 模板与离线检查
- OpenSpec tasks: 2.1、2.2
- Proves: 只收客服地址的来信、来信保存期限、不影响现有发信、收件人固定（发信权限）、失败可知且可找回（告警接线）
- Files: Create `infra/cfn/mail.yaml`、`infra/tests/test_mail.py`；Modify `scripts/infra-check.sh`
- Interfaces:
  - 参数 `ForwardTo`（NoEcho、带邮箱 `AllowedPattern`）、`SesIdentityArn`、`AlertTopicArn`、`HostedZoneId`
  - `Code.ZipFile: __FORWARDER_SOURCE__`（`infra/mail.sh` 按缩进填入 `infra/mail/index.js`）
  - 规则集 `curryxu-com-mail`、规则 `support`；桶名 `support-mail-<栈 ID 的 UUID>`、`DeletionPolicy: Retain`；输出 `MailBucket`、`RuleSetName`、`FunctionName`、`LogGroupName`
- 取值：MX `10 inbound-smtp.ap-southeast-1.amazonaws.com`（唯一的 DNS 记录）；规则 `ScanEnabled: true`，动作顺序 S3（前缀 `inbound/`）→ Lambda `Event`；生命周期 30 天、无版本、全部阻断公开、SSE-S3、拒绝非 TLS；SES 写桶与调函数带 `SourceAccount` + `SourceArn`；函数 `curryxu-com-mail`，`nodejs26.x`、arm64、512 MB、60 秒、重试 2 次；日志 14 天；状态表按需、TTL 属性 `ttl`
- 角色（不套边界）：`logs:CreateLogStream|PutLogEvents` 限本日志组；`s3:GetObject` 限 `inbound/*`；`dynamodb:GetItem|PutItem|DeleteItem` 限状态表；`ses:SendEmail|SendRawEmail` 限身份与配置集，条件 `ses:FromAddress` = `forwarder@curryxu.com` 且 `ForAllValues:StringEquals ses:Recipients` = `ForwardTo`；另对身份的授权不得有别的语句
- 告警（全部发 `AlertTopicArn`，`notBreaching`）：函数 `Errors`、`AsyncEventsDropped`、指标过滤 `MAIL_ALERT`、配置集事件目的地的 `Bounce`、`Complaint` 与 `Reject`
- RED: 模板断言（含：没有 TXT/CNAME/DKIM 资源；渲染后的模板不超过 51200 字节；Python 端渲染与脚本同法）。因模板不存在失败。
- GREEN: 写模板；`scripts/infra-check.sh` 增加 `node --test infra/tests/*.test.js`。
- Verify: `make infra-check` 通过；提交 `feat(infra): 收信栈 curryxu-com-mail`。

### Task 3: 部署脚本与手册
- OpenSpec tasks: 3.1、3.2
- Proves: 部署前的保护（两个 Scenario）、失败可知且可找回（手册）
- Files: Create `infra/mail.sh`（可执行）、`infra/tests/mail_test.sh`；Modify `infra/README.md`、`infra/tests/test_readme.py`、`docs/baseline/prod.md`（§3 能力地图加 `support-mail` 一行）
- Interfaces:
  - `infra/mail.sh`（部署）、`infra/mail.sh off`（停用）；沿用 `infra/lib/common.sh`
  - 配置文件 `${CURRYXU_MAIL_CONF:-$HOME/.config/curryxu-com/mail.env}`，一行 `FORWARD_TO=<邮箱>`；只解析不 `source`
- 顺序：身份检查 → 读配置 → 查生效规则集 → 查输出与托管区 → 渲染 → `prepare_stack` → `cfn_deploy` → 再查生效规则集 → `set-active-receipt-rule-set` → 复核
- 取值：
  - 身份：ARN 为 `user/curryxu` 或 `assumed-role/curryxu-com-*` 即停；`:root` 放行；其余用 `iam simulate-principal-policy` 查 `iam:CreateRole iam:PutRolePolicy lambda:CreateFunction ses:CreateReceiptRule ses:SetActiveReceiptRuleSet s3:CreateBucket route53:ChangeResourceRecordSets`，有任何未允许即停（assumed-role 先 `iam get-role` 取角色 ARN）
  - 生效规则集：`ses describe-active-receipt-rule-set --query Metadata.Name`；空或 `None` 或 `curryxu-com-mail` 才继续，否则报名字并停；查询失败也停
  - 配置：缺文件、缺键、格式不对、`@curryxu.com` 或其子域结尾即停，报错不带值
  - 邮箱只出现在传给 `cloudformation deploy` 的参数里；部署命令的输出里出现它时替换为 `***`
  - `off`：仅当生效的是 `curryxu-com-mail` 才 `set-active-receipt-rule-set`（不带名字）
- 手册「收信转发」一节：部署（含配置文件怎么写）、验证（收信、回复、发一次验证码确认发信照常、查 DKIM）、查看失败的信（按日志里的 messageId 从桶取、看完删掉本地副本、病毒信不要打开）、收件人进了抑制名单怎么移出、停用与撤销、费用（约每月 1 美元以内）。不加新的 json 代码块。
- RED: 脚本测试（假 `aws`）覆盖日常身份、权限不足、别的规则集、缺配置、正常部署顺序、输出不含邮箱、`off`；`test_readme.py` 要求有「收信转发」标题且引用 `infra/mail.sh`。
- GREEN: 写脚本与手册。
- Verify: `bash infra/tests/run.sh mail`、`make infra-check` 通过；提交 `feat(infra): 收信部署脚本与手册`。

## Review Focus
1. 邮件头里直接写 GBK/UTF-8 原始字节（国内邮箱常见）→ 主题与名字正确显示，不崩溃（Task 1）
2. 头部折行、裸 CR、只用 LF 换行、没有头体分隔空行 → 不注入、不崩溃（Task 1）
3. 发件人写法：引号里带另一个地址、注释式 `a@b (名字)`、组语法、非 ASCII 地址 → Reply-To 取真实地址或不设（Task 1）
4. 状态表写冲突、读原信失败、通知也发不出 → 不重发、不静默丢（Task 1）
5. 部署中途别人激活了另一套规则集 → 不覆盖（Task 3）

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 1 |
| 2.1、2.2 | 2 |
| 3.1、3.2 | 3 |
