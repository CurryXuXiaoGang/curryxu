# Implementation Plan: add-site-icon

Spec: openspec/changes/add-site-icon/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

> 实际执行偏离：任务要求本 worker 自己做、不开子代理，故按 TDD 在本会话内完成。

## Global Constraints

- arch.md §5：「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」
- arch.md §6：首屏 JS（gzip）≤ 150 KB。
- arch.md §4：「注释只写「为什么」，不解释「是什么」。」
- 任务：图直接用不改；不碰 `apps/home/src/features/`（追加任务只改 `SiteLinks` 及其测试、样式）、`apps/home/src/app/`、`apps/auth/`、`viewer-request.js`、`infra/`（`src/components/app-icon.png` 除外的引用代码也不动）。

## Tasks

### Task 1: 网站图标
- OpenSpec tasks: 1.1、1.2
- Proves: home-page / 网站图标 / 全部四个 Scenario
- Files: `apps/home/icons/{favicon.svg,apple-touch-icon.png}`、`apps/home/public/favicon.ico`、`apps/home/index.html`、`apps/home/src/site-icon.test.ts`、`apps/home/e2e/site-icon.spec.ts`
- Interfaces: 无
- RED: 两个测试文件；`index.html` 里没有图标声明，测试失败
- GREEN: 从 `.superpowers/input/` 原样复制三个文件；`index.html` 加三个 `<link>`
- Verify: 单元与 e2e 通过

### Task 2: 「我的秘书」图标
- OpenSpec tasks: 2.1
- Proves: app-download 现有需求（不变）
- Files: `apps/home/src/components/app-icon.png`
- Interfaces: 无
- RED: 无（见 design.md D8）
- GREEN: 从 `.superpowers/input/app-icon.png` 原样覆盖
- Verify: `DownloadPage.test.tsx`、`download.spec.ts` 通过，截图核对

### Task 3: 账号页博客那一格的图标
- OpenSpec tasks: 2.2
- Proves: 账号页现有需求（不变）
- Files: `apps/home/src/features/account/{SiteLinks.tsx,SiteLinks.test.tsx,account.module.css}`
- Interfaces: 无
- RED: `SiteLinks.test.tsx`，博客那一格是 `span` 不是图片
- GREEN: 两格共用同一个 `<img>`
- Verify: 单元与账号页 e2e 通过，截图核对

## Review Focus

- 构建产物里 SVG / PNG 带哈希且没有内联成 `data:`。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 1 |
| 2.1 | Task 2 |
| 2.2 | Task 3 |
