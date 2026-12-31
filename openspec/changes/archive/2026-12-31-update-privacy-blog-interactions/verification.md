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

## OpenSpec Verify

2026-12-31，commit 40bb4b0，新上下文（核对者没有参与写这次改动）。正文与博客规划的对照此前另有两轮记录，本次没有重做。

| 维度 | 结果 |
|---|---|
| Completeness | 4/4 任务；ADDED 5 条、MODIFIED 5 条需求 |
| Correctness | 10/10 需求有正文与测试 |
| Coherence | D1–D8 与实现一致 |

CRITICAL 0 条。WARNING 0 条。SUGGESTION 2 条，归档前都不改：

1. 「载明昵称两处共用」只说账号和我的秘书，新正文里博客也用这个昵称。原断言仍成立，处理结论：博客功能上线核对时再改规格。
2. `infra/README.md` 的 V3.7 一段只写了退回到 V3.6。再往前退按 V3.6 一段办理时，博客的功能也要保持关闭。处理结论：不改。

| 核对项 | 命令与结果 |
|---|---|
| 正文 | 四份正文与 `.superpowers/input/after/` 做 `cmp` 相同；`before/` 与 origin/main 相同 |
| 规格 | 五条 MODIFIED 的原场景都在，仍有效的要求没有丢；主要变化写的是 V3.7；主规格其他需求里没有发现与新正文矛盾的断言 |
| 断言有效性 | 正文临时换回 `before/`：35 failed / 232 passed，V3.7 新增和改过的断言都在失败项里；`git checkout` 恢复后 267 passed，工作区干净 |
| 登录服务单元测试 | `vitest run test/unit`：19 个文件，570 passed |
| lint、类型检查 | `pnpm --dir apps/auth lint`、`typecheck` 退出码 0 |
| `apps/home` 协议测试 | 4 个文件，81 passed |
| 手册测试 | `python -m unittest test_readme`（infra/tests）：14 个通过 |
| 发布 | `LEGAL_VERSION` 为 `2026-12-31`，等于当天；发布记录 52875755316 显示 8e2b828（V3.6）已用登录服务发布成功，「退回到 V3.6」成立；`infra/smoke.sh` 对版本接口只查可用，不写死版本号 |
| 公开内容 | 四个提交新增行里没有本机路径、账号号码、密钥；邮箱只有 `support@curryxu.com` 和提交署名的两个 noreply 地址 |

没有验证：`make check`、集成测试、端到端测试、构建；线上版本接口（本机连接被重置）；`add-blog-account-events` 分支与博客仓库。

## Baseline Compliance

| 基线条款 | 核对 |
|---|---|
| arch.md §4 代码规范 | 只改测试和静态正文；lint、类型检查通过 |
| arch.md §5 每个 Scenario 有测试 | ADDED、MODIFIED 的场景在 `legal-clauses.test.ts`、`legal-content.test.ts` 有用例 |
| arch.md §2 绿灯 `make check` | 本机未跑，推送后由 GitHub 运行 |
| design.md 界面规范 | 不适用：没有界面代码改动，正文只用原有标记 |
