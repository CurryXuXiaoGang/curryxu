# add-login-service Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Spec: openspec/changes/archive/2026-12-25-add-login-service/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 新建 `apps/auth` 登录服务，按 `docs/contracts/login.md` 第 3 版实现本 change 的接口，并纳入 `make check` 与 CI。

**Architecture:** NestJS 12 单体服务，`controllers → services → repositories`，TypeORM 显式迁移建四张表。验证码、密码、限流、发信、多语言从 mysecretary 移植；令牌改为 RS256 访问令牌加不透明刷新令牌，协议放在代码里。

**Tech Stack:** Node 26、pnpm 12.29.0、TypeScript `strict`、NestJS 12、TypeORM 1、pg 8、PostgreSQL 16.16、Vitest 4、supertest、`@testcontainers/postgresql`、ESLint + Prettier、SES v2。

**移植来源（只读）：** `git -C /Users/cxu160/curryxuxiaogang/mysecretary show 'origin/main:backend/<路径>'`（提交 `b7684e3`）。先读来源和它的 `*.spec.ts`，把适用的用例搬过来。不得修改该仓库。

## Global Constraints

- 实现者每个 Task 都要读：本 change 的 `design.md`、`specs/`，以及 `docs/contracts/login.md`。
- 「绿灯 = `make check` 通过。」（arch.md §2）不能只跑新测试文件。
- 「测试**不得访问真实的 AWS 资源、外部服务与 AI**：外部服务用假实现，数据库用容器里的真实 PostgreSQL。」（arch.md §2）
- 集成测试用 `postgres:16.16`；「起不来就失败，不跳过」（design D14）。
- 「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 测试写法：`describe('<Requirement 名>')` 里 `it('<Scenario 名>')`。
- 「`strict` 打开；禁止 `any`（确需时用 `unknown` 加收窄，或写明理由）。」（arch.md §4）移植时补类型，不放松检查。
- 「所有外部调用（HTTP、AI、邮件）**必须设置超时**。」（arch.md §4）
- 「日志用结构化 JSON，并经统一的脱敏过滤；**不记录密码、令牌、手机号、证件号与完整请求体**」（arch.md §4）；另外不记录邮箱、验证码、Cookie（本地假发信除外）。
- 「依赖要锁版本；Docker 基础镜像不用 `latest`。」「注释只写「为什么」，不解释「是什么」。」（arch.md §4）
- 「表与列用 `snake_case`，时间一律 `timestamptz`（UTC），每张表有 `created_at` 与 `updated_at`。」「外键要有显式索引。」「已应用的迁移文件不得修改」（arch.md §3）。手写 UPDATE 语句要带 `updated_at`。
- 手写 SQL 只出现在 `*.repository.ts`（design D3）；迁移文件除外。`synchronize` 恒为 false。
- 所有业务时间取自注入的 `Clock`，不用数据库的 `now()` 做判断，也不在业务代码里直接 `new Date()`。
- 不使用 Express 的 `trust proxy`。仓库里不放任何密钥，测试密钥在进程内现生成。
- 不改 `apps/web`、`apps/api`、`deploy/`、`.github/workflows/deploy.yml`。
- 工具链排除 `.worktrees/`、`.superpowers/`、`.sdd/`、`.claude/`（arch.md §9）。
- 提交用 Conventional Commits：`feat` / `fix` / `test` / `refactor`，纯文档用 `docs`。
- 每个 Task 完成后勾选它覆盖的 `tasks.md` 条目，和代码一起提交。

## 前置

- Docker 在运行；Colima / OrbStack 需设 `DOCKER_HOST`（arch.md §2）。
- 全新 worktree 先装依赖：`uv sync --frozen --directory apps/api`、`pnpm --dir apps/web install --frozen-lockfile`。

## Review Focus

1. 路径变体（`/API/auth/login`、`/api/auth/login/`）：回源密钥和来源校验照样生效。测试在 Task 9。
2. 同一邮箱两个发码请求同时到达：恰好一个 2xx，另一个 429，只发一封。测试在 Task 5。
3. 重置密码与用旧密码登录同时发生：重置返回后，不存在可续期的旧密码会话。测试在 Task 8。
4. 请求体字段类型不对（`email` 是数组、`password` 是数字、整个体是 `null`）：400，不是 500。测试在 Task 6。
5. 异常的 `X-Forwarded-For`（缺失、只有一项、含空项、IPv6）：退回连接地址或按网段归并，不抛错。测试在 Task 9。

## Tasks

### Task 1: 工程骨架、健康检查与构建接入

- OpenSpec tasks: 1.1、1.2
- Proves: auth-service / 健康检查 / 正常、数据库不可达
- Files:
  - Create: `apps/auth/{package.json,pnpm-lock.yaml,pnpm-workspace.yaml,tsconfig.json,tsconfig.build.json,vitest.config.ts,eslint.config.mjs,.prettierrc.json,.prettierignore,.dockerignore,Dockerfile}`
  - Create: `apps/auth/src/{main.ts,app.module.ts,app.setup.ts,clock.ts,database.ts,health.controller.ts}`
  - Create: `apps/auth/test/integration/{harness.ts,health.test.ts}`、`scripts/check-auth-image.sh`
  - Modify: `Makefile`、`.github/workflows/ci.yml`
