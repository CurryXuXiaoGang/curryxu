# Verification: update-privacy-plugin-market

## Implementation Evidence

2027-01-01。规划提交 9576585，实现提交 378632b（正文与断言），`infra/README.md` 提交 ddb87fa。正文待 owner 批准，未推送、未归档。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.9 正文）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 30 failed / 261 passed（共 291），失败的都是新增或改过的断言，其中新增的 13 条全部失败 |
| 换正文后同一命令 | 291 passed |
| 四份正文与 `.superpowers/input/after/`（定稿）做 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 退出码 0，19 个文件，596 passed |
| `pnpm --dir apps/auth exec eslint .` | 退出码 0 |
| `pnpm --dir apps/auth exec prettier --check .` | 退出码 0 |
| `pnpm --dir apps/auth exec tsc --noEmit` | 退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx` | 退出码 0，6 个文件，124 passed |
| `openspec validate update-privacy-plugin-market --strict` | 通过 |
| 手册测试 `python3.10 -m unittest test_readme`（infra/tests） | 14 个通过 |

`make check`、集成测试、端到端测试和构建没有运行。

实施由一个工作者完成，没有派子代理，没有任务级评审（design.md D7）。OpenSpec Verify 和 Baseline Compliance 还没有做。

### 补齐十处（待 owner 批准）

2027-01-01，叠在上面几个提交之上的单独一个提交；去掉它就回到上面的状态。其中第 9 处后来改短过一次：从市场装的外部服务不记停用记录。

| 命令 | 结果 |
|---|---|
| 换正文前（不含这十处的 V3.10 正文）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 13 failed / 289 passed（共 302）：新增的 11 条和改过的 2 条 |
| 第 9 处改短前的正文上跑同一命令 | 2 failed / 300 passed：设置行和第 7 点两条 |
| 换正文后同一命令 | 302 passed |
| 四份正文与 `.superpowers/input/after-ten/` 做 `cmp` | 逐字相同 |
| 登录服务 `vitest run test/unit` | 退出码 0，19 个文件，607 passed |
| 登录服务 `eslint .`、`prettier --check .`、`tsc --noEmit` | 都是退出码 0 |
| `openspec validate update-privacy-plugin-market --strict` | 通过 |
