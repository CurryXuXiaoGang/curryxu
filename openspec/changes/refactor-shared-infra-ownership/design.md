# Design

## Context

动机见 proposal.md。现状于 2026-12-26 用只读命令与 `origin/main` 代码核对（身份 `user/curryxu`）。

- `mysecretary-base` 有 27 个资源，终止保护关。数据库删除保护开、`DeletionPolicy: Snapshot`；负载均衡删除保护关；其余没有保留策略。
- 别站依赖它的：数据库、负载均衡、集群及配件；`curryxu.com` 的 SES 身份、三条 DKIM、DMARC 记录（登录服务发验证码）；告警主题（本站告警发到它）；预算邮箱参数；443 监听器的默认证书与默认目标组（都是秘书域名的）。
- 秘书 PR 128（未合并，待 owner）：账号里还有 `curryxu-com-*` / `curryxu-blog-*` 栈或查不到栈列表时，`teardown.sh` 在确认前退出；不再按名字删 `curryxu/db`、`blog/db`；`infra.sh` 清理失败的基础栈前做同样检查。
- 现在 `origin/main` 的 `teardown.sh` 顺序：删 ops、app、db-admin 栈 → 快照 → 关数据库删除保护 → 清空日志桶 → 删基础栈 → 按名字删密钥，全程 `set -e`。

## Goals / Non-Goals

**Goals:** 任何一个仓库的清理、误改都删不掉别站依赖的东西；用最少的线上改动做到。

**Non-Goals:** 不分 AWS 身份（三个仓库由同一个本机身份部署，下面任何方案都不改变这一点）；不拆数据库实例。

## 三种方案

| | 只加固（推荐） | 搬 13 个 | 一次分干净 |
|---|---|---|---|
| 做什么 | PR 128 + 终止保护 + `Retain` + 负载均衡删除保护 | 加固之后把 13 个资源重构进 `curryxu-shared` | 再搬发信身份、DNS 记录、告警主题，并换掉监听器默认证书与动作 |
| 删秘书的栈会伤别站吗 | 终止保护拦住 | 仍会：发信和告警还在里面，**仍要做加固** | 不会 |
| 秘书改模板会误伤共用资源吗 | 有可能，靠变更集评审 | 搬走的不会；发信和告警仍可能 | 不会 |
| 新增的风险 | 整套拆除要先手工解除保护 | 旧检出的 `infra.sh` 试图重建同名资源；两个栈互相传参；重构未演练 | 左列全部，外加改线上默认动作、DNS 记录换栈 |
| 秘书 | PR 128 + 1 个小 PR | PR 128 之后 3 个 PR，其中一步加约 12 个参数 | 4 个以上 |
| curryxu | 只改文档 | 新模板、脚本、测试、权限 | 更多 |
| 博客 | 不改 | 改查法与脚本，测试假响应整体重编号 | 更多，含默认动作核查 |
| owner 确认 | 3 次，合计约 20 分钟 | 5 次，其中 2 次管理员，另加多次 PR 合并 | 7 次以上 |
| 中断 | 无 | 预计无，暂停发版约 30 分钟 | 默认动作切换顺序做错会影响秘书 |

**哪些解耦真的有用**

- 删除解耦：有用，但靠保护设置就能得到，不必换栈。
- 变更解耦（秘书改自己的模板碰不到共用资源）：有用，只有搬能得到，且要分干净才完整。目前基础栈只手工部署、CI 不碰它，改动少。
- 归属改名（仓库、栈名换成 curryxu）：同一个人、同一个身份，只是换名字。

**现在搬是否明显更便宜**：栈重构不重建资源，以后有用户时做，代价也只是一段暂停发版，差别不大。差别大的只有换监听器默认动作那一项（分干净才有）。

**什么情况下重新考虑**：秘书要停运而别站继续（选分干净）；各项目改用各自的 AWS 身份（选分干净）；秘书基础模板变得常改，或出现一次差点误伤共用资源的改动（至少搬 13 个）。

## Decisions

