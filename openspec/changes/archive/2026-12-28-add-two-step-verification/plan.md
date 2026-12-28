# Implementation Plan: add-two-step-verification

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development；每个 Task 走 superpowers:test-driven-development。

Spec: openspec/changes/archive/2026-12-28-add-two-step-verification/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 登录服务和账号页支持自愿开启的 TOTP 两步验证，令牌带 `amr`，并按 owner 同意的文字更新隐私政策。

**Architecture:** 登录服务新增 `apps/auth/src/totp/`（算法与加密是纯函数，SQL 只在 repository），控制器挂在现有 `AuthModule` 上共用限流；通过状态记在 `auth_sessions.mfa_at`。页面改 `apps/home` 的登录页和账号页。

**Tech Stack:** NestJS、TypeORM、PostgreSQL 16.16、`node:crypto`、Vitest、supertest、Vite + React、Playwright、bash 部署脚本。

## 执行顺序与闸门

- Task 1–6 先做。
- Task 7–9 改 `apps/home`：`update-home-profile` 合进 `main`、本分支合入新的 `main` 之后才开始。合入后按新代码核对这三个 Task 的文件路径。
- Task 10 排最后：owner 看过改动说明并同意、协调者给出发布日期后才做。Task 1–9 不等它。

## Global Constraints

- 每个 Task 过评审并提交后给协调者发一封请推送的信，不等结果直接做下一个；GitHub 上 `make check`、`make e2e` 为绿才算通过，之前一律记「还没通过」。发信前本机先跑 `apps/home` 的单元测试、类型、lint、格式和构建（含体积检查），改到登录服务时再跑它的全部测试和 `make infra-check`。`ci.yml` 只在 PR 和 `main` 推送时运行，需要协调者开草稿 PR。不合并、不发布。
- 本机只跑相关测试。确要在本机跑全量检查或构建镜像：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 「测试名包含 Requirement 或 Scenario 的名称。」（sdd-standard §4）
- 「不 mock 数据库：涉及数据读写的测试必须连真实 PostgreSQL」（arch.md §5）
- 「业务错误经统一的异常过滤器转成约定的错误体」「日志为结构化 JSON，不记录密码、验证码、令牌、邮箱、密钥和完整请求体。」（arch.md §4）
- 「`strict` 打开；禁止 `any`」「禁止：组件内散落 `fetch`」（arch.md §4）
- 首屏 JS ≤ 150 KB（arch.md §6）；WCAG 2.2 AA，只用现有设计令牌和表单组件（docs/baseline/design.md）。
- 依赖只加 `qrcode-generator@2.0.4`。
- 语言可随时切换（首页归档 D22、D31）：切换时保留已填内容和当前步骤；服务端文字用 `useLangBound` 丢弃，按键名存的提示换语言继续显示；切换语言不重发请求、不重新查会话或两步验证状态。
- 从后退缓存回来（`useBackCacheRestore`）按现有做法整页重新判断：验证码步骤收起；账号页两步验证卡片回到状态视图，密钥和恢复码丢弃。
- 词条加在 `zh.ts`、`en.ts` 末尾自己的一组里，不重排别人的。不改 `src/app/` 的导航和路由、`edge/`、`infra/cfn/edge.yaml`。
- 验收设备是 iPhone Safari：验证码框能自动填、默认数字键盘；要能在同一台手机上完成开启。
- 不改 `apps/auth/src/legal/content/`（Task 10 除外）、不改 `../mysecretary`、不手改 `openspec/specs/`。
- 不运行 AWS 命令。提交用 Conventional Commits，结尾带 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Review Focus

1. 两个标签页先后取密钥：旧二维码的验证码应被拒绝，新的可开启。（Task 2）
2. 验证码带空格（`123 456`）应照常通过。（Task 3）
3. `AUTH_TOTP_KEY` 换错：验证码被拒绝而不是 500，恢复码仍可登录。（Task 3）
4. 验证码框出现后改了邮箱或密码：验证码框收起并清空。（Task 7）
5. 开启成功但响应丢失：页面重新查状态，显示已开启并提示重新生成恢复码。（Task 8）

## Tasks

登录服务的单个测试：`pnpm --dir apps/auth exec vitest run <路径>`（集成测试要 Docker）。

### Task 1: 存储、配置与 TOTP 基础函数

