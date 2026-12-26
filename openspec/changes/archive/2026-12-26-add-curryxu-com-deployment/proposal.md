# Proposal

## Why

新主页、账号页和登录服务没有线上环境，curryxu.com 还是手工建的旧站。

## What Changes

- 静态页 S3 + CloudFront；`/api/*` 经共用 ALB 到单独的 Fargate 任务。
- owner 手动从 `main` 发布与回滚。
- 可回退的域名切换、告警、线上检查。
- **BREAKING** 旧页面下线。

## Capabilities

### New Capabilities
- `curryxu-com-deployment`: curryxu.com 的访问、发布、切换、密钥与告警。

### Modified Capabilities

无。

## Impact

- 用户可见行为：换成新站，旧地址不保留、不做 301
- 性能：带哈希的静态文件长期缓存
- 安全与隐私：拒绝直连 ALB；不开 CDN 访问日志
- 可观测性：新增日志组与告警
- 构建、部署与运维：新增 `infra/` 与发布工作流
- 数据库迁移与回滚：先迁移再发布；回滚不回退表结构
- 基础设施与权限：5 个栈、CI 角色、本机账号加权限
- AWS 成本：约增 15 美元/月
- 数据与内容兼容、可访问性、公开可见性、个人数据、接口契约、任务与队列、依赖：无
- 外部依赖：三个代码 change、秘书仓库建库脚本

## Non-goals

改博客的部署与栈；接管 ALB、集群、数据库；搬账号；staging。
