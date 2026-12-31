# Verification: update-privacy-standalone-goals

## Implementation Evidence

2027-01-01。规划提交 4f665ea，实现提交 7f0e227（正文、版本号与断言）。`infra/README.md` 的 V3.9 一段和本文件在实现之后单独提交。批准：待办 159 事件 e3780、e3878，见 design.md。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.8 正文和旧版本号）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 19 failed / 259 passed（共 278），失败的都是新增或改过的断言 |
| 换正文后同一命令 | 278 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 退出码 0，19 个文件，583 passed |
| `pnpm --dir apps/auth exec eslint .` | 退出码 0 |
| `pnpm --dir apps/auth exec prettier --check .` | 退出码 0 |
| `pnpm --dir apps/auth exec tsc --noEmit` | 退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx` | 退出码 0，6 个文件，124 passed |
| `openspec validate update-privacy-standalone-goals --strict` | 通过 |
| 手册测试 `python -m unittest test_readme`（infra/tests，Python 3.10） | 14 个通过（默认的 Python 3.7 缺依赖，导入失败） |
| 搜 `2026-12-31` 和 `V3.8`（不含 changes、docs、`infra/README.md`） | 只剩历史版本里的日期和对它的断言、一处测试分组注释、主规格里归档时会替换的「主要变化」两行 |

`make check`、集成测试、端到端测试和构建没有运行。

实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D7）。独立核对和归档由另一个会话做。
