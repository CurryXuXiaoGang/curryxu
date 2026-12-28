# Proposal

## Why

owner 要在首页加微信视频号、换公众号二维码图，并改用小红书国内版（待办 99）。

## What Changes

- 新增「微信视频号」方格，点开看码，排在公众号前
- 公众号换新图
- 小红书换国内版链接，英文名改为 `rednote`
- 认证清单加 Azure AI Engineer Associate（实施中途 owner 追加）

## Capabilities

### New Capabilities

### Modified Capabilities

- `home-page`：平台、顺序、链接、名称与二维码弹窗

## Impact

- 用户可见行为：见上
- 性能：两张图 174 KB、213 KB，打开弹窗才请求
- 安全与隐私、公开可见性：公开 owner 本人的账号与头像
- 可访问性：新弹窗同现有公众号弹窗
- 构建、部署与运维：只发网页（`release-web`）
- URL/SEO：仅小红书外链换域名
- 数据与内容兼容、个人数据、外部依赖与成本、数据库、接口契约、基础设施与权限、任务与队列、依赖、可观测性：无

## Non-goals

- 不放整张海报
- 不改图标按需加载、滚动方式与登录服务
