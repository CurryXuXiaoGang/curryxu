# Design

## Context

动机见 proposal.md。以下是 2026-12-26 用只读命令核对的现状（身份 `user/curryxu`）。

- `mysecretary-base` 有 27 个资源，栈状态 `UPDATE_COMPLETE`，终止保护关闭，栈标签 `Project=mysecretary`。
- 秘书的 `mysecretary-app`、`mysecretary-db-admin`、`mysecretary-ops` 三个栈用 `ImportValue` 读它的导出。导出被引用时，值不能改、不能删。
- 本仓库与博客靠脚本读它的输出再传参。博客 `deploy/lib/common.sh` 还按逻辑 ID 查 `HttpsListener`、`AlbSecurityGroup`、`LoadBalancer`。
- `ai-daily` 用同一集群和秘书的任务安全组（值存在它的仓库变量里）。两者名字和 ID 都不变，它不用改。
- 数据库：删除保护开，`DeletionPolicy: Snapshot`，自动备份 7 天。负载均衡：**删除保护关**，模板里没有保留策略。
- 秘书的 `teardown.sh` 会关掉数据库删除保护、删整个基础栈，再按名字删密钥，其中包括 `curryxu/db` 与 `blog/db`。
- 秘书的后端测试 `app.setup.spec.ts` 直接读 `deploy/cfn/base.yaml` 里的负载均衡空闲超时。
- 栈重构（AWS 文档 Stack refactoring）：搬时不能改资源配置，不能新增参数、条件、映射；一次最多 5 个栈；挂了栈策略的栈不支持；只支持 `FULLY_MUTABLE` 类型，另有排除清单。
- `describe-type` 结果：27 个资源里只有 `AWS::Budgets::Budget` 是 `NON_PROVISIONABLE`，其余是 `FULLY_MUTABLE`。排除清单里另有 `AWS::CertificateManager::Certificate` 与 `AWS::Route53::RecordSet`。要搬的 13 个都不在限制内。
- 栈策略读不到（`user/curryxu` 没有 `cloudformation:GetStackPolicy`），见 Open Questions。

## Goals / Non-Goals

**Goals:** 秘书删自己的栈时碰不到别站依赖的数据和入口；每一步停下来三个站都能发布和回滚。

**Non-Goals:** 见 proposal.md。秘书的任务安全组、目标组、应用库账号仍归秘书。

## 逐个资源

新栈名 `curryxu-shared`。「搬」指栈重构，物理资源不重建、不中断；「留」指仍在 `mysecretary-base`。

| 逻辑 ID | 现在的名字 | 去向与办法 | 重建 / 中断 | 说明 |
|---|---|---|---|---|
| Database | `mysecretary-db` | 搬 | 否 / 否 | |
| DbSubnetGroup | 自动生成名 | 搬 | 否 / 否 | |
| DbSecurityGroup | 自动生成名 | 搬 | 否 / 否 | 放行来源改用参数 |
| DbSecret | `mysecretary/db` | 搬 | 否 / 否 | 数据库主账号 |
| CurryxuDbSecret | `curryxu/db` | 搬 | 否 / 否 | 本站的库账号 |
| BlogDbSecret | `blog/db` | 搬 | 否 / 否 | 博客的库账号 |
| LoadBalancer | `mysecretary-alb` | 搬 | 否 / 否 | |
| AlbSecurityGroup | 自动生成名 | 搬 | 否 / 否 | |
| HttpListener | 80 端口 | 搬 | 否 / 否 | |
| HttpsListener | 443 端口 | 搬 | 否 / 否 | 默认证书与默认目标组改用参数 |
| AlbLogsBucket | `mysecretary-alb-logs-*` | 搬 | 否 / 否 | 跟负载均衡走 |
| AlbLogsBucketPolicy | 同上 | 搬 | 否 / 否 | |
| Cluster | `mysecretary` | 搬 | 否 / 否 | |
| TaskSecurityGroup | 自动生成名 | 留 | 否 / 否 | 秘书应用的；来源改用参数 |
| TargetGroup | `mysecretary-tg` | 留 | 否 / 否 | 秘书应用的 |
| Repository | `mysecretary-backend` | 留 | 否 / 否 | 秘书应用的 |
| AppDbSecret | `mysecretary/app-db` | 留 | 否 / 否 | 秘书应用的 |
| JwtSecret | `mysecretary/jwt` | 留 | 否 / 否 | 秘书的，PM 即将删除 |
| Certificate | 秘书域名证书 | 留 | 否 / 否 | 栈重构不支持；本来就是秘书的 |
| DnsRecord | 秘书域名记录 | 留 | 否 / 否 | 栈重构不支持；改用参数指向负载均衡 |
| SesIdentity | `curryxu.com` | 留 | 否 / 否 | 三条 DKIM 记录用 `GetAtt` 读它，拆开要先改记录 |
| DkimRecord1 | DKIM 记录 | 留 | 否 / 否 | 栈重构不支持 |
| DkimRecord2 | DKIM 记录 | 留 | 否 / 否 | 栈重构不支持 |
| DkimRecord3 | DKIM 记录 | 留 | 否 / 否 | 栈重构不支持 |
| DmarcRecord | `_dmarc.curryxu.com` | 留 | 否 / 否 | 栈重构不支持 |
| AlertTopic | `mysecretary-alerts` | 留 | 否 / 否 | 不在 owner 同意的范围内 |
| Budget | `mysecretary-monthly` | 留 | 否 / 否 | 类型不支持；它统计整个账号 |

