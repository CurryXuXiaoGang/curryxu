# Design

## Context

动机见 proposal.md。说明文字是 `apps/home` 两个语言文件里的 `deleteConfirmBody`，单元测试逐字断言，端到端测试按片段断言。

## Goals / Non-Goals

**Goals:** 中英文各加一句，位置和用字与批准的一致。

**Non-Goals:** 见 proposal.md；不改版式。

## 批准记录

2027-01-01 owner 已同意正文。原话：「可以，照这样写」。

## Decisions

- **D1 用批准的原句，一字不改**，加在「想保留文章，请先在博客退出写作。」和「此操作不可逆。」之间 —— 备选：单独成段 —— 理由：owner 定稿 —— 来源：人确认 —— 依据：docs/baseline/design.md §9。
- **D2 规划和实施连着做，不停下等 G1 阅读确认** —— 备选：逐步确认 —— 理由：正文已同意 —— 来源：协调者决定 —— 依据：sdd-standard §5。
- **D3 实施由一个工作者按 TDD 做，不派实施子代理和任务级评审；只派一个新上下文、只读的子代理做核对** —— 备选：subagent-driven-development —— 理由：改动只有一句话 —— 来源：协调者决定 —— 依据：偏离 CLAUDE.md 硬性规则 3 的执行方式。
- **D4 本机不跑全量检查**，只跑账号页相关单元测试、lint、类型检查、格式检查和 320px 端到端，其余交给 GitHub —— 备选：`make check` —— 来源：协调者决定 —— 依据：arch.md §2。
- **D5 端到端 `COPY` 新增 `removePlugin`，取整句**，和 `removeBlog` 在同一处断言 —— 备选：只取片段 —— 理由：整句更能发现改字 —— 来源：Agent 自定 —— 依据：arch.md §5。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 本机跑相关子集，全量由 GitHub 跑 | 否（D4） |
| arch.md §5 每个 Scenario 有测试 | 单元逐字断言，端到端断言整句与 320px | 否 |
| docs/baseline/design.md §8 最小宽度 320px | `account.spec.ts` 320px 各组 | 否 |
| docs/baseline/design.md §9 文案 | 平实，无感叹号 | 否 |
| prod.md §8 通用验收项 | 只改静态说明，没有新的数据读写、外部调用或有成本的行为，AC-1 至 AC-6 不适用 | 否 |

## Risks / Trade-offs

- [「我的秘书」的 App 和网页版还没有这一句] → 由那边改，开放插件市场前完成。

## Migration Plan

无。

## Test Strategy

前端单元与组件：`AccountPage.test.tsx` 中英文逐字断言，证明「说明写到上架的插件」和「说明写到博客的内容」。端到端：`account.spec.ts` 320px 四组证明「手机宽度不溢出」，并断言整句。其余 Scenario 行为不变，沿用现有用例。

## Open Questions

无。
