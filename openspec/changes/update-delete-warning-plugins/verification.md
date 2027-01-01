# Verification: update-delete-warning-plugins

## Implementation Evidence

2027-01-01。规划提交 718ee9e，实现提交 788013d。

| 命令 | 结果 |
|---|---|
| 改文案前：`apps/home` `vitest run src/features/account --maxWorkers=2` | 2 failed / 150 passed（共 152）：中英文两处逐字断言 |
| 改文案后同一命令 | 5 个文件，152 passed |
| `apps/home`：`eslint .` | 退出码 0 |
| `apps/home`：`tsc --noEmit` | 退出码 0 |
| `apps/home`：`prettier --check .` | 退出码 0 |
| `openspec validate update-delete-warning-plugins --strict` | 通过 |
| `lockf -k -t 600 … make e2e E2E_ARGS="e2e/account.spec.ts --grep 320px"`（含生产构建） | 退出码 0，4 passed（中英文 × 深浅色） |

端到端新增的整句断言只在改文案后跑过，没有看到它失败。

没有运行：`make check`、`make test`、整套 `make e2e`、`account.spec.ts` 里 320px 以外的用例，交给 GitHub（design.md D4）。

| Scenario | 测试 |
|---|---|
| 说明写到上架的插件 | `AccountPage.test.tsx` 中英文逐字断言；`account.spec.ts` 320px 各组的 `removePlugin` |
| 说明写到博客的内容 | 同上 |
| 手机宽度不溢出 | `account.spec.ts` 320px 各组 |
| 确认后注销、取消、注销失败 | 行为未改，沿用现有用例 |

基线自检：见 design.md 的 Baseline Compliance；文案无感叹号，320px 用例通过。