## Decisions

**D1 用栈重构，只搬 13 个资源** —— 备选见下 —— 只有它能让秘书的清理脚本和模板碰不到共用数据，且不重建、不留「无人管」的空档 —— Agent 自定（归属方向是 owner 确认）—— arch.md §1「基础设施即代码」。

| 备选 | 好处 | 风险与代价 |
|---|---|---|
| A 栈重构（推荐） | 归属和删除范围真正分开 | 要改三个仓库的脚本；新操作，要先演练；要管理员两次 |
| B 只把 `base.yaml` 和脚本挪到本仓库，栈名不变 | 线上零改动 | 秘书自己的 14 个资源也归了本仓库；栈仍叫 `mysecretary-base`，清理脚本照样能删；PM 删密钥要改本仓库 |
| C 什么都不做 | 零工作量 | 上述删除风险一直在；发布不受影响 |
| D 保留策略后移出、再导入 | 不受栈重构限制 | 中间有一段资源不归任何栈；步骤多。只在 A 演练失败时另行评估 |

如果 owner 不想承担搬的工作量，只做第 1 步（加固与改清理脚本）就能去掉大部分删除风险。第 3 步演练不通过时也停在这里。

**D2 新栈叫 `curryxu-shared`，不用 `curryxu-com-` 前缀** —— 备选：并进 `curryxu-com-base`；叫 `curryxu-com-shared` —— `infra/base.sh` 的恢复提示是删掉整个 `curryxu-com-base`；本机现有权限允许删 `curryxu-com-*` 的栈 —— Agent 自定。

**D3 新栈先用普通部署建好**（全部参数、映射、一个 `WaitConditionHandle` 占位资源），再往里搬 —— 备选：让重构建栈 —— 重构时不能新增参数和映射，接口里也没有传参数的地方 —— Agent 自定。

**D4 `mysecretary-base` 在搬之前把跨界引用换成参数**，参数值等于现值；导出名和导出值都不变 —— 备选：新栈导出、秘书 `ImportValue`；先让秘书三个栈去掉 `ImportValue` —— 秘书的三个栈和现有脚本在搬的前后都不用动 —— Agent 自定。

**D5 新栈引用秘书的证书、目标组、任务安全组用参数，不用 `ImportValue`** —— 备选：`ImportValue` —— 否则平台反过来锁住秘书 —— Agent 自定。

**D6 栈标签保持 `Project=mysecretary`** —— 备选：改成 `curryxu-com` —— 改了会把数据库和负载均衡的费用算进本站 20 美元预算，立刻误报 —— Agent 自定。

