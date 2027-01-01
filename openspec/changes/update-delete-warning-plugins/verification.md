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

## OpenSpec Verify

2027-01-01，commit 11497c9（核对范围 `origin/main..HEAD`，共 3 个提交），新上下文，只读子代理，没有参与实现。

| Dimension | Status |
|---|---|
| Completeness | tasks 3/3；MODIFIED 1 条需求已覆盖 |
| Correctness | 场景全部覆盖；中英文原句和位置逐字一致；原有 5 个场景保留 |
| Coherence | 按 design.md 做；执行方式偏离见 W1 |

核对者跑过：`vitest run src/features/account --maxWorkers=2`，152 passed；`openspec status` / `instructions apply`：3/3。核对者没有重跑端到端。

### CRITICAL
无。

### WARNING
- **W1** design.md D3 偏离 CLAUDE.md 硬性规则 3 的执行方式，没有 owner 批准记录。**处理**：任务书明确要求这样做并标注「协调者决定」，按此保留；这不是 owner 批准。不涉及基线文件。

### SUGGESTION
- **S1** 端到端的 `removePlugin` 断言没有看到失败。**处理**：已在 Implementation Evidence 写明；红灯由单元逐字断言证明，不补跑。

## Baseline Compliance

| 条款 | 结果 |
|---|---|
| arch.md §2 绿灯 = `make check` | 本机没有跑全量，由 GitHub 跑（design.md D4，协调者决定） |
| arch.md §5 每个 Scenario 有测试 | 通过 |
| docs/baseline/design.md §8 最小宽度 320px | 通过：320px 4 passed |
| docs/baseline/design.md §9 文案 | 通过 |
| 不改登录服务、协议正文、`LEGAL_VERSION`、`infra/` | 通过：代码改动只在 `apps/home` |