- Interfaces（Produces）:
  - `createApp(config: AuthConfig, overrides?: { clock?: Clock; emailSender?: EmailSender }): Promise<NestExpressApplication>`（`app.setup.ts`；`main.ts` 和测试共用。`EmailSender` 在 Task 5 加入）
  - `interface Clock { now(): Date }`，注入令牌 `CLOCK`
  - `AuthConfig.db: { host: string; port: number; name: string; user: string; password: string; ssl: boolean }`
  - `harness.ts`：`startTestApp(opts?)` 返回 `{ app, http, clock, dataSource, close() }`；每个测试文件一个独立的库，建在 testcontainers 的 `postgres:16.16` 上；`clock.advance(ms)` 可控时钟。后续 Task 往 `opts` 里加配置项。
- RED（`health.test.ts`）:
  - 「正常」：`GET /healthz` 与 `GET /readyz` 都 200。
  - 「数据库不可达」：`db.port` 指向没有监听的端口，应用照常启动；`/healthz` 200，`/readyz` 503。
  - 预期失败：找不到 `src/app.setup`。
- GREEN:
  - `TypeOrmModule` 用 `manualInitialization: true`，后台每 5 秒重试连接；仓储在请求时才取实体仓库。`synchronize: false`，`logging: false`，连接超时 5 秒。
  - `/readyz` 执行 `SELECT 1`（放在 `database.ts` 旁的仓储文件里），失败返回 503。
  - `package.json` 脚本：`lint`（`eslint . && prettier --check .`）、`typecheck`（`tsc --noEmit`）、`test`（`vitest run`）、`build`（`tsc -p tsconfig.build.json`，并把非 TS 资源拷进 `dist/`）。`packageManager` 为 `pnpm@12.29.0`。依赖按 design「新增依赖」表。`pnpm-workspace.yaml` 参照 `apps/web`。
  - Makefile：`lint`、`typecheck`、`test`、`build` 各加 `apps/auth` 对应命令；`build` 加 `docker build -t curryxu-auth:local apps/auth`；新增 `auth-image-check`，`check` 在 `build` 之后调用它。
  - `ci.yml`：`check` 与 `security` 作业加「安装登录服务依赖」`pnpm --dir apps/auth install --frozen-lockfile`；`security` 加 `pnpm --dir apps/auth audit --audit-level=high`。
  - `Dockerfile`：多阶段，基础镜像 `public.ecr.aws/docker/library/node:26-bookworm-slim`，运行阶段 `USER node`、`NODE_ENV=production`、只装生产依赖、`EXPOSE 4000`、`CMD ["node","dist/main.js"]`；RDS 根证书 `https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem` 放到 `/app/certs/rds-global-bundle.pem`，`db.ssl` 为真时用它校验。
  - `check-auth-image.sh [IMAGE]`：断言 `Config.User` 为 `node`、根证书存在且非空、镜像里 `/app` 下（不含 `node_modules`）没有 `.env`、`*.ts` 源码（`*.d.ts` 除外）和含 `PRIVATE KEY` 的文件；任一不符退出 1。
- Verify: `pnpm --dir apps/auth exec vitest run` 通过；`make check` 通过。

- [x] 写 `harness.ts` 与 `health.test.ts`，运行确认按预期失败
- [x] 实现应用与健康检查，测试转绿
- [x] 接入 Makefile、CI、Dockerfile、镜像检查；`make check` 通过
- [x] 提交 `feat(auth): 登录服务骨架与健康检查`

### Task 2: 启动配置校验与四张表的迁移

- OpenSpec tasks: 1.3
- Proves: auth-service / 启动时校验密钥与配置 / 缺私钥拒绝启动、线上地址或 Cookie 域不对；账号表接收迁入的账号 / 迁移后新账号编号与重复执行（注册部分在 Task 6 补证）
- Files:
  - Create: `apps/auth/src/config.ts`、`apps/auth/src/migrate.ts`、`apps/auth/src/migrations/1766620800000-init.ts`、`apps/auth/src/entities/{user,verification-code,session,email-quota}.entity.ts`
  - Create: `apps/auth/test/unit/config.test.ts`、`apps/auth/test/integration/migration.test.ts`
  - Modify: `apps/auth/src/main.ts`、`test/integration/harness.ts`（建库后跑迁移）、`Makefile`
