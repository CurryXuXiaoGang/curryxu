# 隐私政策和用户协议 V3.6 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。步骤用复选框跟踪。

Spec: openspec/changes/update-privacy-secretary-features/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 两份协议升到 V3.6，写明三个新功能和几处网页版。

**Architecture:** 四份静态正文整份替换；版本号常量不动；测试按组、按段落断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- **开工条件**：design.md 的「批准记录」已写 owner 批准。没批准就停下。只批准部分组时，先按 design.md「只批准部分组时」收窄规格、测试和改后全文。
- 「绿灯 = `make check` 通过。」本机只跑两个协议测试文件、lint、类型检查、格式检查。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」（arch.md §4）。不加依赖。
- 正文取 `.superpowers/input/after/`，逐字相同，不自己改；发现问题停下来报告。
- `LEGAL_VERSION` 仍为 `2026-12-31`。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱、密钥、没修的弱点，不对条款做法律判断；提到秘书仓库只写仓库内文件路径。
- 提交作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。不推送、不开 PR、不合并、不发布、不归档。

## Review Focus

1. 中英文意思对不上（发给 DeepSeek 的清单、交给支付宝的清单）：评审者逐句对读。
2. 正文与改后全文有出入：`cmp` 四份。
3. 上线日变了而版本号、历史版本里 V3.5 的日期没改：`legal-content.test.ts` 钉住两个日期。
4. 只批准部分组时主要变化里跨组的句子还提到去掉的功能：评审者按 design.md 的表核对。
5. 别处还留着只写 App 的旧说法：评审者在四份正文里搜「App 内」「我的」「按住」。

## Tasks

### Task 1: 协议 V3.6

- OpenSpec tasks: 1.1–1.5
- Proves: legal-documents / design.md Test Strategy 所列全部场景
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`
  - Check: `infra/README.md` 的 V3.6 一段
- Interfaces: Consumes 测试文件已有的 `html`、`paragraph`、`row`、`recipients`、`retention`、`contains`、`lacks`、`bilingual`；Produces 无

- [ ] **Step 1: 测试**　断言已随规划写好（工作区里未提交的两个测试文件改动）；不在时按 specs 的场景重写。
- [ ] **Step 2: RED**
  - Run: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts`
  - Expected: V3.6 和六组的断言失败，其余通过。
- [ ] **Step 3: GREEN**　`cp .superpowers/input/after/*.html apps/auth/src/legal/content/`
- [ ] **Step 4: Verify**　同 Step 2，全过；`for f in .superpowers/input/after/*.html; do cmp "$f" "apps/auth/src/legal/content/$(basename "$f")"; done` 无输出。
- [ ] **Step 5: 检查**　`pnpm --dir apps/auth lint`（含 `prettier --check`）、`pnpm --dir apps/auth typecheck` 退出码 0；`infra/README.md` 的日期等于 `LEGAL_VERSION`。
- [ ] **Step 6: Commit** `feat(auth): 协议 V3.6 写明复盘建议、网页版充值和按周练习`

## tasks.md → Plan Task

| tasks.md | Plan |
|---|---|
| 1.1 | Global Constraints 开工条件 |
| 1.2 | Task 1 Step 1、2 |
| 1.3 | Task 1 Step 3、4 |
| 1.4 | Task 1 Step 5 |
| 1.5 | Task 1 Step 4、5 |
