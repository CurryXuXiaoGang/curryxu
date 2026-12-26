# Design

## Context

动机见 proposal.md。证据（2026-12-26，由协调者提供，本 change 未调用 AWS）：

- 502 由 CloudFront 返回（`x-cache: Error from cloudfront`）；登录服务健康，但它的目标组没有收到请求。
- 检查的那两分钟，负载均衡的 `ClientTLSNegotiationErrorCount` 为 11 和 5。
- 负载均衡 443 上三张证书均已签发：`mysecretary.curryxu.com`（默认）、`blog.curryxu.com`、`curryxu.com`。
- 源站域名是负载均衡的 DNS 名，函数 `curryxu-com-api-origin` 只改了 `hostHeader`。

推测（**未证实**）：只改 `hostHeader` 时，CloudFront 仍按负载均衡的域名校验源站证书，与证书对不上。AWS 文档写明未指定 `sni` 时沿用 `hostHeader`，但没有写清未指定 `allowedCertificateNames` 时按哪个名称校验，要上线试过才算证实。

## Goals / Non-Goals

**Goals:** CloudFront 到负载均衡的 TLS 用 `curryxu.com` 握手和校验证书。

**Non-Goals:** 不改 DNS、监听器规则、证书和其他栈。

## Decisions

- **D1 `updateRequestOrigin` 同时给 `hostHeader`、`sni`、`allowedCertificateNames`，值均为 `curryxu.com`** —— 备选：新增 `origin.curryxu.com` 记录作源站域名，并改负载均衡规则（要改 DNS，这次不做） —— 理由：只改一行；AWS 文档「Helper methods for origin modification」说明了这两项并给了示例；没写的设置沿用源站配置，`X-Origin-Verify` 不受影响。文档同时提醒，不清楚影响时不要改这两项 —— 来源：人确认（协调者任务指令 2026-12-26） —— 依据：arch.md §1 基础设施即代码、§7 全程 HTTPS。
- **D2 声明 `skip_specs: true`，不加场景** —— 备选：在「接口与页面同源且只经 CDN」下补一个回源证书名场景 —— 理由：可观察行为已由场景「经 CDN 访问接口」覆盖，证书名是实现手段 —— 来源：Agent 自定（任务指令允许二选一） —— 依据：sdd-standard §3.2 纯工程变更。
- **D3 由单个 worker 亲自实施，不开子 Agent** —— 备选：superpowers:subagent-driven-development —— 理由：协调者任务指令要求 —— 来源：人确认（协调者任务指令 2026-12-26） —— 依据：sdd-standard §4。
- **D4 README 踩坑行写明自动检查只覆盖模板取值** —— 备选：整行标为「自动」 —— 理由：断言能防止改回去，但证明不了线上握手成功 —— 来源：Agent 自定 —— 依据：sdd-standard §4 证据。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 基础设施即代码 | 改 `infra/cfn/edge.yaml` | 否 |
| arch.md §2 绿灯 = `make check` | 按任务指令跑 `make infra-check`、`openspec validate --all --strict`、`check.sh`，没有跑 `make check` | 偏离基线：arch.md §2（改动只涉及 `infra/`，协调者指定了检查范围；未经基线维护人批准） |
| arch.md §2 测试不访问真实 AWS | 离线模板断言 | 否 |
| arch.md §7 全程 HTTPS | 回源仍为 `https-only`、TLSv1.2 | 否 |

## Risks / Trade-offs

- [推测不成立，502 仍在] → 切换域名前先在默认域名上试；仍失败则继续排查或改用备选方案。

## Migration Plan

无接口、数据、URL 变化。部署 `curryxu-com-edge` 栈生效；回滚即还原该行。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| 接口与页面同源且只经 CDN / 经 CDN 访问接口 | 产物检查（`infra/tests/test_edge.py`） | 断言函数里三项取值；真实握手只能部署后在默认域名上请求 `/api/auth/jwks.json` 证明 |

## Open Questions

无。