- Interfaces（Produces）:
  - `loadConfig(env: NodeJS.ProcessEnv): AuthConfig`，不合格时抛 `ConfigError`，消息列出全部不合格的变量名，不含任何值
  - `loadDbConfig(env): AuthConfig['db']`（迁移命令只用它）
  - `AuthConfig`：`appEnv: 'production'|'local'`、`port`、`siteOrigin`、`secretaryOrigin`、`blogOrigin`、`cookieDomain?`、`db`、`emailProvider: 'ses'|'mock'`、`sesRegion?`、`sesFrom?`、`emailDailyLimit`、`signingPrivateKey?`、`extraPublicKeys: string[]`、`codeHmacSecret`、`originSecrets: string[]`
  - 实体类 `User`（`id: string`）、`VerificationCode`、`Session`、`EmailQuota`
- RED:
  - `config.test.ts`：生产环境依次缺 `AUTH_SIGNING_PRIVATE_KEY`、`AUTH_CODE_HMAC_SECRET`、`AUTH_ORIGIN_SECRETS`、`SES_REGION`、`SES_FROM_ADDRESS`、`AUTH_SITE_ORIGIN`、`AUTH_SECRETARY_ORIGIN`、`AUTH_BLOG_ORIGIN` 各抛错且消息含该名；`http://blog.curryxu.com`、Cookie 域 `example.com`、`EMAIL_PROVIDER=mock`、HMAC 密钥 31 字符、`AUTH_EMAIL_DAILY_LIMIT` 为 `0`/`abc` 抛错；未设 `APP_ENV` 按 `production`；错误消息不含传入的密钥内容；`local` 下缺密钥与回源密钥可通过，`codeHmacSecret` 自动生成。
  - 进程级：构建后以生产环境、缺私钥启动 `main`，退出码非 0，输出含 `AUTH_SIGNING_PRIVATE_KEY`。
  - `migration.test.ts`：空库跑迁移后 `users` 的列、类型、默认值、可空性与约定 §12 一致（查 `information_schema`）；插入 `id=7` 后再跑迁移，数据不变、无待执行迁移；下一个默认 `id` 为 `10001`；`auth_sessions.token_hash` 唯一，删用户级联删会话，`user_id` 有索引。
  - 预期失败：`config`、迁移模块不存在。
- GREEN:
  - 变量名见 design「需要部署 change 提供的东西」第 2 条；`PORT` 默认 4000；`db.ssl = appEnv === 'production'`。三个站地址任何环境都必填，取 origin 形式（无路径、无结尾斜杠）。
  - 表结构：`users` 逐字照约定 §12；其余三表见 design D4、D17（`auth_verification_codes` 照秘书实体加 `updated_at`、索引 `(email, purpose, created_at)`）。
  - `migrate.ts`：只读数据库配置，`runMigrations()`，失败退出 1。`make auth-migrate` = 构建后运行 `node dist/migrate.js`。
  - `main.ts`：`loadConfig` 失败时打一条结构化错误日志并 `process.exit(1)`。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/config.test.ts test/integration/migration.test.ts`；`make check`。

- [x] 写测试并确认按预期失败
- [x] 实现配置、实体、迁移；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 启动配置校验与数据库迁移`

### Task 3: 统一错误、多语言、不缓存、脱敏日志与协议接口

- OpenSpec tasks: 2.1、2.2
- Proves: auth-service / 错误格式与语言、响应不缓存、日志不含敏感信息 / 内部错误；legal-documents 全部 Scenario
- Files:
  - Create: `apps/auth/src/i18n/{language,language-context,messages}.ts`、`src/http/{api-exception.filter,no-store.middleware}.ts`、`src/logging.ts`
  - Create: `apps/auth/src/legal/{legal.controller,legal.service,legal.module}.ts`、`src/legal/content/{terms,privacy}.{zh,en}.html`
  - Create: `apps/auth/test/unit/{language,messages,logging}.test.ts`、`test/integration/{errors,legal}.test.ts`
  - Modify: `app.setup.ts`、`scripts/check-auth-image.sh`
- Interfaces（Produces）:
  - `t(key: MessageKey, params?: Record<string,string|number>): string`、`currentLanguage(): 'zh'|'en'`
  - `apiError(status: number, key: MessageKey, params?, retryAfterSeconds?): HttpException`，后续 Task 只用它抛错
  - `logger`（Nest `ConsoleLogger({ json: true })`）与 `logFailure(event: string, err: unknown): void`：只记 `event`、错误类名、`code`、SES `$metadata.requestId`、去掉消息行的堆栈
  - `LEGAL_VERSION = '2026-12-23'`（从 `legal.service.ts` 导出）
- RED:
  - `errors.test.ts`：不存在的 `/api/nope` 返回 404 `{statusCode:404,message:'请求格式不正确'}`；非法 JSON 发给 `/api/legal/version`（POST）返回体只有 `statusCode`、`message`；测试专用控制器抛普通 `Error('secret-detail')`，返回 500「服务暂时不可用，请稍后再试」，`Accept-Language: en` 时为 `Something went wrong. Please try again later.`，日志里没有 `secret-detail`；成功、404、500 响应都带 `Cache-Control: no-store`。
  - `legal.test.ts`：按 spec 五个 Scenario。`html` 的 SHA-256 必须等于：
    - `terms.zh` `687ce261f7fbdc13bf685e3ab4fe4135e7d7b5ac040e743f471c26bed3a3c419`
    - `terms.en` `d86fbcd5373ade16be947bbd2f375dd60a5172e386de04a9dde61b2963c0f7b8`
    - `privacy.zh` `91536b2c113548911dbe9d6d58198007d96363996f90b276eea4c0eb9d4e7522`
    - `privacy.en` `0d940fa702460817b6090eacd311adda2f052b3bb379c51319f315aef9ca84ea`
  - 预期失败：404（路由不存在）、模块不存在。