- OpenSpec tasks: 1.1、1.2
- Proves: auth-service / 验证器密钥加密存放（库里看不到明文、缺密钥或密文被挪用）；同一个验证码只能用一次（时间偏差）
- Files:
  - Create: `apps/auth/src/totp/{totp.util,secret-box,recovery-codes}.ts`、`apps/auth/src/entities/{user-totp,recovery-code}.entity.ts`、`apps/auth/src/migrations/1766793600000-totp.ts`
  - Modify: `apps/auth/src/{config,database}.ts`、`entities/session.entity.ts`（`mfaAt: Date | null`）、`test/integration/harness.ts`、`scripts/check-auth-image.sh`
  - Test: `test/unit/totp.test.ts`、`test/unit/config.test.ts`、`test/integration/migration.test.ts`
- Interfaces（Produces）:
  - `generateSecret(): Buffer`（20 字节）、`base32Encode(data: Buffer): string`
  - `stepOf(now: Date): number`、`totpAt(secret: Buffer, step: number): string`
  - `matchStep(secret: Buffer, code: string, now: Date): number | null`（前后各 1 个时段）
  - `otpauthUri(secretBase32: string, email: string): string`（标签 `curryxu.com:<邮箱>`，`issuer=curryxu.com&algorithm=SHA1&digits=6&period=30`）
  - `sealSecret(key: Buffer, userId: string, secret: Buffer): string`、`openSecret(key: Buffer, userId: string, sealed: string): Buffer | null`
  - `newRecoveryCodes(): string[]`（10 个，`/^[a-z2-7]{5}-[a-z2-7]{5}$/`）、`hashRecoveryCode(input: string): string`（去空白和连字符、转小写后 SHA-256 十六进制）
  - `AuthConfig.totpKey: string`（64 位十六进制，环境变量 `AUTH_TOTP_KEY`）
- 表结构：列名照 design.md「数据清单」。`user_totp.user_id` 主键；`secret_ciphertext varchar(255)` 非空；`failed_count smallint` 默认 0；`last_used_step bigint` 可空；时间列 `timestamptz`。`totp_recovery_codes` 有身份列 `id`、`code_hash char(64)`。两表外键 `ON DELETE CASCADE`。
- RED: `totp.test`：密钥 ASCII `12345678901234567890`，时间（秒）59 / 1111111109 / 1234567890 / 2000000000 得 `287082` / `081804` / `005924` / `279037`；偏 2 个时段得 `null`；乙的账号编号解甲的密文得 `null`；`hashRecoveryCode('ABCDE-FGHIJ') === hashRecoveryCode('abcdefghij')`。`config.test`：生产缺 `AUTH_TOTP_KEY` 或不是 64 位十六进制时 `ConfigError.variables` 含它。`migration.test`：两张新表和 `mfa_at` 的列。预期：模块和列不存在。
- GREEN: AES-256-GCM，附加数据为账号编号，存 `iv.tag.密文`（base64url）。本机缺 `AUTH_TOTP_KEY` 时随机生成（同 `codeHmacSecret`）。镜像检查脚本用 `openssl rand -hex 32` 传入。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/totp.test.ts test/unit/config.test.ts test/integration/migration.test.ts` 全过；`lockf -k -t 3600 /tmp/curryxu-full-check.lock sh -c 'docker build -t curryxu-auth:local apps/auth && make auth-image-check'` 八项通过。
- Commit: `feat(auth): 两步验证的表、配置与算法`

### Task 2: 管理接口、清理与日志

- OpenSpec tasks: 1.3
- Proves: auth-service / 开启两步验证（四个场景）、两步验证管理只给本人的网页会话、关闭两步验证、恢复码（换一组、不能用来换码）、两步验证操作记入日志（开启与关闭）
- Files:
  - Create: `apps/auth/src/totp/{totp.repository,totp.service,totp.controller,dto}.ts`
  - Modify: `auth/auth.module.ts`（注册控制器和两个 provider）、`i18n/messages.ts`
  - Test: `test/integration/totp-manage.test.ts`
- Interfaces:
  - Consumes: Task 1；`SessionService.find(token)`、`UserRepository.recordLoginFailure`、`verifyPassword`。
  - Produces: design.md D18 的五个接口；`TotpService.isEnabled(userId: string): Promise<boolean>`、`TotpService.verifySecondFactor(userId: string, code: string): Promise<'ok' | 'wrong' | 'limited'>`（去掉空白；6 位数字按 TOTP，否则按恢复码）；`TotpService.retryAfterSeconds(userId: string): Promise<number>`。
  - 文案键（zh / en）：`totp.passwordWrong` 密码错误 / Wrong password；`totp.codeRejected` 验证码错误或已用过 / That code is wrong or already used；`totp.setupExpired` 设置已过期，请重新开始 / Setup expired. Please start again.；`totp.alreadyEnabled` 两步验证已经开启 / Two-step verification is already on；`totp.notEnabled` 两步验证没有开启 / Two-step verification is not on。
- RED: 按上列场景逐条写。另含 `开启两步验证：第二次取密钥后旧验证码无效`，以及清理用例：时钟前进 25 小时后 `purgePending()`，未确认行删除、已开启账号保留。预期：接口 404。
- GREEN: 会话从 `cx_refresh` 读；App 请求和无会话返回 401 `auth.refreshExpired`。密码或验证码错返回 400，并记一次登录失败；账号锁定中返回 429 `auth.locked`。开启时设本会话 `mfa_at`；关闭时删两张表的行并清空该账号所有 `mfa_at`，同一事务。`setup` 覆盖未确认行时保留 `failed_count`。`purgePending()` 每天 3 点运行，删 `enabled_at IS NULL` 且 `pending_expires_at` 早于现在减 23 小时 50 分的行，失败走 `logFailure`。日志事件：`totp_enabled`、`totp_disabled`、`totp_recovery_codes_regenerated`、`totp_recovery_code_used`、`totp_code_rejected`、`totp_limit_reached`，只带 `userId`。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/totp-manage.test.ts test/integration/origin.test.ts test/unit/messages.test.ts`、`pnpm --dir apps/auth lint`、`pnpm --dir apps/auth typecheck` 全过。
- Commit: `feat(auth): 两步验证的开启、关闭与恢复码接口`

