# Proposal

## Why

三站共用的协议写着 `support@curryxu.com`，但域名没有 MX，这个地址收不到信。

## What Changes

- 能收到发给 `support@curryxu.com` 的信，并转发到 owner 的私人邮箱；回复即回给原发件人。
- 可疑邮件不转发，但保留可查；转发失败有告警。
- 由管理员跑一条命令部署。

## Capabilities

### New Capabilities
- `support-mail`: 客服邮箱的收信、转发与保存

### Modified Capabilities
无

## Impact

- 用户可见行为：发给客服邮箱的信能送达。
- 数据与内容兼容：无
- 性能：无
- 安全与隐私：来信保存 30 天；协议未列出这一处理，见 design.md Open Questions。
- 可访问性：无
- 可观测性：新增告警，发到现有主题。
- 构建、部署与运维：新栈 `curryxu-com-mail`，手册新增一节。
- 数据库迁移：无
- 接口契约：无
- 基础设施与权限：新增一个最小权限角色；日常身份权限不变。
- AWS 成本：每月约 1 美元以内。
- 任务与队列：无队列；失败处理见 design.md。
- 依赖与供应链：无新依赖。
- URL / SEO、内容兼容、公开可见性：无
- 个人数据：新增保存来信。
- 外部依赖与成本：SES 收信；每小时最多转发 20 封。

## Non-goals

- 以 `support@curryxu.com` 的身份回信
- 其他地址收信、网页邮箱、工单
- 修改协议正文