- GREEN:
  - `language*.ts` 照秘书移植（去掉按用户记录取语言）。`messages.ts` 只收本服务用到的键，文案照秘书 `i18n/messages.ts`：`auth.{invalidEmail,loginFailed,emailTaken,locked,refreshExpired,codeInvalid,codeTooFrequent,codeTooMany,mailFailed,passwordTooShort,passwordTooLong,passwordNeedsBoth}`、`user.nameInvalid`。
  - 邮件文案改署名（design D6）：`email.verification.subject` =「【curryxu.com】验证码」/ `[curryxu.com] Verification code`；`email.purpose.register` =「注册 curryxu.com 账号」/ `signing up for a curryxu.com account`；`email.purpose.reset_password` =「重置 curryxu.com 账号密码」/ `resetting your curryxu.com password`；`email.verification.body` 照秘书。
  - 新增（design D12）：`rate.tooMany`「请求太频繁，请稍后再试」/「Too many requests. Please try again later.」；`request.invalid`「请求格式不正确」/「Invalid request」；`server.error`「服务暂时不可用，请稍后再试」/「Something went wrong. Please try again later.」；`terms.required`「请先阅读并同意最新版用户协议」/「Please read and agree to the latest Terms of Service.」；`request.forbidden`「没有权限」/「Not allowed」。
  - 过滤器：`apiError` 原样输出；其他 `HttpException` 4xx 保留状态、用 `request.invalid`；其余 500 + `server.error` 并 `logFailure`。
  - 协议：`git show 'origin/main:backend/src/legal/seeds/<名>.html' > src/legal/content/<名>.html`，不经格式化（加进 `.prettierignore`），`build` 拷进 `dist/legal/content/`。路由 `GET /api/legal/{terms,privacy,version}`。
  - 镜像检查加断言：四份 HTML 在 `/app/dist/legal/content/`。
- Verify: 上述测试通过；`make check`。

- [x] 写测试并确认按预期失败
- [x] 实现错误、语言、日志；测试转绿
- [x] 放入协议并实现接口；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 统一错误与多语言、协议查询接口`

### Task 4: 签名密钥、访问令牌与公钥接口

- OpenSpec tasks: 3.1
- Proves: auth-service / 访问令牌的格式 / 没有昵称的账号（「用公钥可校验」在 Task 7 经登录补证）；公开签名公钥两条；启动时校验密钥与配置 / 本地环境自动生成临时密钥
- Files:
  - Create: `apps/auth/src/tokens/{keys.ts,access-token.service.ts,jwks.controller.ts,tokens.module.ts}`
  - Create: `apps/auth/test/unit/keys.test.ts`、`test/integration/jwks.test.ts`
  - Modify: `config.ts`（密钥格式校验）、`app.module.ts`、`harness.ts`（默认现生成 RSA 2048 密钥对）
- Interfaces:
  - Consumes: `AuthConfig`、`Clock`
  - Produces: `loadKeys(config: AuthConfig): KeySet`，`KeySet = { signing: { kid: string; privateKey: KeyObject }; publicJwks: Jwk[] }`；`AccessTokenService.sign(user: { id: string; nickname: string | null }): Promise<string>`
- RED:
  - `keys.test.ts`：`kid` 等于按 RFC 7638 独立算出的指纹；非 RSA、少于 2048 位、非法 PEM 抛 `ConfigError` 且不含 PEM 内容；`AUTH_EXTRA_PUBLIC_KEYS` 支持零个或多个 PEM 块；令牌头 `alg=RS256` 带 `kid`，`exp - iat = 900`，`iss=siteOrigin`、`aud='curryxu'`、`sub` 为字符串、时间取自 `Clock`；昵称为 `null` 或空串时没有 `nickname`。
  - `jwks.test.ts`：`GET /api/auth/jwks.json` 返回 `{keys:[…]}`，每个键的字段恰为 `kty,n,e,kid,use,alg`；配置一个旧公钥时有两个不同 `kid`，旧私钥签的未过期令牌能用其中一个验过；`appEnv='local'` 且未配私钥时返回一个公钥，日志有临时密钥告警。
  - 预期失败：模块不存在。
- GREEN: `crypto.createPrivateKey/createPublicKey`，`export({format:'jwk'})`；签名用 `@nestjs/jwt`，`algorithm:'RS256'`、`keyid`。`use='sig'`、`alg='RS256'`。`local` 缺私钥时 `generateKeyPairSync('rsa',{modulusLength:2048})`。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/keys.test.ts test/integration/jwks.test.ts`；`make check`。

