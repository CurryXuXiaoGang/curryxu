# Implementation Plan: add-support-mail-log-access

Spec: openspec/changes/add-support-mail-log-access/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）；本次由单个 worker 亲自执行，见 design.md D6
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- sdd-standard §4：「**TDD**：每个 plan Task 都按 RED → GREEN → 重构推进」
- arch.md §2：「测试**不得访问真实的 AWS 资源、外部服务与 AI**」

## Tasks

### Task 1: 只读策略与手册
- OpenSpec tasks: 1.1、1.2
- Proves: 日常身份只能读处理日志
- Files: `infra/iam/support-mail-log-read.json`、`infra/README.md`、`infra/tests/test_mail.py`
- Interfaces: 内联策略名 `support-mail-log-read`
- RED: 策略文件不存在；手册没有添加命令
- GREEN: 加策略文件，改手册
- Verify: `make infra-check` 通过

## Review Focus

- 策略有没有放宽到别的资源；手册命令照抄能不能跑

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | Task 1 |
