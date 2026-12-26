# Design

## Context

- 区域 ap-southeast-1 支持 SES 收信。域名现在没有 MX；`_dmarc` 为 `p=none`；发信账号已出沙箱（2026-12-26 只读查询）。
- 日常身份读不到收信规则集（`ses:DescribeActiveReceiptRuleSet` 被拒），现状只能由部署脚本用管理员身份查。
- 一个区域同时只有一套生效的收信规则集，CloudFormation 不能激活规则集。

## Goals / Non-Goals

**Goals:** 见 proposal.md。**Non-Goals:** 高吞吐、重放工具、网页查看。

## 路径

MX → SES 规则（只收 `support@`，开扫描）→ ① 存 S3 `inbound/<id>` ② 异步调 Lambda → 读原信 → 判定 → 记状态（DynamoDB）→ SES 发给 owner。

处理顺序：扫描与信封判定 → 认领（条件写）→ 读原信 → 邮件头里的循环判定 → 占发送名额 → 发送 → 记为已发。认领在读信之前，读失败时释放的才一定是自己的记录。

## Decisions

- **D1 新栈 `curryxu-com-mail`，管理员部署** —— 备选：扩日常身份权限 —— 栈几乎不改，策略只剩一百来个字符 —— 来源：人确认 —— 依据：arch.md §7。
- **D2 Lambda 动作触发，不用 S3 事件** —— 备选：S3 通知 —— 扫描结论在 SES 事件里；从原信头里读可被发件人伪造 —— Agent 自定。
- **D3 不用解析库** —— 备选：mailparser（MIT，连依赖约 1 MB，需打包上传）—— 只改写邮件头、正文按字节原样拼接，不需要解析 MIME 结构；内联代码即可部署 —— Agent 自定 —— arch.md §7 依赖。
- **D4 状态放 DynamoDB** —— 备选：S3 条件写 —— 去重与滑动窗口计数要原子；用量极小 —— Agent 自定。
- **D5 宁可不发也不重发** —— 备选：发后再记 —— 先认领后发送；结果不明时保留认领并告警，人从 S3 取信 —— Agent 自定。
- **D6 上限 20 封/滑动 60 分钟，通知也计数；超出的信不补发** —— 备选：固定整点窗口、排队补发 —— 固定窗口边界可放行两倍；补发会把垃圾洪水延后照发 —— Agent 自定。
- **D7 直发上限 10 MB** —— 备选：SES v2 的 40 MB —— 超过 10 MB 受发送限速，个人邮箱收大信也不稳 —— Agent 自定。
- **D8 保存 30 天，日志 14 天，状态 30 天** —— 备选：14、90 天 —— 与协议的服务日志 14 天、访问日志 30 天、「30 天内答复」对齐 —— Agent 自定。
- **D9 发件地址 `forwarder@curryxu.com`** —— 备选：用 `support@` —— 它不在收信规则里，退信和自动回复发回它时不会被接收，循环在结构上断开 —— Agent 自定。
- **D10 owner 邮箱放 Lambda 环境变量，由 NoEcho 参数传入** —— 备选：SSM、Secrets Manager —— IAM 条件 `ses:Recipients` 本来就要写明地址，另存一处不增加保密性，还多权限和费用。能读它的只有账户里能读 IAM 或 Lambda 配置的身份 —— Agent 自定。
- **D11 不套 `curryxu-com-boundary`** —— 备选：改边界 —— 现有边界不含所需权限；角色由管理员建，内联最小权限 —— 来源：人确认。
- **D12 不设预留并发** —— 备选：并发 1 —— 账户并发配额未知，预留可能让部署失败；原子性由条件写保证 —— Agent 自定。
- **D13 DMARC 要求拒收且校验失败的信也扣下** —— 备选：只看垃圾和病毒 —— 转发仿冒信并让 owner 点回复有风险 —— Agent 自定。
- **D14 自动回复只看 `Auto-Submitted: auto-replied`、空信封与邮件系统地址** —— 备选：连 `auto-generated`、`Precedence: bulk` 一起扣 —— 系统通知类来信应当送达 —— Agent 自定。
- **D15 代码放 `infra/mail/index.js`，部署时填进模板** —— 备选：写在模板里、`cloudformation package` —— 可直接用 `node --test` 测，不需要部署桶 —— Agent 自定。
- **D16 能力名 `support-mail`，登记进 prod.md §3** —— Agent 自定 —— prod.md §3 维护规则。
- **D17 运行时 `nodejs26.x`（arm64），SDK 用运行时自带的** —— 备选：打包锁定版本 —— 内联部署；AWS 建议打包以固定版本，这里接受小版本漂移 —— Agent 自定 —— arch.md §1、§4。
- **D18 本 change 在 G1 单独批准前接着实施** —— 依协调方指示「先写方案，同一个会话接着写代码」，owner 把 G1 与 G2 合并评审 —— 来源：人确认。
- **D19 只解析前 64 KB 邮件头；头部超限或读不出正文时改发通知** —— 备选：整封解析 —— 几 MB 的邮件头会撑爆 512 MB 的函数 —— Agent 自定。
- **D20 抛出的错误只带名字** —— 备选：原样抛出 —— 运行时会记录错误消息，SDK 的消息可能带邮箱地址 —— Agent 自定 —— prod.md BR-9。
- **D21 渲染时把源码里的非 ASCII 字符写成 `\uXXXX`（`infra/mail/render.py`）** —— 备选：原样内联 —— CloudFormation 可能把内联代码里的中文换成 `?`；行为由 node 测试对转义后的源码再跑一遍保证 —— 依协调方要求。
- **D22 `infra/mail.sh`：`off` 同样先做身份检查；托管区按名字查；身份报错不带 ARN** —— 备选：`off` 不查身份、用 `lib/cf.sh` 里的常量 —— SSO 会话名可能就是 owner 邮箱 —— Agent 自定。
- **D23 `support+标签@` 视同客服地址；本链路地址带标签同样按循环扣下** —— 备选：收信规则之外的变体一律丢弃 —— SES 的 `support@` 收件条件也匹配带标签的地址，只做精确比较会让信无声丢失 —— Agent 自定。
- **D24 `infra/mail.sh` 整个 stderr 里形如邮箱的内容都替换成 `***`；`FORWARD_TO` 连 `*.curryxu.com` 子域也拒绝** —— 备选：只替换部署命令里的收件邮箱 —— CLI 报错带调用者 ARN，会话名可能是邮箱 —— 依评审意见。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 服务选型 | SES、S3、CloudWatch 沿用；新增 Lambda 与 DynamoDB | **偏离基线：arch.md §1**（表里没有这两项）。收信转发没有常驻任务可挂，需维护人在 G1 批准 |
| arch.md §1 邮件使用方 | 登录服务之外多一个转发程序 | **偏离基线：arch.md §1**，同上批准 |
| arch.md §2 绿灯 | `node --test` 接入 `make infra-check` | 否 |
| arch.md §4 通用 | 外部调用设超时；日志结构化且不含邮箱 | 否 |
| arch.md §7 密钥与权限 | 最小权限角色；桶私有、加密、仅 TLS | 否 |
| arch.md §8 告警 | 错误、丢弃事件、退信、投诉、应注意事件 | 否 |
| prod.md BR-9 | 日志与告警不含邮箱、主题、正文 | 否 |
| prod.md BR-8、§8 AC-5 | 来信不挂账号，30 天自动删除；导出删除按协议第五条邮件受理 | 否 |
| prod.md BR-11 / AC-4 | 每小时 20 封 | 否 |
| prod.md AC-1、AC-2、AC-6 | 不适用：没有页面、列表或登录功能 | — |

