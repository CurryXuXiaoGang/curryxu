# 给 mysecretary-PM 和 blog 核对的清单

方案见 design.md（走乙）。按秘书 PR 129、130 上线后的样子核对（2026-12-26）。各仓库由自己的 worker 改。S1、B1、C1、C2 写代码互不依赖，批准后可同时开工；合并时机见 design.md。

**现状（2026-12-27）**：S1（秘书 PR 131）、B1（博客 PR 5）已合并，步 4–6 已做完。S2 是秘书 PR 133，头是 `8c59ad80`，步 10 合并；C1、C2 是本仓库 PR 21，步 10 合并。

## 共用栈 `mysecretary-base` 的读者

| 读者 | 读什么 | 要改吗 |
|---|---|---|
| curryxu `infra/base.sh`、`edge.sh` | 输出若干、参数 `BudgetEmail` | 不用 |
| 博客 `deploy/lib/common.sh`、`infra.sh`、`status.sh` | 监听器、安全组、负载均衡、集群名、告警主题、秘书目标组 | 要（B1） |
| 客服收信 `infra/mail.sh`（栈 `support-mail`，已合并 main `7ffb927`，可能 2026-12-26 晚上线） | `SesIdentityArn`、`AlertTopicArn` | 不用 |
| 秘书各脚本与模板 | 共用值和自己的值 | 要（S1、S2） |
| ai-daily | 不读这个栈；集群名和秘书任务安全组 ID 存在它自己的 GitHub 变量里 | 不用（ID 不变） |

## mysecretary

**S1（搬之前合并，搬前搬后都能用）**

- `cfn/app.yaml`、`cfn/ops.yaml`、`cfn/db-admin.yaml`：`ImportValue` 全部改参数，传参的脚本（含 `db-split.sh`）一起改。`db-admin` 栈即使已删也要改，重建环境时还会用。
- `lib/common.sh`、`release.sh`、`ops.sh`、`db-split.sh`、`status.sh`、一次性任务：自己的值（镜像仓库、目标组、任务安全组、应用库密钥）先读 `mysecretary-site`，没有再读 `mysecretary-base`；共用值读 `mysecretary-base` 的输出。
  - **写法**：先用现成的 `stack_status` 看新栈在不在、是否就绪，再取值；栈不存在时直接 `describe-stacks` 会报错让脚本退出，取不到的输出是字符串 `None`，两种都要当“没有”处理。按“取到没有”判断，不按栈是否存在：新栈刚建时还没有这几个值。
- `status.sh`：同时显示新栈。
- `infra.sh`：`mysecretary-site` 存在时拒绝更新 `mysecretary-base`。
- `teardown.sh`、`lib/common.sh`：不再删 `mysecretary/db`、不关数据库删除保护、不清访问日志桶、不删 `mysecretary-base`。
- CI 角色模板和 `ci/README.md`：`DescribeStacks` 加 `mysecretary-site`。**合并前权限先由管理员生效。**
- 合并会触发自动发版（改了 `app.yaml`）：合并前按 design.md「步 1 预先同意的范围」第 5 条看变更集。`ops.yaml` 不会自动部署，合并后手动跑 `deploy.sh ops`。

**S2（切换时段内合并）**

- 新模板：镜像仓库、任务安全组（`AlbSecurityGroupId` 参数）、目标组、应用库密钥（这 4 个**不带** `Retain`）；证书（不写 `DomainValidationOptions`）、证书挂载、优先级 120 的主机名规则、数据库独立规则；输出上述 4 个值。
- `infra.sh`：部署它；用 `change-resource-record-sets` 维护 `mysecretary.curryxu.com`；去掉 `BudgetEmail`、`Url` 相关处理。
- `teardown.sh`：删 `-ops`、`-app`、`-site` 和那条解析记录。去掉“别站还在就拒绝”和“共用栈开着终止保护就拒绝”两条，否则永远跑不了。
- `lib/common.sh`：`prepare_stack` 里针对基础栈的删了重建、关数据库删除保护、清密钥几段删掉；重建 `mysecretary-site` 前仍要清掉待删除的 `mysecretary/app-db`。
- 删 `cfn/base.yaml`；`backend/src/app.setup.spec.ts` 不再读它，`app.setup.ts` 的注释改指向（负载均衡空闲超时 120 秒以后在 curryxu 的模板里，两边要一起改）。
- 规格与文档：`openspec/specs/deploy/backend-pipeline/spec.md`、`deploy/deploy-scripts/spec.md`、`openspec/arch.md`、`docs/architecture.md`、`docs/aws-deployment.md`、`deploy/README.md`、`deploy/ci/README.md`、`README.md`；`tests/`（含加固测试）。

**切换时段**：`deploy-backend` 工作流和错误分诊已停用，步 11 开回来，中途收工也要开回来；不合并会触发发版的 PR；不跑 `infra.sh` 和一次性任务。

请核对：有没有漏掉读 `mysecretary-base` 的地方。

## blog（B1，已同意由自己的 worker 改）

必须在步 7 之前合并，否则博客 `infra.sh` 会拒绝运行；发版和回滚不受影响。

- `deploy/lib/common.sh` 的 `lookup_shared_alb`：改按输出名读（`HttpsListenerArn`、`AlbSecurityGroupId`、`ClusterName`、`AlertTopicArn`）；负载均衡 ARN 没有对应输出，从监听器反查（`describe-listeners --listener-arns`）；删掉设置 `SECRETARY_TG_ARN` 的那行。
- `deploy/infra.sh`：删掉第 39 行附近“443 默认目标组必须等于秘书目标组”的检查，**和第 8 节部署后用 `SECRETARY_TG_ARN` 查健康的那段**（步 9 去掉输出后它会在部署完之后失败）。
- 监听器快照：现在只比默认动作的目标组、证书数、规则数，证明不了秘书域名访问不变。改成比整个默认动作和每条规则的条件与动作。条件里有回源密钥，只比较、不打印。
- `deploy/status.sh` 不再用秘书目标组。
- `deploy/README.md`：约 117、122、566、568、584、742、749 行写着默认动作指向秘书。
- `tests/run.sh`：假响应按调用顺序编号会整体后移；“默认目标组不一致则失败”和快照两组用例要改写。

## curryxu（本仓库，C1、C2）

见 tasks.md 第 2 组。

## ai-daily

不用改。注意：它借用秘书的任务安全组，以后删秘书的栈会影响它。
