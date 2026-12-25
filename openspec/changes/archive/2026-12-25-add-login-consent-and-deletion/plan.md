# Implementation Plan: add-login-consent-and-deletion

Spec: openspec/changes/archive/2026-12-25-add-login-consent-and-deletion/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。每个 Task 用 superpowers:test-driven-development。

**Goal:** 在 `apps/auth` 上补齐网页与 App 的重新确认协议接口、注销账号接口，以及发给秘书的注销通知。

**Architecture:** 三个接口放进现有 `auth` 模块；注销在一个事务里删账号并写 `account_events` 发件箱。新模块 `account-events` 在进程内扫描发件箱，用现有 RS256 密钥签事件令牌发送，送达即删行。

**Tech Stack:** Node 26、pnpm 12.29.0、NestJS 12、TypeORM 1、PostgreSQL 16.16、`@nestjs/jwt`、`@nestjs/schedule`、Vitest 4 + testcontainers。无新依赖。

## Global Constraints

来自 sdd-standard §4：
- 「每个 plan Task 都按 RED → GREEN → 重构推进：先写失败测试，并确认它按预期失败；再写最小实现；最后重构。纯配置、纯文档、纯样式微调可以例外，但必须在 plan 中写明原因和替代的验证方式。」
- 「每个 Scenario 至少由 1 个自动化测试证明；测试名包含 Requirement 或 Scenario 的名称。」
- 「命令 + 输出摘要 + commit SHA，写入 verification.md。子 Agent 的「已完成」自述、对话里的总结都不算证据。」

来自 arch.md（§3 至 §5、§9；已批准的偏离见 design.md）：
- 「`repositories` 是**唯一**发 SQL 的地方。」
- 「所有外部调用（HTTP、AI、邮件）**必须设置超时**。」
- 「禁止：`print` 调试、字符串拼接 SQL、在异步路径里做阻塞调用、在 `routers` 里直接访问数据库。」
- 「日志用结构化 JSON，并经统一的脱敏过滤；**不记录密码、令牌、手机号、证件号与完整请求体**（BR-9）。」
- 「**不 mock 数据库**：涉及数据读写的测试必须连真实 PostgreSQL」
- 「注释只写「为什么」，不解释「是什么」。」
- 「外键要有显式索引」；「表与列用 `snake_case`，时间一律 `timestamptz`（UTC），每张表有 `created_at` 与 `updated_at`。」「**已应用的迁移文件不得修改**。」
- TypeScript `strict`，禁止 `any`。

本 change 的执行约束：
- **全量检查在 GitHub 上跑，由协调者推送。** 本机只跑相关的测试文件，以及 `pnpm --dir apps/auth lint`、`pnpm --dir apps/auth typecheck`；不跑 `make check`，不推送，不开 PR。verification.md 里的「绿灯」以 GitHub 上对应提交的 `make check` 结果为准，拿到之前写「待 GitHub 结果」，不得写通过。
- **并发测试的先后次序由测试控制**：用数据库锁，或 `test/integration/gate.ts` 的 `hold` / `arrivalsOf` / `waitForLockWaiters` / `releaseHolds`。不得用 `sleep`、错开发起时间或循环碰运气。每个用例的 `finally` 回滚并释放自己开的事务。
- 不运行任何改 AWS 或 GitHub 的命令；测试不得访问真实外部服务（秘书接口一律假实现或本机假服务器）。
- 服务进程的数据库查询超时是 5 秒，测试里持锁的时间要短（拿到条件立即放开）。
- TypeORM 的 `query()` 对 `UPDATE` / `DELETE` 返回 `[rows, affectedCount]`，不是行数组；要判断影响行数时按这个取。
- 文件路径除写明外都相对 `apps/auth/`。下面的命令都在仓库根目录运行，`T` 代表 `pnpm --dir apps/auth exec vitest run`。
- 提交用 Conventional Commits，一个 Task 至少一个提交，只 `git add` 本 Task 的文件。

## Review Focus

1. 主页注销时不带请求体、不带 `Content-Type`：应当照常 200（Task 5）。
2. `version` 是数字、数组或整个请求体缺失：400「请先阅读并同意最新版用户协议」，不是 500（Task 2）。
3. `Authorization` 为空值、只有 `Bearer`、`alg: none`、未知 `kid`：401，不是 500（Task 3）。
4. 同一邮箱同时有注册和重置两种验证码记录：注销后全部删除，别人邮箱的不动（Task 5）。
5. 一批通知里有一条让发送器抛异常：只算这一条失败，其余照常送达，扫描不中断（Task 8）。

