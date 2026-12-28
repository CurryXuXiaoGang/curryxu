# Implementation Plan: fix-social-row-stuck

Spec: openspec/changes/fix-social-row-stuck/
Execution: 本会话直接实施（design.md D5）

## Global Constraints

绿灯 = `make check` 通过（arch.md §2）。

## Tasks

### Task 1: 按打开方式归还焦点
- OpenSpec tasks: 1.1、1.2
- Proves: home-page / 公众号二维码 / 用指针打开后关闭、打开与关闭
- Files: `apps/home/src/features/home/social/SocialRow.tsx`、`social.test.tsx`、`apps/home/e2e/social-focus.spec.ts`、`social.spec.ts`、`apps/home/playwright.config.ts`、`scripts/e2e.sh`、`.github/workflows/ci.yml`
- Interfaces: 组件对外无变化
- RED: 指针打开后关闭，焦点落回方格，动画停止
- GREEN: `detail > 0` 时先让这一排失焦，关闭时不交回焦点
- Verify: `make check`、`make e2e E2E_APP=home`

## Review Focus

键盘路径是否不变。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 1 |
