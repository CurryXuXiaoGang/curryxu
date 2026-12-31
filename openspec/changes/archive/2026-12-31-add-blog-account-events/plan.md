# Implementation Plan: add-blog-account-events

Spec: openspec/changes/add-blog-account-events/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 注销账号时，秘书和博客各收到一条账号事件。

**Architecture:** 注销事务按一张目标对照表写通知；派发器按记录的 `target` 查表得地址和受众。表结构不变。

**Tech Stack:** NestJS + TypeORM、Vitest + testcontainers。

## Global Constraints

- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖、不加迁移、不加配置。
- 「日志为结构化 JSON，不记录密码、验证码、令牌、邮箱、密钥和完整请求体。」（arch.md §3）通知相关日志也不含用户编号。
- 「所有外部调用（HTTP、AI、邮件）**必须设置超时**。」（arch.md §4）沿用现有 5 秒。
- 「手写 SQL 只出现在 `*.repository.ts`」「分层 `controllers → services → repositories`」（arch.md §3）。
- 「不 mock 数据库」「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 集成测试要起数据库，一律排队且只跑相关文件：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。不碰本机 5432 端口的 PostgreSQL 和容器 `split-pg16`。
- 仓库公开：不写 AWS 账号号码、本机路径、邮箱。
- 提交用 Conventional Commits；作者 `CurryXuXiaoGang <363370841+CurryXuXiaoGang@users.noreply.github.com>`；末行 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Review Focus

1. 目标值是对象原型上的名字（`constructor`）：按不认识处理，不发请求。（Task 1）
2. 不认识的目标超过 1 小时：照常记卡住日志，`errorName` 为 `UnknownTarget`。（Task 1）
3. 博客返回 404（接口未上线）期间秘书照常送达并删行。（Task 1）
4. 网页注销（Cookie）与 App 注销都写两条。（Task 1，现有用例数行数处一并改）
5. 退回旧版登录服务时博客通知会被发给秘书：只写进 `infra/README.md`。（Task 2）

## Tasks

### Task 1: 两个目标的通知

- OpenSpec tasks: 1.1、1.2、1.3
- Proves: auth-service / 按目标发送账号事件（四个场景）、注销通知不丢失、通知令牌与访问令牌互不通用、通知送达后删除记录、通知长期失败可见、注销与并发操作
- Files:
  - Create: `apps/auth/src/account-events/event-targets.ts`
  - Modify: `apps/auth/src/auth/account-deletion.repository.ts`、`src/account-events/account-event.dispatcher.ts`、`src/tokens/event-token.service.ts`
  - Test: `apps/auth/test/unit/event-token.test.ts`、`test/unit/access-token.test.ts`、`test/integration/{account-events,account-delete,account-delete-concurrency,nickname-sync}.test.ts`、`test/integration/fake-event-sender.ts`；另查 `language.test.ts`、`totp-session.test.ts`、`origin.test.ts` 里数通知行或发送次数的断言
- Interfaces（Produces）:
  - `EVENT_TARGETS = { mysecretary: { origin: 'secretaryOrigin', path: '/api/internal/account-events', audience: 'mysecretary-events' }, blog: { origin: 'blogOrigin', path: '/api/v1/internal/account-events', audience: 'blog-events' } } as const`
  - `EventTokenService.sign(event: { id: string; userId: string }, audience: string): Promise<string>`
  - `FakeEventSender` 增加按地址定结果：`resultFor: Record<string, SendResult>`（键为完整 URL，没有的用 `result`），`reset()` 清空
- [ ] RED：
  - `event-token.test.ts`：两个受众各签一次，`aud` 为传入值，`sub`、`jti`、`exp - iat = 300` 不变。
  - `access-token.test.ts` 的坏令牌表加 `['受众是博客事件', forge({ aud: 'blog-events' })]`；`nickname-sync.test.ts`「令牌无效」里加受众 `blog-events` 的令牌，期望 401。（这两处现有校验已能挡住，预期直接通过。）
  - `account-events.test.ts`，URL 常量为 `http://localhost:5173/api/internal/account-events` 与 `http://localhost:3001/api/v1/internal/account-events`：
    - 「按目标发送账号事件：地址与受众」：两条请求，`aud` 对应，`sub` 都是本人，`jti` 不同。
    - 「… ：一边失败一边成功」：博客 `{httpStatus:500}`、秘书 `{ok:true}`（假实现里 204 即 `ok`）；剩一行 `target='blog'`、`attempts=1`；30 秒后只多一次博客请求，`jti` 相同。
    - 「… ：一边超时」：秘书 `{errorName:'TimeoutError'}`、博客成功；只剩秘书行。
    - 「… ：不认识的目标」`it.each(['weibo','constructor'])`：插一条该目标和一条 `blog`；只发出博客那条；前者 `attempts=1`；超过 1 小时出 `account_event_stuck`，`errorName:'UnknownTarget'`。
    - 「通知长期失败可见：只有博客卡住」：卡住日志只有 `target:'blog'`；全部输出不含用户编号字段值和任何令牌。
  - `account-delete.test.ts`「只删除自己」：期望两行（`mysecretary`、`blog`），`id` 不同；并发用例期望行数 2、每个目标一个事件编号。
  - 现有用例里的发送次数、行数按两个目标调整。