### Task 3: 登录要求验证码，防重放与试错限制

- OpenSpec tasks: 2.1、2.2
- Proves: auth-service / 开启后登录需要验证码、旧版 App 把验证码接在密码后面、同一个验证码只能用一次、验证码试错次数限制、恢复码（登录一次）、连续输错密码后锁定、邮箱密码登录、错误格式与语言、两步验证操作记入日志（试错）
- Files:
  - Modify: `auth/{dto,auth.service,auth.controller}.ts`、`http/api-exception.filter.ts`、`totp/{totp.service,totp.repository}.ts`、`auth/user.repository.ts`（重置密码清零）、`i18n/messages.ts`
  - Test: `test/integration/totp-login.test.ts`
- Interfaces:
  - Consumes: Task 2 的 `isEnabled`、`verifySecondFactor`。
  - Produces: `LoginDto.code?: string`（最长 32）；`AuthService.login(dto, app: boolean)` 的结果加 `mfa: boolean`；`apiError(status, key, params?, retryAfterSeconds?, extra?: { mfaRequired: true })`。
  - 文案键：`totp.required` 请输入两步验证码 / Enter your two-step verification code；`totp.appSuffix` 请把验证器里的 6 位验证码直接接在密码后面再登录 / Add the 6-digit code from your authenticator right after your password；`totp.tooMany` 验证码错误次数过多，请 24 小时后再试 / Too many wrong codes. Try again in 24 hours.
