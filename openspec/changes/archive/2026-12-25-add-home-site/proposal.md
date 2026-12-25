# Proposal

## Why

curryxu 拆成主页与登录、博客、我的秘书三个站以解耦降本。curryxu.com 需要新主页和三站通用的账号页面。

## What Changes

- 新增静态站点 `apps/home`：主页、登录、注册、找回密码、账号、协议页和 404。
- 账号页面从 `apps/web` 移植，浏览器直接调登录接口（`docs/contracts/login.md`）；支持跨站 `next`、重新确认协议、中英文；账号页可改密码。
- **BREAKING** curryxu.com 现有页面（黑客松介绍、App 下载页）弃用。
- 接入 `make check`、`make e2e`、CI；修订三份基线。

## Capabilities

### New Capabilities
- `home-page`: curryxu.com 的公开主页、地址访问与外观。
- `sign-in-pages`: 三站通用的登录、注册、找回密码、账号、协议页面与登录跳转。

### Modified Capabilities

无（`account`、`site-shell` 描述博客，不动）。

## Impact

- 用户可见行为：新站点；账号页面支持英文；错误提示移到按钮旁。
- 数据与内容兼容：无。
- 性能：首屏 JS（gzip）≤ 150 KB。
- 安全与隐私：浏览器直连认证接口，令牌只在 HttpOnly Cookie；不新增收集项。
- 可访问性：WCAG 2.2 AA。
- 可观测性：无（静态页面，不引入统计）。
- 构建、部署与运维：CI 增加步骤；部署另开 change。
- URL / SEO：curryxu.com 旧页面下线，不做 301。
- 内容兼容、公开可见性、数据库迁移、任务与队列：无。
- 个人数据：注销清除三站数据，秘书订单匿名保留；导出先不做。
- 外部依赖与成本：依赖 `add-login-service`，测试用假服务；AWS 成本本次无。
- 接口契约：按约定调用，OpenAPI 不变。
- 基础设施与权限：无。
- 依赖与供应链：`vite`、`react-router`（MIT）、`dompurify`（Apache-2.0）。

## Non-goals

登录服务；部署与 AWS；协议文案；改删 `apps/web`、`apps/api`、`deploy/`；完整个人主页。
