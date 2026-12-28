# Verification: add-account-language

## Implementation Evidence

记录时间 2026-12-28。代码头 `0ede29a`（已含 `origin/main` `785603b`）。**还没有合入 PR 27。**

### GitHub 检查（草稿 PR 31）

| commit | 覆盖 | 结果 |
|---|---|---|
| `aca0c9d` | Task 1、2 | 通过（run 52216003544） |
| `0146539` | Task 3、4 | 通过（run 52217579653） |
| `6b62107` | Task 5、6 | `check`、`security` 通过；`e2e` 有一条失败（`account.spec.ts` 版式断言的时间差，`0ede29a` 改稳） |
| `726830a` | Task 7 | `ci`、`sdd-check` 全部通过（run 52222337239、52222337107） |
| 最终提交 | 整分支评审的修复、版式断言、文档 | **推送后才有结果，本记录里还没有** |

### 本机定向检查（`0ede29a`）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 45 个文件、889 个用例通过 |
| `apps/home` 的 `typecheck`、`lint`、`format:check` | 通过 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 个文件、440 个用例通过 |
| `vitest run` `language`、`migration`、`session` 三个集成测试 | 51 个通过 |
| `apps/auth` 的 `tsc --noEmit`、`eslint`、`prettier --check` | 通过 |
| `make e2e E2E_APP=home`，`account`、`language`、`sign-in` 三个文件 | 42 个通过 |

本机没有跑整套 `make check`、`make e2e`（在 GitHub 上跑）。

### 首屏 JS（gzip）

改代码前（已合页眉分支）127456 B，现在 128125 B，增加 669 B；上限 153600 B。PR 27 的 `/news` 还没合入，合入后要重测。

### Scenario → 测试

| 能力 / Scenario | 用例位置 |
|---|---|
| auth-service：保存成功、不认识的值、没有会话或协议过期 | `apps/auth/test/integration/language.test.ts`「网页保存账号语言」 |
| auth-service：记过与没记过、注销后重新注册 | 同上「会话状态带账号语言」 |
| legal-documents：账号信息里列出、主要变化里说明 | `apps/auth/test/unit/legal-content.test.ts`「载明账号里的界面语言」 |
| 换设备 | `e2e/language.spec.ts`；`AccountLanguage.test.tsx` |
| 登录了但没改过、账号里的选择盖过登录前点的、没同意新协议时点的 | `AccountLanguage.test.tsx` |
| 老用户打开不闪、退出后跟系统走、填到一半语言变了 | `AccountLanguage.test.tsx`、`e2e/language.spec.ts` |
| 会话已失效、登录服务连不上、旧登录服务没有账号语言 | `AccountLanguage.test.tsx` |
| 答复前就点了、保存失败 | `AccountLanguage.test.tsx` |
| 登录后要确认协议、在确认页退出 | `AccountLanguage.test.tsx`「页面内登录状态变化时页眉跟上」 |
| 切换并记住、下次打开、旧选择作废、禁止存储 | `lib/i18n/i18n.test.ts`、`e2e/home.spec.ts` |
| 主页不需要登录、直接打开和刷新、不存在的地址 | `e2e/home.spec.ts`、`e2e/routing.spec.ts`（现有用例） |
| 直接打开某一期早报 | **未做**：等 PR 27 合入 |
| sign-in-pages：英文浏览器、其他中文变体、选择优先于浏览器、填到一半切换、协议页面切换 | 现有用例（`LoginPage.test.tsx`、`i18n.test.ts`、`e2e`） |

### 基线自检（对照 design.md 的表）

- 分层：网页经 `lib/auth-api/`，登录服务 controller → service → repository，`docs/contracts/login.md` 已更新。
- 迁移只加可空列；没有改过已应用的迁移文件；没有加依赖，没有 `any`。
- 语言保存的日志只有事件名和账号编号（集成测试断言）。
- 没有新增界面文案和样式。
- 只本人可读写；401、403 有用例。

### 还差的步骤

1. PR 27 合入 `main` 后再合一次 `main`：核对「地址可直接打开」的 delta 与它一致、`/news` 的页面语言随切换变化、`/news` 首屏 ≤ 153600 B。tasks.md 5.1 因此保持未勾选。
2. 最终提交的 GitHub 检查。
3. 第 4 步验证（`/openspec-verify-change`，新上下文）。
4. 上线当天核对 `LEGAL_VERSION`（现为 `2026-12-29`）。

## OpenSpec Verify

未做。

## Baseline Compliance

未做（验证阶段填写）。

## Human Acceptance

- 2026-12-28，owner 在待办 96 回答「可以，检查通过就直接上线」（事件 e2135）。owner 看的是文字写的做法和协议中文原句，没有看过实现。
- **一处例外（协调者定，2026-12-28 已告诉 owner）**：404 页由 CloudFront 函数按浏览器首选语言生成，读不到这次访问的选择和账号语言，所以它不跟账号语言走。
- 上线后验收：未做。用手机和电脑各看一次换设备场景。