- RED: 上列场景逐条。另含：`123 456` 通过；密码本身以 6 位数字结尾的账号拼接登录成功；换一个 `totpKey` 重启后验证码得 401、恢复码可登录；两个并发请求用同一验证码恰好一个成功；并发 20 次错误验证码最多比对 10 次。预期：已开启账号只凭密码就登录成功。
- GREEN:
  - 缺 `code`：401 + `mfaRequired`，不计失败、不清零。错 `code`：401 `totp.codeRejected` + `mfaRequired`，两个计数都加。上限：429 + `retryAfterSeconds`。
  - App 且无 `code` 且末 6 位为数字：无论账号是否存在或开启，都算第二次密码摘要。
  - 重放：`UPDATE … SET last_used_step = $2 WHERE user_id = $1 AND (last_used_step IS NULL OR last_used_step < $2)`，按影响行数判断。恢复码同样用带 `used_at IS NULL` 的一条更新。
  - 24 小时上限：先原子占用一次（窗口过期则重开），比对正确再退回。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/totp-login.test.ts test/integration/login.test.ts test/integration/reset-password.test.ts test/integration/throttle.test.ts` 全过。
- Commit: `feat(auth): 开启两步验证后登录要求验证码`

### Task 4: 会话状态与 amr

- OpenSpec tasks: 2.3
- Proves: auth-service / 访问令牌的格式、两步验证状态跟随会话、重置密码与注销不绕过两步验证、关闭两步验证（关闭成功）
- Files:
  - Modify: `tokens/access-token.service.ts`、`sessions/{session.service,session.repository}.ts`、`auth/auth.service.ts`
  - Test: `test/unit/access-token.test.ts`、`test/integration/totp-session.test.ts`
- Interfaces:
  - `AccessTokenService.sign(user, mfa: boolean)`；`SessionService.create(user, mfa: boolean)`、`signAccessToken(user, mfa: boolean)`
  - `GET /api/auth/session` 已登录时另有 `totpEnabled: boolean`、`mfa: boolean`
- RED: 带码登录的令牌 `amr` 为 `["pwd","otp","mfa"]`，续期 3 次仍在；未开启账号没有 `amr`；开启前的另一会话续期没有 `amr`；关闭后重开的旧会话没有 `amr`；注销后两张表无该账号行。预期：没有 `amr`。
- GREEN: 插入会话时 `mfa_at` 只在该账号此刻仍已开启时写入（同一条语句里判断）。续期按会话的 `mfa_at` 签发。注册建的会话 `mfa=false`。
- Verify: `pnpm --dir apps/auth exec vitest run` 全过。
- Commit: `feat(auth): 访问令牌带 amr`

### Task 5: 运维清除与加密密钥

- OpenSpec tasks: 3.1、3.2
- Proves: auth-service / 运维清除两步验证（找回账号、账号不存在）、验证器密钥加密存放（部署）
- 备注：`app.yaml` 的 `AUTH_TOTP_KEY` 密钥项及其测试（`test_app.py`）因 CI 失败已提前完成；`secrets.sh totp-key` 等其余内容仍在本 Task。
- Files:
  - Create: `apps/auth/src/totp-reset.ts`、`infra/totp-reset.sh`、`infra/tests/totp_reset_test.sh`
  - Modify: `infra/secrets.sh`、`infra/cfn/app.yaml`、`infra/tests/{secrets_test.sh,test_app.py,run.sh}`、`infra/README.md`
  - Test: `apps/auth/test/integration/totp-reset.test.ts` 和上列 infra 测试
- Interfaces:
  - `node dist/totp-reset.js` 读环境变量 `TOTP_RESET_EMAIL_SHA256`（`trim` + 小写后邮箱的 SHA-256 十六进制）；找不到账号退出码 1。
  - `infra/totp-reset.sh <邮箱>`；`infra/secrets.sh totp-key`
- RED: 集成：清除后只凭密码可登录、旧会话续期 401、另一账号不变、锁定解除；不存在时非零退出且无改动。infra：`totp-reset.sh` 的 `run-task` 覆盖容器 `migrate` 的命令和环境变量，假 AWS 日志里不出现邮箱；`totp-key` 缺时补 64 位十六进制、有时不写；`init` 生成的密钥含它；`app.yaml` 有 `AUTH_TOTP_KEY` 密钥项。预期：脚本和子命令不存在。
- GREEN: 清除在一个事务里删两张表和全部会话、清账号锁定，记 `totp_cleared`。脚本照 `release-auth.sh` 的 `migrate` 起任务、等结束、查退出码，不打印 ARN。README 写 design.md Migration Plan 第 1 步和清除命令的用法。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/totp-reset.test.ts` 和 `make infra-check` 全过。
- Commit: `feat(infra): 两步验证的加密密钥与清除命令`

### Task 6: 接口约定与服务说明

- OpenSpec tasks: 5.1
- Proves: auth-service / 访问令牌的格式（对外约定）
- Files: Modify `docs/contracts/login.md`、`apps/auth/README.md`
- Interfaces: Consumes Task 2–4 的实际接口。
- RED / GREEN: 纯文档，不适用 TDD；替代验证是逐条对照。写入 design.md「接口约定改动」6 条和 D18 的接口表。
- Verify: `git diff` 里 6 条齐全，每条注明对应的实现文件和测试名（记在报告里）。
- Commit: `docs: 登录接口约定加两步验证`