## Tasks

### Task 1: 合入已归档的登录服务并比对 delta

- OpenSpec tasks: 1.1
- Proves: auth-service / 网页写请求的来源校验、跨域访问只开放给续期、退出与注销（delta 基准正确）
- Files: 本分支（合并提交）；有出入时才改 `openspec/changes/archive/2026-12-25-add-login-consent-and-deletion/specs/auth-service/spec.md`
- Interfaces: Produces `apps/auth/` 全部现有代码，后续 Task 都基于它。
- RED / GREEN: 不适用（合并与核对，无代码）；替代验证见 Verify。
- 步骤：
  - [ ] 确认 `main` 上已有归档的 `add-login-service`：`git log main --oneline -5` 且 `git show main:openspec/specs/auth-service/spec.md` 有内容。没有就停下来报告协调者。
  - [ ] `git merge main`。之后基线会变（arch.md 由那个 change 修订），按 gate-apply 第 3 步确认变化只是它已批准的修订，再把 `.openspec.yaml` 的 `x-baseline-rev` 更新为 `git log -1 --format=%h -- docs/baseline docs/sdd/sdd-standard.md` 的结果。
  - [ ] 逐字比对两条改动需求与主规格；有出入用 `/openspec-update-change` 更新 delta。
  - [ ] 核对本计划引用的接口仍在：`SessionService.find`、`AccessTokenService.sign`、`KEY_SET`、`allowedOrigins`、`isAuthPath`、`test/integration/{harness,gate}.ts`。若最终评审改了签名或文案，以代码为准并在报告里写明。`AUTH_ORIGIN_SECRETS` 每个值至少 32 个字符的检查以合入的代码为准（写计划时只在规格和 README 里，`src/config.ts` 还没有）。
  - [ ] `pnpm --dir apps/auth install`
- Verify: `openspec validate add-login-consent-and-deletion --strict` 通过且没有 「Archive would refuse」 提示；`pnpm --dir apps/auth typecheck` 退出码 0。
- Commit: 合并提交；有改动时另加 `docs(spec): sync delta with archived auth-service`。

### Task 2: 网页确认新版协议

- OpenSpec tasks: 2.1
- Proves: auth-service / 网页确认新版协议（4 个 Scenario）；网页写请求的来源校验 / 重新确认协议只接受自己的地址
- Files: Modify `src/auth/auth.controller.ts`、`src/auth/auth.service.ts`、`src/auth/user.repository.ts`；Create `test/integration/terms-agree.test.ts`
- Interfaces:
  - `UserRepository.agreeTerms(id: string, version: string, now: Date): Promise<boolean>`：一条 `UPDATE`，条件 `id` 且 `status = 1`；版本与现值相同时保留原 `terms_agreed_at`，不同时设为 `now`；影响 0 行返回 `false`。
  - `AuthService.agreeTermsBySession(token: string | undefined, version: unknown): Promise<boolean>`：`false` 表示没有有效会话；版本不等于 `LEGAL_VERSION`（含非字符串、缺失）抛 `apiError(400, 'terms.required')`。先查会话，再校验版本。
  - `POST /api/auth/terms/agree`：`@HttpCode(200)`，`@Body('version') version: unknown`，令牌取 `isApp(req) ? undefined : readCookie(req, 'cx_refresh')`；成功 `{ success: true }`；`false` 时网页请求 `clearSessionCookies`，抛 `apiError(401, 'auth.refreshExpired')`。不调用 `extend`，不挂限流。
- RED：`terms-agree.test.ts`，写法照 `session.test.ts`（`startTestApp`、`insertUser`、`newToken`）。用例名与断言：
  - `网页确认新版协议：同意后可以续期`：旧版本 `2026-01-01` → 同意 200，body 恰为 `{ success: true }`，无 `set-cookie`；随后续期 200 且下发 `cx_access`。
  - `版本号不对`：`it.each` `2026-01-01`、缺 `version`、`123`、`['2026-12-23']` → 400 `{ statusCode: 400, message: '请先阅读并同意最新版用户协议' }`，之后续期仍 401，无 `set-cookie`。
  - `没有有效会话`：缺 Cookie、过期（`clock.advance` 30 天）、已退出 → 401 且两个 Cookie 被清除；`X-Client: app`（带 Cookie）→ 401 且无 `set-cookie`，账号版本不变。
  - `同意不延长会话`：29 天后同意 200，再过 2 天续期 401。
  - `重新确认协议只接受自己的地址`：`Origin` 为 `http://localhost:5173` → 403，`terms_version` 不变。
  - `重复同意`：已是当前版本再同意，`terms_agreed_at` 不变。
