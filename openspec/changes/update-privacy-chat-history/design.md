# Design

## Context

动机见 proposal.md。协议正文是 `apps/auth/src/legal/content/` 下四份静态 HTML，版本号和生效日期取自 `LEGAL_VERSION`（现为 `2026-12-31`，V3.7）。改后全文由协调者给出，放在 `.superpowers/input/`（不进 git）。

## Goals / Non-Goals

**Goals:** 四份正文与改后全文逐字相同；需求有中英文测试；发布与退回有说明。

**Non-Goals:** 见 proposal.md；不改 `apps/home` 代码。

## 批准记录

owner 2026-12-31 批准（待办 158 事件 e3746，协调者转告）：

- 问「这几处改动，都照这样写吗？」答「可以，都照这样写」
- 问「写完后，检查和独立核对都通过，就由我推送到 GitHub、开 PR、不等你 review 直接合并，并发布登录服务让新政策上线，可以吗？」答「可以，直接上线，不用再问」

## Decisions

- **D1 四份正文整份换成改后全文** —— 备选：手工逐句改 —— 理由：`cmp` 即可证明逐字相同 —— 来源：人确认（协调者任务书）—— 依据：arch.md §5。
- **D2 `LEGAL_VERSION` 不改，仍为 `2026-12-31`**：和 V3.5、V3.6、V3.7 同一天上线，已经同意过的账号不会再问一次，只因为现在没有真实用户才这样做。今天上线不了时改日期 —— 备选：换新日期 —— 来源：人确认（协调者任务书）—— 依据：arch.md §7。
- **D3 只用 `release-auth`，没有迁移，不发网页** —— 来源：人确认（协调者任务书）—— 依据：arch.md §8。
- **D4 新增两条需求（聊天时发给 DeepSeek 的内容、消息时间和输入方式）；读屏录音和上滑发送作为两个场景放进「保留日历语音和反馈的披露」** —— 备选：逐处 MODIFIED 旧需求 —— 理由：语音的说法已在该需求里，其余没有现成落点 —— 来源：Agent 自定 —— 依据：sdd-standard §3.2。
- **D5 主要变化只写 V3.8 一版**：测试里 V3.7 主要变化的断言换成 V3.8 的；V3.7 各组的正文断言保留 —— 来源：Agent 自定 —— 依据：「载明当前版本的主要变化」。
- **D6 规划和实施连着做，不停下等 G1 阅读确认** —— 来源：人确认（任务书「中间不用停」）—— 依据：sdd-standard §1。
- **D7 实施合成一个 Task，由本工作者按 TDD 做，不派子代理，不做任务级评审** —— 备选：subagent-driven-development —— 理由：任务书要求本人完成；正文整份替换，拆开没有可独立通过的中间状态；独立核对由另一个会话做 —— 来源：人确认（任务书）—— 依据：偏离 CLAUDE.md 硬性规则 3 的执行方式。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 本机跑登录服务全部单元测试、lint、类型检查、格式检查和 `apps/home` 协议测试 | 否（全量检查交给 GitHub；任务书要求） |
| arch.md §5 每个 Scenario 有测试 | `legal-clauses.test.ts`、`legal-content.test.ts` | 否 |
| arch.md §7 隐私 | 只写明收集和发送什么 | 否 |
| arch.md §8 发布 | 手动 `release-auth`，可 `rollback-auth` | 否 |
| arch.md §10 迁移、接口、基础设施 | 均无变化 | 否 |
| prod.md §8 通用验收项 | 静态正文，没有新的登录、数据读写、外部调用或有成本的行为，AC-1 至 AC-6 不适用 | 否 |

## Risks / Trade-offs

- [发布日不是 `LEGAL_VERSION`] → 发布前改日期和测试断言。
- [同一版本号换了正文，已同意 V3.7 的账号不会再看到] → 只在没有真实用户时这样做（D2）。

## Migration Plan

`release-auth`，没有数据库迁移。退回见 `infra/README.md` 的 V3.8 一段。

## Test Strategy

登录服务单元测试（`apps/auth/test/unit/`）：新增和修改的场景在 `legal-clauses.test.ts` 有用例，用例名含需求名；版本号、历史版本在 `legal-content.test.ts`。没有改动的场景沿用现有用例。逐字一致用 `cmp` 对改后全文。

## Open Questions

无。
