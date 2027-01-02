# Design

## Context

动机见 proposal.md。协议正文是 `apps/auth/src/legal/content/` 下四份静态 HTML，版本号和生效日期取自 `LEGAL_VERSION`（现为 `2027-01-02`，V3.13）。改后全文由协调者给出，放在 `.superpowers/input/`（不进 git）。

## Goals / Non-Goals

**Goals:** 四份正文与改后全文逐字相同；注销提示加上关注；需求有中英文测试；发布与退回有说明。

**Non-Goals:** 见 proposal.md。

## 批准记录

owner 2027-01-02 看过 31 处改动的中英文对照页后答复，由协调者转告：

- 问「隐私政策和用户协议 V3.14 的原文，可以照这样写吗？」，答「可以，照这样写」。
- 问「写好、核对过以后，由 curryxu主页 合并并发布到 curryxu.com，可以吗？」，答「今晚就上线」。

之后 owner 直接回答，由协调者转告：

- 问「隐私政策 V3.14 用哪个日期上线？」，答「现在上线」。
- 问「推到公开的 curryxu 仓库、开 PR，检查通过后合并到 main 并发布到 curryxu.com，不等人工看代码，可以吗？」，答「可以，推送、合并并发布」。

## Decisions

- **D1 四份正文整份换成改后全文**，`cmp` 证明逐字相同 —— 备选：手工逐句改 —— 来源：协调者决定（任务书）。
- **D2 `LEGAL_VERSION` 用 `2027-01-02`**，当天上线，和 V3.13 同一个版本号，已经同意过 V3.13 的账号不会再被问一次；日期只写在这一处和测试里 —— 备选：用 `2027-01-03`，次日发布 —— 来源：站长的回答（问「隐私政策 V3.14 用哪个日期上线？」，答「现在上线」）—— 依据：arch.md §7。
- **D3 用 `release-all`，没有数据库迁移** —— 来源：协调者决定（任务书）—— 依据：arch.md §8。
- **D4 关注、作者总阅读量、备份天数各写一条 ADDED 需求**；说法变了的七条用 MODIFIED 改准 —— 备选：全部并进旧需求 —— 来源：Agent 自定 —— 依据：sdd-standard §3.2（每条需求一个行为）。
- **D5 主要变化只写 V3.14 一版**：测试里 V3.13 主要变化的断言换成 V3.14 的 —— 来源：Agent 自定 —— 依据：「载明当前版本的主要变化」。
- **D6 规划后直接实施，由本工作者按 TDD 做，不派子代理** —— 备选：subagent-driven-development —— 来源：协调者决定（任务书：只由本工作者做）—— 依据：偏离 CLAUDE.md 硬性规则 3 的执行方式。
- **D7 顺手修一条偶尔失败的管理页面测试**：标题在 effect 里改，断言改为 `waitFor`，页面代码不动；不是规格变化 —— 来源：协调者决定（任务书）。
- **D8 不推送、不合并、不发布、不归档，也不做最后核对** —— 来源：协调者决定（任务书）。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 本机跑两个应用的全部单元测试、lint、类型检查、格式检查和构建体积 | 否（全量检查交给 GitHub；任务书要求） |
| arch.md §5 每个 Scenario 有测试 | `legal-clauses.test.ts`、`legal-content.test.ts`、`AccountPage.test.tsx` | 否 |
| arch.md §7 隐私 | 只改说明文字 | 否 |
| design.md 界面规范 | 注销提示只加几个字，没有布局改动 | 否 |

## Risks / Trade-offs

- [过了 2027-01-02 零点还没发布] → 先改 `LEGAL_VERSION` 和测试断言再发。

## Migration Plan

`release-all`，没有数据库迁移。退回见 `infra/README.md` 的 V3.14 一段。

## Test Strategy

登录服务单元测试断言条款和版本号；`apps/home` 单元测试断言注销提示全文；正文用 `cmp`。

## Open Questions

无。
