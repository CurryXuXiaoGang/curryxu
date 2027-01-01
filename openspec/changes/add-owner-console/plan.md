# add-owner-console Implementation Plan

> 按任务用 superpowers:subagent-driven-development + test-driven-development 执行；步骤顺序都是：写失败测试 → 确认失败 → 实现 → 通过 → 提交。

Spec: openspec/changes/add-owner-console/（数据约定：docs/contracts/owner-console.md 第 0、1 节）
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 站长在 curryxu.com/admin 看到两个子站里等着处理的事，别人看到页面不存在。

**Architecture:** 登录服务新模块 `admin/` 校验站长身份，用短令牌向两个子站取清单并分块返回；`apps/home` 懒加载的后台页只和本站说话。

**Tech Stack:** NestJS 12、TypeORM、Vitest + testcontainers；React 19、React Router 8、Playwright；CloudFormation + bash。

## Global Constraints

- 绿灯 = `make check`（arch §2）；另跑 `make e2e`。
- 配置只来自环境变量，启动时校验，不合格拒绝启动且日志只指出变量名（arch §4）。
- 日志为结构化 JSON，不记录令牌、邮箱和完整请求体（arch §4）；本功能还不记账号编号、标题、名字。
- 所有外部调用必须设置超时（arch §4）：问子站 5 秒，页面问登录服务 15 秒。
- TypeScript strict，禁止 `any`；组件内不散落 `fetch`（arch §4）。
- 首屏 JS ≤ 150 KB gzip（arch §6）：后台代码只在懒加载块。
- 颜色、字号、间距只用令牌；320px 无横向滚动；焦点环可见（docs/baseline/design.md §2、§7、§8）。
- 后台文案只用简体中文；「页面不存在」一屏按浏览器首选语言。
- 仓库公开：代码、测试样例、提交里不写真实账号编号和邮箱。

## Review Focus

- 子站给的时间不是合法 ISO 时刻、条目缺字段 → 那一块 `unavailable`，页面不出现 `Invalid Date`（Task 3）。
- 标题里带 `<script>`、`<img onerror>` → 原样按文字显示（Task 5）。
- 在别处退出后用后退回到 /admin → 重新查询，旧清单不残留（Task 5）。
- 连点两次「刷新」，先发的回复后到 → 不盖掉后发的结果（Task 5）。
- `days` 无关的多余查询参数、`X-Client: app`、伪造的 `cx_refresh` → 和不存在的接口一样 404（Task 1）。

## Tasks

### Task 1: 站长身份与空接口
- OpenSpec tasks: 1.1、1.2
- Proves: owner-console / 后台数据只给过了两步验证的站点所有者；站点所有者由部署配置指定
- Files: Modify `apps/auth/src/config.ts`、`apps/auth/src/app.module.ts`；Create `apps/auth/src/admin/{admin.module.ts,admin.controller.ts,owner.guard.ts}`、`apps/auth/test/integration/admin-access.test.ts`；Modify `apps/auth/test/unit/config.test.ts`、`apps/auth/README.md`
- Interfaces: Produces `AuthConfig.ownerAccountId?: string`（env `AUTH_OWNER_ACCOUNT_ID`，先 trim，空当没配，须匹配 `/^[1-9]\d{0,18}$/`）；`OwnerGuard implements CanActivate`，通过时 `req.ownerId: string`；`GET /api/auth/admin/todo`
- RED: 单元：没配 → `undefined`；`' 12 '` → `'12'`；`'abc'`、`'0'` → `ConfigError(['AUTH_OWNER_ACCOUNT_ID'])`。集成：没登录、普通用户（过两步）、`X-Client: app`、伪造 Cookie、没配置时的任何人 → 状态与正文等于 `GET /api/auth/no-such`，无 `set-cookie`；站长未过两步（未开启、开启未过、开启后关闭）→ 403 且 `mfaRequired: true`；站长 → 200、`no-store`。
- GREEN: 判断顺序：没配置 → `NotFoundException`；`isApp` 或无会话（`SessionService.find`）或编号不等 → `NotFoundException`；`session.mfaAt === null` → `apiError(403, 'request.invalid', undefined, undefined, { mfaRequired: true })`。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/config.test.ts test/integration/admin-access.test.ts` 全过

### Task 2: 问子站的令牌
- OpenSpec tasks: 2.1
- Proves: owner-console / 向子站取数用专用的短令牌
- Files: Create `apps/auth/src/admin/site-targets.ts`、`apps/auth/src/tokens/owner-token.service.ts`、`apps/auth/test/unit/owner-token.test.ts`；Modify `apps/auth/src/tokens/tokens.module.ts`、`admin-access.test.ts`
- Interfaces: Produces `SITE_TARGETS = { secretary: { origin: 'secretaryOrigin', prefix: '/api/internal/owner/', audience: 'mysecretary-owner' }, blog: { origin: 'blogOrigin', prefix: '/api/v1/internal/owner/', audience: 'blog-owner' } }`、`type Site`；`OwnerTokenService.sign(ownerId: string, audience: string): Promise<string>`
- RED: 载荷恰为 `iss, aud, type:'owner.query', sub, iat, exp=iat+60`，头带 `kid`。测试内按约定 0.3 写接收方 `verify(token, { audience, owner, now }) → 200|401|403`：对的 200；给另一站 401；`iat+91` 秒 401；owner 不同 403。拿它请求 `POST /api/auth/nickname/sync` 得 401、昵称不变。
- GREEN: 照 `event-token.service.ts` 的写法。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/owner-token.test.ts test/integration/admin-access.test.ts` 全过