### Task 7: 登录页的验证码步骤与 mfa=1

- OpenSpec tasks: 4.1、4.2
- Proves: sign-in-pages / 登录时输入验证码、按要求重新做两步验证、已登录时不再要求输密码
- Files（`apps/home/`）:
  - Modify: `src/lib/auth-api/{types,guards,client}.ts`、`src/features/sign-in/{LoginForm,LoginPage,TermsConfirm,useEntry,entry,EntryStatus}.ts(x)`、`src/features/sign-in/sign-in.module.css`、`src/components/form/{TextField.tsx,form.module.css}`、`src/lib/i18n/{zh,en}.ts`、`e2e/support/fake-auth/{state,server}.ts`
  - Test: `src/lib/auth-api/client.test.ts`、`src/features/sign-in/{entry.test.ts,LoginPage.test.tsx}`、`e2e/support/fake-auth/server.test.ts`
- Interfaces（Produces）:
  - `login({ email, password, code? })`；`Failure.mfaRequired?: true`
  - `Session` 已登录时加 `totpEnabled: boolean`、`mfa: boolean`（缺省 `false`）
  - `totpStatus()`、`totpSetup(password)`、`totpEnable(code)`、`totpDisable(password, code)`、`totpRegenerate(password, code)`，返回形状照 D18
  - `resolveEntry({ api, destination, guard, requireMfa })`；`Entry` 加 `{ kind: 'mfa-setup' }`
  - 假服务实现 D18 五个接口，固定接受验证码 `246810`
- RED: 上列场景；另含改邮箱后验证码框收起、英文界面文案。预期：没有验证码框。
- GREEN: 第一次 `mfaRequired` 只显示并聚焦「验证码」框（`autoComplete="one-time-code"`，`inputMode="numeric"`，说明可填恢复码），带 `code` 再失败才提示。数字键盘打不出恢复码里的字母，框下给「改用恢复码」按钮切成文字键盘（不自动大写和纠错），可切回。验证码框空着提交给本地提示，不发请求。`mfa=1`：已通过则续期跳走；未通过且已开启显示表单；未开启显示提示和 `/account` 链接。带 `mfa=1` 时，表单登录成功或确认协议之后不直接跳 next，重新判断一次（未开启的账号停在提示上）。
- 另含 RED：切换语言后邮箱、密码、验证码和验证码框保留、服务端提示消失；请求途中切换语言仍能出现验证码框。
- Verify: `pnpm --dir apps/home exec vitest run`、`pnpm --dir apps/home exec tsc --noEmit` 全过。
- Commit: `feat(home): 登录页支持两步验证`

### Task 8: 账号页开启、关闭与换恢复码

- OpenSpec tasks: 4.3、4.4
- Proves: sign-in-pages / 账号页开启两步验证、账号页关闭两步验证与换恢复码
- Files（`apps/home/`）:
  - Create: `src/features/account/TwoStepPanel.tsx`、`src/features/account/TwoStepPanel.test.tsx`、`src/lib/qr.ts`
  - 版式（协调者 2026-12-27）：账号页改版由另一个 change `update-account-page` 做。`TwoStepPanel` 是独立的一块，不带外层卡片和页面标题，样式放自己的 `TwoStepPanel.module.css`；收起时照 `.superpowers/inputs/account-b/`「登录和安全」那一行（「两步验证」加状态标签、一句说明、右侧按钮）。现有账号页只做最小改动接上。
  - Modify: `src/features/account/{AccountPanel.tsx,DeleteAccountPanel.tsx,account.module.css}`、`src/lib/i18n/{zh,en}.ts`、`package.json`、`pnpm-lock.yaml`
- Interfaces:
  - Consumes: Task 7 的五个方法。
  - `qrPath(text: string): Promise<{ size: number; path: string }>`（`import('qrcode-generator')` 按需加载，页面画成内联 SVG）
