# Proposal

## Why

共用栈切换已在 2026-12-27 做完，旧网站在 2026-12-28 删除。迁移和旧站用的脚本、模板、手册留在仓库里，照着跑只会出错；`shared.sh` 还有一处毛病：以后给模板加参数会建不出变更集。

## What Changes

- **BREAKING** `shared.sh` 只剩 `apply`、`compare`、`lock`；删 6 个迁移模板。
- `apply` 对模板新增的参数用默认值，没有默认值就先报错。
- 删切换、删旧资源的脚本；`dns.sh` 改为能在没有记录时新建。
- 手册和规格去掉迁移内容。

## Capabilities

### New Capabilities

无

### Modified Capabilities

- `shared-infrastructure`: 迁移期说法改日常说法；参数可增加。
- `curryxu-com-deployment`: 移除切换、删旧资源两条要求，补根域名记录要求。

## Impact

- 用户可见、性能、可访问性、数据兼容：无
- 安全与隐私：`shared.sh` 的保护不减
- 可观测性：无
- 构建、部署与运维：上面的脚本与手册；不改 AWS

## Non-goals

旧博客代码（`apps/web`、`apps/api`、`deploy/`）；归档文档；IAM 策略。