- 预期失败：接口不存在，返回 404（来源用例可能已经通过，属预期）。
- GREEN：按 Interfaces 实现。
- Verify: `T test/integration/terms-agree.test.ts` 全部通过；lint、typecheck 通过。
- Commit: `feat(auth): 网页确认新版协议`

### Task 3: 访问令牌校验与 App 确认协议

- OpenSpec tasks: 2.2
- Proves: auth-service / App 确认新版协议（4 个 Scenario）
- Files: Modify `src/tokens/access-token.service.ts`、`src/auth/auth.service.ts`、`src/auth/auth.module.ts`（imports 加 `TokensModule`）、`src/i18n/messages.ts`；Create `src/auth/legal-agree.controller.ts`、`test/unit/access-token.test.ts`、`test/integration/legal-agree.test.ts`
- Interfaces:
  - Consumes `UserRepository.agreeTerms`（Task 2）、`findById`、`KEY_SET.publicJwks`。
  - `AccessTokenService.verify(token: string): Promise<{ userId: string } | null>`：从头里取 `kid`，在 `keys.publicJwks` 里找，`createPublicKey({ key: jwk, format: 'jwk' })`；`algorithms: ['RS256']`、`issuer: config.siteOrigin`、`audience: 'curryxu'`、`clockTolerance: 30`、`clockTimestamp` 取注入的时钟（秒）；`sub` 非字符串或 `exp` 非数字返回 `null`。任何解析或校验错误都返回 `null`，不记令牌。
  - 文案 `'auth.tokenInvalid': { zh: 'token 无效或已过期', en: 'Invalid or expired token' }`。
  - `AuthService.agreeTermsByAccessToken(accessToken: string | undefined, version: unknown): Promise<void>`：顺序为 验签 → `findById` 且 `status === 1` → 版本（400 `terms.required`）→ `agreeTerms`；前两步失败或 `agreeTerms` 返回 `false` 抛 `apiError(401, 'auth.tokenInvalid')`。
  - `LegalAgreeController`：`@Controller('api/legal')`，`@Post('agree')`、`@HttpCode(200)`，只认 `Authorization: Bearer x`（不读 Cookie），返回 `{ success: true }`。
- RED：
  - 单元 `App 确认新版协议：令牌校验`：直接构造 `AccessTokenService`（`JwtService`、`loadKeys`、固定时钟）。自签的令牌返回 `{ userId }`；过期 29 秒通过、31 秒为 `null`；另一把私钥签的、改过载荷的、`aud: 'mysecretary-events'`、`iss` 不对、`alg: none`、HS256、未知 `kid`、缺 `exp`、空串、`'abc'` 都为 `null`。
  - 集成（请求都带 `X-Client: app`）：`同意后网页也视为已同意`（同意 200 `{success:true}`，再网页登录返回 `{status:'active'}`）；`令牌无效`（不带、`Bearer`、空值、签名错误、`clock.advance((900+31)*1000)` 过期、账号行已 `DELETE` 但令牌未过期、`status = 3` → 401 `{ statusCode: 401, message: 'token 无效或已过期' }`，版本不变；已删账号配错误版本号仍是 401）；`版本号不对`（400，版本不变）；`重复同意`（200，`terms_agreed_at` 不变）。
- 预期失败：单元报 `verify is not a function`；集成 404。
- GREEN：按 Interfaces 实现。
- Verify: `T test/unit/access-token.test.ts test/integration/legal-agree.test.ts` 通过；lint、typecheck 通过。
- Commit: `feat(auth): 校验访问令牌，App 确认新版协议`

### Task 4: `account_events` 表