### Task 3: 向两站取清单
- OpenSpec tasks: 2.2、2.3
- Proves: owner-console / 一个站出问题只影响它那一块；后台取来的数据不保存不记录
- Files: Create `apps/auth/src/admin/{site-client.ts,http-site-client.ts,todo.service.ts,todo-parse.ts}`、`apps/auth/test/unit/{site-client,todo-parse}.test.ts`、`apps/auth/test/integration/{admin-todo.test.ts,fake-site-client.ts}`；Modify `admin.module.ts`、`app.setup.ts`、`app.module.ts`、`harness.ts`、`docs/contracts/login.md`（§2 或 §10 后加一句指向 owner-console.md）
- Interfaces: `abstract class SiteClient { get(url: string, token: string): Promise<SiteReply> }`；`type SiteReply = { ok: true; body: unknown } | { ok: false; httpStatus?: number; errorName?: string }`；`createApp(config, { siteClient })`；`parseSecretaryTodo(body: unknown): SecretaryTodo | null`、`parseBlogTodo(body: unknown): BlogTodo | null`（字段见约定 1.2、1.3）；响应 `{ secretary: Block<SecretaryTodo>, blog: Block<BlogTodo> }`，`Block<T> = ({ status: 'ok' } & T) | { status: 'not_ready' | 'unavailable' }`
- RED: 两个地址与受众正确、并行发出；超时（`timeoutMs` 设小）、500、401、302、超过 1 MB、非 JSON、缺字段、时间非法 → `unavailable`；404 → `not_ready`；另一块仍 `ok`；51 条截到 50、总数保持；201 字标题截到 200；多出的字段（如 `userId`、`email`）不透传；`commentsTotal` 缺省时响应里也没有；`blog.posts[].id` 不符合 `/^[A-Za-z0-9-]+$/`（试 `/`、`?`、`_`、空格、中文）→ `unavailable`。失败日志恰一行含 `owner_query_failed`、站名、状态码，不含正文、令牌、编号；成功时不记；各表行数与调用前相同。
- GREEN: `fetch` 带 `redirect: 'manual'`、`AbortSignal.timeout(5000)`、`Accept-Language: zh-CN`；按流读取，超过 1 048 576 字节中止。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/site-client.test.ts test/unit/todo-parse.test.ts test/integration/admin-todo.test.ts` 全过

### Task 4: 发布时带上站长编号
- OpenSpec tasks: 1.3
- Proves: owner-console / 站点所有者由部署配置指定
- Files: Modify `infra/cfn/app.yaml`、`infra/lib/auth.sh`、`.github/workflows/curryxu-com-release.yml`、`infra/README.md`、`infra/tests/{test_app.py,test_workflow.py,release_auth_test.sh}`
- Interfaces: 模板参数 `OwnerAccountId`（`NoEcho: true`、`Default: ''`），条件 `HasOwner`，非空才加环境变量 `AUTH_OWNER_ACCOUNT_ID`；`deploy_app` 总是传 `OwnerAccountId=${AUTH_OWNER_ACCOUNT_ID:-}`
- RED: 模板断言参数与条件；假 AWS 下带与不带环境变量各传出对应值、输出里不出现值；工作流里「发布登录服务」「回滚登录服务」两步都从 `secrets.AUTH_OWNER_ACCOUNT_ID` 取。
- GREEN: 手册写 design.md Migration Plan 的步骤 1 至 3 和关掉后台的办法。
- Verify: `make infra-check` 通过

### Task 5: 后台页面
- OpenSpec tasks: 3.1–3.7、4.2
- Proves: owner-console 其余页面需求；home-page / 地址可直接打开
- Files: Create `apps/home/src/lib/admin-api/{client.ts,types.ts,client.test.ts}`、`apps/home/src/features/admin/{AdminPage.tsx,TodoList.tsx,NotFoundView.tsx,text.ts,admin.module.css,index.ts,AdminPage.test.tsx}`；Modify `src/app/routes.tsx`、`edge/viewer-request.js`、`infra/cfn/edge.yaml`（内联副本）、`edge/edge.test.ts`、`docs/baseline/prod.md` §3
- Interfaces: `createAdminApi(o?: { timeoutMs?: number; fetchImpl?: typeof fetch }).todo(): Promise<{ kind: 'ok'; todo: Todo } | { kind: 'not_found' | 'mfa_required' | 'unreachable' }>`（404 → not_found；403 且 `mfaRequired` → mfa_required；其余与读不懂 → unreachable）；路由 `/admin` 不套 `LocalizedShell`，`lazy` 引入；出错元素显示「暂时打不开」加重新载入
- RED: 逐个覆盖 owner-console 的页面场景。固定文案：「要我做的」「没有要处理的事」「读不出来」「还没接上」「暂时打不开」「重试」「刷新」「去审核」「去看看」「还有 N 条」「博客开放评论以后才有」；两步验证链接 `/login?mfa=1&next=https%3A%2F%2Fcurryxu.com%2Fadmin`（域名取 `origins.home`）；处理链接见约定 1.2、1.3；时间 `2027-01-01 11:04`（北京时间）；noindex 离开即移除；Review Focus 后四条里属于页面的三条。
- GREEN: noindex 由 `AdminPage` 挂载时插入 `<meta name="robots" content="noindex">`、卸载时移除，不写进 `index.html`；`NotFoundView` 文案与边缘 404 相同并引用 `/404.css`；后台页自带一行「curryxu.com / 后台」，不用全站页眉；外观照样图，用现有令牌。
- Verify: `pnpm --dir apps/home exec vitest run src/features/admin src/lib/admin-api edge/edge.test.ts`；`make build` 体积检查通过

### Task 6: 端到端
- OpenSpec tasks: 4.1、4.3
- Proves: owner-console / 后台在手机和键盘上可用、别人打开后台页面看到页面不存在、后台不进导航与搜索
- Files: Modify `apps/home/e2e/support/fake-auth/{server.ts,state.ts}`；Create `apps/home/e2e/admin.spec.ts`
- Interfaces: 假登录服务按状态回 `/api/auth/admin/todo`：404、403 mfa、503、200
- RED: 未登录、普通用户、站长三种身份直接打开 /admin；320px 长标题无横向滚动；只用键盘走完；浅深两色 axe 0 项 serious/critical；主页与账号页没有指向 /admin 的链接。
- Verify: `make e2e E2E_ARGS="e2e/admin.spec.ts"` 通过，随后 `make check` 与 `make e2e` 全过

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 1 |
| 1.3 | 4 |
| 2.1 | 2 |
| 2.2、2.3 | 3 |
| 3.1–3.7、4.2 | 5 |
| 4.1、4.3 | 6 |
