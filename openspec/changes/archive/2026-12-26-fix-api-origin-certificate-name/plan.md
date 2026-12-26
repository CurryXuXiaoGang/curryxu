# Implementation Plan: fix-api-origin-certificate-name

Spec: openspec/changes/fix-api-origin-certificate-name/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）；本次由单个 worker 亲自执行，见 design.md D3
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- sdd-standard §4：「**TDD**：每个 plan Task 都按 RED → GREEN → 重构推进」
- arch.md §2：「测试**不得访问真实的 AWS 资源、外部服务与 AI**」

## Tasks

### Task 1: 回源函数指定 SNI 与证书校验名
- OpenSpec tasks: 1.1、1.2、1.3
- Proves: curryxu-com-deployment / 接口与页面同源且只经 CDN / 经 CDN 访问接口（仅模板层面）
- Files: `infra/tests/test_edge.py`、`infra/cfn/edge.yaml`、`infra/README.md`
- Interfaces: `cf.updateRequestOrigin({ hostHeader, sni, allowedCertificateNames })`
- RED: 断言三项取值，现模板缺 `sni`
- GREEN: `{ hostHeader: 'curryxu.com', sni: 'curryxu.com', allowedCertificateNames: ['curryxu.com'] }`
- Verify: `make infra-check` 通过

## Review Focus

- 三个值都是 `curryxu.com`；函数里不写 `customHeaders`（写了会覆盖源站的 `X-Origin-Verify`）

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1、1.2、1.3 | Task 1 |
