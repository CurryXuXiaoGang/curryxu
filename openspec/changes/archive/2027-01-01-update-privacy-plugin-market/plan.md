# 隐私政策和用户协议 V3.10 Implementation Plan

Spec: openspec/changes/update-privacy-plugin-market/
Execution: superpowers:subagent-driven-development 不派子代理（见 design.md D7：本工作者按 superpowers:test-driven-development 做）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 两份协议升到 V3.10，写清楚有道云笔记、外部服务、复盘归类和插件市场。

**Architecture:** 四份静态正文整份替换；版本号常量不变；测试按段落和表格行断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- 「绿灯 = `make check` 通过。」本机跑登录服务全部单元测试、lint、类型检查、格式检查、`apps/home` 协议测试和手册测试（任务书要求）；跑测试类命令时排锁，一个一个跑。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」（arch.md §4）。不加依赖。
- 正文取 `.superpowers/input/after-ten/`（owner 批准的那一份），逐字相同，不自己改；发现问题停下来报告。
- `LEGAL_VERSION` 仍是 `2027-01-01`。不改 `apps/home` 代码。
- 仓库公开：不写账号号码、本机路径、邮箱、密钥、没修的弱点，不对条款做法律判断。
- 不推送、不归档。

## Review Focus

1. 中英文意思对不上：按段对读新增的段落。
2. 正文与改后全文有出入：`cmp` 四份。
3. 断言命中了别的段落：按段首或表格第一格取唯一一处。
4. 「别人看不到什么」漏了例外（外部服务收得到密钥和内容）：单独断言。
5. 发布日与版本号不一致：`legal-content.test.ts` 钉住日期。

## Tasks

### Task 1: 协议 V3.10

- OpenSpec tasks: 1.1–1.4
- Proves: legal-documents / specs 里 ADDED 和 MODIFIED 的场景
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`
  - Modify: `infra/README.md`
- Interfaces: Consumes 测试文件已有的取段落、取表格行的辅助函数；Produces 无
- RED: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts`，只有 V3.10 的新断言和改过的断言失败
- GREEN: `cp .superpowers/input/after-ten/*.html apps/auth/src/legal/content/`
- Verify: 同 RED 命令全过；`cmp` 四份无输出；`pnpm --dir apps/auth exec vitest run test/unit`、`lint`、`typecheck` 退出码 0

- [x] **Step 1: 写测试**
- [x] **Step 2: 确认失败并记下条数**
- [x] **Step 3: 换正文**
- [x] **Step 4: 确认通过、`cmp`**
- [x] **Step 5: 提交** `feat(auth): 协议 V3.10 写清楚有道云笔记、外部服务、复盘归类和插件市场`
- [x] **Step 6: 改 `infra/README.md`**
- [x] **Step 7: 全部检查，写 verification.md，单独提交**

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 Step 1、2 |
| 1.2 | Task 1 Step 3–5 |
| 1.3 | Task 1 Step 6 |
| 1.4 | Task 1 Step 7 |
