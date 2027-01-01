# Implementation Plan: update-latest-posts-owner-only

Spec: openspec/changes/update-latest-posts-owner-only/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- 「`strict` 打开；禁止 `any`」「所有外部调用……必须设置超时」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 只改 `apps/home` 与 `infra/README.md`；不改登录服务、数据库、云资源。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱、密钥、没修的弱点。
- 提交作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`，末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。不推送、不归档、不发布。
- 不跑 `make check` 和 `make e2e` 全量；只跑主页的检查和改到的 e2e 文件。

## Tasks

### Task 1: 首页只列站长写的文章

- OpenSpec tasks: 1.1、1.2
- Proves: home-page / 最近的文章列表、向博客取文章（delta 里的全部场景）
- Files:
  - Modify: `apps/home/src/lib/blog-posts/index.ts`、`index.test.ts`
  - Modify: `apps/home/src/features/home/LatestPosts.test.tsx`、`HomePage.test.tsx`
  - Modify: `apps/home/e2e/support/fake-blog.ts`、`apps/home/e2e/posts.spec.ts`、`infra/README.md`
- Interfaces: `loadRecentPosts(blogOrigin, lang, signal?, known?)` 签名不变；`Post` 增加 `byOwner: boolean`（作者主页地址是 `curry` 为 true，作者为空为 false）。组件代码不改。
- RED: 单元测试——地址依次为 `…/posts?author=curry&language=<l>&page_size=3` 与不带 `author` 的；别人与退出写作者（`handle` 为 `''` 或 null）的篇目被跳过；两遍共 8 秒；`known` 的 `byOwner` 为 false 时不省请求。现有实现下应失败。
- GREEN: 一遍 = 请求本语言 → 同一答复里的另一种 → 可复用的 `known` → 请求另一种。先以 `author=curry` 走一遍（`known` 只认 `byOwner` 的），空了再不带条件走一遍。`toPost` 里 `author != null && author.handle !== 'curry'` 返回 null。
- Verify: `pnpm --dir apps/home exec vitest run`；`lint`、`typecheck`、`format:check`；`openspec validate update-latest-posts-owner-only --strict`；`make e2e E2E_ARGS="e2e/posts.spec.ts e2e/posts-restore.spec.ts"` 全过。

## Review Focus

1. 开关开着时，任何路径都不能列出别人或退出写作者的文章。
2. 开关关着时切换语言，不能用手里的另一种语言顶替本语言。
3. 开关开着且站长有文章时不发不带 `author` 的请求。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 1 |
