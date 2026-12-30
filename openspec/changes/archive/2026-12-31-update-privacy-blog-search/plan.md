# Implementation Plan: update-privacy-blog-search

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。步骤用复选框跟踪。

Spec: openspec/changes/update-privacy-blog-search/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 发布前把隐私政策升到 V3.5，写明博客搜索的词怎样记录。

**Architecture:** 四份静态正文整份替换，版本号改一个常量，测试按段落断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- 「绿灯 = `make check` 通过。」本机只跑登录服务的单元测试、lint、类型检查和格式检查（单元测试的全局准备需要 Docker）；全量检查交给 GitHub。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」（arch.md §4）。不加依赖。
- 正文取 `.superpowers/input/after/`，逐字相同，一个字不自己改；发现问题停下来报告。
- `LEGAL_VERSION` = `2026-12-31`。
- 不改登录服务逻辑、主页、数据库，不动任务之外的过时文字。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱、没修的弱点，不对条款做法律判断。
- 提交用 Conventional Commits，作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。不推送、不开 PR、不合并、不发布。

## Review Focus

1. 中英文意思对不上（第（十一）项的搜索说明）：评审者逐句对读。
2. 正文与改后全文有出入：`cmp` 四份。
3. 版本号与 V3.4 同天导致旧账号不被要求重新同意：测试断言 `LEGAL_VERSION > '2026-12-29'`。
4. 历史版本列表漏掉 V3.4：随 `cmp` 核对。
5. 发布日不是 `LEGAL_VERSION`：`infra/README.md` 写明发布前要改。

## Tasks

### Task 1: 协议 V3.5

- OpenSpec tasks: 1.1、1.2、1.3、2.1
- Proves: legal-documents / 载明访问日志记录网址（两个场景）；载明博客的数据处理（搜索的词怎样记录、从搜索结果页登录）；载明当前版本的主要变化（两个场景）；正文版本号一致
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/unit/legal-content.test.ts`
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`、`apps/auth/src/legal/legal.service.ts:8`
  - Modify: `infra/README.md`、`docs/contracts/login.md:3`
- Interfaces: Consumes 测试文件已有的 `html`、`paragraph`、`contains`、`lacks`；Produces 无

- [ ] **Step 1: 写失败的测试**
  - `legal-clauses.test.ts`：把 `describe('载明本次更新的主要变化')` 改名为「载明当前版本的主要变化」，用例名用场景名，字符串换成 spec 里 V3.5 的值。
  - 追加「载明访问日志记录网址」两个场景和「载明博客的数据处理」两个新场景的中英文断言。第（八）项的段落标记：`（八）日志和网络信息` / `(8) Logs and network information`；第（十一）项的搜索段：`和访问其他网站一样` / `As with any website`。字符串以 spec 为准。
  - `legal-content.test.ts`：`（V3.4）`/`(V3.4)` 改 V3.5；日期用例改为 `LEGAL_VERSION > '2026-12-29'` 且 `toBe('2026-12-31')`，删掉过时的注释。
- [ ] **Step 2: 确认失败**
  - Run: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts`
  - Expected: 新增和改过的断言失败（正文里还没有这些字句，版本仍是 2026-12-29），其余通过。
- [ ] **Step 3: 实现**
  - `cp .superpowers/input/after/*.html apps/auth/src/legal/content/`
  - `legal.service.ts`：`export const LEGAL_VERSION = '2026-12-31'`
- [ ] **Step 4: 确认通过**
  - 同 Step 2 的命令，全过；`for f in .superpowers/input/after/*.html; do cmp "$f" "apps/auth/src/legal/content/$(basename "$f")"; done` 无输出。
- [ ] **Step 5: 文档**
  - `infra/README.md`：V3.4 那段补「已于 2026-12-29 22:11 上线」；其后加一段「协议 V3.5（博客搜索的词怎样记录，`update-privacy-blog-search`）」：只用 `release-auth`，不用发网页，没有数据库迁移；`LEGAL_VERSION` 现为 `2026-12-31`，必须等于实际发布日，不是就先改它（连同测试里的日期断言）并合进 `main`；发布后如果退回上一版，网页上已同意新版的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。
  - `docs/contracts/login.md` 第 3 行：第 7 版的「**尚未发布上线**」改成「已于 2026-12-29 22:11 发布上线」。
- [ ] **Step 6: 整体检查**
  - `pnpm --dir apps/auth exec vitest run test/unit`、`pnpm --dir apps/auth lint`（含 `prettier --check`）、`pnpm --dir apps/auth typecheck`，退出码都是 0。
- [ ] **Step 7: Commit** `feat(auth): 隐私政策 V3.5 说明博客搜索的词怎样记录`

## tasks.md → Plan Task

| tasks.md | Plan |
|---|---|
| 1.1 | Task 1 Step 1、2 |
| 1.2 | Task 1 Step 3、4 |
| 1.3 | Task 1 Step 5 |
| 2.1 | Task 1 Step 6 |
