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

## OpenSpec Verify

2027-01-01，commit fb6ea93，新上下文（没有参与这次改动的会话）。

| 维度 | 结果 |
|---|---|
| Completeness | 4/4 任务；5 条 MODIFIED 需求都有实现 |
| Correctness | 5/5 需求对上；场景由单元测试覆盖 |
| Coherence | D1–D7 都照做；没有新增代码模式 |

结论：CRITICAL 0，WARNING 1，SUGGESTION 3，可以归档。

### CRITICAL

无。

### WARNING

1. `infra/README.md` V3.9 一段的退回清单不全：博客的评论同样会存注销标记（清单只列了点赞和收藏）；V3.9 把读屏放宽成「读屏等辅助功能」，如果秘书 App 的读屏录音已经上线，退回 V3.8 后正文又只写读屏。处理结论：本次未改，退回前由发布的人一并考虑。

### SUGGESTION

1. 博客 `df78feb5` 还没有注销标记这张表；「只含账号编号和收到通知的时间」对的是未合并分支 `feature/add-post-reactions`（15dbd30）的建表迁移（`user_id`、`created_at`、`updated_at`），写入标记的代码还没有。处理结论：功能合并前后再核一次。
2. 用户协议中文的「本次更新」一句，owner 看到的三份材料里没有原文，只有对应的英文。处理结论：意思与批准的英文一致，未改。
3. 秘书第（十四）项第 3 条说记下任务修改「在哪里做的（聊天、页面……）」，`13ee8fc4` 里页面上记目标结果和归属不记使用记录（`tasks.service.ts` 的 `fromPage`）。实际记得比写的少，不是本次改的句子。处理结论：不改。

### 核对办法和结果

| 项 | 结果 |
|---|---|
| 四份正文对 `.superpowers/input/after/` 做 `cmp`；`before/` 对 `origin/main` | 逐字相同 |
| `before/` 与 `after/` 逐字差异 | 只有批准的几处、版本号、历史版本和主要变化 |
| 我的秘书 `13ee8fc4`：复盘建议提示词、复盘页和其他页面上下文、`query_tasks` 返回、使用记录事件清单 | 改过的句子没有说错或漏写 |
| 博客 `df78feb5`：阅读量表只有总数和两个时间 | 与正文一致 |
| `LEGAL_VERSION` 与当天 | 都是 2027-01-01；历史版本列出 12 月 31 日的 V3.8、V3.7、V3.6、V3.5 |
| 写死旧版本号（`apps/home`、`infra/*.sh`、`e2e`、`.github`） | 没有会因此失败的；`apps/home` 用的是假数据 |
| 规格 delta 对主规格 | 只改了对应的行，没有丢掉要求；主规格里的 V3.8 主要变化两行归档时替换 |
| `apps/auth`：`vitest run test/unit` | 19 个文件，583 passed |
| `apps/home` 协议相关测试 | 6 个文件，124 passed |
| 正文临时换回 `before/` 跑两个协议测试 | 18 failed / 260 passed；换回后 278 passed，工作区干净 |
| 手册测试 `python3.10 -m unittest test_readme` | 14 个通过 |
| 提交内容扫本机路径、账号号码、邮箱、密钥、法律判断 | 没有（提交者用的是 GitHub noreply 地址） |

没有运行：`make check`、集成测试、端到端测试、构建。

## Baseline Compliance

| 基线条款 | 核对 | 结果 |
|---|---|---|
| arch.md 代码规范 | `apps/auth` 的 `eslint .`、`prettier --check .`、`tsc --noEmit` | 都是退出码 0 |
| arch.md §5 每个 Scenario 有测试 | `legal-clauses.test.ts`、`legal-content.test.ts` | 符合 |
| arch.md §8 发布与退回 | `infra/README.md` V3.9 一段；「App 续期不受影响」对得上 `auth.service.ts` 的 `refresh` | 符合，清单见 WARNING 1 |
| design.md 界面规范 | 没有改界面 | 不适用 |
