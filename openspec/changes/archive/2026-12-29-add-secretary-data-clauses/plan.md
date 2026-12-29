# Implementation Plan: add-secretary-data-clauses

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。步骤用复选框跟踪。

Spec: openspec/changes/add-secretary-data-clauses/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 隐私政策载明我的秘书的客户端错误信息和使用记录，仍是 V3.3，和 PR 31 一起发布。

**Architecture:** 只改 `apps/auth/src/legal/content/` 的四份静态正文，测试按段落与表格行断言。

**Tech Stack:** NestJS 静态协议正文、Vitest。

## Global Constraints

- 开工条件：owner 已确认条款文字（待办 107）。没确认就停下来问协调者。
- 「绿灯 = `make check` 通过。」端到端是 `make e2e`（arch.md §2）。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」（arch.md §4）。不加依赖。
- 正文逐字照 design.md「条款改动」，一个字不自己改；发现问题停下来告诉协调者。
- `LEGAL_VERSION` 不改。不改接口、页面、数据库。
- 仓库公开：不写 AWS 账号号码、密钥和没修的弱点。
- 提交用 Conventional Commits；一个 change 一个 PR。
- 全量检查和端到端在 GitHub 上跑；本机只跑登录服务的单元测试、lint、类型检查和格式检查（单元测试的全局准备会起 PostgreSQL 容器，需要 Docker）。

## Review Focus

测试没覆盖、最可能出事的几处：

1. 正文某句被改写或漏掉半句：人读时应与 design.md 逐字一致（Task 1 Step 4 用脚本比对）。
2. 中英文意思对不上（尤其（八）和（十四）项）：评审者逐句对读。
3. PR 31 之后又改过这四份正文：合 `main` 有冲突时，两边的句子都要保留，重跑比对与测试。
4. 发布日不是 `LEGAL_VERSION`：按 design.md Migration Plan 处理，不能照发。
5. PR 31 已单独发布：走 V3.4 备用路线，不能沿用 V3.3。

## Tasks

### Task 1: 测试与四份正文

- OpenSpec tasks: 1.1、1.2
- Proves: legal-documents / 载明客户端错误信息（四个场景）；载明使用记录（四个场景）
- Files:
  - Modify: `apps/auth/test/unit/legal-clauses.test.ts`（末尾追加）
  - Modify: `apps/auth/src/legal/content/{privacy,terms}.{zh,en}.html`
- Interfaces:
  - Consumes：该测试文件已有的 `html`、`paragraph`、`row`、`recipients`、`retention`、`contains`
  - Produces：无

- [ ] **Step 1: 写失败的测试**（在文件末尾追加，代码由实施的会话写）

决定如下：

- 取段落用现有的 `paragraph(html(type, language), 标记)`；取表格行用 `row(recipients(language), 首格)`、`row(retention(language), 首格)`；断言用 `contains`。不查全文。
- 要断言的字符串以本 change 的 `specs/legal-documents/spec.md` 为准，中英文都断言，落在下表对应的那一处。
- 测试名带上 Requirement 和 Scenario：`describe` 写成「<Requirement>：<Scenario>」，其中每一处定位一个用例，用例名写下表的「位置」。

段落（隐私政策，另有说明的除外）：

| 位置 | 中文标记 | 英文标记 |
|---|---|---|
| 设备暂存（一（二）末段） | `手机 App 不使用 Cookie` | `The mobile app does not use cookies` |
| 日志和限流（一（八）） | `（八）日志和网络信息` | `(8) Logs and network information` |
| 使用记录开头段（一（十四）） | `（十四）使用记录` | `(14) Usage records` |
| 打开和浏览条 | `1. 打开和浏览` | `1. Opening and browsing` |
| 聊天条 | `2. 聊天` | `2. Chat` |
| 任务和日历条 | `3. 任务和日历` | `3. Tasks and calendar` |
| 插件条 | `4. 插件：` | `4. Plugins:` |
| 充值点数和反馈条 | `5. 充值、点数和反馈` | `5. Top-ups, points, and feedback` |
| 使用记录结尾段 | `我们用密钥把您的用户编号` | `we use a secret key to turn your user ID` |
| 一（十五） | `（十五）我们不收集` | `(15) We do not collect` |
| 用途（二（三）） | `（三）安全、运维` | `(3) Security, operations` |
| 法律依据（二（四）） | `（四）法律依据` | `(4) Legal bases` |
| 跨境传输（三（二）） | `（二）跨境传输` | `(2) International transfers` |
| 公开说明（四（二）） | `（二）意见反馈和错误日志会公开` | `(2) Feedback and error logs are made public` |
| 自助途径（五（八）） | `（八）自助途径` | `(8) Self-service` |
| 隐私政策主要变化 | `本次更新（` | `Main changes in this update` |
| 用户协议主要变化（`terms`） | `本次更新（` | `Main changes in this update` |

