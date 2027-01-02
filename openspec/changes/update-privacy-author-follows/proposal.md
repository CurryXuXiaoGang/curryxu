# Proposal

## Why

博客将能关注作者。保存什么、谁看得到、何时删，要先在两份协议里写清楚；数据库备份里已删除数据的保留天数也同时改准。

## What Changes

两份协议升到 V3.14，`LEGAL_VERSION` 改为 `2027-01-03`。写明博客关注作者、每位作者的总阅读量公开、备份中约 10 天；curryxu.com 注销账号前的提示加上「关注」。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `legal-documents`：加三条需求（关注、总阅读量、备份天数），改七条。
- `sign-in-pages`：注销确认说明加上关注。

## Impact

- 用户可见行为：正文和注销提示更新；所有账号要重新同意一次。
- 安全与隐私：只改说明。
- 构建、部署与运维：登录服务和网页都发（`release-all`）。
- 迁移、接口、基础设施、成本、队列、依赖：无。

## Non-goals

博客关注功能本身。
