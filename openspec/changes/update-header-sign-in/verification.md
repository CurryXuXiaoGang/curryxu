# Verification: update-header-sign-in

## Implementation Evidence

时间 2026-12-28；实现提交 `8b26a12`（自 `be3f13c`：`0b24f98`、`62acea0`、`8b26a12`）。`79fccb2` 及之后只有文档。分支已由协调者推送（`79fccb2`），草稿 PR 已开。

### 本机命令（产品代码与 `8b26a12` 相同）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 44 个文件、823 条通过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 三条都退出码 0 |
| `pnpm --dir apps/home build` | 退出码 0；首屏 JS 127456 B，上限 153600 B |
| `make e2e E2E_APP=home E2E_ARGS="e2e/home.spec.ts e2e/sign-in.spec.ts e2e/account.spec.ts e2e/acceptance.spec.ts e2e/reset-password.spec.ts"` | 97 条通过（`79fccb2`） |
| `.sdd/scripts/check.sh` | 27 项通过、0 项失败 |

以上都经 `lockf` 排队或为离线检查。`make check` 与整套 `make e2e` 按协调者安排在 GitHub 上跑，本机未跑。

### GitHub 检查（协调者推送并回报）

| 提交 | 结果 |
|---|---|
| `79fccb2` | 待协调者回报 |

tasks.md 的 3.2 与 4.1 等这一行填好再勾。

### 首屏 JS（gzip）

| 改动前（`be3f13c`） | 改动后（`8b26a12`） | 增加 |
|---|---|---|
| 127214 B | 127456 B | 242 B（本次预算 1536 B） |

### TDD 与评审

- Task 1、2 先确认单元测试按预期失败再实现；Task 1 有 3 条已登录用例在改之前就通过（页眉原来总是「账号」）。Task 3 改断言前跑过一次 `home.spec.ts`：9 条按旧文字失败。
- 每个 Task 由没参与实现的子代理评审，三个都通过。
- 整分支终审：无 Critical；1 条 Important（design.md D18，协调者定今天接受）；Minor 见下。

留着没改的小问题（终审认为不挡合并）：
- `fake-auth.spec.ts` 第一条用例打开 `/` 时页眉的匿名查询会清 Cookie，若答复晚于注册会让用例偶发失败。
- 「答复前空着且不跳动」没有单独断言「其他项」列表非空；中文两个词同宽，占位宽度只有英文 1280px 能证明。

### Scenario → 测试覆盖

单元测试在 `apps/home/src/app/AccountEntry.test.tsx`、`Header.test.tsx`；端到端在 `apps/home/e2e/home.spec.ts`。

| Scenario | 测试 |
|---|---|
| 页眉的账号入口 / 未登录时点登录 | 端到端同名用例 |
| 页眉的账号入口 / 已登录时显示账号 | 单元、端到端同名用例 |
| 页眉的账号入口 / 需要重新确认协议算已登录 | 单元同名用例 |
| 页眉的账号入口 / 英文界面与手机菜单 | 单元、端到端同名用例 |
| 页眉的账号入口 / 查询失败显示登录 | 单元同名用例（500、网络错误、返回 HTML） |
| 查询登录状态期间 / 答复前空着且不跳动 | 单元「答复前空着」；端到端同名用例（1280、375px × 中英文） |
| 查询登录状态期间 / 超过一秒先显示登录 | 单元两条 |
| 查询登录状态期间 / 切换语言与改变宽度不再查询 | 单元同名用例 |
| 从后退缓存回来 / 退出后按返回、恢复后查询迟迟没有答复 | 单元同名用例（派发 `pageshow`，没有用真实浏览器的后退缓存） |
| 主页不需要登录 / 认证服务不可用时主页照常、已登录时内容相同 | 端到端同名用例 |
| 顶部导航 / 桌面导航、手机菜单 | `Header.test.tsx` 与端到端同名用例 |

### 截图

`.superpowers/screenshots/`（不进 git），用临时 spec 在假登录服务上拍，拍完已删：`{1280,390}-{zh,en}-{signed-out,signed-in}.png` 共 8 张，390 的菜单为展开状态。逐张看过，文字与登录状态、语言一致。

### 基线自检（design.md 的 Baseline Compliance）

| 条款 | 依据 |
|---|---|
| arch.md §2 绿灯与端到端 | 等 GitHub 结果 |
| arch.md §3 分层 | 页眉经 `lib/auth-api` 的 `session()`，没有新的 `fetch` |
| arch.md §4 TypeScript、不加依赖 | `typecheck`、`lint` 通过；`package.json` 与锁文件无改动 |
| arch.md §5 测试可追溯 | 上表 |
| arch.md §6 首屏 JS ≤ 150 KB | 127456 B |
| arch.md §7 账号与隐私 | 不写浏览器存储，不渲染昵称邮箱（单元与端到端断言）；登录服务与 CSP 无改动 |
| arch.md §8 发布与回滚 | 未发布；按 D16 |
| docs/baseline/design.md §2 令牌 | 新样式只有排版属性 |
| docs/baseline/design.md §6、§7 | 1 秒内空着、之后显示「登录」；答复前键盘与读屏跳过（端到端断言） |

### 和规划不一样的地方

- 全量检查改在 GitHub 上跑；推送与开 PR 由协调者做。
- 多改了 `reset-password.spec.ts`：「已登录时打开找回密码页」原来断言没有新请求，现在断言恰好一次 `auth/session`（页眉的查询）。
- design.md 增加 D18（页面不重载的退出不更新页眉，协调者定）、D19（错误页会再查一次，Agent 自定）。

## OpenSpec Verify

尚未运行。

## Baseline Compliance

verify 阶段填写。

## Human Acceptance

待 owner 按 `owner-checklist.md` 验收。
