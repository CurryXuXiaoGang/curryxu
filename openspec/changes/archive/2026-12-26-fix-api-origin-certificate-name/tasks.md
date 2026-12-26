# Tasks

## 1. 回源证书校验名

- [x] 1.1 在模板断言里加 `sni`、`allowedCertificateNames`，先确认失败（Req: 接口与页面同源且只经 CDN；Verify: `test_edge.py` 报缺 `sni`）
- [x] 1.2 修改回源函数那一行（Req: 接口与页面同源且只经 CDN；Verify: `make infra-check` 通过）
- [x] 1.3 在 README 踩坑表加一行（Req: 接口与页面同源且只经 CDN；Verify: `make infra-check` 通过）

## Workflow follow-up

- 上线会话部署 `edge` 栈后，在默认域名上确认 `/api/*` 不再 502。
