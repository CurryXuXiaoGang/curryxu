# 隐私政策和用户协议 V3.13 Implementation Plan

Spec: openspec/changes/update-privacy-yinxiang-notes/
Execution: superpowers:subagent-driven-development 不派子代理（见 design.md D7：本工作者按 superpowers:test-driven-development 做）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 两份协议升到 V3.13，写清楚「印象笔记」插件。

**Architecture:** 四份静态正文整份替换，版本日期常量改一处，测试按段落和表格行断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- 本机跑登录服务全部单元测试（`--maxWorkers=2`）、lint、类型检查、格式检查和 `apps/home` 协议测试；不跑 `make check`、`make e2e`。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 正文取 `.superpowers/input/after/`，逐字相同，不自己改。
- `LEGAL_VERSION` 是 `2027-01-02`。
- 仓库公开：不写账号号码、本机路径、邮箱、密钥、没修的弱点，不对条款做法律判断。
- 不推送、不合并、不发布、不归档。

## Review Focus

1. 正文与改后全文有出入：`cmp` 四份。
2. 断言命中了别的段落：按段首或表格第一格取唯一一处。
3. 新正文与仍在的旧要求矛盾：全部旧断言一起跑。

## Tasks

### Task 1: 协议 V3.13

- OpenSpec tasks: 1.1–1.4
- Proves: legal-documents / specs 里 ADDED 和 MODIFIED 的场景
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`、`apps/auth/src/legal/legal.service.ts`
  - Modify: `infra/README.md`
- Interfaces: Consumes 测试文件已有的取段落、取表格行的辅助函数；Produces 无
- RED: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts --maxWorkers=2`
- GREEN: `cp .superpowers/input/after/*.html apps/auth/src/legal/content/`，改 `LEGAL_VERSION`
- Verify: 同 RED 命令全过；`cmp` 四份无输出；全部单元测试、lint、typecheck、format 退出码 0

- [x] **Step 1: 写测试**
- [x] **Step 2: 确认失败并记下条数**
- [x] **Step 3: 换正文、改日期**
- [x] **Step 4: 确认通过、`cmp`**
- [x] **Step 5: 提交** `feat(auth): 协议 V3.13 写清楚印象笔记插件`
- [x] **Step 6: 改 `infra/README.md`**
- [x] **Step 7: 全部检查，写 verification.md，单独提交**

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 Step 1、2 |
| 1.2 | Task 1 Step 3–5 |
| 1.3 | Task 1 Step 6 |
| 1.4 | Task 1 Step 7 |
