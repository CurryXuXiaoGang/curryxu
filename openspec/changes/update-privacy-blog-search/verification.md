# Verification: update-privacy-blog-search

## Implementation

2026-12-30，基于 commit 7539659 上的本次改动。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文前） | 退出码 1，17 failed / 185 passed：新增和改过的断言失败 |
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文后） | 退出码 0，2 个文件，202 passed |
| 四份正文与改后全文 `cmp` | 退出码 0 |
| `pnpm --dir apps/auth lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |

本机只跑了协议相关的单元测试；其余单元测试、`make check`、集成和端到端测试没有运行，交给 GitHub。