**D7 物理名字全部不改** —— 改名就会重建 —— 人确认（任务约定）。

**D8 数据库、密钥、负载均衡、日志桶长期用 `Retain`，新栈开终止保护** —— 备选：搬完改回 `Snapshot` —— 宁可残留也不误删 —— Agent 自定。

**D9 先等秘书 PM 删旧身份列、撤授权、删 JWT 密钥做完** —— 备选：并行 —— 两边都改 `mysecretary-base` —— Agent 自定（不并行是任务约定，先后顺序是我定的）。

**D10 搬的操作与演练由 owner 用管理员身份执行** —— 备选：给本机身份加重构权限 —— 一次性操作不值得长期放权 —— Agent 自定。

**D11 本机身份日后维护新栈用一份单独策略 `curryxu-shared-deploy`** —— 备选：并进 `curryxu-com-deploy` —— 那份去掉空白后已接近 6144 字符上限 —— Agent 自定。

## 交叉引用怎么接

| 引用 | 搬之后 |
|---|---|
| 数据库安全组 → 秘书任务安全组 | 新栈参数 `TaskSecurityGroupId` |
| 秘书任务安全组 → 负载均衡安全组 | 秘书栈参数 `AlbSecurityGroupId` |
| 443 监听器 → 秘书证书、目标组 | 新栈参数 `CertificateArn`、`TargetGroupArn`；秘书栈新增输出 `CertificateArn` |
| 秘书 DNS 记录 → 负载均衡 | 秘书栈参数 `LoadBalancerDnsName`、`LoadBalancerZoneId` |
| 导出 `ClusterName`、`DbEndpoint`、`DbSecretArn`、`CurryxuDbSecretArn`、`BlogDbSecretArn` | 仍由秘书栈导出，值来自同名参数，导入方不动 |
| 输出 `HttpsListenerArn`、`AlbSecurityGroupId`、`DbSecurityGroupId`、`AlbLogsBucketName` | 秘书栈先照旧透传；本仓库与博客改读新栈后删掉 |
| 本站与博客的监听器规则、证书、`DbIngress` | 按 ARN / ID 引用，资源没换，不用动 |

`ContainerPort`、`ProjectName`、`VpcId`、`SubnetIds`、数据库版本与规格等，新栈参数照抄秘书栈现值。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 CloudFormation + bash，幂等 | 新栈 `infra/cfn/shared.yaml`、脚本 `infra/shared.sh` | 否 |
| arch.md §1 与秘书共用 ALB 与集群 | 仍共用，只换归属 | 否；归档前回填 §1 的归属描述 |
| arch.md §5 测试不访问真实 AWS | 模板断言与假 AWS 脚本测试 | 否 |
| arch.md §6 备份保留 ≥ 7 天 | 配置不变 | 否 |
| arch.md §7 IAM 最小权限 | D10、D11 | 否 |
| arch.md §8 发布与回滚 | 每步之后照常 | 否 |
| arch.md §8 告警 | 现有告警按名字和维度，不变 | 否 |
| prod.md §8 AC-1 至 AC-6 | 不适用：不涉及展示、登录、外部服务、成本功能和个人数据处理方式 | 否 |

## Risks / Trade-offs

- [秘书旧检出里的 `teardown.sh` 删掉别站的密钥，或先关掉数据库删除保护] → 第 1 步先改脚本；所有秘书 worktree 更新到改后的 main 才能运行它。`Retain` 挡不住按名字删密钥。
- [搬完后有人从旧检出跑秘书的 `infra.sh`，旧模板会试图再建这些同名资源] → 冻结规则同上；演练时确认同名资源会让部署失败并回滚。没有找到能从 AWS 侧拦住它的办法。
- [栈重构的行为与预期不同（参数、输出、搬完后的栈状态）] → 演练。秘书脚本只认几种 `*_COMPLETE` 状态，演练要记下搬完的状态。
- [数据库或负载均衡被删或重建] → 搬之前开删除保护、设 `Retain`、手动快照；预览里只要出现移动以外的动作就不执行。
- [两个栈互相传参] → 日常更新沿用旧值，不受影响；从零重建要分两轮，写进手册。
- [秘书以后换证书或目标组要改共用栈] → 接受；两者极少变。
- [空闲超时与秘书后端 keep-alive 的约定跨了仓库] → 新模板注释写明 120 秒与 125 秒；秘书的测试改为自带常量。

