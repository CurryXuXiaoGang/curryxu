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
