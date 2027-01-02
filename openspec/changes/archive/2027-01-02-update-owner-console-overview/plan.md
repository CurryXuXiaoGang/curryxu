# Implementation Plan: update-owner-console-overview

Spec: openspec/changes/update-owner-console-overview/
Execution: 本会话按 superpowers:test-driven-development 直接实施（design D13：派工要求不开子代理）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- 组件里禁止写死色值、字号、间距、圆角，只能引用令牌（design.md §2.1）。不用阴影和渐变。
- 320px 不出现横向滚动条；放大到 200% 不裁字（design.md §8、§10）。
- 禁止 `any`；注释只写「为什么」；测试名含 Requirement 或 Scenario 名（arch.md §5）。
- 页眉页脚、接口、登录服务不改；仓库公开，不写账号号码、本机路径、密钥。
- 不跑 `make check` 与完整 `make e2e`；不推送、不归档。

## Tasks

### Task 1: 页眉行、两个标签、大标题
- OpenSpec tasks: 1.1
- Proves: 后台分两个标签；总览的大标题直接说结论；用户页列出每个人的概要
- Files: `apps/home/src/features/admin/{AdminPage.tsx,verdict.ts,text.ts,UsersView.tsx,UserView.tsx}` 与测试
- Interfaces: `verdict(todo): { title: string; sub: string; total: number }`；`UserView` 新增 `onState(result)`
- RED: 组件测试找不到「总览」链接与结论标题
- GREEN: 按 design D1、D3
- Verify: `pnpm --dir apps/home test`

### Task 2: 两个站各一块
- OpenSpec tasks: 1.2
- Proves: 总览里两个站各占一块；总览列出等待处理的事；处理事项在原站完成；一个站出问题只影响它那一块
- Files: `apps/home/src/features/admin/{SitePanel.tsx,TodoList.tsx,icons.tsx}`、`docs/contracts/owner-console.md`
- Interfaces: `TodoList({ todo, onRetry })`；每块是 `section`，以站名为标题
- RED: 找不到「已接上」与空块说明
- GREEN: design D4–D8
- Verify: 同上

### Task 3: 使用情况
- OpenSpec tasks: 2.1
- Proves: 总览给出全体数字；没有数的图合成说明卡；统计页一个站出问题只影响它那一部分
- Files: `apps/home/src/features/admin/OverviewView.tsx`、`useAdminQuery` 用法
- Interfaces: `OverviewView({ load, onLost, version })`
- RED: 找不到「使用情况」与说明卡
- GREEN: design D2、D12
- Verify: 同上

### Task 4: 版面与基线
- OpenSpec tasks: 3.1
- Proves: 后台铺满屏幕；两个站各占一半；各种缺法不空列
- Files: `apps/home/src/styles/{tokens.css,tokens.test.ts}`、`admin.module.css`、`charts/charts.module.css`、`apps/home/e2e/admin.spec.ts`、`docs/baseline/design.md`
- Interfaces: `--border-warm`
- RED: 样式测试缺 `--border-warm`；E2E 两块不并排
- GREEN: design D9–D11
- Verify: `make e2e E2E_ARGS="e2e/admin.spec.ts"`

## Review Focus

- 别人与身份确认前看到的页面不变；失去资格清数据。
- 缺数组合下的版面；深色下分隔线。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 2 |
| 2.1 | Task 3 |
| 3.1 | Task 4 |
