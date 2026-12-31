# Verification: update-privacy-blog-interactions

## Implementation Evidence

2026-12-31。规划提交 2e1284f，实现提交 bf38c6e（含五句新批准文字的规格和断言），发布说明提交 4001484。批准：待办 151 事件 e3523、e3535，见 design.md。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.6 正文）跑第一版断言：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 31 failed / 234 passed |
| 加五句断言后、换新正文前（第一版 V3.7 正文）同一命令 | 2 failed / 265 passed |
| 最终断言对 V3.6 正文同一命令 | 35 failed / 232 passed |
| 最终断言对最终正文同一命令 | 267 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 退出码 0，19 个文件，570 passed |
| `pnpm --dir apps/auth lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx` | 退出码 0，4 个文件，81 passed |
| `openspec validate update-privacy-blog-interactions --strict` | 通过 |

`make check`、集成测试、端到端测试和构建没有运行。`infra/README.md` 单独跑 prettier 有提示，改动前就有，不在 `lint` 范围内。

实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D8）。独立核对由另一个会话做。

换正文时改过的旧用例（正文措辞变了，要求没变）：注销段的「秘书数据收到通知后清除、重试到成功」改为同时认「我的秘书和博客的数据」的写法；第四条（二）的段首定位改为「博客上的评论和文章会公开」。
