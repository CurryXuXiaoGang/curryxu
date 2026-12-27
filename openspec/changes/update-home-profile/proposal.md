## Why

curryxu.com 首页只有三个链接。owner 要改成个人展示页、全站可切换中英文、加下载页（2026-12-27，待办 78，选定方案 B）。

## What Changes

- **BREAKING**：首页改为个人介绍、自媒体滚动条、文章占位、关于我；不再只有中文、不含个人经历。
- 共用页眉：博客、我的秘书、下载、账号、语言切换。
- 全站中英文切换并记住。
- 新增 `/download`。
- 修订 prod、design 基线。

## Capabilities

### New Capabilities
- `app-download`：下载入口与下载页。

### Modified Capabilities
- `home-page`：内容、导航、语言、地址与外观。
- `sign-in-pages`：语言跟随访客选择。

## Impact

- 用户可见行为：首页、页眉、语言、新页面。
- 数据兼容：浏览器多存语言偏好。
- 性能：首屏 JS 仍 ≤ 150 KB。
- 安全与隐私：公开 owner 本人照片与经历，照片去元数据。
- 可访问性：滚动可暂停。
- 部署：须更新边缘栈。
- URL / SEO：新增 `/download`，无 301、sitemap、订阅源变化。
- 外部依赖与成本：链到 GitHub，无费用。
- 供应链：复制 Simple Icons 图标（CC0-1.0），无新依赖。
- 可观测性、文章内容兼容、公开可见性、个人数据、数据库迁移、接口契约、任务队列、IAM、AWS 成本：无。

## Non-goals

读博客文章、每日 AI 新闻、其他两站的语言、服务端渲染、iOS 安装包。
