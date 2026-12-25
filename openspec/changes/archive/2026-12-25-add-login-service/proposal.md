# Proposal

## Why

三个站需要一个统一签发令牌的登录服务。

## What Changes

- 新建 `apps/auth`：账号、会话、公钥、协议查询、限流、建表。
- 照 docs/contracts/login.md 实现，接入 `make check` 与 CI。
- 修订 arch.md 后端、数据库、账号条款。

## Capabilities

### New Capabilities
- `auth-service`: 账号、会话、令牌、发信上限。
- `legal-documents`: 协议查询。

### Modified Capabilities

## Impact

- 行为与契约：新增接口，未上线。
- 数据：新表，无需兼容。
- 安全：存邮箱、密码摘要、昵称。
- 可观测性：日志、健康检查。
- 构建：新增依赖与镜像，改 ci.yml。

清单追加项（arch.md §10）：

- **数据库迁移与回滚**：新增 `users`、`auth_verification_codes`、`auth_sessions`、`auth_email_quota` 四张表，只建不改，没有旧版本要兼容。回滚方式是换回旧镜像、表保留（上线前没有旧版本，即停掉服务）。迁移类的 `down` 会删掉这四张表，`migrate.js` 不提供回退命令；有了真实账号后不得删表。
- **接口契约**：新增登录服务接口，照 `docs/contracts/login.md`；仓库现有的 OpenAPI 文件无变化（登录服务不生成 OpenAPI），无破坏性变更。
- **基础设施与权限**：本 change 不含 CloudFormation 模板，没有变更集和 cfn-lint 结果，IAM 权限无变化。部署 change 需要的资源与权限见 design.md「需要部署 change 提供的东西」。
- **AWS 成本**：本 change 本身不创建资源。上线后按 owner 2026-12-25 批准的 curryxu.com 部署方案，每月新增约 14–15 美元（ap-southeast-1 按需价，1 个任务常驻：Fargate 9.0、公网 IPv4 3.65、Secrets Manager 0.8、告警与日志约 0.6、ECR 与 S3 约 0.1）。不含共用 ALB、RDS、秘书仓库拆库的两个密钥、SES 发信（200 封/天上限约 0.6）、超出免费额度的流量与 Actions 分钟数、税。
- **任务与队列**：新增一个进程内定时任务（每天 3 点清理过期数据），不用队列。失败记 `purge_failed`，下一天再清，没有重试和死信。
- **依赖与供应链**：`apps/auth` 的运行依赖如下；生产依赖装好后约 101 MB，镜像约 494 MB。开发依赖（TypeScript、ESLint、Prettier、Vitest、Testcontainers、Supertest、类型声明）不进镜像。

| 依赖 | 用途 | 许可证 |
|---|---|---|
| `@nestjs/common`、`core`、`platform-express` | HTTP 框架 | MIT |
| `@nestjs/typeorm`、`typeorm`、`pg` | 数据库访问与迁移 | MIT |
| `@nestjs/jwt` | 签发访问令牌 | MIT |
| `@nestjs/schedule`、`@nestjs/throttler` | 每天清理、限流 | MIT |
| `class-validator`、`class-transformer` | 请求体校验 | MIT |
| `reflect-metadata`、`rxjs` | NestJS 运行所需 | Apache-2.0 |
| `@aws-sdk/client-sesv2` | 发信 | Apache-2.0 |

## Non-goals

- 网页、部署、协议新文案、搬账号。
- 重新确认协议、注销通知（下一个 change）。
- 不改 `apps/web`、`apps/api`、`deploy/`。