- [ ] 跑单元与上述集成文件，确认因缺少博客通知而失败。
- [ ] GREEN：写对照表；仓库对 `Object.keys(EVENT_TARGETS)` 逐个 `insert`（各自 `randomUUID()`）；派发器用 `Object.hasOwn` 查表，查不到返回 `{ ok: false, errorName: 'UnknownTarget' }`；地址为 `config[origin] + path`。
- [ ] Verify：`pnpm --dir apps/auth test` 的单元部分（`exec vitest run test/unit`）、`lint`、`typecheck` 通过；排队跑 `exec vitest run test/integration/{account-events,account-delete,account-delete-concurrency,nickname-sync,language,totp-session}.test.ts` 通过。
- [ ] 提交 `feat(auth): 注销账号时也通知博客`。

### Task 2: 注销确认说明

- OpenSpec tasks: 2.1
- Proves: sign-in-pages / 注销账号需二次确认 / 说明写到博客的内容、手机宽度不溢出
- Files: Modify `apps/home/src/lib/i18n/{zh,en}.ts`；Test `apps/home/src/features/account/AccountPage.test.tsx`、`apps/home/e2e/account.spec.ts`
- Interfaces: 只改 `deleteConfirmBody` 的值，原文见 design.md D8 与 delta spec，逐字照抄
- [ ] RED：组件测试两处逐字期望换成新文字（中、英），确认失败。端到端 320 宽的「注销确认」状态加断言：`document.documentElement.scrollWidth <= 320`、说明区域 `scrollWidth <= clientWidth`。
- [ ] GREEN：替换两个字符串。
- [ ] Verify：`pnpm --dir apps/home test`、`lint`、`typecheck`；排队 `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS=e2e/account.spec.ts`。

### Task 3: 文档

- OpenSpec tasks: 3.1
- Proves: auth-service / 按目标发送账号事件（约定与部署说明一致）
- Files: Modify `docs/contracts/login.md`、`docs/baseline/arch.md`、`infra/README.md`
- Interfaces（Consumes）: Task 1 的 `EVENT_TARGETS`
- [ ] `login.md`：开头版本行改为「2026-12-31 第 8 版（注销时也通知博客；对应 change `add-blog-account-events`，尚未发布）」并保留以前各版说明；第 10 节写两个地址和受众、各自重试，删掉「博客开始存个人数据时再加进来」那条和旧地址；两个通知接口都拒绝 `aud=curryxu`，普通接口拒绝两种事件受众。
- [ ] `arch.md`：版本升 v1.9 并注明本 change；「账号注销与数据导出的对接」写明注销通知发给秘书和博客。
- [ ] `infra/README.md`「发布与回滚」：博客接收接口上线前分支不合并（合并后任何一次 `release-auth` 都会带上它；现在请求得 404，超过 1 小时触发 `curryxu-com-account-event-stuck`）；发布前已注销的账号不补发；退回旧版前确认没有积压的博客通知，否则会被发给秘书并删除。
- [ ] Verify：`git diff` 中地址、受众与对照表逐字一致；`openspec validate add-blog-account-events --strict` 通过。
- [ ] 与 Task 1 一起作为实施提交。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2、1.3 | Task 1 |
| 2.1 | Task 2 |
| 3.1 | Task 3 |

### Task 4: 线上检查（博客接收接口上线后追加）

- OpenSpec tasks: 4.1
- Proves: curryxu-com-deployment / 线上检查在 GitHub Actions 里运行 / 博客没有账号事件接口
- Files: Modify `infra/smoke.sh`、`infra/README.md`；Test `infra/tests/smoke_test.sh`
- RED：假 curl 对该地址回 404 应以失败结束；全部通过时应有该项输出、带 `--data`、不带 `Authorization`。
- GREEN：`healthz` 之后 `fetch --data '' <地址>`、`expect_status 401`。
- Verify：`bash infra/tests/run.sh smoke`。

| tasks.md | Plan Task |
|---|---|
| 4.1 | Task 4 |
