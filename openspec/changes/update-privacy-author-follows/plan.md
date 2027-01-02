# 隐私政策和用户协议 V3.14 Implementation Plan

Spec: openspec/changes/update-privacy-author-follows/
Execution: superpowers:subagent-driven-development 不派子代理（见 design.md D6：本工作者按 superpowers:test-driven-development 做）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 两份协议升到 V3.14，注销提示加上「关注」。

**Architecture:** 四份静态正文整份替换，版本日期常量改一处，两条界面文案改几个字，测试按段落和表格行断言。

**Tech Stack:** NestJS 静态协议正文、React、Vitest。

## Global Constraints

- 本机跑两个应用的全部单元测试、lint、类型检查、格式检查和 `apps/home` 构建体积；不跑 `make check`、`make e2e`。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 正文取 `.superpowers/input/`，逐字相同，不自己改。
- `LEGAL_VERSION` 是 `2027-01-03`。
- 仓库公开：不写账号号码、本机路径、邮箱、密钥、没修的弱点，不对条款做法律判断。
- 不推送、不合并、不发布、不归档。

## Review Focus

1. 正文与改后全文有出入：`cmp` 四份。
2. 断言命中了别的段落：按段首或表格第一格取唯一一处。
3. 新正文与仍在的旧要求矛盾：全部旧断言一起跑。

## Tasks

### Task 1: 协议 V3.14 与注销提示

- OpenSpec tasks: 1.1–1.3
- Proves: legal-documents 里 ADDED 和 MODIFIED 的场景；sign-in-pages「说明写到博客的内容」
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`、`apps/home/src/features/account/AccountPage.test.tsx`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`、`apps/auth/src/legal/legal.service.ts`
  - Modify: `apps/home/src/lib/i18n/{zh,en}.ts`、`infra/README.md`
- Interfaces: Consumes 测试文件已有的取段落、取表格行的辅助函数；Produces 无
- RED: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` 与 `pnpm --dir apps/home exec vitest run src/features/account/AccountPage.test.tsx`
- GREEN: `cp .superpowers/input/{privacy,terms}.{zh,en}.html apps/auth/src/legal/content/`，改 `LEGAL_VERSION` 和两条文案
- Verify: 同 RED 命令全过；`cmp` 四份无输出

- [ ] **Step 1: 写测试**
- [ ] **Step 2: 确认失败并记下条数**
- [ ] **Step 3: 换正文、改日期、改文案**
- [ ] **Step 4: 确认通过、`cmp`**
- [ ] **Step 5: 提交** `feat: 协议 V3.14 写清楚博客关注作者`
- [ ] **Step 6: 改 `infra/README.md`，单独提交**

### Task 2: 偶尔失败的标题断言

- OpenSpec tasks: 1.4
- Proves: 无规格变化（design.md D7）
- Files: Modify `apps/home/src/features/admin/AdminPage.test.tsx`
- Interfaces: 无
- RED: 偶发（main 上见过一次 `expected 'curryxu' to be '后台 - curryxu'`），不强行复现
- GREEN: 标题和 `lang` 两句放进 `await waitFor(...)`
- Verify: 该文件连跑 20 遍都通过

- [ ] **Step 1: 改断言，连跑 20 遍，单独提交**

### Task 3: 全部检查

- OpenSpec tasks: 1.5
- Proves: 全部
- Files: Create `openspec/changes/update-privacy-author-follows/verification.md`
- Interfaces: 无
- RED: 无
- GREEN: 无
- Verify: 各项退出码 0

- [ ] **Step 1: 跑检查，写 verification.md，单独提交**

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1–1.3 | Task 1 |
| 1.4 | Task 2 |
| 1.5 | Task 3 |
