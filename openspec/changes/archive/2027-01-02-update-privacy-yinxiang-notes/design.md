# Design

## Context

动机见 proposal.md。协议正文是 `apps/auth/src/legal/content/` 下四份静态 HTML，版本号和生效日期取自 `LEGAL_VERSION`（现为 `2027-01-01`，V3.12）。改后全文由协调者给出，放在 `.superpowers/input/`（不进 git）。

## Goals / Non-Goals

**Goals:** 四份正文与改后全文逐字相同；需求有中英文测试；发布与退回有说明。

**Non-Goals:** 见 proposal.md。

## 批准记录

owner 2027-01-02 早上看过 17 处改动的对照页后答复，由协调者转告：

- 问「附件里改的这些，都照这样写吗？」，答「可以，都照这样写」。
- 问「印象笔记插件怎么开？」，答「先只给我自己开」。
- 问「可以合并政策 V3.13，并发布到 curryxu.com 吗？」，答「可以，合并并发布」。

## Decisions

- **D1 四份正文整份换成改后全文** —— 备选：手工逐句改 —— 理由：`cmp` 即可证明逐字相同 —— 来源：协调者决定（任务书）。
- **D2 `LEGAL_VERSION` 改为 `2027-01-02`**，所有账号登录时重新同意一次；那天发不出去就改成实际发布日 —— 备选：沿用 `2027-01-01` —— 来源：协调者决定（任务书）—— 依据：arch.md §7。
- **D3 只用 `release-auth`，没有迁移，不发网页** —— 来源：协调者决定（任务书）—— 依据：arch.md §8。
- **D4 英文版的运营公司名写 `Beijing Yinxiang Biji Technology Co., Ltd.`** —— 这是按拼音写的，不是对方的官方英文名（没有查到官方写法）；中文版写它服务条款里的全名。备选：英文版保留中文名并放宽「英文版不含汉字」—— 来源：协调者决定 —— 依据：「中英文结构一致」。
- **D5 印象笔记写成一条 ADDED 需求；接收方、主要变化、有道云笔记三条用 MODIFIED 改准** —— 有道云笔记那条改的是协议里两句被新正文改写的断言。保存期限表和安全措施里原有的断言仍然成立，不改 —— 来源：Agent 自定 —— 依据：sdd-standard §3.2。
- **D6 主要变化只写 V3.13 一版**：测试里 V3.12 主要变化的断言换成 V3.13 的 —— 来源：Agent 自定 —— 依据：「载明当前版本的主要变化」。
- **D7 规划后直接实施，由本工作者按 TDD 做，不派子代理写代码，不做任务级评审**；唯一的子代理是新上下文、只读的核对 —— 备选：subagent-driven-development —— 来源：协调者决定（任务书）—— 依据：偏离 CLAUDE.md 硬性规则 3 的执行方式。
- **D8 不推送、不合并、不发布、不归档**，等 owner 看过原文 —— 来源：协调者决定（任务书）。owner 批准以后已归档，推送、合并、发布由协调者做。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 本机跑登录服务全部单元测试、lint、类型检查、格式检查和 `apps/home` 协议测试 | 否（全量检查交给 GitHub；任务书要求） |
| arch.md §5 每个 Scenario 有测试 | `legal-clauses.test.ts`、`legal-content.test.ts` | 否 |
| arch.md §7 隐私 | 只改说明文字 | 否 |

## Risks / Trade-offs

- [owner 改字] → 换改后全文，改对应断言，重跑检查。
- [发布日不是 `LEGAL_VERSION`] → 发布前改日期和测试断言。

## Migration Plan

`release-auth`，没有数据库迁移。退回见 `infra/README.md` 的 V3.13 一段。

## Test Strategy

登录服务单元测试：条款在 `legal-clauses.test.ts`，版本号和历史版本在 `legal-content.test.ts`；逐字一致用 `cmp`。

## Open Questions

无。
