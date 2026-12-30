# Verification: update-privacy-blog-search

## Implementation Evidence

2026-12-30，基于 commit 7539659 上的本次改动。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文前） | 退出码 1，17 failed / 185 passed：新增和改过的断言失败 |
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文后） | 退出码 0，2 个文件，202 passed |
| 四份正文与改后全文 `cmp` | 退出码 0 |
| `pnpm --dir apps/auth lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |

本机只跑了协议相关的单元测试；其余单元测试、`make check`、集成和端到端测试没有运行，交给 GitHub。

### 复跑

2026-12-30，commit e1c77b5，实施完成后由主会话复跑：协议单元测试 202 passed、lint、类型检查、`openspec validate update-privacy-blog-search --strict` 退出码都是 0，四份正文 `cmp` 一致。任务级审查（独立子代理）：符合规格，无 Critical / Important。构建没有运行，交给 GitHub。

### Scenario 与测试

| Requirement / Scenario | 测试 |
|---|---|
| 载明访问日志记录网址 / 日志项写网址、不再写路径 | `legal-clauses.test.ts` |
| 载明博客的数据处理 / 搜索的词怎样记录、从搜索结果页登录 | `legal-clauses.test.ts` |
| 载明当前版本的主要变化 / 隐私政策、用户协议 | `legal-clauses.test.ts` |
| 正文版本号一致 | `legal-content.test.ts` |

### 基线自检

- arch.md §2：`make check` 没有在本机跑，待 GitHub。
- arch.md §5：上表每个场景有测试。
- arch.md §7、§8、§10：`git diff main` 里主页、登录逻辑和迁移没有改动；发布与退回写在 `infra/README.md`。
