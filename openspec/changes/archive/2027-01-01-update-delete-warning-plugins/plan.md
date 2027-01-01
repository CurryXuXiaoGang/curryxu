# Implementation Plan: update-delete-warning-plugins

Spec: openspec/changes/update-delete-warning-plugins/
Execution: 一个工作者按 superpowers:test-driven-development 做（偏离 superpowers:subagent-driven-development，见 design.md D3，协调者决定）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- owner 批准的原句一字不改，其他字都不动（design.md D1）。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「最小支持宽度 320px：不出现横向滚动条」（docs/baseline/design.md §8）
- 不改登录服务、协议正文、`LEGAL_VERSION`、`infra/`。

## Tasks

### Task 1: 注销确认说明写到上架的插件

- OpenSpec tasks: 1.1–1.3
- Proves: sign-in-pages / 注销账号需二次确认 / 说明写到上架的插件、手机宽度不溢出
- Files: `apps/home/src/lib/i18n/{zh,en}.ts`、`apps/home/src/features/account/AccountPage.test.tsx`、`apps/home/e2e/account.spec.ts`
- Interfaces: 文案键 `deleteConfirmBody`（不改名）；e2e `COPY[locale].removePlugin: string`
- RED: 中英文逐字断言在批准的位置加入原句（见 specs delta 的场景）；`COPY` 加 `removePlugin`，在 `removeBlog` 之后断言。跑 `pnpm --dir apps/home exec vitest run src/features/account --maxWorkers=2`，预期中英文逐字断言失败。
- GREEN: 两个 `deleteConfirmBody` 插入原句，中文前后不加空格，英文句间一个空格。
- Verify: 上述 vitest 全部通过；`eslint .`、`tsc --noEmit`、`prettier --check .` 退出码 0；`openspec validate update-delete-warning-plugins --strict` 通过；`lockf -k -t 600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/account.spec.ts --grep 320px"` 通过。

## Review Focus

- 320px 下英文句中的 `mysecretary` 使说明换行后溢出 —— 320px 用例覆盖。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 1 |
| 1.3 | Task 1 |
