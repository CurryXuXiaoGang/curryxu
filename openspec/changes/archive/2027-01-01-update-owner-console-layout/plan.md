# Implementation Plan: update-owner-console-layout

Spec: openspec/changes/update-owner-console-layout/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- 组件里禁止写死色值、字号、间距、圆角，只能引用令牌（design.md §2.1）。
- 320px 不出现横向滚动条；放大到 200% 不裁字（design.md §8、§10）。
- 权限只在服务端校验（arch.md §7）；禁止 `any`；注释只写「为什么」。
- 不 mock 数据库；测试名含 Requirement 或 Scenario 名（arch.md §5）。
- curryxu.com 页面首屏 JS（gzip）≤ 150 KB（arch.md §6）。
- 仓库公开：不写账号号码、本机路径、邮箱、密钥、站长账号编号、没修的弱点。
- 不跑 `make check` 与完整 `make e2e`；不推送、不归档。
- 提交：Conventional Commits，作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Tasks

### Task 1: 会话 owner 字段与账号页按钮
- OpenSpec tasks: 1.1、1.2
- Proves: auth-service / 会话查询标出站点所有者；owner-console / 账号页给所有者一个进后台的按钮、后台不进导航与搜索
- Files: `apps/auth/src/auth/auth.controller.ts`（或 auth.service）、`apps/auth/test/integration/session.test.ts` 或 `admin-access.test.ts`、`docs/contracts/login.md` §3；`apps/home/src/lib/auth-api/{types.ts,guards.ts,client.test.ts}`、`apps/home/src/features/account/{AccountPage.tsx,AccountPanel.tsx,AccountPage.test.tsx}`、`apps/home/src/lib/i18n/{zh,en}.ts`、`apps/home/e2e/{account.spec.ts,admin.spec.ts,support/fake-auth/state.ts}`
- Interfaces: `Session.owner?: true`；`AccountPanel` 新增 `owner?: boolean`；i18n 键 `admin`（管理后台 / Admin）
- RED: 集成测试断言所有者回复含 `owner: true`、别人 `not.toHaveProperty('owner')`；组件测试找不到链接「管理后台」
- GREEN: 非 anonymous 且 `user.id === config.ownerAccountId` 时追加 `owner: true`；`{owner && <a href="/admin" className={form.secondaryButton} {...leaveGuard(codesUnsaved)}>{t.admin}</a>}` 放在退出按钮上方；假登录服务的会话回复同样追加
- Verify: `pnpm --dir apps/auth test`、`pnpm --dir apps/home test`、`make e2e E2E_ARGS="e2e/account.spec.ts"`

### Task 2: 后台换主页的页眉页脚
- OpenSpec tasks: 2.1
- Proves: owner-console / 后台和主页用同一个页眉和页脚、后台连不上时如实说明
- Files: `apps/home/src/lib/i18n/index.tsx`、`apps/home/src/app/{Header.tsx,Shell.tsx,Header.test.tsx}`、`apps/home/src/features/admin/{AdminPage.tsx,AdminPage.test.tsx}`、`apps/home/e2e/admin.spec.ts`
- Interfaces: `I18nProvider` 新增 `fixed?: Lang`（固定时 `t`、`lang`、`<html lang>` 用它）；上下文暴露后 `Header` 在固定时不画语言按钮
- RED: 组件测试：所有者看到 banner、contentinfo、无语言按钮、账号语言 en 时仍是中文；别人、加载中、503 没有 banner
- GREEN: `ok` / `mfa_required` 两种结果包 `<I18nProvider fixed="zh"><Shell variant="showcase">`；内容包 `<div className="container …">`
- Verify: `pnpm --dir apps/home test`；`make e2e E2E_ARGS="e2e/admin.spec.ts"`

### Task 3: 铺满屏幕与重排
- OpenSpec tasks: 2.2
- Proves: owner-console / 后台铺满屏幕
- Files: `apps/home/src/styles/tokens.css`、`apps/home/src/features/admin/{admin.module.css,charts/charts.module.css,AdminPage.tsx,TodoList.tsx,OverviewView.tsx,UsersView.tsx,UserView.tsx}`、`apps/home/e2e/admin.spec.ts`、`docs/baseline/design.md`
- Interfaces: 令牌 `--container-max-admin: 2400px`；后台外壳在时 `html[data-wide]`，`--container-max` 取它
- RED: E2E：1440 与 1920 宽时 `h1` 左边 = 页眉站名左边 = 24px、内容右边距 24px；概况五个数字同一行；图表第一行 ≥2 张
- GREEN: 按 design D4–D8 的样式与结构
- Verify: `pnpm --dir apps/home test && pnpm --dir apps/home build`；`make e2e E2E_ARGS="e2e/admin.spec.ts"`

## Review Focus

- 非所有者任何路径都看不到页眉、页脚、后台字样；`data-wide`、`data-page` 离开后撤掉。
- 别人的会话回复逐字不变。
- 原有场景（noindex、焦点、200%、320px）不回退。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | Task 1 |
| 2.1 | Task 2 |
| 2.2 | Task 3 |
