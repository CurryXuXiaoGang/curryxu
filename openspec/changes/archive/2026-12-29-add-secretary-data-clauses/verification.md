# Verification: add-secretary-data-clauses

## Implementation Evidence

- 时间：2026-12-29 08:01（+0800）
- 代码提交：`294b535`（测试与四份正文）；`infra/README.md` 在 `e7fff6c`；分支头 `cdd4ca0`（推送的就是它，草稿 PR 36）。

### 命令与结果

以下在 `cdd4ca0` 上由实施的会话重跑（本机命令逐条排队运行）。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 个文件、467/467 通过，退出码 0 |
| `pnpm --dir apps/auth run typecheck`（`tsc --noEmit`） | 退出码 0 |
| `pnpm --dir apps/auth run lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `diff -r <改后全文目录> apps/auth/src/legal/content` | 无输出，四份逐字相同 |
| plan.md Task 2 的 `grep` 检查（`infra/README.md` V3.3 段） | 无输出（五个字符串都在） |
| `openspec validate add-secretary-data-clauses --strict` | 通过 |
| RED 复现：四份正文临时换回 `e353c75` 的版本，跑 `vitest run test/unit/legal-clauses.test.ts`，随后换回 | 27 失败、123 通过（失败数等于新增用例数）；换回后工作区干净 |
| GitHub 上 `check`（`make check`）、`e2e`（`make e2e`） | PR 36、`cdd4ca0`：通过（运行 52412970391，见下节） |

本机没有运行 `make check`、`make e2e`、集成测试和构建，按任务安排交给 GitHub。

### Scenario → 测试覆盖

测试都在 `apps/auth/test/unit/legal-clauses.test.ts`，`describe` 名即「Requirement：Scenario」，中英文都断言。

| Requirement | Scenario | describe |
|---|---|---|
| 载明客户端错误信息 | 发送的内容和不含的内容 | `载明客户端错误信息：发送的内容和不含的内容` |
| 载明客户端错误信息 | 暂存与限流 | `载明客户端错误信息：暂存与限流` |
| 载明客户端错误信息 | 公开和接收方 | `载明客户端错误信息：公开和接收方` |
| 载明客户端错误信息 | 保存期限和主要变化 | `载明客户端错误信息：保存期限和主要变化` |
| 载明使用记录 | 记什么和怎么关 | `载明使用记录：记什么和怎么关` |
| 载明使用记录 | 查询单个账号留下的记录 | `载明使用记录：查询单个账号留下的记录` |
| 载明使用记录 | 暂存和保存期限 | `载明使用记录：暂存和保存期限` |
| 载明使用记录 | 用途、依据、权利和接收方 | `载明使用记录：用途、依据、权利和接收方` |

### 基线自检（按 design.md 的 Baseline Compliance 表）

| 基线条款 | 依据 | 结论 |
|---|---|---|
| arch.md §2 绿灯与端到端 | 见上表 GitHub 一行 | 符合 |
| arch.md §3 分层与接口 | `git diff --stat 154ec3b HEAD -- apps infra`：四份静态正文、一个测试文件、`infra/README.md` | 符合 |
| arch.md §4 编码 | 新增测试行里没有 `any`；`package.json`、锁文件无改动；类型检查、lint 通过 | 符合 |
| arch.md §5 测试分层与可追溯 | 上面的覆盖表 | 符合 |
| arch.md §6 NFR | 不涉及代码路径 | 不适用 |
| arch.md §7 账号与隐私 | 政策先载明，功能后上线 | 符合 |
| arch.md §8 发布与回滚 | design.md D3、Migration Plan；`legal.service.ts` 无改动 | 符合 |
| docs/baseline/design.md | 不改界面 | 不适用 |
| prod.md BR-8、AC-5 | 删除：关开关或注销；导出：按隐私政策五（四）提出请求 | 符合 design.md |
| prod.md AC-1 至 AC-4、AC-6 | 没有新功能、接口或页面 | 不适用 |

### 评审

Task 1、Task 2 各由没参与实施的子 Agent 评审通过，没有 Critical 或 Important。整支评审指出 design.md 两处说明要改、发布日顺延的做法漏了测试断言，已改（D11）并复审通过。

## OpenSpec Verify

- 时间：2026-12-29 08:15（+0800）
- 被核对的提交：`fbd1ecc`（代码头 `cdd4ca0`，之后只有文档提交）；范围是 `154ec3b` 之后本 change 的改动
- 新上下文，没有参与实现

### Summary

| Dimension | Status |
|---|---|
| Completeness | 4/4 tasks；2 条 ADDED 需求都有实现 |
| Correctness | 2/2 需求、8/8 场景有测试证明 |
| Coherence | 正文与 design.md 一致；Migration Plan 备用路线有 1 处对不上（W1） |

### 核对做法与结果

| 项 | 做法 | 结果 |
|---|---|---|
| 四份正文 | 与协调者给的改后全文目录 `diff -r` | 无输出 |
| design.md「条款改动」 | 脚本把 34 处替换套到 `154ec3b` 的四份正文上，与现文件比对 | 四份都相同 |
| 中英文 | 通读两种语言的隐私政策，逐句对读本次改动处（重点第一（八）、（十四）项） | 没有发现意思不同之处 |
| 未改条款 | 通读隐私政策中英文和中文用户协议，英文用户协议按关键词查 | 按任务要求，对条款的法律判断不写进本文件 |
| Scenario → 测试 | 按 spec（不是按测试代码）抄出 88 处「段落或表格行 + 字符串」，逐处只在那一段、那一行里删掉，跑两个协议测试，用 `git checkout` 还原 | 基线 177/177 通过；88 处删改全部使同名 Scenario 的用例失败；结束后工作区干净 |
| 第一（二）项末段 | 对照秘书仓库 `cb1735a` 的 App 与网页代码（只读）：暂存、7 天清理、原始记录取出后删除、关开关、退出、注销 | 一致 |
| Migration Plan：当天发布 | `git merge-tree` 试合 `origin/main`；发布工作流里有 `release-all`、`rollback-auth` | 试合无冲突 |
| Migration Plan：改发布日 | 临时改 `LEGAL_VERSION` 为 2026-12-30 | 只改版本号时 1 条日期断言失败；连断言一起改后 177/177 |
| Migration Plan：备用路线 V3.4 | 按第 1–6 步临时改正文和测试（第 7、8 步只读） | 175/176，1 条失败（W1） |
| 本机检查 | `vitest run test/unit`；`typecheck`；`lint`；`openspec validate --strict` | 467/467；退出码 0；退出码 0；通过 |
| GitHub | `gh pr checks 36`、`gh run view 52412970391` | `cdd4ca0` 上 `check`、`e2e`、`security`、`sdd-check` 通过，第 1 次运行 |

没有运行发布命令。备用路线没有实际发布过，第 7 步的规格增量和新测试没有试写。

### CRITICAL

无。

### WARNING

- **W1 备用路线第 5 步的英文句子过不了本 change 自己的测试**（design.md:544）。写的是 `mysecretary usage records and client error information`，规格场景「保存期限和主要变化」和 `legal-clauses.test.ts` 要求 `usage records, and client error information`（多一个逗号）。照做会有 1 条用例失败。只影响改走 V3.4 的情况。建议：在 design.md 那句补上逗号。处理结论：已改（`9e7c976`，协调者定）；按改后的句子重跑第 1–6 步，176/176 通过。

### SUGGESTION

- **S1 有些新增分句没有测试守着**：删掉后两个协议测试仍全过，例如第一（二）项「取出……再删除这份原始记录，它不会发给我们」和「您关闭『使用数据统计』，或者……退出登录、注销账号时……从设备上删除」、第一（八）项「客户端错误信息同样可能被整理成公开 Issue」、第一（十四）项五条里的多数分句。8 个场景没有要求它们，改正文时靠逐字比对和评审。建议：要加的话先在规格场景里补字符串。处理结论：已改（`9e7c976`，协调者定）。三个场景补了对用户的承诺（原始记录不发给我们、关统计或退出或注销时清除、错误信息可能公开）及中英文断言，6 处逐一删掉对应句子，同名场景的用例都失败，还原后 177/177。第一（十四）项五条里其余分句：接受，原因是逐字比对已经够了。
- **S2 `infra/README.md` 的 V3.3 段只说改 `LEGAL_VERSION`**：`legal-content.test.ts` 里写死了日期，只改版本号 CI 会失败；design.md 的 Migration Plan 已写明要同步改。建议：README 那句补「和测试里的日期断言」。处理结论：已改（`9e7c976`，协调者定）。

### Final Assessment

没有 CRITICAL，1 个 WARNING，2 个 SUGGESTION，三条都已处理。可以归档；归档仍排在 `add-account-language` 之后。PR 31 在本次核对时未合并。

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §2 绿灯 `make check`、端到端 `make e2e` | PR 36 运行 52412970391，`cdd4ca0` 上 `check`、`e2e` 通过 | 符合 |
| arch.md §3 分层与接口 | `git diff --stat 154ec3b..HEAD`：代码侧只有四份静态正文、一个测试文件、`infra/README.md` | 符合 |
| arch.md §4 编码 | 测试新增行里 `any` 0 处；`package.json`、锁文件无改动；`typecheck`、`lint` 退出码 0 | 符合 |
| arch.md §5 测试分层与可追溯 | 8 个场景各有同名 `describe`；88 处删改试验全部抓到，后补的 6 处也抓到 | 符合 |
| arch.md §6 NFR | 不涉及代码路径 | 不适用 |
| arch.md §7 账号与隐私 | 政策先载明，秘书功能后上线 | 符合 |
| arch.md §8 发布与回滚 | design.md D3、Migration Plan；`legal.service.ts` 无改动 | 符合 |
| docs/baseline/design.md | 不改界面，正文只用约定标记（`legal-content.test.ts` 通过） | 不适用 |
| prod.md BR-8、AC-5 | 删除：关开关或注销；导出：按隐私政策五（四）提出请求 | 符合 design.md |
| prod.md AC-1 至 AC-4、AC-6 | 没有新功能、接口或页面 | 不适用 |

### 处理后的复核

`9e7c976` 上，2026-12-29 由核对的会话重跑（四份正文没有改动）：

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit` | 467/467 通过 |
| `pnpm --dir apps/auth run typecheck`、`run lint` | 退出码 0 |
| `openspec validate add-secretary-data-clauses --strict` | 通过 |
| `python -m unittest`（`infra/tests/test_readme.py`） | 27/27 通过 |

