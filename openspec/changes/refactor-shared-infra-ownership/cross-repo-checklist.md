# 给 mysecretary-PM 和 blog 核对的清单

现状按各仓库 `origin/main` 与秘书 PR 128 核对（2026-12-26）。两边各由自己的 worker 改自己的仓库。

## 一、推荐方案（只加固）

### mysecretary

| 顺序 | 文件或操作 | 做什么 |
|---|---|---|
| 1 | PR 128 | 等 owner 合并；之后所有 worktree 更新到 main 才能运行 `teardown.sh`、`infra.sh` |
| 2 | 线上 `mysecretary-base` | 开终止保护（本机权限不够就请管理员开一次） |
| 3 | `deploy/cfn/base.yaml` | 19 个资源加 `DeletionPolicy` 与 `UpdateReplacePolicy: Retain`（清单见 design.md「逐个资源」里标「保」的）；负载均衡加 `deletion_protection.enabled` |
| 3 | `deploy/infra.sh` | 部署后补开终止保护，重建时不漏 |
| 3 | `deploy/README.md` | 整套关停要先关终止保护、去掉 `Retain` 再拆；否则删栈被拒，或停在 `DELETE_FAILED`（保留的监听器占着证书和目标组） |
| 3 | `deploy/tests/` | 跟着改；现有拆除测试应仍通过 |

顺序：不用等 7.5（删身份列、撤授权、删 JWT 密钥），两者先后部署、不并行。7.6（本次搬迁）按 owner 决定关闭或改写。

请核对：秘书权限能否开终止保护、改负载均衡属性。

### blog、ai-daily

不用改。

## 二、仅当 owner 仍选择搬时

步骤见 design.md「若 owner 仍选择搬」。以下在第一部分之后。

### mysecretary（3 个 PR）

- 换参数：`cfn/base.yaml` 加约 12 个参数，任务安全组、DNS 记录、导出与输出改用参数，加输出 `CertificateArn`；`infra.sh` 首次传现值。
- 删掉搬走的资源：`cfn/base.yaml` 必须与线上一致；`infra.sh` 不再查数据库版本。
- 收尾：
  - 脚本：`teardown.sh`（保留 PR 128 的拦截并加 `curryxu-shared`，不再清日志桶、不再做数据库快照，改确认提示）、`lib/common.sh`、`deploy.sh` 帮助文字、`infra.sh` 头注释。
  - 测试：`tests/test_teardown.sh`、`test_infra.sh`、`helpers.sh`；`backend/src/app.setup.spec.ts`、`app.setup.ts`（不再读 `base.yaml`）。
  - 模板注释：`cfn/app.yaml:262`。
  - 规格与文档：`openspec/specs/deploy/aws-hosting/spec.md`、`deploy-scripts/spec.md`、`openspec/arch.md`、`deploy/README.md`、`docs/architecture.md`、`docs/aws-deployment.md`。
- 不用改：`cfn/db-admin.yaml`、`cfn/ops.yaml`、`release.sh`、CI 部署角色模板。

### blog

- 改查法：`deploy/lib/common.sh` 的 `lookup_shared_alb` 改读输出与监听器，不按逻辑 ID 查。
- `is_stack_ready` 只认四种完成状态；演练得到别的状态就一起放宽，否则 `infra.sh`、`status.sh` 直接退出。
- `status.sh` 也调用 `lookup_shared_alb`，改查法和改读新栈时都要一起测。
- `tests/run.sh` 的假响应按调用顺序编号，多读两个输出会整体后移，改动量比看起来大。
- 改读新栈：监听器、安全组、集群名从 `curryxu-shared`；目标组与告警主题仍从 `mysecretary-base`；更新 `deploy/README.md`。
- 暂停 `infra.sh` 与发版约 30 分钟。

### ai-daily

不用改：集群名与任务安全组都不变。
