# Proposal

## Why

我的秘书的笔记插件将能连接印象笔记（国内版）。保存什么、发给谁、何时删，要先在两份协议里写清楚。

## What Changes

两份协议升到 V3.13，`LEGAL_VERSION` 改为 `2027-01-02`。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `legal-documents`：加「载明印象笔记插件」，改三条。

## Impact

- 用户可见行为：正文更新；所有账号登录时重新同意一次。
- 安全与隐私：只改说明。
- 构建、部署与运维：只发登录服务。
- 迁移、接口、基础设施、成本、队列、依赖：无。

## Non-goals

插件功能本身；改 `apps/home` 代码。
