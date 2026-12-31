# Verification: update-privacy-chat-history

## Implementation Evidence

2026-12-31。规划提交 4380f59，实现提交 238d046（正文与断言）。`infra/README.md` 的 V3.8 一段和本文件在实现之后单独提交。批准：待办 158 事件 e3746，见 design.md。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.7 正文）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 19 failed / 258 passed（共 277），失败的都是新断言和改过的版本号、历史版本、主要变化断言 |
| 换正文后同一命令 | 277 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 退出码 0，19 个文件，580 passed |
| `pnpm --dir apps/auth exec eslint .` | 退出码 0 |
| `pnpm --dir apps/auth exec prettier --check .` | 退出码 0 |
| `pnpm --dir apps/auth exec tsc --noEmit` | 退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx` | 退出码 0，6 个文件，124 passed |
| `openspec validate update-privacy-chat-history --strict` | 通过 |
| 手册测试 `python -m unittest test_readme`（infra/tests，Python 3.10） | 14 个通过 |

`make check`、集成测试、端到端测试和构建没有运行。

实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D7）。独立核对和归档由另一个会话做。