- OpenSpec tasks: 3.1
- Proves: auth-service / 注销通知不丢失（落库结构）
- Files: Create `src/entities/account-event.entity.ts`、`src/migrations/1766707200000-account-events.ts`；Modify `src/database.ts`（`entities`、`migrations` 各加一项）、`test/integration/migration.test.ts`
- Interfaces:
  - 实体 `AccountEvent`（表 `account_events`）：`id: string`（`uuid` 主键，应用生成，约束名 `account_events_pkey`）、`userId: string`（`user_id bigint`，索引 `idx_account_events_user_id`，无外键）、`type: string`、`target: string`（`varchar(32)`）、`attempts: number`（`integer`，默认 0）、`nextAttemptAt: Date`（`next_attempt_at`，索引 `idx_account_events_next_attempt_at`）、`createdAt`、`updatedAt`（`timestamptz`，默认 `now()`）。全部非空。
  - 迁移类 `AccountEvents1766707200000`，`down` 删表。不改 `Init` 迁移。
- RED：`migration.test.ts` 加 `注销通知不丢失：account_events 的结构与索引`：按现有 `columns()` 写法断言九列的顺序、类型、可空与默认值；两个索引存在；`pg_constraint` 里没有外键；插入一行后 `runMigrations()` 返回 `[]` 且数据不变。现有的「实体定义与迁移建出的表一致」继续通过。
- 预期失败：列查询得到 `[]`。
- GREEN：按 Interfaces 写实体与迁移。
- Verify: `T test/integration/migration.test.ts` 通过；lint、typecheck 通过。
- Commit: `feat(auth): 建 account_events 表`

### Task 5: 注销账号接口与来源、跨域名单

- OpenSpec tasks: 3.2、3.4
- Proves: auth-service / 注销账号（5 个）、注销需要有效会话（2 个）、注销后重新注册（2 个）、网页写请求的来源校验（含博客不能注销）、跨域访问只开放给续期、退出与注销
- Files: Create `src/auth/account-deletion.repository.ts`、`test/integration/account-delete.test.ts`；Modify `src/auth/{auth.controller,auth.service,auth.module}.ts`、`src/http/{origin,cors}.middleware.ts`、`test/unit/origin.test.ts`、`test/integration/origin.test.ts`
- Interfaces:
  - Consumes `AccountEvent`（Task 4）、`SessionService.find`。
  - `AccountDeletionRepository.deleteAccount(session: { userId: string; sessionId: string }, now: Date): Promise<boolean>`，一个事务，顺序固定（Task 6 的测试依赖它）：① `SELECT email FROM users WHERE id = $1 AND status = 1 FOR UPDATE` ② 重查 `auth_sessions`：`id`、`user_id` 匹配且 `expires_at > now` ③ 删 `auth_verification_codes` 里该邮箱的行 ④ 删 `users` 行（会话级联）⑤ 插 `account_events`：`id = randomUUID()`、`type = 'account.deleted'`、`target = 'mysecretary'`、`attempts = 0`、`next_attempt_at = created_at = updated_at = now`。①② 不满足返回 `false`，什么都不改。
  - `AuthService.deleteAccount(token: string | undefined): Promise<boolean>`：不看协议版本。
  - `POST /api/auth/account/delete`：`@HttpCode(200)`，`@Body('refreshToken') bodyToken: unknown`，用现有 `refreshTokenOf`。成功 `{ success: true }`，网页清两个 Cookie；`false` 时网页同样清两个 Cookie 并抛 `apiError(401, 'auth.refreshExpired')`。数据库错误走现有 500，不清 Cookie。
  - `isAuthPath(path, name: 'refresh' | 'logout' | 'account/delete')`。`allowedOrigins`：续期、退出三个站；`account/delete` 为 `[siteOrigin, secretaryOrigin]`；其余 `[siteOrigin]`。CORS 对这三个路径开放，头与现在相同。
