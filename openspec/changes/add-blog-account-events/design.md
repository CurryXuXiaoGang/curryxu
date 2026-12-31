# Design

## Context

见 proposal.md - Why。`account_events` 已有 `target` 列；注销事务只写 `mysecretary`，派发器不看 `target`，地址和受众写死。`blogOrigin` 已在配置和 `infra/cfn/app.yaml` 里。

## Goals / Non-Goals

**Goals:** 两个目标各写各发；目标相关的取值集中一处。
**Non-Goals:** 表结构与迁移、新配置、博客的接收接口、协议正文。

## Decisions

- **D1 目标对照表** `account-events/event-targets.ts`：目标 → 站点配置项、路径、受众；注销写哪些目标也取它的键 —— 备选：派发器和注销仓库各自写判断 —— 只改一处 —— 人确认（要求用对照表）；文件位置与「写入目标取表的键」为 Agent 自定 —— arch.md §3。
- **D2 受众由调用方传给 `EventTokenService.sign`** —— 备选：令牌服务自己查表 —— `tokens/` 不依赖 `account-events/` —— Agent 自定 —— arch.md §3 分层。
- **D3 不认识的目标**返回失败结果 `errorName: 'UnknownTarget'`，不签令牌、不发请求，走现有的退避与卡住日志；不另加即时日志 —— 备选：抛异常；每次记一行 —— 「照常」即与其他失败一致 —— 行为人确认，错误名与不加即时日志为 Agent 自定 —— arch.md §3 可观测。
- **D4 查表只认表自己的键**（`Object.hasOwn`）—— 备选：直接下标 —— `constructor` 之类的值不能被当成已知目标 —— Agent 自定。
- **D5 约定升第 8 版，arch.md 升 v1.9** —— Agent 自定（版本号）。
- **D6 规划未经人逐个文件确认即进入实施**：协调者的任务单要求规划、实施连续完成；核对在另一个会话 —— 人确认（任务单）。
- **D7 实施不派子代理**：由本会话直接按 TDD 做，逐任务评审留给另一个会话的核对 —— 备选：CLAUDE.md 要求的 subagent-driven-development —— 任务单禁止子代理和帮手 —— 人确认（任务单）。偏离 CLAUDE.md 硬性规则 3。
- **D8 注销确认说明用 owner 批准的中英文原文**（2026-12-31，待办 151），只换 `deleteConfirmBody`，不改版式 —— 人确认。它说到的博客功能还没开放，所以随本分支一起等博客接口上线后合并。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §3 分层 | 表与派发逻辑在 `account-events/`，写库仍在 `*.repository.ts` | 否 |
| arch.md §3 登记制 | 不新增个人数据表 | 否 |
| arch.md §3 任务 | 沿用现有的数据库发件箱与退避 | 否（沿用已上线机制） |
| arch.md §4 超时与日志 | 沿用 5 秒超时；日志不含用户编号和令牌 | 否 |
| design.md（界面基线） | 只换文字，沿用现有样式；320 宽由端到端断言不横向溢出 | 否 |
| arch.md §5 测试 | 集成测试连真实 PostgreSQL，发送用假实现 | 否 |

## Risks / Trade-offs

- [博客接口未上线就发布] → 博客那条一直重试，超过 1 小时触发 `curryxu-com-account-event-stuck`。所以博客接收接口上线以前不能合并：合并以后任何一次 `release-auth` 或 `release-all` 都会把本改动带上线。
- [退回旧版登录服务] 旧代码不看 `target`：待发的博客通知会被发到秘书，秘书返回 2xx 后即删除，博客收不到 → 写进 infra/README.md：退回前确认博客通知没有积压（日志里没有 `target` 为 `blog` 的 `account_event_stuck`）。
- [滚动发布时新旧任务并存] 同上原因，旧任务可能领走新任务刚写的博客通知。新任务提交后立即领取，窗口很小 → 接受；发布时避开注销操作。
- [隐私政策与实际不符] 已解决：协议 V3.7（`main` 的 `9e654d8`，2026-12-31 13:54 上线）正文写明「为通知我的秘书清除数据（我们开始向博客发送注销通知以后，也通知博客）」，保存期限表写明「我的秘书一条；我们开始向博客发送注销通知以后，博客也有一条」。发布前不用再改政策。

## Migration Plan

无数据库迁移。分支**先不合并**。上线顺序：博客接收接口上线 → 合并（先把分支接到最新的 `main`；政策文字已由 V3.7 上线） → `release-all`（网页也改了）。发布前已注销的账号，博客那时没有读者数据，不补发。回退见 Risks 第二条。

## Test Strategy

| Scenario | 层 |
|---|---|
| 地址与受众、一边失败、一边超时、不认识的目标、只有博客卡住、送达后删除、并发注销 | 集成 `account-events` / `account-delete` / `account-delete-concurrency` |
| 令牌受众与 `jti`、访问令牌拒收两种事件受众 | 单元 `event-token`、`access-token`；集成 `nickname-sync` |

确认说明文字由 `apps/home` 组件测试逐字证明，320 宽不溢出由端到端 `account` 证明。

超时在派发层用假发送器返回 `TimeoutError` 证明；5 秒超时本身由现有单元 `account-event-sender` 证明。

## Open Questions

无。
