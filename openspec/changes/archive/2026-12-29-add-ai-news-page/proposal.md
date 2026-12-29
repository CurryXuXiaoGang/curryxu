# Proposal

## Why

owner 要把「每日 AI 新闻」作为自己的产品放进 curryxu.com，不登录就能看（2026-12-27，待办 82）。现在早报只发到他的 Discord。

方案已批准：owner 2026-12-27（待办 82，事件 e1752）。

## What Changes

- 新增 `/news`：最新早报与往期。
- 导航加「每日 AI 新闻」。
- aidaily 另存公开版，本站只读它。

## Capabilities

### New Capabilities
- `daily-news`：公开阅读早报与往期。

### Modified Capabilities
- `home-page`：导航与直达地址。

## Impact

- 行为：新页面、导航项。
- 数据兼容：新增公开数据格式。
- 性能：首屏 JS ≤ 150 KB。
- 安全隐私：AI 内容按不可信处理；原本自看的早报公开。
- 可访问性：按现有要求。
- 可观测性：发布失败由 aidaily 告警。
- 部署与 IAM：两边改栈，增公开目录读写权限。
- URL/SEO：新增 `/news`，无 301、sitemap、订阅源变化。
- 成本：每月 < 0.1 美元。
- 依赖：`marked`（MIT）。
- 个人数据、数据库、接口契约、任务队列、文章内容：无。

## Non-goals

翻译、晚报与快讯、订阅源、搜索、收录优化、评论。