- RED（`account-delete.test.ts`；`account_events` 没有外键，`beforeEach` 要单独 `TRUNCATE` 它，Task 6、8 的测试文件同样）：
  - `App 注销`：App 与网页各一会话、一个未用的重置码 → 200 `{success:true}`，无 `set-cookie`；两个刷新令牌续期 401；原密码登录 401；该码重置 400。
  - `秘书网页注销`：`Origin: http://localhost:5173`，不带请求体和 `Content-Type` → 200，两个 Cookie 清除。
  - `未同意新版协议也能注销`：200。
  - `只删除自己`：乙仍能续期和登录；乙的验证码记录还在；甲的注册码和重置码记录都没了；`account_events` 恰一行，`user_id` 是甲。
  - `删除中途失败`：在测试库建触发器让 `INSERT ON account_events` 抛错（用例结束删掉）→ 500，无 `set-cookie`；账号、会话、验证码仍在，事件 0 行。
  - `只有访问令牌`：`it.each` Bearer、`cx_access` Cookie（两种客户端各按自己的方式发）→ 401，账号仍能登录。
  - `会话已失效或账号已封禁`：已退出、已过期、`status = 3` → 401，数据仍在，网页请求两个 Cookie 清除。
  - `注销需要有效会话：读到会话后、删除前已退出`：`hold(app.get(AccountDeletionRepository), 'deleteAccount')`，退出后放行 → 401，账号仍在。
  - `同一邮箱得到新编号`：插入 `id = 7` 的账号，注销后走 `send-code` + `register` → 访问令牌 `sub` ≥ 10001。
  - `旧凭据无效`：新密码重新注册后，旧密码登录 401，旧刷新令牌续期 401。
  - 来源（`origin.test.ts`）：`博客不能注销账号`（博客与 `https://evil.example` → 403，账号仍在）；`注销接口对秘书开放对博客关闭`（预检：秘书 204 带三个许可头，博客无 `Access-Control-Allow-Origin`）；describe 改名为「跨域访问只开放给续期、退出与注销」。单元 `origin.test.ts` 加 `account/delete` 的名单（含大小写与结尾斜杠）。
- 预期失败：接口 404；单元里名单得到 `[siteOrigin]`。
- GREEN：按 Interfaces 实现。
- Verify: `T test/integration/account-delete.test.ts test/integration/origin.test.ts test/unit/origin.test.ts` 通过；lint、typecheck 通过。
- Commit: `feat(auth): 注销账号`

### Task 6: 注销与并发操作

- OpenSpec tasks: 3.3
- Proves: auth-service / 注销与并发操作（3 个 Scenario）
- Files: Create `test/integration/account-delete-concurrency.test.ts`；按需 Modify `src/auth/account-deletion.repository.ts`、`src/auth/auth.service.ts`
- Interfaces:
  - Consumes `deleteAccount` 的固定顺序（Task 5）、`gate.ts`。
  - 「注销停在提交前」的做法：另开 `queryRunner` 事务执行 `LOCK TABLE account_events IN EXCLUSIVE MODE`，发注销请求，`waitForLockWaiters(dataSource, 1)`。此时账号和会话已在未提交事务里删掉。再发对手请求，`waitForLockWaiters(dataSource, 2)`，提交锁事务。
  - `afterEach(releaseHolds)`。
- RED：用例与控制方式（每种顺序执行一次）：
  - `同时注销两次`：另一事务 `SELECT 1 FROM users FOR UPDATE`；两个会话各发注销；`waitForLockWaiters(2)` 后提交 → 状态恰为一个 200 一个 401；`account_events` 恰 1 行。
  - `注销时正在续期：续期先续上`：`hold(app.get(SessionService), 'signAccessToken')`，续期到达后完成注销，再放行 → 续期 200；之后续期 401。
  - `注销时正在续期：注销先拿到锁`：按「停在提交前」，对手为续期 → 注销 200，续期 401 且没有下发 `cx_access`；之后续期 401。
  - `注销时正在登录：登录先建出会话`：先取注销用的会话，再 `hold(SessionService, 'signAccessToken')`，登录到达后注销，放行 → 登录 200，其刷新令牌续期 401。
  - `注销时正在登录：注销先拿到锁`：停在提交前，对手为登录 → 登录 401「邮箱或密码错误」，`auth_sessions` 为空。
  - `注销与并发操作：重置密码在后`：停在提交前，对手为重置 → 注销 200，重置 200，`users` 为空。
  - `注销与并发操作：重置密码在先`：`hold(AccountDeletionRepository, 'deleteAccount')`，重置完成后放行 → 注销 401，账号仍在且新密码可登录。
  - `注销与并发操作：同时退出`：停在提交前，对手为退出 → 两个都 200。
  - `注销与并发操作：同时确认协议`：停在提交前，对手为网页确认 → 401 且两个 Cookie 清除。
