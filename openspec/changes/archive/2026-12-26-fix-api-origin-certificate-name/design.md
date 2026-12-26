# Design

## Context

动机见 proposal.md。证据（2026-12-26，由协调者提供，本 change 未调用 AWS）：

- 502 由 CloudFront 返回（`x-cache: Error from cloudfront`）；登录服务健康，但它的目标组没有收到请求。
- 检查的那两分钟，负载均衡的 `ClientTLSNegotiationErrorCount` 为 11 和 5。
- 负载均衡 443 上三张证书均已签发：`mysecretary.curryxu.com`（默认）、`blog.curryxu.com`、`curryxu.com`。
- 源站域名是负载均衡的 DNS 名，函数 `curryxu-com-api-origin` 只改了 `hostHeader`。

原因判断（2026-12-26 线上验证后更新）：只改 `hostHeader` 时回源的 TLS 握手失败；同时指定 `sni` 与 `allowedCertificateNames` 后恢复，原因在 SNI 和证书名这一处。两项是一起加的，没有分别验证是哪一项起作用。验证结果见 verification.md「线上验证」。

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
| arch.md §2 绿灯 = `make check` | 实施时本机跑 `make infra-check`、`openspec validate --all --strict`、`check.sh`；`make check` 由 GitHub 在 56d3195 上通过（[run 51875819206](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51875819206)） | 否 |
| arch.md §2 测试不访问真实 AWS | 离线模板断言 | 否 |
| arch.md §7 全程 HTTPS | 回源仍为 `https-only`、TLSv1.2 | 否 |

## Risks / Trade-offs

- [改后 502 仍在] → 已在默认域名上试过，`/api` 不再 502。
- [限流没有验证] → 留给正式发布时测。

## Migration Plan

无接口、数据、URL 变化。部署 `curryxu-com-edge` 栈生效；回滚即还原该行。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| 接口与页面同源且只经 CDN / 经 CDN 访问接口 | 产物检查（`infra/tests/test_edge.py`） | 断言函数里三项取值；真实握手只能部署后在默认域名上请求 `/api/auth/jwks.json` 证明 |

## Open Questions

无。
