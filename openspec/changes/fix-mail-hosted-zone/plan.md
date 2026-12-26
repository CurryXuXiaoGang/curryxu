# Implementation Plan: fix-mail-hosted-zone

Spec: openspec/changes/fix-mail-hosted-zone/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）；本次由单个 worker 亲自执行，见 design.md D7
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- sdd-standard §4：「**TDD**：每个 plan Task 都按 RED → GREEN → 重构推进」
- arch.md §2：「测试**不得访问真实的 AWS 资源、外部服务与 AI**」

## Tasks

### Task 1: 托管区查询与查询检查
- OpenSpec tasks: 1.1、1.2
- Proves: 无规格变化（skip_specs）
- Files: `infra/tests/test_query.py`、`scripts/infra-check.sh`、`infra/mail.sh`
- Interfaces: `test_query.queries()` → `[(路径, 行号, 表达式)]`
- RED: 样本数据查不到公共区；扫描报 `mail.sh:104`
- GREEN: `!(Config.PrivateZone)`
- Verify: `make infra-check` 通过

## Review Focus

- 扫描有没有漏掉的 `--query` 写法
- `mail.sh` 从查托管区到结束还有没有被假 `aws` 掩盖的问题

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | Task 1 |