- [x] 写测试并确认按预期失败
- [x] 实现密钥与签发；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 访问令牌与公钥接口`

### Task 5: 发信、验证码、发送接口与全站上限

- OpenSpec tasks: 4.1
- Proves: auth-service / 发送邮箱验证码、验证码的有效期与发送次数限制、邮件发送失败可立即重试、全站发信总量上限、日志不含敏感信息 / 发信失败（「过期与次数用尽」「旧验证码仍可用」的注册部分在 Task 6 经 HTTP 补证）
- Files:
  - Create: `apps/auth/src/email/{email-sender,email-sender.factory,ses-email-sender,mock-email-sender,email.module}.ts`
  - Create: `apps/auth/src/codes/{verification-code.service,verification-code.repository,email-quota.repository,codes.module}.ts`、`src/auth/{auth.controller,auth.service,auth.module,dto,email.util}.ts`
  - Create: `apps/auth/test/unit/email.test.ts`、`test/integration/{fake-email-sender.ts,send-code.test.ts,verification-code.test.ts}`
- Interfaces:
  - Consumes: `apiError`、`t`、`logFailure`、`Clock`、实体
  - Produces:
    - `abstract class EmailSender { abstract send(m: { to: string; subject: string; text: string }): Promise<void> }`
    - `VerificationCodeService.issue(email: string, purpose: 'register'|'reset_password', opts?: { deliver?: boolean }): Promise<{ resendAfterSeconds: number }>`
    - `VerificationCodeService.verify(email, purpose, code: string): Promise<void>`
    - `VerificationCodeService.purgeOld(): Promise<void>`（每日 3 点；删 24 小时前的验证码与额度行）
    - `EmailQuotaRepository.reserve(since: Date, limit: number, now: Date): Promise<string | null>`、`release(id: string): Promise<void>`
    - `normalizeEmail(raw: unknown): string`；`FakeEmailSender { sent; failNext; lastCode() }`
- RED:
  - 移植 `email.spec.ts`、`verification-code.service.spec.ts`（去掉自动建表和跳过）。SES 发送带 10 秒超时。
  - `send-code.test.ts`（`POST /api/auth/email/send-code`）：spec 上述需求里能经本接口证明的每个 Scenario，期望值照 spec（如 40 秒前发过 → 429、`retryAfterSeconds:20`、「发送太频繁，请 20 秒后再试」）。库里 `code_hash` 不等于验证码。「重启后不清零」= 关掉应用、用同一个库再起一个。
  - 上限为 2 时并发 5 个不同邮箱：恰好 2 个 2xx。
  - 409、429、503（发信失败）之后额度行数不增加。
  - Review Focus 2：同一邮箱两个并发请求 → 一个 2xx、一个 429，`sent.length === 1`。
  - 「发信失败」日志：让假发信抛出消息含收件邮箱的错误，日志含错误类名，不含该邮箱和验证码。
  - 预期失败：404。
- GREEN:
  - 移植秘书的发信器与验证码服务：TTL 10 分钟、冷却 60 秒、每小时 5 次、尝试 5 次；HMAC-SHA256 密钥改为 `codeHmacSecret`，输入 `email:purpose:code`。
  - `issue` 对同一 `email+purpose` 在进程内串行（design D18）。
  - 接口顺序：校验格式 → `reserve`（`null` → 503 `auth.mailFailed`）→ 查账号 → `issue`；任何抛错都 `release`。`register` 且已注册 → 409 `auth.emailTaken`；`reset_password` 时 `deliver = 账号存在且 status=1`，不发信也占额度。
  - `reserve`：一个事务里 `pg_advisory_xact_lock` 固定键 → 数 `created_at > now-24h` → 未满才插入。
  - 工厂：`ses` 用 `SesEmailSender`；`mock` 只在 `appEnv='local'`。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/send-code.test.ts test/integration/verification-code.test.ts test/unit/email.test.ts`；`make check`。

