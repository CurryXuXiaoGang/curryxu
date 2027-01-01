# Verification: update-privacy-owner-console

## Implementation Evidence

2027-01-01。规划提交 37e7a5a，实现提交 387d062（正文与断言），`infra/README.md` 提交 a2a4926。

| 命令 | 结果 |
|---|---|
| 换正文前（`before/`，即 V3.11）：`vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 17 failed / 302 passed（共 319），失败的都是新增或改过的断言 |
| 换正文后同一命令 | 319 passed |
| 四份正文与 `.superpowers/input/after/` 做 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth exec vitest run test/unit --maxWorkers=2` | 退出码 0，19 个文件，624 passed |
| `apps/auth`：`eslint .`、`prettier --check .`、`tsc --noEmit` | 都是退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx src/features/sign-in/RegisterPage.test.tsx src/components/Footer.test.tsx --maxWorkers=2` | 退出码 0，6 个文件，124 passed |
| 手册测试 `python3.10 -m unittest test_readme`（infra/tests） | 14 个通过 |
| `openspec validate update-privacy-owner-console --strict` | 通过 |

实现提交第一次做的时候，有一条新断言找错了段落（使用目的在第二条第（三）项，测试找的是第（一）项），换正文后失败 1 条；改测试后并进同一个提交，上表是改对后重跑的结果。正文没有改过。

`make check`、`make e2e`、集成测试和构建没有运行。实施由一个工作者完成，没有派实施子代理，没有任务级评审（design.md D8）。

## OpenSpec Verify

2027-01-01，commit 6a5073a（核对范围 main f9087d77 到它，共 4 个提交），新上下文、只读的子代理，没有参与本次改动。

### 核对过的

- 四份正文与 `after/` `cmp` 相同，SHA-256 与 `asked.sha256` 一致；main 上的与 `before/` 相同。
- `before/` 到 `after/` 的改动与 `changes.md` 逐处对应，没有多也没有少。
- 正文与 `contract.md` 第三部分逐条对照一致。
- delta spec 改过的四条需求，原有场景都在。
- 提交里没有账号号码、本机路径、非公开邮箱、待办编号；`infra/README.md` 只加了 V3.12 一段。
- 主规格里子代理没有逐行看的部分（第 644 行以后），实施者按「后台、管理页面、阅读总数、能看到、看不到、版本号」等词搜过，没有和新正文矛盾的旧断言；旧版本的主要变化由本次 MODIFIED 换掉。

### 测试

| 命令 | 结果 |
|---|---|
| 两个协议测试文件，现在的正文 | 319 passed |
| 临时目录里换回 `before/`，同一命令 | 17 failed / 302 passed |
| `apps/auth` 全部测试（含集成测试），`--maxWorkers=2` | 1131 passed |

### CRITICAL

无。

### WARNING

- **W1** `infra/README.md` 新段落里「已经同意过的账号不会被要求重新同意」的措辞。处理：不改；说的是登录服务的行为，和 V3.9 到 V3.11 几段写法相同，不是对条款的法律判断。
- **W2** `contract.md` 第三部分写「打字与语音的比例」，同一文件的接口约定和正文是两种方式各多少。处理：正文不改；约定文件不在本仓库改动范围内，已告知协调者。
- **W3** 归档时核对「载明使用记录」的需求说明和两个新场景合进主规格。处理：归档时核对。

### SUGGESTION

- **S1** 邮箱 @ 前只有 1 个字符时一个也不显示，正文「最多显示前一半」仍然成立。处理：不改。
- **S2** 管理页面段落开头列待审内容时没写提交时间。处理：不改；同一段在每个人的博客部分写了「等待审核的提交时间」，正文已由 owner 批准。

### 没有核对的

- `make check`、`make e2e`、构建没有运行。
- 管理页面和每天阅读总数的实现还不在本分支，正文和实现是否相符没有核对。

## Baseline Compliance

| 条款 | 结果 |
|---|---|
| arch.md §2 绿灯 = `make check` | 未在本机运行，只跑了上面列的测试和检查，全量检查交给 GitHub（design.md 已记录） |
| arch.md §4 代码规范 | `apps/auth` 的 `eslint .`、`tsc --noEmit`、`prettier --check .` 通过 |
| arch.md §5 每个 Scenario 有测试 | 见上 |
| arch.md §7 隐私 | 只改说明文字 |
| arch.md §8、§10 发布、迁移、接口、基础设施 | 无迁移、接口、基础设施改动；退回办法写在 `infra/README.md` |
| design.md 界面规范 | 只换静态正文，没有界面组件改动 |
