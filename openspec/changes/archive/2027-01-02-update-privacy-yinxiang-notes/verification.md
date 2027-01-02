# Verification: update-privacy-yinxiang-notes

## Implementation Evidence

2027-01-02。规划提交 ebbd3ae6，实现提交 d4f599dc（正文、日期与断言），`infra/README.md` 提交 fd884fe1。

| 命令 | 结果 |
|---|---|
| 换正文前（V3.12 正文、`LEGAL_VERSION` 2027-01-01）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts --maxWorkers=2` | 20 failed / 304 passed（共 324），失败的都是新增或改过的断言 |
| 换正文、改日期后同一命令 | 324 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `apps/auth`：`vitest run test/unit --maxWorkers=2` | 退出码 0，26 个文件，812 passed |
| `apps/auth`：`eslint .`、`prettier --check .`、`tsc --noEmit` | 退出码都是 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx --maxWorkers=2` | 6 个文件，124 passed |
| `python3.10 -m unittest test_readme`（infra/tests） | 14 个通过 |
| `openspec validate update-privacy-yinxiang-notes --strict` | 通过 |

`make check`、集成测试、端到端测试和构建没有运行。

第一版改后全文的英文隐私政策里有中文公司名，现有用例「英文版没有中文字符」失败；协调者换了英文全文（design.md D4）。上表是换过以后的结果。

实施由一个工作者完成，没有派子代理写代码，没有任务级评审（design.md D7）。

## OpenSpec Verify

2027-01-02，核对的代码是 fd884fe1；新上下文、只读的子代理按 `/openspec-verify-change` 做（协调者决定）。

| 核对项 | 结果 |
|---|---|
| 四份正文与 `after/` 逐字相同，`after/` 与 `release.sha256` 一致 | 通过 |
| 与 `before/` 的差异只有 `changes.md` 的各处，加版本号、历史版本、本次更新段 | 通过 |
| 中英文正文与 `facts.md` 相符 | 通过 |
| delta 没丢需求和场景；归档后没有与新正文矛盾的旧断言；ADDED 场景都有测试 | 通过 |
| 在仓库外的副本里把正文换回 `before/`（`LEGAL_VERSION` 保持 `2027-01-02`） | 19 failed / 305 passed（共 324），失败的都是新增或改过的断言 |
| 提交和本目录里没有私人信息、法律判断或授权说法，没有写 owner 已批准 | 通过 |

### CRITICAL
无。

### WARNING
无。

### SUGGESTION
- **S1** 换回旧正文的失败条数（19）和实施记录（20）不同。**已说明**：实施时 `LEGAL_VERSION` 还是 `2027-01-01`，多失败一条版本日期断言。

### 没有核对的
- `make check`、集成测试和端到端测试。
- 子代理没有重跑 `apps/home` 协议测试、手册测试和 `openspec validate`，结果见上面的实施记录。
- 插件代码没有重新对，正文与实际行为只对照了 `facts.md`；撤销令牌会一次撤销全部，依据是页面代码，没有用账号点过。

## Baseline Compliance

| 条款 | 结果 |
|---|---|
| arch.md §2 绿灯 = `make check` | 未在本机运行，只跑了上面列的测试和检查，全量检查交给 GitHub |
| arch.md §4 代码规范 | `apps/auth` 的 `eslint .`、`tsc --noEmit`、`prettier --check .` 通过 |
| arch.md §5 每个 Scenario 有测试 | 见 OpenSpec Verify |
| arch.md §7 隐私 | 只改说明文字和版本日期 |
| arch.md §8、§10 发布、迁移、接口、基础设施 | 无迁移、接口、基础设施改动；发布和退回见 `infra/README.md` |
| design.md 界面规范 | 只换静态正文，没有界面组件改动 |

## 归档

2027-01-02，owner 批准以后（见 design.md 批准记录）。归档前门禁：任务全部勾选，CRITICAL 为 0，分支包含最新的 `main`。

| 命令 | 结果 |
|---|---|
| `openspec validate --specs --strict` | 10 passed, 0 failed |
| `.sdd/scripts/check.sh` | 退出码 0，54 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts --maxWorkers=2` | 324 passed |

整套检查交给 GitHub。
