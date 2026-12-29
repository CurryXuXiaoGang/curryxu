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
| GitHub 上 `check`（`make check`）、`e2e`（`make e2e`） | 在跑，结果由核对的会话补 |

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
| arch.md §2 绿灯与端到端 | 见上表 GitHub 一行 | 待补 |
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
