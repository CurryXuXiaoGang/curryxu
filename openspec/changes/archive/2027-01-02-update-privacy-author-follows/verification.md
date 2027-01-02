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

2027-01-02，核对 `origin/main..e8348bdb`，新上下文（没有参与实施）。

**结论：CRITICAL 0 条，WARNING 2 条，SUGGESTION 2 条。**

| 维度 | 结果 |
|---|---|
| 完整性 | tasks 5/5；3 条 ADDED、8 条 MODIFIED 需求都有实现 |
| 正确性 | 场景与断言对得上；「手机宽度不溢出」靠端到端测试，本次没有运行 |
| 一致性 | 与 design.md 的决定一致 |

核对过的项目：

| 项目 | 做法与结果 |
|---|---|
| 正文逐字相同 | 四份与批准的全文 `cmp` 相同；从对照页抽出 31 处，30 处正文逐一替换到 `origin/main` 的四份上（每处恰好命中一次），忽略标签和空白后与现在的四份相同；另一处是注销提示，中英文与 `zh.ts`、`en.ts` 一致 |
| 写的和做的一样 | 只读核对博客提交 `2eac892c`：保存字段；取消关注、删除自己的数据、注销、作者退出写作（保留与不保留文章）时删除；导出含关注；接口、页面、后台和站长统计不给出谁关注了谁，也没有粉丝数；关注、取消、查询的网址不含作者；服务日志不记；访问日志来自负载均衡器，不记 Referer；带登录凭证询问的页面为文章页、作者主页、「喜欢」页、「我的」页；作者总阅读量只加已公开文章。政策里没有发现不准或漏写的句子 |
| 中英文 | 31 处逐条对读，说的是同一件事 |
| 测试有效性 | 正文、`LEGAL_VERSION`、注销提示临时还原为 `origin/main`：登录服务 29 failed / 304 passed，`AccountPage.test.tsx` 2 failed / 49 passed；恢复后工作区干净。「不再出现」的旧说法在四份正文里查不到 |
| 偶尔失败的测试 | 只改了测试；连跑 20 遍 20 遍通过；把页面里设标题的那一行注释掉，`AdminPage.test.tsx` 2 failed |
| 版本号和手册 | `LEGAL_VERSION`、测试、`infra/README.md` 一致；发布与退回办法和发布工作流的动作一致 |
| 规格 | 8 条 MODIFIED 需求原有场景一个没少 |
| 公开内容 | 提交里没有本机路径、账号号码、密钥和不该出现的邮箱 |

命令结果（`apps/auth`、`apps/home`）：单元测试 821 passed、1491 passed / 1 skipped；lint、类型检查、格式、构建退出码都是 0；`infra/tests` 的 `test_readme` 14 个通过；`openspec validate update-privacy-author-follows --strict` 与 `--specs --strict` 通过。

WARNING：

1. `LEGAL_VERSION` 是 `2027-01-03`，手册要求它等于实际发布日。1 月 2 日发布会让生效日期晚于发布日。处理：发布放在 1 月 3 日；提前发布要先改日期和断言。交协调者。站长决定当天上线后已改：`LEGAL_VERSION` 和测试断言改为 `2027-01-02`，`infra/README.md` 的 V3.14 一段和本目录里的日期一起改，四份正文没有改。
2. 一条与本次正文无关的界面措辞问题，不记在公开文件里，交协调者。

SUGGESTION：

1. 隐私政策主要变化里写「晚一两天」，保存期限表写「晚几天」。两句不冲突，正文已批准，不改。
2. 另一条界面措辞问题，同上交协调者。

没有核对：`make check`、集成测试、端到端测试、真实浏览器；博客的测试（只读了代码）；线上行为和备份实际清除的时间（只看到模板里保留 7 天）。

## Baseline Compliance

| 基线条款 | 结果 |
|---|---|
| arch.md §2 绿灯 = `make check` | 只跑了两个应用的单元测试与静态检查；`make check` 在发布工作流里跑 |
| arch.md §5 每个 Scenario 有测试 | 条款与注销提示有单元测试；手机宽度场景在端到端测试里，本次没有运行 |
| arch.md §7 隐私 | 只改说明文字，内容与博客代码一致 |
| arch.md §8 发布与回滚 | `release-all`、`rollback-auth`、`rollback-web`，与手册一致 |
| design.md 界面规范 | 注销提示只加几个字，没有布局改动 |

没有偏离基线。
