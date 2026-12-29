# Design

## Context

根因（端到端在 Chromium 与 WebKit 上复现）：弹窗关闭时，组件用脚本把焦点交给第一份方格。弹窗打开时焦点不在任何元素上（点重复的方格不移动焦点；Safari 点按钮不给焦点），或者之后按了 Esc，浏览器就把交回的焦点算作 `:focus-visible`，样式里键盘聚焦的那一套随之停掉动画。

## Goals / Non-Goals

见 proposal.md。

## Decisions

- **D1 用 click 事件的 `detail` 区分打开方式（0 是键盘），只有键盘打开的才交回焦点** —— 备选：`focus({ focusVisible: false })`（浏览器支持不齐，未验证）；把「键盘模式」改由脚本维护类名（要改样式，面大） —— 不依赖各浏览器的 `:focus-visible` 判断 —— Agent 自定 —— arch.md §4
- **D2 指针打开时，先让这一排里已有的焦点失焦** —— 备选：只是不交回焦点 —— 原生弹窗关闭时会把焦点还给打开前的元素，Chromium 点第一份、按 Esc 就会停住 —— Agent 自定
- **D3 指针打开的，关闭后焦点不回方格（改了原需求）** —— 备选：保持交回 —— 交回就无法保证这一排继续移动；owner 只要求键盘打开的交回 —— Agent 自定
- **D4 增加 WebKit 项目，只跑 `social-focus.spec.ts`** —— 备选：全部用例都跑 WebKit（超出本次范围） —— WebKit 不认 `host-resolver-rules`，用例里拦请求转给本机假站点 —— Agent 自定（两种浏览器是任务要求）—— arch.md §5
- **D5 实施不派子代理** —— 备选：subagent-driven-development —— 任务要求由本会话自己做 —— 人确认

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 | `make check`、`make e2e E2E_APP=home` | 否 |
| arch.md §4 React | 只用事件与 ref，无新依赖 | 否 |
| arch.md §5 测试分层 | Vitest + Playwright | 否 |
| design.md 键盘与焦点环 | 键盘流程与焦点环不变 | 否 |
| CLAUDE.md 执行方式 | 见 D5 | 偏离流程，任务要求 |

## Risks / Trade-offs

- [读屏激活若报告 `detail` 大于 0，会按指针处理，关闭后焦点不回方格] → 未在 VoiceOver 上验证
- [Playwright 的 WebKit 不是 iPhone Safari] → 合并前或上线后在真机上点一次

## Migration Plan

无。

## Test Strategy

- 「用指针打开后关闭」：Vitest 查焦点；Playwright 在 Chromium 与 WebKit 上查这一排在动、暂停仍暂停
- 「打开与关闭」「视频号的弹窗」：Vitest 与 Playwright 键盘用例

## Open Questions

无。