GitHub 检查跑过的是 `cdd4ca0`，这次的提交没有推送，还没在 GitHub 上跑过。

## 合并主页语言的分支

- 时间：2026-12-29。合并提交 `007e20a`，合的是 `origin/feature/add-account-language`（`846917d`，含 `main` 的 `612f549`），没有冲突。
- **合并时 PR 31 还没有合并**（状态 OPEN，GitHub 检查在跑）。按协调者的安排先合它的分支，内容与它合进 `main` 后相同。

| 核对 | 结果 |
|---|---|
| 四份正文与改后全文目录 `diff -r` | 无输出 |
| `LEGAL_VERSION` | `2026-12-29` |
| `infra/README.md` 的 V3.3 说明 | 只有一段，两个 change 都写着 |
| `git merge-base --is-ancestor origin/main HEAD` | 是 |
| `vitest run test/unit`（`apps/auth`） | 467/467 通过 |
| `typecheck`、`lint`（`apps/auth`） | 退出码 0 |
| `make infra-check`（先用合并后的代码重建 `curryxu-auth:local`） | 通过：Python 170 条（跳过 1）、node 52 条、脚本 304 条、镜像健康检查；本机没有 actionlint，这一项跳过 |
| `.sdd/scripts/check.sh` | 33/33 通过 |

本机没有运行 `make check` 全量和端到端；合并后的提交还没有推送，GitHub 检查没跑过它。

## Human Acceptance

- 验收人：owner。时间：2026-12-29。
- 步骤：待办 107，事件 e2409 问「这一版条款可以写进隐私政策吗？同意的话，检查通过后我直接合并并上线，不再问你。」，问题附的是改后全文四份做成的页面。
- 结论：事件 e2424，owner 答「可以，检查通过就直接上线」。
- [ ] 上线后验收
