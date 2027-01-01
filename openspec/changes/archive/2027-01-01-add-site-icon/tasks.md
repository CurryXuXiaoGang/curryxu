# Tasks

## 1. 网站图标

- [x] 1.1 写构建产物测试并加入三个图标和 `index.html` 的声明（Req: 网站图标；Verify: `vitest run src/site-icon.test.ts`）
- [x] 1.2 写 e2e：图标能加载、`/favicon.ico` 200、`/admin` 与不存在地址的图标（Req: 网站图标；Verify: `make e2e E2E_ARGS="e2e/site-icon.spec.ts"`）

## 2. 「我的秘书」图标

- [x] 2.1 用新图覆盖 `app-icon.png`（Req: 下载页（app-download，需求不变）；Verify: 下载页单元与 e2e 测试、下载页与账号页截图）
- [x] 2.2 账号页博客那一格改用同一张图（Req: 账号页的站点入口（需求不变）；Verify: `SiteLinks.test.tsx`、账号页深浅两色截图）