- **D1 只加固，不搬** —— 备选：搬 13 个、分干净（上表）—— 主要事故（删掉别站的东西）加固即可挡住；搬 13 个挡不全且引入新风险 —— Agent 自定。**与 owner 2026-12-25 同意的归属调整不同，需 owner 在 G1 决定。**
- **D2 开终止保护** —— 备选：只靠 `Retain` —— 一个开关挡住整栈删除，旧检出的脚本也挡得住；模板部署不会把它关掉 —— Agent 自定。
- **D3 `Retain` + `UpdateReplacePolicy: Retain` 覆盖 19 个** —— 备选：只覆盖 13 个 —— 终止保护挡不住「更新时从模板里拿掉或替换」；秘书指出的发信和告警也要护住 —— Agent 自定。
- **D4 不挂栈策略** —— 备选：挂栈策略禁止替换和删除 —— 挂上之后栈无法再重构，会堵死以后搬的路 —— Agent 自定。
- **D5 顺序：先合并 PR 128 与加固，不等 PM 的 7.5**（删身份列、撤授权、删 JWT 密钥）—— 加固与它无关；两者先后部署、不并行 —— 按秘书意见采纳。秘书清单里的 7.6（本次搬迁）相应改为关闭或改写。
- **D6 不自动解除终止保护** —— 备选：新 `teardown.sh` 检查通过后自动关 —— 整套拆除极少发生，手工一步更稳 —— Agent 自定。
- **D7 物理名字不改** —— 人确认（任务约定）。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 CloudFormation + bash | 保护写在模板里；终止保护是栈设置，由秘书 `infra.sh` 补上 | 否 |
| arch.md §1 与秘书共用 ALB 与集群 | 不变 | 否 |
| arch.md §5 测试不访问真实 AWS | 本仓库无代码改动 | 否 |
| arch.md §6 备份保留 ≥ 7 天 | 不变 | 否 |
| arch.md §7 IAM 最小权限 | 不新增权限；缺的一次性操作用管理员身份 | 否 |
| arch.md §8 发布与回滚 | 不受影响 | 否 |
| prod.md §8 AC-1 至 AC-6 | 不适用：不涉及展示、登录、外部服务、成本功能、个人数据 | 否 |

## 逐个资源

「保」= 留在原处并加 `Retain`；「留」= 不动；「搬」= 栈重构；「导」= `Retain` 后移出再导入。除注明外，任何方案都不重建、不中断。

| 逻辑 ID | 现在的名字 | 只加固（推荐） | 搬 13 个 | 分干净 |
|---|---|---|---|---|
| Database | `mysecretary-db` | 保 | 搬 | 搬 |
| DbSubnetGroup | 自动生成名 | 保 | 搬 | 搬 |
| DbSecurityGroup | 自动生成名 | 保 | 搬 | 搬 |
| DbSecret | `mysecretary/db` | 保 | 搬 | 搬 |
| CurryxuDbSecret | `curryxu/db` | 保 | 搬 | 搬 |
| BlogDbSecret | `blog/db` | 保 | 搬 | 搬 |
| LoadBalancer | `mysecretary-alb` | 保，开删除保护 | 搬 | 搬 |
| AlbSecurityGroup | 自动生成名 | 保 | 搬 | 搬 |
| HttpListener | 80 端口 | 保 | 搬 | 搬 |
| HttpsListener | 443 端口 | 保 | 搬 | 搬，换默认证书与动作 |
| AlbLogsBucket | `mysecretary-alb-logs-*` | 保 | 搬 | 搬 |
| AlbLogsBucketPolicy | 同上 | 保 | 搬 | 搬 |
| Cluster | `mysecretary` | 保 | 搬 | 搬 |
| SesIdentity | `curryxu.com` | 保 | 留 | 搬 |
| DkimRecord1 | DKIM 记录 | 保 | 留 | 导（未证实，见下） |
| DkimRecord2 | DKIM 记录 | 保 | 留 | 导（未证实） |
| DkimRecord3 | DKIM 记录 | 保 | 留 | 导（未证实） |
| DmarcRecord | `_dmarc.curryxu.com` | 保 | 留 | 导（未证实） |
| AlertTopic | `mysecretary-alerts` | 保 | 留 | 搬 |
| TaskSecurityGroup | 自动生成名 | 留 | 留 | 留 |
| TargetGroup | `mysecretary-tg` | 留 | 留 | 留 |
| Repository | `mysecretary-backend` | 留 | 留 | 留 |
| AppDbSecret | `mysecretary/app-db` | 留 | 留 | 留 |
| JwtSecret | `mysecretary/jwt` | 留（PM 即将删） | 留 | 留 |
| Certificate | 秘书域名证书 | 留 | 留 | 留 |
| DnsRecord | 秘书域名记录 | 留 | 留，改用参数 | 留 |
| Budget | `mysecretary-monthly` | 留 | 留 | 留（类型不支持；统计整个账号） |

预算邮箱是参数不是资源：搬或分干净时新栈自带一份。

## Risks / Trade-offs

- [加固后删基础栈] → 终止保护直接拒绝。若有人先关掉它再删，保留下来的监听器仍占着证书和目标组，栈停在 `DELETE_FAILED`。
- [以后真要整套关停] → `Retain` 的资源会留下并继续收费。先关终止保护，再部署一次去掉 `Retain` 和负载均衡删除保护的模板，然后拆。秘书手册要写明。
- [旧检出的 `teardown.sh`] → 终止保护让删基础栈那步失败，密钥不会被删；但它在此之前已删掉秘书的应用栈、关掉数据库删除保护、清空访问日志桶。所有 worktree 更新到 PR 128 之后的 main 前不要运行；万一运行过，重新开数据库删除保护。
- [旧检出的 `infra.sh`] → 会用旧模板把 `Retain` 和负载均衡删除保护撤掉（终止保护不受影响）。同一条更新规则。
- [秘书改基础模板误伤共用资源] → 接受。评审要求：变更集里这 19 个不得出现替换或删除。
- [直接用接口或控制台删单个资源、或有人主动关保护] → 三种方案都挡不住。

