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
- 其余（含清单追加项）：无。

## Non-goals

- 网页、部署、协议新文案、搬账号。
- 重新确认协议、注销通知（下一个 change）。
- 不改 `apps/web`、`apps/api`、`deploy/`。