## Migration Plan

前提：D9 完成并合并、部署。此后到第 6 步结束，`mysecretary-base` 不接受别的改动。

| 步 | 做什么 | 停在这里时 | 怎么退回 |
|---|---|---|---|
| 1 加固 | 13 个资源加 `DeletionPolicy` / `UpdateReplacePolicy: Retain`；开负载均衡删除保护；秘书清理脚本不再碰共用资源 | 归属没变，更安全 | 撤回提交再部署 |
| 2 博客改查法 | 不再按逻辑 ID 查，改读输出与监听器 | 搬前搬后都能跑 | 撤回提交 |
| 3 演练 | 用两个临时栈走一遍重构与反向重构 | 线上不受影响 | 删临时栈 |
| 4 秘书栈换参数 | D4；变更集里不得有替换，导出值逐条比对 | 归属没变 | 撤回提交再部署 |
| 5 建空的新栈 | 参数取现值，开终止保护 | 多一个空栈 | 删掉它 |
| 6 搬 | 暂停三站发布；手动快照；确认无栈策略、无漂移；记下物理 ID、导出值、监听器与健康状态；建重构、核对预览恰好 13 个移动；执行；逐项比对 | 归属已换，输出仍可读 | 反向重构搬回 |
| 7 收尾 | 本仓库与博客脚本改读新栈；秘书改脚本、测试、文档；贴新权限；删透传输出 | 任意中间点都能发布 | 撤回对应提交 |

第 6 步中途失败时 CloudFormation 自己回滚。万一停在半途：资源因 `Retain` 不会被删，查清后用导入放回原栈。栈策略在搬完之后再考虑，挂着它以后无法重构。

**发布与回滚为什么不受影响**：秘书发布只更新 app 栈，读的导出没变；本站发布读 `curryxu-com-base` 的输出；博客发布与回滚读 `curryxu-blog-*` 的输出。只有各仓库的基础设施脚本读共用栈。

**权限**：第 1、4 步由现有本机身份跑秘书的 `infra.sh`。第 3、6 步与贴策略用管理员身份。`curryxu-com-deploy` 只需让本机身份能 `DescribeStacks` 读 `curryxu-shared`（放进 `curryxu-shared-deploy`）；`curryxu-com-boundary` 与 CI 角色不改。秘书的几份策略本机读不到内容，要由管理员核对：第 1 步开负载均衡删除保护是否已有权限；搬完后是否收回对这 13 个资源的写权限（建议收回，另做）。本机身份已挂 8 份托管策略，默认上限 10。

**费用**：不变。CloudFormation 本身不收费，标签不变所以各预算归集不变。只多一份手动快照（20 GB 以内，每月至多约 2 美元），确认无误 30 天后删。

## Test Strategy

没有新增 Scenario（skip_specs）。新模板与脚本走 `make infra-check`：模板断言（13 个资源、`Retain`、物理名字、配置与秘书原模板逐字段一致）和假 AWS 脚本测试。线上用第 6 步的前后比对，外加三站健康检查与各发一次版、回滚一次，证据写入 verification.md。现有规格「不影响秘书与博客」在每步之后复核。

## Open Questions

以下在第 3 步或第 6 步之前查清；任何一条不利就停在原处，不改走别的办法。

- `mysecretary-base` 有没有栈策略（本机读不到）？有就不能重构。
- 重构时能否用同名同值的参数替掉原来的 `Ref`？预览是否只报移动？
- 搬完两个栈是什么状态？秘书的 `is_stack_ready` 认不认？
- 重构会改资源上的 `aws:cloudformation:*` 标签，数据库和负载均衡是否只改标签、不重启？
- 秘书的策略够不够跑第 1、4 步？
- PM 那批改动何时完成？
