# Verification: fix-social-row-stuck

## Implementation Evidence

时间：2026-12-28（Asia/Shanghai）。代码提交 `aa998b1`，下面提交后的命令在 `2881e75`（只多了文档）上运行。没有调用 AWS 或线上服务。

### 根因

弹窗关闭时脚本把焦点交给第一份方格。打开时焦点不在任何元素上（点重复的方格不移动焦点），或之后按了 Esc，浏览器就把它算作 `:focus-visible`，键盘聚焦的样式停掉了动画。

### 先红后绿

| 阶段 | 命令 | 结果 |
|---|---|---|
| 红（修复前） | `playwright test social-focus.spec.ts` | 6 failed / 12 passed。Chromium：第一份按 Esc、重复份按关闭按钮与 Esc、手指点重复份；WebKit：第一份与重复份按 Esc。失败处都是动画不在（`Expected "running"`，`Received null`） |
| 红（修复前） | `vitest run src/features/home/social` | 5 failed / 40 passed |
| 绿 | `vitest run src/features/home/social` | 45 passed |
| 绿（`2881e75`） | `make e2e E2E_APP=home` | 退出码 0，198 passed（`apps/home` 全部端到端；Chromium，加 WebKit 的 9 个焦点用例） |

Playwright 的 WebKit 里，鼠标点开、点「关闭」按钮在修复前没有复现；它不是 iPhone Safari。

### `make check`（`2881e75`）：没有通过

退出码 2，停在 `make test`。`apps/auth` 的 `test/unit/config.test.ts`（55 个里 1 个）失败：子进程超过 15 秒超时被 `SIGTERM`。这台电脑随后实测 load average 50，本 change 没有改 `apps/auth`；超时由负载引起是判断，没有用重跑证实。

- 通过：接口契约检查、lint、类型检查、后端 pytest 77、`apps/web` Vitest 721、`apps/home` Vitest 833、`apps/auth` Vitest 871（另 1 个失败）
- 没有运行：`build`、`auth-image-check`、`deploy-check`、`infra-check`。全量检查留给推送后的 GitHub CI

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 用指针打开后关闭 | `social-focus.spec.ts`「用指针打开后关闭」、`social.test.tsx` 同名 |
| 打开与关闭 | `social-focus.spec.ts`「键盘打开」、`social.spec.ts`、`social.test.tsx` |
| 视频号的弹窗 | `social.spec.ts`、`social.test.tsx` |
| 说明里带公众号名字、没有配置名字、没有二维码 | `social.test.tsx`（原有） |

## OpenSpec Verify

### 2026-12-28，`2881e75`，不是新上下文（实施会话自己做的）

| 维度 | 结果 |
|---|---|
| 完整性 | 任务 2/2；MODIFIED 需求 1 条 |
| 正确性 | 需求已实现（`SocialRow.tsx` 的 `openQrFrom` / `closeQr`），Scenario 均有测试 |
| 一致性 | D1–D4 与代码一致 |

- CRITICAL：无
- WARNING：无
- SUGGESTION 1：视频号的指针关闭只有单元测试，端到端只跑公众号。两者走同一段代码，不补
- SUGGESTION 2：iPhone 真机与 VoiceOver 没有验证，见 design.md Risks；真机步骤留在 tasks.md 的 Workflow follow-up

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §2 绿灯 | 见上 | **本机未达到**，合并前以 GitHub CI 为准 |
| arch.md §4 React | `make check` 里的 lint 与类型检查通过；无新依赖 | 符合 |
| arch.md §5 测试分层 | Vitest + Playwright | 符合 |
| design.md 焦点环 | 键盘路径用例断言 `:focus-visible` | 符合 |
| CLAUDE.md 执行方式 | 未派子代理 | 偏离，design.md D5 |

## Human Acceptance

未做。owner 没有看过这处代码，也还没有在手机上试过。
