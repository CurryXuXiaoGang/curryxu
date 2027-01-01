# Verification: update-privacy-plugin-market

## Implementation Evidence

2027-01-01。规划提交 9576585，实现提交 378632b（正文与断言），`infra/README.md` 提交 ddb87fa。owner 已于 2027-01-01 批准正文（见下面「owner 批准」）。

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

### 补齐十处（owner 已批准）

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

## OpenSpec Verify

2027-01-01，commit 46e5c72（核对范围 `origin/main` 399dbd1 到它，共 5 个提交），新上下文，核对者没有参与本次改动。核对时 owner 还没批准，所以当时没有归档；2027-01-01 已批准（见下面「owner 批准」）。

| Dimension | Status |
|---|---|
| Completeness | tasks 4/4；ADDED 6、MODIFIED 6 条需求都有正文和测试 |
| Correctness | delta spec 场景行里引用的词句都出现在测试里；补的 10 处与秘书代码相符 |
| Coherence | 按 design.md 做；D7 偏离执行方式，已记录；README 退回办法的问题（W1）已在 f0c161f 处理 |

### 核对过的
- 四份正文与 `after-ten/` `cmp` 相同；去掉 46e5c72 时与 `after/` 相同；`origin/main` 与 `before/` 相同。
- `before/` 到 `after/`、`after/` 到 `after-ten/` 逐处比对：只有两份清单里的增改，加版本号、隐私政策历史版本和两份协议的「主要变化」。
- `LEGAL_VERSION` 是 `2027-01-01`；隐私政策历史版本列出 2027 年 1 月 1 日生效的 V3.9（用户协议原本就没有历史版本列表）。
- delta spec 改过的 6 条需求与主规格逐行比对，没有丢掉仍然有效的要求；没改的需求引用的词句，原来在正文里的现在都还在。
- 全部提交：没有本机路径、账号号码、密钥、对条款的法律判断；邮箱只有公开的联系邮箱和提交署名。
- 补的 10 处（秘书 `baba65e6`，复盘归类 `081a11a0`，只读）：

| # | 依据 |
|---|---|
| 1 照计划排的任务卸载后还在 | `recipe.provider.ts` 的 `onUninstall` 只清记录和每日内容，不动任务 |
| 2 笔记编号发给 DeepSeek | `notes.provider.ts` 的列表和读取结果都带 `id` |
| 3 撤回或没通过后留下的字段 | `market.service.ts` 的 `withdraw` / `reject` 保留行里的名字、图标、原因、作者编号；注销时 `purgeMarketAuthors` 整行删除 |
| 4 对方不接受时删密钥 | `plugin-connection.service.ts` 的 `invalidate` 把加密密钥置空 |
| 5 摘要可能被猜出；单删任务分类还在 | `category-view.ts` 用不加盐的 SHA-256；`review_labels` 只在注销和清空账号时删 |
| 6 有道云笔记运营公司 | Apple 中国区商店查询接口返回的开发者名称一致 |
| 7 外部服务扣点 | `remote.provider.ts` 使用和试用走同一段，按输出量扣 |
| 8 敏感信息举例 | 只是两份协议对齐，不涉及代码 |
| 9 停用记录 | 自己接入的 `onUninstall` 删除；市场装的 `editable=false`，不写记录 |
| 10 使用统计区分查和改 | `tool_used` 事件记 `plugin_custom__ask` / `plugin_custom__do` |

### 测试（同一 commit）
| 命令 | 结果 |
|---|---|
| 正文换成 `before/`，跑两个协议测试文件 | 42 failed / 260 passed |
| 正文换成 `after/`（不含 10 处），同一命令 | 13 failed / 289 passed |
| 换回后，`apps/auth`：`vitest run test/unit --maxWorkers=2` | 19 个文件，607 passed |
| `apps/home` 协议相关测试（命令见上面，加 `--maxWorkers=2`） | 6 个文件，124 passed |
| `openspec validate update-privacy-plugin-market --strict` | 通过 |

协调者同意后，全量两条没有排锁。`make check`、`make e2e`、集成测试和构建没有运行。

### CRITICAL
无。

### WARNING
- **W1 V3.9 看来还没单独发布过**：发布工作流里最近几次成功的运行（到 b4a8b365）正文都是 V3.8。如果 V3.9 和 V3.10 合在一次 `release-auth` 里上线，`infra/README.md` V3.10 一段的「退回到 V3.9」不成立：实际退到 V3.8，要把两段的功能都关掉，同意过 `2027-01-01` 的账号会被再问一次；历史版本里的 V3.9 也没有真正生效过。处理办法（二选一，待协调者定）：先单独发布 V3.9 再合并本分支；或改这段说明并确认历史版本写法。线上站点本次访问不通，没有直接确认线上版本。**已处理（f0c161f）**：协调者查过线上是 V3.8，定下先单独发布 V3.9 再发布 V3.10，已写进 V3.10 一段。

### SUGGESTION
- **S1** 「退回前先关掉」四个功能没写各自的开关，也没说明关掉后已经存下的密钥、送审内容和分类仍然保留，而 V3.9 正文没有写到它们。**已处理（f0c161f）**：写明四个配置键（对照秘书 `baba65e6` 和 `081a11a0`），已经有人用过时不退回、往前修。清空市场的两项名单不会停用已经装上的自建类市场插件，也写明了。
- **S2** `plan.md` 仍写正文取 `after/`，分支上是 `after-ten/`（design.md 批准记录有说明）。**已处理**（和批准记录同一个提交）：两处改成 `after-ten/`。

### 没有核对的
- 10 处以外的正文与代码是否相符，沿用起草时的三次核对，没有重做。
- 复盘归类还没合并，合并前若有改动要再对一次。

### owner 批准

2027-01-01。原话：四个功能的原文「可以，都照这样写」；后来补的 10 处「可以，都加上」；合并和发布「可以，合并并发布」。批准的正文是 `after-ten/`；四份正文与它做 `cmp` 逐字相同，SHA-256 与 `.superpowers/input/asked-ten.sha256` 一致。46e5c72 保留。

处理 W1、S1 后（f0c161f，只改了 `infra/README.md`）：手册测试 `python3.10 -m unittest test_readme`（infra/tests）14 个通过。

## Baseline Compliance

| 条款 | 结果 |
|---|---|
| arch.md §2 绿灯 = `make check` | 未在本机运行，只跑了上表的测试和下面三项，全量检查交给 GitHub（design.md 已记录） |
| arch.md §4 代码规范 | `apps/auth` 的 `eslint .`、`tsc --noEmit`、`prettier --check .` 通过；测试新增行没有 `any` |
| arch.md §5 每个 Scenario 有测试 | 见上表 |
| arch.md §7 隐私 | 只改说明文字 |
| arch.md §8、§10 发布、迁移、接口、基础设施 | 无迁移、接口、基础设施改动；退回说明见 W1（已在 f0c161f 处理） |
| design.md 界面规范 | 只换静态正文，没有界面组件改动 |
