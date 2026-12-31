# 隐私政策和用户协议 V3.7 Implementation Plan

Spec: openspec/changes/update-privacy-blog-interactions/
Execution: superpowers:subagent-driven-development 不派子代理（见 design.md D8：本工作者自己按 superpowers:test-driven-development 做）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 两份协议升到 V3.7，写明博客的互动和多人写作。

**Architecture:** 四份静态正文整份替换；版本号常量不动；测试按段落和表格行断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- 「绿灯 = `make check` 通过。」本机跑登录服务全部单元测试、lint、类型检查、格式检查和 `apps/home` 协议测试（任务书要求）。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」（arch.md §4）。不加依赖。
- 正文取 `.superpowers/input/after/`，逐字相同，不自己改；发现问题停下来报告。
- `LEGAL_VERSION` 仍为 `2026-12-31`。不改 `apps/home` 代码。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱、密钥、没修的弱点，不对条款做法律判断；提到博客仓库只写仓库内文件路径。
- 提交作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。不推送、不归档。

## Review Focus

1. 中英文意思对不上：评审者按段对读新增的段落。
2. 正文与改后全文有出入：`cmp` 四份。
3. 旧说法在四份里任一处还在（没有评论、没有读者账号数据、先更新本政策）：测试查全部四份。
4. 断言命中了别的段落：测试按段首或表格第一格取唯一一处。
5. 今天上不了线而日期没改：`legal-content.test.ts` 钉住日期。

## Tasks

### Task 1: 协议 V3.7

- OpenSpec tasks: 1.1–1.4
- Proves: legal-documents / specs 里 ADDED 与 MODIFIED 的全部场景
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`
  - Modify: `infra/README.md`
- Interfaces: Consumes 测试文件已有的 `html`、`paragraph`、`row`、`retention`、`recipients`、`contains`、`lacks`、`deletionClauses`、`blogPart`；Produces 无
- RED: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts`，只有 V3.7 的新断言和改过的断言失败
- GREEN: `cp .superpowers/input/after/*.html apps/auth/src/legal/content/`
- Verify: 同 RED 命令全过；`for f in .superpowers/input/after/*.html; do cmp "$f" "apps/auth/src/legal/content/$(basename "$f")"; done` 无输出；`pnpm --dir apps/auth exec vitest run test/unit`、`pnpm --dir apps/auth lint`、`pnpm --dir apps/auth typecheck` 退出码 0

- [x] **Step 1: 写测试**
- [x] **Step 2: 确认失败并记下条数**
- [x] **Step 3: 换正文**
- [x] **Step 4: 确认通过、`cmp`**
- [x] **Step 5: 提交** `feat(auth): 协议 V3.7 写明博客的互动和多人写作`
- [x] **Step 6: 加 `infra/README.md` 的 V3.7 一段**
- [x] **Step 7: 全部检查，写 verification.md，单独提交**

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 Step 1、2 |
| 1.2 | Task 1 Step 3–5 |
| 1.3 | Task 1 Step 6 |
| 1.4 | Task 1 Step 7 |
