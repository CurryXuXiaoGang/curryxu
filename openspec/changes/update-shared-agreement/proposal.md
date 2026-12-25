# Proposal

## Why

owner 定三站共用一份用户协议和隐私政策。现行文本只写「我的秘书」，缺飞书笔记、自建插件和登录 Cookie。

## What Changes

- 换上四份共用文案（见 `drafts/`），版本号取发布日（秘书切换当天）。
- 加内容自动检查。
- **BREAKING** 老账号要重新同意一次。

## Capabilities

### New Capabilities
- `legal-documents`: 协议正文必须载明的内容（能力由 `add-login-service` 建立，本次只新增需求）。

### Modified Capabilities

## Impact

- 用户可见行为：新文案，需重新确认。
- 数据与内容兼容：同意记录保留旧版本号。
- 安全与隐私：只改披露。
- 构建与运维：`make check` 多一组测试。
- 个人数据：不新增收集。
- 外部依赖：`add-login-service`、`add-login-consent-and-deletion`。
- 接口契约：仅版本号取值变化。
- 性能、可访问性、可观测性、URL/SEO、内容兼容、公开可见性、数据库迁移、基础设施与权限、AWS 成本、任务与队列、新依赖：无。

## Non-goals

页面、接口、秘书和博客代码、数据导出。
