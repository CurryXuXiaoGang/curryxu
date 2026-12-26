# Proposal

## Why

curryxu.com 首次发布后，在新分发的默认域名上检查：主页、登录页正常，`/api/*` 七项全部 502（域名尚未切换，用户未受影响）。这是归档后发现的问题。现有需求「接口与页面同源且只经 CDN」已要求接口经 CDN 可用，本次只让实现达到它，行为要求不变，所以声明 `skip_specs: true`。

## What Changes

- `/api` 回源函数除 `hostHeader` 外，再指定 `sni` 与 `allowedCertificateNames`，值均为 `curryxu.com`
- 模板断言与 README 踩坑表同步

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

- 用户可见行为：`/api` 不再 502（已在新分发的默认域名上验证，见 verification.md）
- 安全与隐私：回源仍为 HTTPS 且校验证书，接受的名称指定为 `curryxu.com`；回源密钥不变
- 构建、部署与运维：只改 `curryxu-com-edge` 栈里的一个函数
- 数据兼容、性能、可访问性、可观测性、迁移、接口契约、权限、成本、任务与队列、依赖：无

## Non-goals

- 不改 DNS，不加域名，不动其他栈
