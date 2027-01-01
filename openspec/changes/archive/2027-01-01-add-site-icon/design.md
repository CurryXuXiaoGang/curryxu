# Design

## Context

见 proposal.md。`public/` 里的文件发布到网站根目录、`no-cache`；`/assets/` 带哈希、长期缓存；边缘放行带后缀的地址；CSP 为 `img-src 'self'`。

## Goals / Non-Goals

**Goals:** 只改 `apps/home` 的静态入口和图标文件。

**Non-Goals:** 不改 `viewer-request.js`、`infra/`、发布脚本。

## Decisions

- **D1 `favicon.svg`、`apple-touch-icon.png` 放 `apps/home/icons/`，由构建带哈希输出到 `/assets/`** —— 备选：放 `public/` 固定地址 —— 换图即换地址，可长期缓存；不放 `src/` 是因为它们不是 TS 源码，且本次避开另一个会话正在改的目录 —— Agent 自定 —— arch.md §3。
- **D2 `favicon.ico` 放 `apps/home/public/`** —— 备选：无（浏览器按固定地址要它）—— 根目录文件 `no-cache`，每次回源确认 —— 人确认（任务要求固定地址、回源确认）。
- **D3 `index.html` 依次声明 ico（`sizes="32x32"`）、SVG、apple-touch-icon** —— 备选：只声明 SVG —— `sizes="32x32"` 让支持 SVG 的浏览器选 SVG，其余用 ico —— Agent 自定。
- **D4 不给边缘 404 页写图标** —— 浏览器自己取 `/favicon.ico`，与 SVG 是同一图案 —— 人确认。
- **D5 e2e 用页面内 `Image` 加载和直接打开 `/favicon.ico` 来验证** —— 备选：断言浏览器自己的图标请求 —— 无界面浏览器默认不取图标；`Image` 与图标同受 `img-src` 约束 —— Agent 自定 —— arch.md §5。
- **D6 规划产物写完直接实施，不停在 G1** —— 任务要求中途不停 —— 人确认（coordinator 任务）；G1 阅读确认未做。

- **D7 用新图覆盖共用的 `app-icon.png`，引用它的代码与 `app-download` 规格不改** —— 备选：另起文件名并改引用 —— 规格只说展示「我的秘书」的图标，说法不变 —— 人确认（owner 经 coordinator 追加）。
- **D8 换这张图不另写失败测试** —— 备选：按像素或摘要断言 —— 静态资源替换，尺寸由现有单元与 e2e 测试检查，图案靠截图核对 —— Agent 自定 —— arch.md §5。

- **D9 账号页博客那一格也用这张图，只改 `SiteLinks.tsx`、它的测试和只给那个字用的样式** —— 备选：留到后续 —— owner 要所有图标统一；另一个会话没有改这个文件。图仍是装饰（`alt=""`），链接名字不变，停用样子两格相同 —— 人确认（coordinator 追加）；删 `.tileIcon` 的网格居中、底色、字重为 Agent 自定 —— design.md 可访问性。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §5 测试分层与可追溯 | 构建产物 Vitest + Playwright，测试名含需求名 | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 不加脚本 | 否 |
| arch.md §7 依赖、第三方 | 不加依赖，同源文件 | 否 |
| arch.md §4 注释只写为什么 | 照做 | 否 |
| design.md 视觉 | 图标由 owner 选定；不改页面内容 | 否 |
| prod.md §8 AC-1 至 AC-6 | 静态公开图标：无用户数据、登录、外部服务、成本、列表，均不适用 | 否 |

## Risks / Trade-offs

- [浏览器缓存「无图标」的旧状态] → 首次发布后可能要刷新或重开标签才出现。
- [根目录的 `favicon.ico` 不随旧版本回滚删除] → 无害。

## Migration Plan

无。只新增地址。

## Test Strategy

| Scenario | 层 | 证明 |
|---|---|---|
| 页面声明的图标能取到 | e2e | `Image` 加载两个图标，无 `securitypolicyviolation`；单元查尺寸与不透明 |
| 固定地址的图标 | 单元 + e2e | 构建结果里 ico 含三个尺寸；`/favicon.ico` 200。`no-cache` 由现有发布脚本测试 `infra/tests/release_web_test.sh` 覆盖 |
| 不存在的地址与后台地址图标相同 | e2e | `/admin` 声明 SVG；404 页不声明图标（取 `/favicon.ico`） |
| 换图后拿到新图 | 单元 | 构建结果里两个地址带内容哈希 |

## Open Questions

无。
