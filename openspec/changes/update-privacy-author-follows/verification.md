# Verification: update-privacy-author-follows

## Implementation Evidence

2027-01-02。规划提交 297938bd，实现提交 834dbc85（正文、日期、注销提示与断言），场景措辞 4bdcab83，`infra/README.md` 提交 3dc23fd9，管理页面测试 3875d04c。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.13 正文、`LEGAL_VERSION` 2027-01-02）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts --maxWorkers=2` | 30 failed / 303 passed（共 333），失败的都是新增或改过的断言 |
| 换文案前：`vitest run src/features/account/AccountPage.test.tsx` | 2 failed / 49 passed |
| 换正文、改日期后同一命令 | 331 passed、2 failed：两条是断言写错（见下），改后 333 passed |
| 四份正文与 `.superpowers/input/` 做 `cmp` | 逐字相同 |
| `apps/auth`：`vitest run test/unit --maxWorkers=2` | 退出码 0，26 个文件，821 passed |
| `apps/auth`：`pnpm run lint`（含格式检查）、`pnpm run typecheck` | 退出码都是 0 |
| `apps/home`：`vitest run --maxWorkers=2` | 退出码 0，1491 passed、1 skipped |
| `apps/home`：`lint`、`format:check`、`typecheck` | 退出码都是 0 |
| `apps/home`：`pnpm run build`（含体积检查） | 退出码 0 |
| `AdminPage.test.tsx` 连跑 20 遍 | 20 遍都通过（37 passed） |
| `python3.10 -m unittest test_readme`（infra/tests） | 14 个通过 |
| `openspec validate update-privacy-author-follows --strict` | 通过 |

两条写错的断言：英文公开说明原文是 `not who liked or read it`；访问日志那几句在「阅读量」段，不在博客说明两段。改的是断言和对应场景，正文没有改。

`make check`、集成测试和端到端测试没有运行。实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D6）。

## OpenSpec Verify

未做，由另一个会话做。

## Baseline Compliance

未核对，由另一个会话做。
