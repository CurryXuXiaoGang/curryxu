# Design

## Context

动机见 proposal.md。协议正文是 `apps/auth/src/legal/content/` 下四份静态 HTML，版本号和生效日期取自 `LEGAL_VERSION`（现为 `2027-01-01`，V3.11）。改后全文由协调者给出，放在 `.superpowers/input/after/`（不进 git）。

## Goals / Non-Goals

**Goals:** 四份正文与改后全文逐字相同；需求有中英文测试；发布与退回有说明。

**Non-Goals:** 见 proposal.md；不改 `apps/home` 代码。

## 批准记录

2027-01-01 owner 看过每一处后批准正文。原话：「可以，都照这样写」；合并和发布「可以，合并并发布」。

## Decisions

- **D1 四份正文整份换成改后全文** —— 备选：手工逐句改 —— 理由：`cmp` 即可证明逐字相同 —— 来源：人确认（任务书）—— 依据：arch.md §5。
- **D2 `LEGAL_VERSION` 仍是 `2027-01-01`**，今天发布，同意过 V3.9 到 V3.11 的账号不会再问一次；只因为现在没有真实用户才这样做。今天发不成要改成发布那天 —— 备选：换新日期 —— 来源：人确认（任务书）—— 依据：arch.md §7。
- **D3 只用 `release-auth`，没有迁移，不发网页** —— 来源：人确认（任务书）—— 依据：arch.md §8。
- **D4 管理页面写成 ADDED 需求**，主要变化、博客互动的数据（阅读量）、使用记录、博客内容谁能看到用 MODIFIED —— 来源：人确认（任务书）—— 依据：sdd-standard §3.2。
- **D5 使用目的和法律依据的断言放在新需求里**，不改「使用记录」已有的用途场景 —— 备选：另改别的需求 —— 理由：这两句只讲管理页面 —— 来源：Agent 自定。
- **D6 主要变化只写 V3.12 一版**：测试里 V3.11 主要变化的断言换成 V3.12 的，V3.11 各组的正文断言保留 —— 来源：Agent 自定 —— 依据：「载明当前版本的主要变化」。
- **D7 规划到归档连着做，不停下等 G1 阅读确认** —— 来源：人确认（任务书「中间不用停」）—— 依据：sdd-standard §1。
- **D8 实施合成一个 Task，由本工作者按 TDD 做，不派实施子代理，不做任务级评审；只派一个新上下文、只读的子代理做核对** —— 备选：subagent-driven-development —— 理由：正文整份替换，拆开没有可独立通过的中间状态 —— 来源：协调者决定 —— 依据：偏离 CLAUDE.md 硬性规则 3 的执行方式。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 本机跑登录服务全部单元测试、lint、类型检查、格式检查和 `apps/home` 协议测试 | 否（全量检查交给 GitHub；任务书要求） |
| arch.md §5 每个 Scenario 有测试 | `legal-clauses.test.ts`、`legal-content.test.ts` | 否 |
| arch.md §7 隐私 | 只写明收集和展示什么 | 否 |
| arch.md §8 发布 | 手动 `release-auth`，可 `rollback-auth` | 否 |
| arch.md §10 迁移、接口、基础设施 | 均无变化 | 否 |
| prod.md §8 通用验收项 | 静态正文，没有新的登录、数据读写、外部调用或有成本的行为，AC-1 至 AC-6 不适用 | 否 |

## Risks / Trade-offs

- [owner 改字] → 换改后全文，改对应断言，重跑检查。
- [版本号不变，已同意的账号不会再看到确认] → 只因为现在没有真实用户；有了真实用户要换日期。
- [发布日不是 `LEGAL_VERSION`] → 发布前改日期和测试断言。

## Migration Plan

`release-auth`，没有数据库迁移。退回见 `infra/README.md` 的 V3.12 一段。

## Test Strategy

登录服务单元测试（`apps/auth/test/unit/`）：新增和修改的场景在 `legal-clauses.test.ts` 有用例，用例名含需求名；版本号、历史版本在 `legal-content.test.ts`。没有改动的场景沿用现有用例。逐字一致用 `cmp` 对改后全文。

## Open Questions

无。
