# Proposal

## Why

首页「在这些平台找到我」没有配置账号，整段不显示。owner 已给出资料（待办 87）。

## What Changes

- 显示 8 个平台：抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信公众号；不显示 Reddit
- 公众号名字「小刚AI搭子」，弹窗里不断行
- 自媒体图标改为这一排接近屏幕时才加载（待办 78）

## Capabilities

### New Capabilities

### Modified Capabilities

- `home-page`：新增线上账号、图标按需加载、名字不断行

## Impact

- 用户可见行为：首页多出这一段
- 性能：图标按需请求；44 KB 二维码打开弹窗才请求
- 安全与隐私、公开可见性：公开 owner 本人的账号
- 可访问性：读出内容不变
- 构建、部署与运维：合并后单独发布一次网页（`release-web`）
- 数据与内容兼容、URL/SEO、个人数据、外部依赖与成本、数据库、接口契约、基础设施与权限、任务与队列、依赖、可观测性：无

## Non-goals

- 不填其他平台账号名
- 不删 Reddit 的代码与图标
- 不改登录服务