- 预期结果：现有代码加 Task 5 应当已经满足，用例会直接通过。所以用变异证明测试有效：临时去掉 `FOR UPDATE`、会话重查和「删到行才插事件」的判断，确认 `同时注销两次` 失败；临时让续期在 `extend` 之前签发并忽略 `extend` 结果，确认 `注销先拿到锁` 的续期用例失败。两次失败输出记入报告，改动随即还原（`git diff src` 为空）。任何用例在未变异时失败，按 superpowers:systematic-debugging 修实现，不改测试去迁就。
- GREEN：不需要新实现；有真实缺陷才改。
- Verify: `T test/integration/account-delete-concurrency.test.ts` 通过；`git diff --stat src` 只含真实修正（通常为空）。
- Commit: `test(auth): 注销与并发操作`

### Task 7: 事件令牌与发送器

- OpenSpec tasks: 4.1
- Proves: auth-service / 通知令牌与访问令牌互不通用（2 个）；注销通知不丢失 / 重定向和超时算失败（判定部分）
- Files: Create `src/tokens/event-token.service.ts`、`src/account-events/account-event-sender.ts`、`src/account-events/http-account-event-sender.ts`、`test/unit/event-token.test.ts`、`test/unit/account-event-sender.test.ts`；Modify `src/tokens/tokens.module.ts`（provider 与 export 加 `EventTokenService`）、`test/integration/legal-agree.test.ts`
- Interfaces:
  - `EventTokenService.sign(event: { id: string; userId: string }): Promise<string>`：RS256，头带当前 `kid`；`iss = config.siteOrigin`、`aud = 'mysecretary-events'`、`sub = userId`、`jti = id`、`type = 'account.deleted'`、`iat` 取注入时钟、`exp = iat + 300`。没有别的声明。
  - `abstract class AccountEventSender { abstract send(url: string, token: string): Promise<SendResult> }`
  - `type SendResult = { ok: true } | { ok: false; httpStatus: number } | { ok: false; errorName: string }`
  - `class HttpAccountEventSender extends AccountEventSender { constructor(timeoutMs = SEND_TIMEOUT_MS) }`，`export const SEND_TIMEOUT_MS = 5000`。Node 自带 `fetch`：`POST`、无请求体、`Authorization: Bearer`、`redirect: 'manual'`、`AbortSignal.timeout`；不读响应体（`body?.cancel()`）；只有 200 至 299 为 `ok`；异常返回 `errorName = error.name`，不返回错误文字。`send` 不抛异常。
- RED：
  - `秘书能校验`：用 `loadKeys` 的公钥（按 `kid`）验签；声明的键恰为上面七个；`exp - iat === 300`；时钟前进 30 秒后重签 `jti` 相同、`iat` 更晚。
  - `重定向和超时算失败`：本机 `node:http` 假服务器。200、204 → `{ok:true}`；302（`Location` 指向一个返回 200 的路径）→ `{ok:false, httpStatus:302}` 且该路径没被请求；404、500 同理；不响应且 `timeoutMs = 200` → `errorName: 'TimeoutError'`；端口没人监听 → `ok: false` 带 `errorName`；请求方法 `POST`、请求体 0 字节、带 Bearer；`SEND_TIMEOUT_MS === 5000`。
  - `事件令牌不能当访问令牌`（集成）：`app.get(EventTokenService).sign(...)` 用现有账号的 `id` 签，带 `X-Client: app` 请求 `/api/legal/agree` → 401。
- 预期失败：模块不存在。
- GREEN：按 Interfaces 实现。
- Verify: `T test/unit/event-token.test.ts test/unit/account-event-sender.test.ts test/integration/legal-agree.test.ts` 通过；lint、typecheck 通过。
- Commit: `feat(auth): 事件令牌与通知发送器`

### Task 8: 扫描、退避、立即触发与送达删行