## Migration Plan

| 步 | 做什么 | 停在这里时 | 怎么退回 |
|---|---|---|---|
| 1 | owner 合并秘书 PR 128；所有秘书 worktree 更新 | 脚本层面已挡住 | 撤回合并 |
| 2 | 秘书基础栈开终止保护 | 整栈删不掉 | 关掉开关 |
| 3 | 秘书部署加固模板（19 个 `Retain`，负载均衡删除保护）；变更集只允许负载均衡属性变化，不得有替换 | 完成 | 撤回提交再部署 |
| 4 | 本仓库在 `infra/README.md` 记下依赖与保护 | 完成 | 撤回提交 |

没有中断、没有暂停发版、费用不变。第 2 步需要 `cloudformation:UpdateTerminationProtection`；秘书权限里有没有，本机读不到，没有就由管理员开一次。`curryxu-com-*` 两份权限不改。秘书 `infra.sh` 宜在部署后补开终止保护，避免重建时漏掉。

## 若 owner 仍选择搬

### 搬 13 个

新栈 `curryxu-shared`（不用 `curryxu-com-` 前缀：现有权限能删这类栈，`infra/base.sh` 的恢复提示还让人删整个 `curryxu-com-base`），标签保持 `Project=mysecretary`（否则费用记进本站预算而误报）。在上面第 1–3 步之后：

1. 博客改查法，不再按逻辑 ID 查 `mysecretary-base`。
2. PM 做完 7.5。
3. 管理员用临时栈演练重构与反向重构。必须记下两个栈的结束状态：秘书和博客的 `is_stack_ready` 只认 `CREATE_COMPLETE`、`UPDATE_COMPLETE`、`UPDATE_ROLLBACK_COMPLETE`、`IMPORT_COMPLETE`，不在其中就要先放宽两边。
4. 秘书基础栈把跨栈引用换成约 12 个同值参数（导出名和值不变，新增输出 `CertificateArn`）。风险最高的一步。
5. 普通部署建好空的新栈（全部参数、映射、一个占位资源，开终止保护）。重构时不能新增参数和映射。
6. 暂停发版；手动快照；确认无栈策略、无漂移；预览恰好 13 个移动才执行；前后比对物理 ID、导出值、监听器、健康检查。失败时反向重构；`Retain` 保证资源不丢。
7. 各仓库改读新栈；PR 128 的拦截保留并加上 `curryxu-shared`；本机身份加单独策略 `curryxu-shared-deploy`（现有部署策略接近 6144 字符上限）。

跨栈引用：新栈用参数接秘书的证书、目标组、任务安全组（不用 `ImportValue`，免得反过来锁住秘书）；秘书栈用参数接负载均衡安全组、DNS 名与区域 ID、数据库地址、密钥 ARN、集群名。监听器规则、证书挂载和 `DbIngress` 按 ARN / ID 引用，不用动。

依据：`AWS::CertificateManager::Certificate`、`AWS::Route53::RecordSet` 在栈重构排除清单里；13 个都是 `FULLY_MUTABLE`；`AWS::Budgets::Budget` 是 `NON_PROVISIONABLE`；挂栈策略的栈不支持重构。

### 分干净（在搬 13 个之上）

- 发信身份、告警主题：重构可搬。先把 DKIM 记录对身份的 `GetAtt`、主题导出换成同值参数或字面值。
- DKIM、DMARC 记录：重构不支持。办法是 `Retain` 后从秘书栈拿掉（记录原样还在，解析不受影响），再导入新栈。但 AWS 的导入支持列表里没有 `AWS::Route53::RecordSet`（`describe-type` 显示可读可改），**能否导入要演练**。导不进去就不归任何栈，改由 `infra/dns.sh` 一类脚本管理；不要删了重建，会影响发信验证。
- 默认证书与默认动作：给监听器换一张中性证书和固定响应，秘书改为自己的主机名规则加证书挂载。须先加规则和证书、后换默认；博客 `infra.sh` 和本站 `base.sh` 都在比对默认动作，要同步改。这是唯一直接碰线上流量的改动。

## Test Strategy

没有新增 Scenario（skip_specs）。本仓库只改文档。线上用部署前后比对：`describe-stacks` 终止保护为开；`get-template` 里 19 个为 `Retain`；负载均衡属性；三个健康检查 200。秘书的脚本测试随 PR 128。证据写入 verification.md。

## Open Questions

- owner 是否接受不搬（D1）。选搬则 tasks.md 要按上一节重写。
- 秘书的权限能否开终止保护、能否改负载均衡属性（读不到策略内容）。
- 仅改 `DeletionPolicy` 是否会进入变更集，部署后用 `get-template` 确认。
