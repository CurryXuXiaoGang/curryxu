# Verification: update-privacy-secretary-features

## Implementation Evidence

2026-12-31，实现提交 c282ea9（`feat(auth): 协议 V3.6 …`）。批准：待办 138 事件 e3187，见 design.md。

| 命令 | 结果 |
|---|---|
| 改正文前 `pnpm --dir apps/auth exec vitest run test/unit/legal-clauses.test.ts test/unit/legal-content.test.ts` | 退出码 1，73 failed / 184 passed：V3.6 和六组的断言失败 |
| 改正文后同一命令 | 退出码 0，2 个文件，257 passed |
| `pnpm --dir apps/auth exec vitest run test/unit` | 退出码 0，19 个文件，560 passed |
| 四份正文（工作区和 c282ea9 里的）与 owner 批准的改后全文 `cmp` | 逐字相同 |
| `pnpm --dir apps/auth lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |
| `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx` | 退出码 0，4 个文件，81 passed（其中 `documents.test.ts` 直接读四份正文） |
| `openspec validate update-privacy-secretary-features --strict` | 通过 |

`make check`、集成测试、端到端测试和构建没有运行。

任务级评审（独立子代理，只读）：符合规格，测试质量通过，无 Critical / Important。Minor 两条，未改：`legal-clauses.test.ts` 里按组增删的注释在六组全部批准后已无用处；「载明昵称两处共用 / 两处修改」的断言分在两个 `describe` 里。最后的独立核对由另一个会话做。

### Scenario 与测试

测试的 `describe` 名含需求名。

| Requirement（场景数） | 测试 |
|---|---|
| 载明复盘建议的数据（3） | `legal-clauses.test.ts` |
| 载明网页版充值的数据（3） | `legal-clauses.test.ts` |
| 载明练习计划的数据（3） | `legal-clauses.test.ts` |
| 载明网页版的功能和设置位置（2） | `legal-clauses.test.ts` |
| 载明设备上的记录（3） | `legal-clauses.test.ts` |
| 保留日历语音和反馈的披露（6） | `legal-clauses.test.ts` |
| 载明点数退款和支付渠道（3） | `legal-clauses.test.ts` |
| 载明插件记录与健康信息（3） | `legal-clauses.test.ts` |
| 载明访问日志记录网址（3） | `legal-clauses.test.ts` |
| 载明昵称两处共用（2） | `legal-clauses.test.ts` |
| 载明当前版本的主要变化（2） | `legal-clauses.test.ts`；版本号和历史版本在 `legal-content.test.ts` |

### 基线自检

- arch.md §2：`make check` 没有跑（协调者要求），全量检查待 GitHub。
- arch.md §5：上表每个需求的场景有测试。
- arch.md §7：只改协议文字，不新增收集。
- arch.md §8、§10：没有改登录服务逻辑、迁移、接口和基础设施；发布与退回写在 `infra/README.md`。
- `LEGAL_VERSION` 仍为 `2026-12-31`，与 `infra/README.md` 的 V3.6 一段一致。上线日不是这天时要先改。

## OpenSpec Verify

2026-12-31，HEAD 3f0a4b7（`origin/main` c84a1d6b 之后的全部提交），新上下文：没有参与这次改动的会话。

| 维度 | 结果 |
|---|---|
| Completeness | tasks 5/5；ADDED 5 条、MODIFIED 6 条需求都有实现 |
| Correctness | 11/11 条需求的场景在正文和测试里找得到 |
| Coherence | D1、D2、D6 与实现一致；lint 和格式检查通过 |

核对依据：

- 四份正文与 `.superpowers/input/after/` `cmp` 相同；`before/` 与 `origin/main` 的正文相同。
- 6 条 MODIFIED 与主规格逐条比对：只有改写和追加，仍然有效的要求没有丢。「载明当前版本的主要变化」写的是 V3.6。
- 正文临时换回 `before/`：73 条失败（`legal-clauses.test.ts` 68，`legal-content.test.ts` 5；另有 `config.test.ts` 因负载超时）。还原后 `git status` 干净。
- `pnpm --dir apps/auth exec vitest run test/unit`：三次全量运行里只有 `config.test.ts` 失败过（机器负载最高约 600，子进程超时），其余 18 个文件通过；负载降下来后单独运行该文件 55/55 通过。本次改动没有碰它。
- `apps/home`：`vitest run src/features/legal src/features/sign-in/TermsConfirm.test.tsx` 4 个文件 81 条通过。
- `pnpm --dir apps/auth lint`、`typecheck` 退出码 0；`openspec validate --all --strict` 11 项通过。
- `LEGAL_VERSION` 是 `2026-12-31`，等于当天；`infra/smoke.sh` 对版本接口只查状态码，没有写死日期或 V3.5。
- 提交的新增行和提交信息里没有本机路径、AWS 账号号码、密钥；邮箱只有仓库既有的 noreply 地址。

CRITICAL：无。WARNING：无。

SUGGESTION：

1. Implementation Evidence 里的提交号 c282ea9 是变基前的，分支上对应 300e3ac（两者文件树相同）。处理：在此记下，原文不改。
2. design.md 的 Context 还写着分支从 V3.5 分支开出、PR 39 尚未合并；现在已接在 main 后面。处理：不改，属于规划时的记录。
3. `config.test.ts` 的子进程超时只有 15 到 20 秒，机器很忙时会误报失败。处理：与本 change 无关，不改。

没有验证：`make check`、集成测试、端到端测试、构建；线上版本接口（本机访问连接被重置）；秘书仓库代码（见实施时的另行核对）。

## Baseline Compliance

| 基线条款 | 结果 |
|---|---|
| arch.md 代码规范 | 改动为静态 HTML、单元测试和说明文档；`eslint`、`prettier --check`、`tsc --noEmit` 通过 |
| arch.md §2 绿灯 `make check` | 本机未运行，推送后由 GitHub 运行（按任务要求） |
| arch.md §5 场景有测试 | 通过 |
| arch.md §8 发布 | 只用 `release-auth`，退回办法写在 `infra/README.md` |
| design.md 界面规范 | 不适用：没有改界面；正文标记限制由协议单元测试守住 |