## Risks / Trade-offs

- [QQ 把转发信判垃圾或拒收] → 退信告警；手册写移出抑制名单的办法；上线后实测。
- [owner 在 QQ 里把转发信标为垃圾] → 投诉进抑制名单并告警；手册提醒不要这么点。
- [垃圾洪水占满名额，真信被扣] → 告警后从 S3 取信。
- [回信时对方看到 owner 私人邮箱] → owner 已接受。
- [认领后函数被杀] → 错误告警；原信在 S3。
- [`ses:Recipients` 条件是否把邮件头 `To: support@` 也算作收件人，未验证；若算，每次发送都会 AccessDenied] → 上线后第一项测试必须是一次真实转发。（v2 `SendEmail` 需要的 `ses:SendEmail`、`ses:SendRawEmail` 在服务授权参考里都有列出，两个都授予。）

## Migration Plan

部署：`infra/mail.sh`。停用：`infra/mail.sh off`（停用规则集）；彻底撤销再删栈，MX 随之删除，桶保留到信到期。

## Test Strategy

| Scenario 所属 Requirement | 证明层 |
|---|---|
| 转发内容、收件人固定、可疑邮件、只转发一次、上限、循环、异常邮件、失败可知 | `node --test`，自造的原始邮件样本，假 S3 / SES / 状态表 |
| 只收客服地址、保存期限、不影响发信、权限、告警接线 | 模板断言 |
| 部署前的保护 | 脚本测试（假 `aws`） |

## Open Questions

需 owner 决定（不影响实现；本 change 不改协议）：

1. 隐私政策没有写「发给客服邮箱的信」收集什么、存多久。建议下次修订补一行「客服来信：30 天（服务器副本）」。
2. 转发到 QQ 邮箱意味着来信由腾讯在中国境内处理，协议第四条的第三方清单与第三条的跨境说明都没有列出。建议上线前或下次修订补上。owner 邮箱里的副本保存多久也由 owner 定。