- OpenSpec tasks: 4.2
- Proves: auth-service / 注销通知不丢失（4 个）、通知送达后删除记录（2 个）
- Files: Create `src/account-events/{account-event.repository,account-event.dispatcher,account-events.module,retry-delay}.ts`、`test/unit/retry-delay.test.ts`、`test/integration/fake-event-sender.ts`、`test/integration/account-events.test.ts`；Modify `src/app.module.ts`、`src/app.setup.ts`、`src/auth/auth.service.ts`、`test/integration/harness.ts`
- Interfaces:
  - Consumes `EventTokenService.sign`、`AccountEventSender`、`AccountEvent`。
  - `retryDelaySeconds(attempts: number): number` = `min(30 * 2 ** (attempts - 1), 3000)`。
  - `AccountEventRepository`：`claimDue(now: Date, leaseUntil: Date, limit: number): Promise<AccountEvent[]>`（一条 `UPDATE ... WHERE id IN (SELECT ... WHERE next_attempt_at <= now ORDER BY next_attempt_at LIMIT n FOR UPDATE SKIP LOCKED) RETURNING`，把 `next_attempt_at` 设为 `leaseUntil`；返回值注意 `[rows, count]`）；`remove(id: string): Promise<void>`；`markFailed(id: string, attempts: number, nextAttemptAt: Date, now: Date): Promise<void>`。这是系统任务，扫描不带 `user_id`（已批准的偏离）。
  - `AccountEventDispatcher`：`scan(): Promise<void>`（用现有 `KeyedQueue` 排队，前一次做完才开始；领取 `limit 20`、租期 60 秒；同时发送，URL 为 `config.secretaryOrigin + '/api/internal/account-events'`，每次重新签名；`ok` 删行，否则 `attempts + 1`、`next_attempt_at = 当前时间 + retryDelaySeconds`；发送器抛异常按 `errorName` 失败处理；整个 `scan` 不抛出，数据库错误用 `logFailure('account_event_scan_failed', error)`）；`trigger(): void`（`void this.scan()`）；`@Interval(10_000)` 调 `scan`；`onApplicationBootstrap` 不阻塞启动地等 `dataSource.isInitialized` 后扫一次；`onModuleDestroy` 停止等待并 await 进行中的扫描。
  - `AccountEventsModule.forRoot(override?: AccountEventSender)`：仿 `EmailModule`，`global: true`，导出 `AccountEventDispatcher`。`AppModule.forRoot` 加第 5 个参数 `eventSender`，`createApp` 的 `overrides` 加 `eventSender`。
  - `AuthService.deleteAccount` 在事务提交后调 `trigger()`，不 await。
  - `FakeEventSender extends AccountEventSender`：`sent: { url; token }[]`，`result: SendResult`，**默认 `{ ok: false, httpStatus: 404 }`**（事件行保留，Task 5、6 的行数断言不受影响）。`startTestApp` 一律注入它（绝不让测试请求本机 5173 上可能在跑的真服务），`TestApp.events` 暴露它，`TestAppOptions.events` 可传入预先设好的实例。
- 测试次序规则：先设 `events.result`，再 `clock.advance`，再 `await dispatcher.scan()`。定时器插进来的扫描排在前面，`scan()` 返回时结果一样。
- RED：
  - 单元：`retryDelaySeconds` 对 1、2、7、8、100 得 30、60、1920、3000、3000。
  - `立即送达`：`result = ok`，注销后不推进时钟、不调 `scan`，`vi.waitFor` 收到一次；URL 正确；`vi.spyOn(dispatcher, 'trigger')` 被调一次。
  - `立即送达：接口不等发送结果`：`hold(events, 'send')`，注销照样返回 200，之后放行。
  - `接口上线前注销的补送到`：404 下注销，推进 3 天并扫描；改 200，推进 3600 秒扫描 → 收到且行删除；再推进、扫描不再发送。
  - `重定向和超时算失败`：`it.each` `{httpStatus:302}`、`{errorName:'TimeoutError'}`：推进 29 秒扫描不发，再 1 秒发第二次，两个令牌 `jti` 相同、`iat` 递增。
  - `重启后继续`：失败一次后 `close()`；同一 `database` 起新应用，推进 31 秒扫描 → 收到。
  - `重启后继续：启动时立即扫`：直接插一条到期事件后起应用，不调 `scan`，`vi.waitFor` 收到（默认 1 秒超时，早于 10 秒定时器）。
  - `注销通知不丢失：被别人锁住的行跳过`：插两条 `next_attempt_at` 在 1 小时后的事件（定时器碰不到），另一事务 `FOR UPDATE` 锁住一条，再 `clock.advance` 2 小时，`scan()` 只发另一条。
  - `注销通知不丢失：一条抛异常不影响其余`：让 `send` 对第一次调用抛错，其余成功。
  - `送达后不留记录`：200 后 `users`、`auth_sessions`、`auth_verification_codes`、`auth_email_quota`、`account_events` 里查不到该编号和邮箱。
  - `送达前只留编号`：失败时只有 `account_events` 带该编号，任何表里没有邮箱和昵称（把各表行 `row_to_json` 成文本查找）。