- [x] 移植与编写测试，确认按预期失败
- [x] 实现发信与验证码服务；测试转绿
- [x] 实现发送接口与全站上限；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 邮箱验证码与全站发信上限`

### Task 6: 注册与两种客户端的令牌、Cookie

- OpenSpec tasks: 4.2
- Proves: auth-service / 邮箱验证码注册、注册输入校验、网页会话 Cookie 的属性 / 线上配置下登录与本机配置下登录（经注册先证，Task 7 经登录补证）；两种客户端的令牌传递（注册部分）
- Files:
  - Create: `apps/auth/src/auth/{password.util,password-rules,profile-name}.ts`、`src/sessions/{session.service,session.repository,cookies,client,sessions.module}.ts`
  - Create: `apps/auth/test/unit/{password,cookies}.test.ts`、`test/integration/register.test.ts`
  - Modify: `auth.controller.ts`、`auth.service.ts`、`dto.ts`
- Interfaces:
  - Consumes: `VerificationCodeService.verify`、`AccessTokenService.sign`、`LEGAL_VERSION`
  - Produces:
    - `hashPassword`、`verifyPassword`、`burnPasswordCheck`、`assertValidPassword`（照秘书）；`parseProfileName(raw: unknown): string | null`
    - `isApp(req): boolean`（`X-Client` 恰为 `app`）
    - `SessionService.create(user: User): Promise<{ accessToken: string; refreshToken: string } | null>`
    - `cookies.ts`：`readCookie(req, name): string | undefined`、`setAccessCookie(res, token, config)`、`setRefreshCookie(res, token, config)`、`clearAccessCookie(res, config)`、`clearSessionCookies(res, config)`
    - `respondWithSession(req, res, tokens, webStatus: 'active'|'terms_required')`
- RED:
  - 移植 `password.spec.ts`。
  - `cookies.test.ts`：属性逐项等于 spec「网页会话 Cookie 的属性」；`siteOrigin` 为 `https` 才带 `Secure`；`Domain` 只给 `cx_access`；清除时 `Domain`、`Path` 与下发时一致且已过期。
  - `register.test.ts`：spec 三条需求中注册相关的每个 Scenario；新账号 `id` 为 10001 起、`terms_version`、`terms_agreed_at` 已写；会话行存的是 SHA-256 而非原文，`refreshToken` 解码后 32 字节；「迁移后新账号编号」；过期 11 分钟、输错 5 次后返回「验证码错误或已过期」；发信失败后旧码仍能注册；昵称空、21 字符、含换行返回 `user.nameInvalid` 且验证码未消耗；缺 `termsVersion` 返回 `terms.required`。
  - Review Focus 4：`{"email":["a@b.co"]}`、数字 `password`、体为 `null` → 400，不是 500。
  - 预期失败：404。
- GREEN:
  - `register` 顺序：邮箱格式 → 密码规则 → 昵称 → `termsVersion === LEGAL_VERSION` → `verify` → 插入账号（唯一冲突 → 409 `auth.emailTaken`）→ 建会话。
  - DTO 用 `class-validator` 只校验类型与上限（`email` ≤320、`code` ≤16、`password` ≤256、`nickname` 与 `termsVersion` 可缺省），`ValidationPipe({ whitelist: true })`。
  - 刷新令牌 `randomBytes(32).toString('base64url')`，有效期 30 天。`create` 用一条语句插入：仅当账号 `password_hash` 仍等于读到的值且 `status = 1`（对 `users` 行 `FOR SHARE`），否则返回 `null`。
  - App 响应体只有 `accessToken`、`refreshToken`，无 `Set-Cookie`；网页响应体只有 `{status}`。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/register.test.ts test/unit`；`make check`。

- [x] 移植与编写测试，确认按预期失败
- [x] 实现密码、会话、Cookie 与注册；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 邮箱验证码注册与会话下发`

### Task 7: 登录与锁定

- OpenSpec tasks: 4.3
- Proves: auth-service / 邮箱密码登录、连续输错密码后锁定、账号表接收迁入的账号 / 迁入账号直接登录、访问令牌的格式 / 用公钥可校验、网页会话 Cookie 的属性 / 线上与本机配置下登录、错误格式与语言 / 英文提示、无法解析的请求与内部错误、响应不缓存 / 错误响应与协议接口（协议部分在 Task 3）
- Files:
  - Create: `apps/auth/src/auth/user.repository.ts`、`apps/auth/test/integration/login.test.ts`
  - Modify: `auth.controller.ts`、`auth.service.ts`
- Interfaces:
  - Consumes: `SessionService.create`、`respondWithSession`、`verifyPassword`、`burnPasswordCheck`
  - Produces: `UserRepository.findByEmail`、`findById`、`insert`、`recordLoginFailure(id: string, lockUntil: Date): Promise<void>`、`clearLoginFailures(id: string): Promise<void>`
- RED:
  - 移植 `auth.service.spec.ts` 里的登录与锁定用例，经 `POST /api/auth/login` 驱动。
  - 两条需求的全部 Scenario，期望值照 spec（锁定：429、`retryAfterSeconds` 在 1 到 900、「登录失败次数过多，账号已临时锁定，请 15 分钟后再试」）。
  - 迁入账号：按 §12 直接插入 `id=7`，`password_hash` 用秘书格式的固定串（在测试里用 `crypto.scryptSync` 按 `scrypt$16384$8$1$salt$hash` 生成，64 字节），登录成功且 `sub === "7"`；用 JWKS 里同 `kid` 的公钥验签。
  - 响应不缓存：成功登录与 401 响应都带 `Cache-Control: no-store`。
  - `Accept-Language: en` 错密码 → 体恰为 `{"statusCode":401,"message":"Incorrect email or password"}`。
  - 非法 JSON → 400「请求格式不正确」；销毁 DataSource 后登录 → 500「服务暂时不可用，请稍后再试」，日志不含请求里的邮箱和密码。
  - 预期失败：404。
- GREEN:
  - 移植 `AuthService.login`：5 次、锁 15 分钟，失败计数用一条原子 UPDATE。邮箱格式不对按账号不存在处理。
  - 网页且 `terms_version !== LEGAL_VERSION`：只发 `cx_refresh`、清 `cx_access`、返回 `terms_required`；App 不看版本。`create` 返回 `null` 时按密码错误返回 401。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/login.test.ts`；`make check`。