- RED: 上列场景；另含恢复码页未点「我已保存」时刷新或关闭会弹浏览器确认、开启请求失败后重新查状态、切换语言保留步骤和已填内容且丢掉服务端提示、从后退缓存回来丢掉密钥和恢复码。预期：账号页没有两步验证卡片。
- GREEN: 步骤为密码 → 二维码与可复制密钥（附旧版 App 写法说明）和验证码框 → 10 个恢复码与「复制」。密钥与验证码框在同一屏：手机上要切到验证器再回来填。密钥和「复制密钥」排在二维码前面（同一台手机扫不了自己的屏幕），密钥分 4 位一组显示、复制时不带空格。剩 2 个及以下提示重新生成。二维码在深浅主题下都是浅底深块：没有两种主题下不变的令牌，用媒体查询在现有令牌间对调（浅色 `--surface` 底 `--fg` 块，深色 `--fg` 底 `--bg` 块），不加令牌。状态只放组件内存。
- 关闭两步验证的验证码框同样给「改用恢复码」；换恢复码只认验证码。iPhone Safari 不支持离开前确认，所以恢复码未点「我已保存」时，本页的退出和注销按钮停用。
- Verify: `pnpm --dir apps/home exec vitest run` 全过；`pnpm --dir apps/home build` 体积检查通过。
- Commit: `feat(home): 账号页管理两步验证`

### Task 9: 端到端与无障碍

- OpenSpec tasks: 4.5
- Proves: sign-in-pages / 两步验证界面的安全与可访问性、登录时输入验证码（两步登录）
- Files: Create `apps/home/e2e/two-step.spec.ts`
- Interfaces: Consumes Task 7 的假服务和 Task 8 的页面。
- RED: 开启 → 退出 → 两步登录 → 关闭，全程只用键盘；之后地址、`localStorage`、`sessionStorage`、控制台不含密钥、验证码、恢复码；320px 浅色和深色下每一步 axe 0 项 serious / critical、无横向滚动。本 Task 只加测试，预期一次通过；先临时去掉验证码框的标签确认用例会失败，再改回。
- GREEN: 只修用例发现的页面问题。
- Verify: `make e2e E2E_APP=home` 全过。
- Commit: `test(home): 两步验证端到端与无障碍`

### Task 10: 发布协议正文（owner 已同意）

- OpenSpec tasks: 6.1
- Proves: legal-documents / 载明两步验证的数据（四个场景）、载明博客不收集个人数据（写作后台读取登录标记）、正文版本号一致
- Files:
  - Modify: `apps/auth/src/legal/content/{terms,privacy}.{zh,en}.html`、`legal/legal.service.ts`、`apps/auth/README.md`、`infra/README.md`
  - Test: `apps/auth/test/unit/{legal-content,legal-clauses}.test.ts`、`test/integration/terms-agree.test.ts`
- Interfaces: `LEGAL_VERSION` = 实际上线日期，晚于 `2026-12-27`。上线日期未定，协调者定先写 `2026-12-28`，上线前改。
- owner 同意 `drafts/` 正文：2026-12-27，待办 80，事件 e1727。一个字不改；发现非改不可就停下来问。
- 开始前核对：`main` 上的正文仍与起草时一致（有别的协议改动就停下）；V3.1 实际发布日期是 2026-12-27（不是就停下，版本历史要改并给 owner 看）；对照实现代码逐句核对两步验证段落，不符只报告、不改正文。
- RED: 版本标签断言改 `V3.2`；版本号晚于 `2026-12-27`；`legal-clauses` 加 `describe('载明两步验证的数据：…')`，字符串逐字取自本 change 的 delta；「写作后台读取登录标记」也按 delta 的中英文字符串断言；同意过 `2026-12-27` 的账号网页得 `terms_required`、App 续期照常。预期：标签和字符串不符。
- GREEN: 用 `cp` 把 `drafts/` 四份复制到 `content/`；改常量；README 里写死的版本标签改 `V3.2`。
- Verify: `pnpm --dir apps/auth exec vitest run`、`pnpm --dir apps/home exec vitest run src/features/legal` 全过；`cmp` 四份与 `drafts/` 无输出。
- Commit: `feat(auth): 协议补两步验证数据（V3.2）`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 1 |
| 1.3 | 2 |
| 2.1、2.2 | 3 |
| 2.3 | 4 |
| 3.1、3.2 | 5 |
| 5.1 | 6 |
| 4.1、4.2 | 7 |
| 4.3、4.4 | 8 |
| 4.5 | 9 |
| 6.1 | 10 |
