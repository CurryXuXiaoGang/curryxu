# 给 mysecretary-PM 和 blog 核对的清单

步号对应 design.md 的 Migration Plan。现状按各仓库 `origin/main` 核对（2026-12-26），动手前请复核。

## mysecretary

| 何时 | 文件 | 改什么 |
|---|---|---|
| 开始前 | — | 删旧身份列、撤授权、删 JWT 密钥先做完并部署 |
| 第 1 步 | `deploy/cfn/base.yaml` | 13 个资源加 `Retain`（清单见 design.md）；负载均衡加 `deletion_protection.enabled` |
| 第 1 步 | `deploy/teardown.sh` | 不再关数据库删除保护；不删 `mysecretary/db`、`curryxu/db`、`blog/db`；说明文字同步改 |
| 第 1 步 | `deploy/lib/common.sh` | `purge_scheduled_secrets` 与 `prepare_stack` 里不再处理上述密钥和数据库 |
| 第 1 步 | `deploy/tests/test_teardown.sh`、`test_infra.sh` | 跟着改 |
| 第 1 步 | 所有 worktree | 更新到改后的 main 之前，不运行 `teardown.sh`、`infra.sh` |
| 第 4 步 | `deploy/cfn/base.yaml` | 加参数；任务安全组、DNS 记录、导出与输出改用参数；加输出 `CertificateArn` |
| 第 4 步 | `deploy/infra.sh` | 首次传入新参数的现值（之后沿用旧值） |
| 第 6 步 | — | 暂停合并与发版约 30 分钟 |
| 第 7 步 | `deploy/cfn/base.yaml` | 删掉已搬的 13 个资源和不再用的参数、映射，必须与线上一致；再删透传输出 |
| 第 7 步 | `deploy/infra.sh` | 不再查数据库版本；`curryxu-shared` 存在时参数从它读 |
| 第 7 步 | `deploy/teardown.sh` | 不再清空访问日志桶、不再做数据库快照 |
| 第 7 步 | `backend/src/app.setup.spec.ts`、`app.setup.ts` | 不再读 `base.yaml` 里的空闲超时，改为常量 120 秒并注明出处 |
| 第 7 步 | `deploy/README.md`、`docs/architecture.md`、`docs/aws-deployment.md`、`openspec/arch.md` | 归属描述；协议里写的访问日志 30 天、数据库备份 7 天改由 curryxu 仓库保证 |

不用改：`cfn/app.yaml`、`cfn/db-admin.yaml`、`cfn/ops.yaml`（导出名和值不变）、`release.sh`、CI 部署角色模板。

请核对：有没有别处按名字删或改这 13 个资源；几份秘书权限是否允许开负载均衡删除保护。

## blog

| 何时 | 文件 | 改什么 |
|---|---|---|
| 第 2 步 | `deploy/lib/common.sh` 的 `lookup_shared_alb` | 不再 `describe-stack-resource` 查 `HttpsListener`、`AlbSecurityGroup`、`LoadBalancer`；改读输出 `HttpsListenerArn`、`AlbSecurityGroupId`，负载均衡 ARN 从监听器反查 |
| 第 2 步 | `deploy/tests/run.sh`、`tests/fakes/aws` | 跟着改 |
| 第 6 步 | — | 约 30 分钟不跑 `infra.sh`、不发版 |
| 第 7 步 | `deploy/lib/common.sh`、`infra.sh` | 监听器、安全组、集群名改从 `curryxu-shared` 读；目标组与告警主题仍读 `mysecretary-base`；本机身份要能读新栈 |
| 第 7 步 | `deploy/README.md` | 「共用基础设施」与删除顺序 |

不用改：`release.sh`、`rollback.sh`、三个模板。

## ai-daily

不用改：集群名与任务安全组都不变。