表格行（按首格开头匹配）：

| 位置 | 取法 | 中文首格 | 英文首格 |
|---|---|---|---|
| GitHub 行 | `recipients` | `GitHub` | `GitHub` |
| 亚马逊云科技行 | `recipients` | `亚马逊云科技` | `Amazon Web Services` |
| 服务日志行 | `retention` | `服务日志` | `Service logs` |
| 使用记录行 | `retention` | `使用记录（我的秘书）` | `Usage records (mysecretary)` |

每个场景用哪几处：

| Requirement / Scenario | 位置 |
|---|---|
| 载明客户端错误信息 / 发送的内容和不含的内容 | 日志和限流 |
| 载明客户端错误信息 / 暂存与限流 | 设备暂存、日志和限流 |
| 载明客户端错误信息 / 公开和接收方 | 用途、跨境传输、公开说明、GitHub 行、亚马逊云科技行 |
| 载明客户端错误信息 / 保存期限和主要变化 | 服务日志行、隐私政策主要变化、用户协议主要变化 |
| 载明使用记录 / 记什么和怎么关 | 使用记录开头段、打开和浏览条、聊天条、任务和日历条、插件条、充值点数和反馈条、使用记录结尾段 |
| 载明使用记录 / 查询单个账号留下的记录 | 使用记录结尾段 |
| 载明使用记录 / 暂存和保存期限 | 设备暂存、使用记录行 |
| 载明使用记录 / 用途、依据、权利和接收方 | 用途、法律依据、自助途径、亚马逊云科技行、隐私政策主要变化、一（十五） |

- [ ] **Step 2: 确认失败**

Run: `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts`
Expected: 两组新用例 FAIL（「应当恰好 1 处，实际 0 处」或 `toContain` 不符），其余 PASS

- [ ] **Step 3: 改四份正文**：按 design.md「条款改动」逐条用「改为」替换「原文」（隐私政策 16 处、用户协议 1 处，中英文各一遍）。

- [ ] **Step 4: 确认逐字一致并通过**。协调者在任务书里给的改后全文目录记为 `$AFTER`。

Run: `diff -r "$AFTER" apps/auth/src/legal/content`
Expected: 无输出。目录已不在，或合 `main` 带来别的改动时，改为用 `git diff 154ec3b -- apps/auth/src/legal/content` 逐条对 design.md

Run: `pnpm --dir apps/auth exec prettier --write test/unit/legal-clauses.test.ts && pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: 提交**：`feat(auth): 隐私政策载明客户端错误信息和使用记录`

### Task 2: 版本说明与整体检查

- OpenSpec tasks: 1.3、2.1
- Proves: 全部场景随 GitHub 上的全量检查再证明一次
- Files:
  - Modify: `infra/README.md`（「协议 V3.3」那一段）
- Interfaces: 无

- [ ] **Step 1: 改说明**。整段换成：

```markdown
**协议 V3.3（账号语言和秘书数据条款，`add-account-language`、`add-secretary-data-clauses`）**：两个 PR 都合进 `main` 后一起发，本次用 `release-all`。`LEGAL_VERSION` 现为 `2026-12-29`，发布日期不同就先改它并合进 `main`。如果前者已单独发布，条款改走 V3.4，改哪几处见后者 `design.md` 的 Migration Plan。
```

Run:

```bash
p=$(grep '^\*\*协议 V3\.3' infra/README.md)
for s in add-account-language add-secretary-data-clauses 2026-12-29 V3.4 'Migration Plan'; do printf '%s' "$p" | grep -qF -- "$s" || echo "缺 $s"; done
```

Expected: 无输出

- [ ] **Step 2: 本机检查与 GitHub 全量检查**

Run: `pnpm --dir apps/auth exec vitest run test/unit`
Expected: 全部 PASS

Run: `pnpm --dir apps/auth run typecheck && pnpm --dir apps/auth run lint`（`lint` 含 `prettier --check`）
Expected: 退出码 0

全量检查与端到端：按协调者的安排推送后，看 GitHub 上本分支 PR 的 `check`（`make check`）和 `e2e`（`make e2e`）两个作业。
Expected: 两个都通过

- [ ] **Step 3: 记证据并提交**：命令与输出摘要写进本 change 的 `verification.md`；`docs: 说明 V3.3 含秘书数据条款`。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 1 |
| 1.3 | Task 2 |
| 2.1 | Task 2 |
