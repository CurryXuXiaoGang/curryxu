# 给 mysecretary-PM 和 blog 核对的清单

方案见 design.md（走乙）。按秘书 PR 129、130 上线后的样子核对（2026-12-26）。各仓库由自己的 worker 改。S1、B1、C1、C2 写代码互不依赖，批准后可同时开工；合并时机见 design.md。

## 共用栈 `mysecretary-base` 的读者

| 读者 | 读什么 | 要改吗 |
|---|---|---|
| curryxu `infra/base.sh`、`edge.sh` | 输出若干、参数 `BudgetEmail` | 不用 |
| 博客 `deploy/lib/common.sh`、`infra.sh`、`status.sh` | 监听器、安全组、负载均衡、集群名、告警主题、秘书目标组 | 要（B1） |
| 客服收信 `infra/mail.sh`（栈 `support-mail`，未部署） | `SesIdentityArn`、`AlertTopicArn` | 不用 |
| 秘书各脚本与模板 | 共用值和自己的值 | 要（S1、S2） |
| ai-daily | 集群名、秘书任务安全组 ID | 不用（ID 不变） |

## mysecretary

**S1（搬之前合并，搬前搬后都能用）**

- `cfn/app.yaml`、`cfn/ops.yaml`、`cfn/db-admin.yaml`：`ImportValue` 全部改参数，传参的脚本（含 `db-split.sh`）一起改。`db-admin` 栈即使已删也要改，重建环境时还会用。
- `lib/common.sh`、`release.sh`、`ops.sh`、`db-split.sh`、一次性任务：自己的值（镜像仓库、目标组、任务安全组、应用库密钥）先读 `mysecretary-site`，没有再读 `mysecretary-base`；共用值读 `mysecretary-base` 的输出。按“输出里有没有”判断，不按栈是否存在：新栈刚建时还没有这几个值。
- `infra.sh`：`mysecretary-site` 存在时拒绝更新 `mysecretary-base`。
- `teardown.sh`、`lib/common.sh`：不再删 `mysecretary/db`、不关数据库删除保护、不清访问日志桶、不删 `mysecretary-base`。
- CI 角色模板：`DescribeStacks` 加 `mysecretary-site`。**合并前先由管理员生效。**

**S2（上线时段内合并）**

- 新模板：镜像仓库、任务安全组（`AlbSecurityGroupId` 参数）、目标组、应用库密钥；证书（不写 `DomainValidationOptions`）、证书挂载、优先级 120 的主机名规则、数据库独立规则；输出上述 4 个值。
- `infra.sh`：部署它；用 `change-resource-record-sets` 维护 `mysecretary.curryxu.com`。
- `teardown.sh`：删 `-ops`、`-app`、`-site` 和那条解析记录。
- 删 `cfn/base.yaml`；`backend/src/app.setup.spec.ts` 不再读它（负载均衡空闲超时 120 秒以后在 curryxu 的模板里，两边要一起改）。
- `tests/`（含加固测试）、规格、文档跟着改。

请核对：有没有漏掉读 `mysecretary-base` 的地方；上线时段能否不发版。

## blog（B1）

- `lookup_shared_alb` 改按输出名读（`HttpsListenerArn`、`AlbSecurityGroupId`、`ClusterName`、`AlertTopicArn`），和另两站一样。
- `infra.sh` 删掉「443 默认目标组必须等于秘书目标组」的检查；改为检查秘书域名的访问部署前后不变（监听器快照比对已覆盖）。
- `status.sh` 不再用 `TargetGroupArn` 输出（步 9 之后没有了）。
- `tests/run.sh` 假响应按调用顺序编号，改读法会整体后移。

## curryxu（本仓库，C1、C2）

见 tasks.md 第 2 组。

## ai-daily

不用改。注意：它借用秘书的任务安全组，以后删秘书的栈会影响它。
