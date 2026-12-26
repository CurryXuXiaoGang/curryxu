# Implementation Plan: update-privacy-support-mail

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development；每个 Task 走 superpowers:test-driven-development。

Spec: openspec/changes/update-privacy-support-mail/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 把 owner 同意的四份正文（补客服来信）发布到登录服务，并给 owner 一条清理 QQ 邮箱的手册步骤。

**Architecture:** 正文是 `apps/auth/src/legal/content/` 的四个 HTML，版本号只由 `LEGAL_VERSION` 决定。定稿已在 change 的 `drafts/`，实施时原样复制。

**Tech Stack:** NestJS、TypeScript、Vitest（testcontainers postgres:16.16）、Python unittest（手册测试）。

## Global Constraints

- 四份正文与 `openspec/changes/update-privacy-support-mail/drafts/` 逐字节一致，任何人不改正文里的字句（owner 已同意）。
- `LEGAL_VERSION` 为 `2026-12-27`，必须晚于 `2026-12-26`。
- 版本标签 `V3.1`。
- 「测试名包含 Requirement 或 Scenario 的名称。」（sdd-standard §4）
- 「测试不得访问真实的 AWS 资源、外部服务与 AI」（arch.md §2）
- 不运行 AWS 命令，不推送，命令里不用 `rm`；不手改 `openspec/specs/`。
- 文档里不写 owner 的邮箱地址、账号号码和密钥。
- 提交用 Conventional Commits，结尾带 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Review Focus

- 同意过 `2026-12-26` 的老账号：网页被要求重新同意一次，同意后不再要求；App 续期照常。（Task 1）
- 正文在主页净化后新增的段落和表格行不丢字。（Task 1，现有 `apps/home/src/features/legal/documents.test.ts`）
- 正文与 `drafts/` 有一个字节不同。（Task 1）
- 手册的清理做法让某封信超过政策承诺的期限。（Task 2）
- 政策描述与合并后的收信代码不符。（Task 3）

## Tasks

### Task 1: 发布四份正文与版本号

- OpenSpec tasks: 1.1、1.2、1.3
- Proves: legal-documents / 载明客服来信的处理（四个场景）、载明接收方与所在地（接收方表完整）、正文版本号一致
- Files:
  - Modify: `apps/auth/src/legal/content/{terms,privacy}.{zh,en}.html`、`apps/auth/src/legal/legal.service.ts:8`
  - Test: `apps/auth/test/unit/legal-content.test.ts`、`apps/auth/test/unit/legal-clauses.test.ts`、`apps/auth/test/integration/terms-agree.test.ts`
- Interfaces: Produces `LEGAL_VERSION = '2026-12-27'`，版本标签 `V3.1`。
- RED:
  - `legal-content`：两处 `（V3.0）` / `(V3.0)` 改为 `V3.1`；加 `it('正文版本号一致：版本号晚于上一版', () => expect(LEGAL_VERSION > '2026-12-26').toBe(true))`。
  - `legal-clauses`：接收方名单在亚马逊云科技后加 `腾讯` / `Tencent`，测试名「七个」改「八个」；腾讯行第四格含 `中国境内` / `mainland China`；新增 `describe('载明客服来信的处理：…')`，四个场景的断言字符串逐字取自 `specs/legal-documents/spec.md`（含「不含」类：`待定`、`TO BE DECIDED`）。
  - `terms-agree`（沿用该文件与 `session.test.ts` 现有写法）：账号同意版本写死 `2026-12-26`，网页登录返回 `terms_required`，网页同意当前版本后返回 `active`；同样的账号用 App 登录后续期返回 200。
  - 预期失败：版本标签、版本号晚于上一版、接收方数量、客服来信字符串、`2026-12-26` 账号被判为已同意。
- GREEN: 用 `cp` 把 `drafts/` 四个文件复制到 `content/`；常量改为 `2026-12-27`。
- Verify:
  - `pnpm --dir apps/auth exec vitest run`，全部通过。
  - `for f in terms privacy; do for l in zh en; do cmp openspec/changes/update-privacy-support-mail/drafts/$f.$l.html apps/auth/src/legal/content/$f.$l.html; done; done`，无输出。
  - `pnpm --dir apps/home exec vitest run src/features/legal`、`pnpm --dir apps/auth lint`、`pnpm --dir apps/auth typecheck`，全部通过。
- Commit: `feat(auth): 协议补客服来信（V3.1）`

### Task 2: 手册与发布步骤

- OpenSpec tasks: 1.4
- Proves: legal-documents / 载明客服来信的处理（QQ 邮箱副本的期限做得到）
- Files:
  - Modify: `infra/README.md`（「收信转发」一节，`### 停用与撤销` 之前加 `### 每年清一次 QQ 邮箱`）、`apps/auth/README.md`（「发布新版协议」里写死的 `V3.0` 改为现行标签 `V3.1`）
  - Test: `infra/tests/test_readme.py`
- Interfaces: Consumes Task 1 的 `V3.1`。
- RED: 新增 `test_mail_yearly_cleanup`（docstring「载明客服来信的处理：QQ 邮箱每年清理」），在「收信转发」一节里断言含 `每年清一次`、`已发送`、`已删除`、`1 年`。预期因缺少小节而失败。
- GREEN: 小节写 owner 要做的动作：收件箱、「已发送」、「已删除」三处都删。每年清一次，两次之间不超过 12 个月；处理完的客服来信和回信全部删，未处理完的留着（design.md D15）。
- Verify: `make infra-check`，通过。
- Commit: `docs(infra): 每年清一次 QQ 邮箱里的客服来信`

### Task 3: 按合并后的收信代码复核正文

- OpenSpec tasks: 2.1
- Proves: legal-documents / 载明客服来信的处理
- Files:
  - Create: `openspec/changes/update-privacy-support-mail/verification.md`（「## Implementation Evidence」下记复核表）
  - 只读: `infra/mail/index.js`、`infra/cfn/mail.yaml`、`infra/README.md`
- Interfaces: Consumes Task 1 的正文。
- RED / GREEN: 纯文档复核，不适用 TDD；替代验证是逐句对照并给出代码行号。
- Verify: 复核表每行含「正文说法 / 依据（文件:行）/ 结论」；覆盖保存期限、不转发的情形、只发通知的情形、日志内容、防重记录、加密、接收与转发地点。发现不符时只报告，不改正文。
- Commit: `docs(spec): 记录客服来信正文复核`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 1 |
| 1.3 | Task 1 |
| 1.4 | Task 2 |
| 2.1 | Task 3 |