- 预期失败：`AccountEventDispatcher` 不存在。
- GREEN：按 Interfaces 实现。
- Verify: `T test/unit/retry-delay.test.ts test/integration/account-events.test.ts test/integration/account-delete.test.ts test/integration/account-delete-concurrency.test.ts` 通过；因为改了 harness 和应用装配，再跑一次 `pnpm --dir apps/auth test`（只是 `apps/auth` 的测试，不是全量检查）；lint、typecheck 通过。
- Commit: `feat(auth): 发送注销通知`

### Task 9: 通知长期失败日志

- OpenSpec tasks: 4.3
- Proves: auth-service / 通知长期失败可见（2 个）
- Files: Create `src/account-events/stuck-log.ts`、`test/unit/stuck-log.test.ts`；Modify `src/account-events/account-event.dispatcher.ts`、`test/integration/account-events.test.ts`
- Interfaces:
  - `logStuck(event: { id: string; target: string; attempts: number; createdAt: Date }, failure: { httpStatus: number } | { errorName: string }, now: Date): void`：`ageSeconds = floor((now - createdAt) / 1000)`，不大于 3600 什么都不写；否则向 `process.stdout` 写一行 `JSON.stringify` 加换行（不经 Nest 日志器，那样字段会嵌在 `message` 下，匹配不到 `{ $.event = "account_event_stuck" }`）。键恰为 `level`（`'error'`）、`timestamp`（ISO）、`event`（`'account_event_stuck'`）、`eventId`、`target`、`attempts`（含本次）、`ageSeconds`、`httpStatus` 或 `errorName`。
- RED：
  - 单元：3600 秒无输出；3601 秒一行且键集合与取值如上；传入对象多带 `userId` 时输出不含它。
  - 集成 `超过 1 小时`：先 `captureOutput()`，推进 3601 秒扫描 → 按行 `JSON.parse`（跳过不是 JSON 的行），顶层 `event === 'account_event_stuck'` 的恰一行；输出不含令牌、邮箱、昵称，该行不含用户编号字段。
  - 集成 `1 小时内不报`：推进 31 秒扫描 → 没有这种行。
- 预期失败：模块不存在；集成里匹配行数为 0。
- GREEN：按 Interfaces 实现，`markFailed` 之后调用。
- Verify: `T test/unit/stuck-log.test.ts test/integration/account-events.test.ts` 通过；lint、typecheck 通过。
- Commit: `feat(auth): 通知长期失败写错误日志`

### Task 10: 文档

- OpenSpec tasks: 5.1
- Proves: auth-service / 通知长期失败可见、注销账号（排查与约定文字）
- Files: Modify `apps/auth/README.md`、`docs/contracts/login.md`（都从仓库根算）
- Interfaces: Consumes Task 8、9 的取值。
- RED / GREEN：纯文档，不写测试（sdd-standard §4 例外）；替代验证是评审 diff。
- 内容：
  - README 新增「注销通知」一节：10 秒扫描、启动和注销后立即发、超时 5 秒、30 秒起翻倍最长 3000 秒、不放弃、送达即删；卡住日志的字段表；按 `eventId` 排查：`SELECT id, user_id, attempts, next_attempt_at, created_at FROM account_events WHERE id = '事件编号';`。
  - 约定 §3 `POST /api/auth/account/delete` 行的「成功时返回」单元格改为「`success`。网页会清掉两个 Cookie」。其他不动，arch.md 不改。
- Verify: `pnpm --dir apps/auth lint` 通过；`git diff --stat HEAD` 只有这两个文件，且 `git diff docs/contracts/login.md` 只改这一行；`openspec validate add-login-consent-and-deletion --strict` 与 `.sdd/scripts/check.sh` 通过。GitHub 上的 `make check` 由协调者推送后确认。
- Commit: `docs(auth): 注销通知说明与约定补充`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 2.1 | 2 |
| 2.2 | 3 |
| 3.1 | 4 |
| 3.2 | 5 |
| 3.3 | 6 |
| 3.4 | 5 |
| 4.1 | 7 |
| 4.2 | 8 |
| 4.3 | 9 |
| 5.1 | 10 |