- [x] 移植与编写测试，确认按预期失败
- [x] 实现登录与锁定；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 邮箱密码登录与锁定`

### Task 8: 续期、退出、会话查询与重置密码

- OpenSpec tasks: 4.4、4.5
- Proves: auth-service / 会话续期、退出登录、查询当前会话状态、用验证码重置密码、两种客户端的令牌传递、网页会话 Cookie 的属性 / 续期只重发访问令牌与会话失效时清除、过期数据每天清理
- Files:
  - Create: `apps/auth/test/integration/{session.test.ts,reset-password.test.ts}`
  - Modify: `auth.controller.ts`、`auth.service.ts`、`session.service.ts`、`session.repository.ts`、`user.repository.ts`、`dto.ts`
- Interfaces:
  - Produces:
    - `SessionService.find(token: string): Promise<{ session: Session; user: User } | null>`（过期或账号非正常返回 `null`，不改数据）
    - `SessionService.extend(sessionId: string): Promise<boolean>`、`revoke(token: string): Promise<void>`
    - `UserRepository.resetPasswordAndRevokeSessions(id: string, passwordHash: string, now: Date): Promise<void>`（一个事务：先改账号行，再删该账号全部会话）
- RED:
  - `session.test.ts`：三条需求加「两种客户端」「Cookie」相关的全部 Scenario，用 `clock.advance`。
  - `reset-password.test.ts`：两个 Scenario，另验重置清零锁定计数；弱密码 400 且验证码未消耗。
  - Review Focus 3：并发发起重置与旧密码登录（循环 10 次）；重置返回后，任何拿到的旧刷新令牌续期都是 401。
  - 预期失败：404。
- GREEN:
  - `POST /api/auth/refresh`：找不到 → 401 `auth.refreshExpired`，网页清两个 Cookie。网页且协议版本旧 → 401，清 `cx_access`、保留 `cx_refresh`，不延长。成功：`expires_at = now+30d` 原地更新；App 返回 `accessToken` 与原 `refreshToken`；网页返回 `{"success":true}`，只发 `cx_access`。
  - `POST /api/auth/logout`：删会话行，恒返回 `{"success":true}`，网页清两个 Cookie。
  - `GET /api/auth/session`：只读 Cookie；`{"status":"anonymous"}`（带失效 Cookie 时清除）或 `{status, user:{id,email,nickname}}`；不调用 `extend`。
  - `POST /api/auth/password/reset`：顺序照秘书 `resetPassword`，返回 `{"success":true}`，不发令牌与登录 Cookie。
  - 过期数据每天清理（协调者 2026-12-25）：每天 3 点的清理在验证码与发信时间记录之外，删掉 `expires_at` 早于当前时间（取自 `Clock`）的会话行；测试直接调用清理方法并用 `clock.advance`。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/session.test.ts test/integration/reset-password.test.ts`；`make check`。

- [x] 写测试并确认按预期失败
- [x] 实现续期、退出、查询；测试转绿
- [x] 实现重置密码；测试转绿
- [x] `make check` 通过后提交 `feat(auth): 会话续期退出查询与重置密码`

### Task 9: 回源密钥、访客地址、限流、来源校验与跨域

- OpenSpec tasks: 5.1、5.2
- Proves: auth-service / 网页写请求的来源校验、跨域访问只开放给续期与退出、按访客地址限流、按 CloudFront 记录的地址识别访客、拒绝绕过 CloudFront 的请求
- Files:
  - Create: `apps/auth/src/http/{origin-secret.middleware,client-ip,origin.middleware,cors.middleware,auth-throttle}.ts`
  - Create: `apps/auth/test/unit/{client-ip,origin}.test.ts`、`test/integration/{origin,throttle}.test.ts`
  - Modify: `app.setup.ts`、`auth.controller.ts`、`harness.ts`（默认配回源密钥，请求默认带密钥、名单内 `Origin` 和各不相同的 `X-Forwarded-For`）
- Interfaces:
  - Produces: `clientTracker(req, hasOriginSecrets: boolean): string`；`allowedOrigins(path: string, config): string[]`；`isAuthPath(path, name: 'refresh'|'logout'): boolean`（忽略大小写与结尾斜杠）
  - 中间件顺序：语言 → `no-store` → 回源密钥 → 跨域 → 来源校验 → 解析请求体 → 限流守卫 → 校验管道
- RED:
  - `client-ip.test.ts`：取右数第二项；IPv6 同网段归为一个键（用 `@nestjs/throttler` 的 `normalizeIp`）；Review Focus 5：头缺失、一项、空项、非地址 → 用连接地址，不抛错；未配回源密钥时忽略该头。
  - `origin.test.ts`：续期、退出接受三个配置地址，其余只接受 `siteOrigin`。
  - `origin.test.ts`（集成）与 `throttle.test.ts`：五条需求的全部 Scenario；429 体为 `{statusCode:429,message:'请求太频繁，请稍后再试',retryAfterSeconds}`；403 体为 `{statusCode:403,message:'没有权限'}` 且无 `Set-Cookie`。
  - Review Focus 1：`/API/auth/login`、`/api/auth/login/`、`/Api/Auth/Jwks.json` 不带密钥 → 403；`/API/auth/login/` 带密钥但 `Origin` 为博客 → 403。
  - 预期失败：应当 403 / 429 的请求得到 2xx。
- GREEN:
  - 回源密钥：头 `X-Origin-Verify`，两边先取 SHA-256 再 `timingSafeEqual`，逐个比完；仅 `/healthz`、`/readyz` 放行。
  - 来源校验：非 `GET/HEAD/OPTIONS` 且非 App 的请求，`Origin` 不在 `allowedOrigins` → 403 `request.forbidden`。
  - 跨域：只对续期、退出且来源在名单内时回 `Access-Control-Allow-Origin`（该来源）、`Allow-Credentials: true`、`Allow-Headers: Content-Type`、`Allow-Methods: POST`、`Vary: Origin`；预检 204；错误响应同样带。
  - 限流：`@nestjs/throttler`，`ttl 60000`、`limit 10`，发码、注册、登录、重置共用一个键（照 `auth.throttle.ts`，去掉服务密钥通道）；超限用 `apiError(429,'rate.tooMany',…)`。续期、退出、查询、公钥、协议不挂守卫。
- Verify: `pnpm --dir apps/auth exec vitest run`（全部，含之前的用例）；`make check`。

- [x] 写测试并确认按预期失败
- [x] 实现来源校验与跨域；测试转绿
- [x] 实现回源密钥、访客地址、限流；全部测试转绿
- [x] `make check` 通过后提交 `feat(auth): 来源校验、回源密钥与限流`

### Task 10: 文档、本机联调与基线修订

- OpenSpec tasks: 6.1
- Proves: auth-service / 账号表接收迁入的账号（文档与实现一致）
- TDD 例外：纯文档与本地启动脚本；替代验证见 Verify。
- Files:
  - Create: `apps/auth/README.md`、`scripts/auth-dev.sh`
  - Modify: `Makefile`、`docs/baseline/arch.md`；`docs/contracts/login.md` 只在发现与实现不一致时停下来报告，不自行改
- Interfaces: Consumes: `make auth-migrate`、`AuthConfig` 的变量名
- GREEN:
  - `make auth-dev`：起 compose 的 `postgres`，库 `curryxu_auth` 不存在则创建，迁移，再启动服务。默认 `APP_ENV=local`、`PORT=4000`、`AUTH_SITE_ORIGIN=http://localhost:5174`、`AUTH_SECRETARY_ORIGIN=http://localhost:5173`、`AUTH_BLOG_ORIGIN=http://localhost:3001`、Cookie 域留空、`EMAIL_PROVIDER=mock`；环境变量可覆盖。兼容 bash 3.2。
  - README：全部环境变量、命令、本机联调配置、启动顺序（先启动主页，约定 §14）、密钥更换三步（design D9）、迁移命令。
  - arch.md：只改 design「arch.md 的修订」列出的后端、数据库、账号条款；§2 写入 `make auth-migrate`、`make auth-dev`、`auth-image-check` 与单测运行命令；版本号升为 v1.3。前端条款、`prod.md`、`docs/baseline/design.md` 不动。
  - 对照约定 §2 至 §12、§14 逐节核对实现。
- Verify:
  - `make auth-dev` 启动后 `curl -s localhost:4000/readyz` 为 200，`curl -s localhost:4000/api/legal/version` 返回两个 `2026-12-23`；随后停掉该进程。
  - `git diff main -- docs/baseline/arch.md` 无前端条款改动。
  - `openspec validate add-login-service --strict`、`.sdd/scripts/check.sh`、`make check` 通过。
  - `git diff --name-only main -- apps/web apps/api deploy .github/workflows/deploy.yml` 输出为空。

- [x] 写 `auth-dev.sh` 与 README，跑一遍本机启动
- [x] 修订 arch.md，核对约定
- [x] 全部 Verify 通过后提交 `docs(auth): 登录服务说明与架构基线修订`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 1 |
| 1.3 | 2 |
| 2.1 | 3 |
| 2.2 | 3 |
| 3.1 | 4 |
| 4.1 | 5 |
| 4.2 | 6 |
| 4.3 | 7 |
| 4.4 | 8 |
| 4.5 | 8 |
| 5.1 | 9 |
| 5.2 | 9 |
| 6.1 | 10 |
