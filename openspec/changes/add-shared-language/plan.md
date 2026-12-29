# Implementation Plan: add-shared-language

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Spec: openspec/changes/add-shared-language/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 账号语言能被博客和「我的秘书」读写，隐私政策先写明。

**Architecture:** 登录服务给 `users` 加语言更新计数，新增登录状态查询和凭令牌保存两个接口，令牌带语言；来源与跨域名单合成一张表。主页保存语言后续期一次，退出和注销中止没答复的续期。

**Tech Stack:** NestJS + TypeORM + PostgreSQL 16.16、React 19、Vitest、Playwright。

## Global Constraints

- 「绿灯 = `make check` 通过。」（arch.md §2）全量检查和整套端到端在 GitHub 上跑，本机只跑定向测试。
- 本机要起数据库的集成测试和端到端一律排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 「迁移必须向前兼容」「已应用的迁移文件不得修改」（arch.md §3）。
- 「`controllers → services → repositories`；手写 SQL 只出现在 `*.repository.ts`」（arch.md §3）。迁移里的 SQL 照现有做法。
- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「日志为结构化 JSON，不记录密码、验证码、令牌、邮箱、密钥和完整请求体。」（arch.md §4）保存语言的日志不含语言值。
- 「不 mock 数据库」「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「首屏 JS（gzip，含框架） ≤ 150 KB」（arch.md §6）。
- 语言只认 `zh`、`en`。`LEGAL_VERSION` 写 `2026-12-30`，必须等于实际发布那天。协议正文标 `V3.4`。
- `infra/smoke.sh` 不改。提交用 Conventional Commits。仓库是公开的：文档里不写账号号码、密钥、本机路径。

## 开工（Task 1 之前）

- [ ] `git merge main`。应已含 PR 37（`ls apps` 只剩 `auth`、`home`）。没含就停下问。协调者若来信改了条款，先改 design.md 和规格。
- [ ] `lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build`，记下改代码前的首屏体积。

## Review Focus

1. 路径写成大写或带结尾斜杠时，跨域和来源判定与小写一致。（Task 2）
2. `cx_refresh` 是乱码或解不开的值：`signed-in` 答没登录，不报 500。（Task 3）
3. 拿注销通知令牌（`aud=mysecretary-events`）调 `language/sync`：401。（Task 4）
4. `ifRev` 超过 2^53−1：400，不写。（Task 4）
5. 退出失败后再点语言：照常续期。（Task 6）

## Tasks

### Task 1: 语言更新计数

- OpenSpec tasks: 1.1
- Proves: auth-service / 账号语言的更新计数（两个场景；第二个场景的 `sync` 一半在 Task 4）
- Files:
  - Create: `apps/auth/src/migrations/1767052800000-language-rev.ts`
  - Modify: `apps/auth/src/database.ts`、`src/entities/user.entity.ts`、`src/auth/user.repository.ts`、`src/auth/auth.service.ts`、`test/integration/migration.test.ts`、`test/integration/language.test.ts`
- Interfaces（Produces）: `User.languageRev: number`（列 `language_rev`，`integer NOT NULL DEFAULT 0`）；`UserRepository.updateLanguage(id: string, language: Language, now: Date): Promise<{ language: Language; languageRev: number } | null>`
- [ ] RED：
  - `migration.test.ts`：users 列清单末尾加 `column('language_rev', 'integer', { default: '0' })`；现有昵称次数那条的回退序列前多一次 `undoLastMigration()`，断言列里不再有 `language_rev`；新增「账号语言的更新计数：已有语言的账号」：`all.slice(0, 5)` 建旧结构，插 `en` 和无语言两行，跑完迁移后 `language_rev` 依次 1、0。
  - `language.test.ts`：「账号语言的更新计数：同样的值」：连续两次提交 `en`，计数依次 +1；400、401、403 时计数不变。
- [ ] Run：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/integration/migration.test.ts test/integration/language.test.ts`；预期 FAIL（没有 `language_rev` 列）。
- [ ] GREEN：类 `LanguageRev1767052800000`：`up` 加列后 `UPDATE users SET language_rev = 1 WHERE language IS NOT NULL`，`down` 删列；登记进 `database.ts`。`updateLanguage` 改成和 `updateNickname` 同样写法的一条 `UPDATE … SET language = $2, language_rev = language_rev + 1, updated_at = $3 WHERE id = $1 AND status = 1 RETURNING language, language_rev AS "languageRev"`；调用处按返回 `null` 判失败。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 账号语言带更新计数`

### Task 2: 来源与跨域一张表，博客可保存语言

- OpenSpec tasks: 1.2
- Proves: auth-service / 网页保存账号语言（四个场景）、网页写请求的来源校验、跨域访问只开放给列明的接口
- Files:
  - Create: `apps/auth/src/http/route-access.ts`
  - Modify: `src/http/origin.middleware.ts`、`src/http/cors.middleware.ts`、`test/unit/origin.test.ts`、`test/integration/origin.test.ts`、`test/integration/language.test.ts`
- Interfaces（Produces）:
  - `interface CrossOrigin { method: 'GET' | 'POST'; sites: readonly ('siteOrigin' | 'secretaryOrigin' | 'blogOrigin')[] }`
  - `CROSS_ORIGIN: ReadonlyMap<string, CrossOrigin>`，`BEARER_ONLY: ReadonlySet<string>`
  - `crossOriginOf(path: string): CrossOrigin | undefined`、`allowedOrigins(path, config): string[]`（不在表里得 `[siteOrigin]`），都先过 `routeOf`；`isAuthPath` 删掉
- 表的内容：

| 路径 `/api/auth/…` | method | 放行 |
|---|---|---|
| `refresh`、`logout` | POST | site、secretary、blog |
| `account/delete` | POST | site、secretary |
| `language` | POST | site、blog |
| `signed-in` | GET | blog |

`BEARER_ONLY`：`/api/auth/nickname/sync`、`/api/auth/language/sync`。

- [ ] RED：
  - `origin.test.ts`：改从 `route-access` 导入；`it.each` 逐行核对表，含 `/API/Auth/Language/`、`/api/auth/signed-in`；`language/sync` 不带 `Origin` 放行。
  - 集成：`language.test.ts` 的「没有会话或协议过期」里博客来源换成秘书来源；新增「从博客保存」：200 / 401 / 403 三个响应的 `access-control-allow-origin` 都是博客。`origin.test.ts`：`language` 对博客的预检 204 且 `access-control-allow-methods: POST`；对秘书和 `https://evil.example` 没有跨域头；`language/sync` 的预检没有跨域头。
- [ ] Run：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/unit/origin.test.ts test/integration/origin.test.ts test/integration/language.test.ts`；预期 FAIL。
- [ ] GREEN：两个中间件都读这张表；跨域中间件的 `Access-Control-Allow-Methods` 取自 `method`，其余响应头不变。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 博客可以保存账号语言`

### Task 3: 查询是否已登录

- OpenSpec tasks: 1.3
- Proves: auth-service / 查询是否已登录和账号语言、登录状态查询不留下作用、跨域（博客的两个语言相关接口、秘书地址读不到登录状态）
- Files: Create `apps/auth/test/integration/signed-in.test.ts`；Modify `src/auth/auth.controller.ts`、`src/auth/auth.service.ts`
- Interfaces:
  - Consumes: Task 2 的表（`signed-in` 一行已在）
  - Produces: `GET /api/auth/signed-in`；`AuthService.signedIn(token: string | undefined): Promise<{ signedIn: boolean; language: Language | null }>`
- [ ] RED：按规格两条需求的四个场景和跨域两个场景各写用例。要点：体用 `toEqual`，恰好两个键；响应 `set-cookie` 为 `undefined`、`cache-control` 为 `no-store`；`captureOutput` 没有新增行；`auth_sessions.expires_at` 前后相等；`cx_refresh=%E0%A4%A` 得 `{signedIn:false,language:null}`。
- [ ] Run：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/integration/signed-in.test.ts`；预期 FAIL（404）。
- [ ] GREEN：控制器里 `isApp(req)` 时不读 Cookie；不接 `@Res`，不清 Cookie。service 用 `sessions.find`，不看协议版本。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 查询是否已登录和账号语言`

### Task 4: 凭访问令牌保存语言

- OpenSpec tasks: 1.4
- Proves: auth-service / 凭访问令牌保存账号语言（两个场景）
- Files: Create `apps/auth/src/auth/language-sync.controller.ts`、`test/integration/language-sync.test.ts`；Modify `src/auth/auth.module.ts`、`src/auth/auth.service.ts`、`src/auth/user.repository.ts`
- Interfaces:
  - Consumes: `User.languageRev`（Task 1）、`BEARER_ONLY`（Task 2）
  - Produces: `POST /api/auth/language/sync`；Task 1 的 `updateLanguage` 加第四个参数 `ifRev?: number`；`AuthService.changeLanguageByAccessToken(accessToken: string | undefined, raw: unknown, ifRev: unknown): Promise<{ applied: boolean; language: Language | null; languageRev: number }>`
- [ ] RED：照 `nickname-sync.test.ts` 写：规格两个场景；另加先网页保存 `en` 再 `sync` 提交 `zh`、计数依次 +1；注销通知令牌 401、`ifRev: 2 ** 53` 400、请求体不是合法 JSON 时 400、响应无 `set-cookie`、日志 `{event:'language_changed', userId}` 不含语言值。
- [ ] Run：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/integration/language-sync.test.ts`；预期 FAIL（404）。
- [ ] GREEN：控制器和 service 照 `changeNicknameByAccessToken` 的结构与顺序（认证 → 语言值 → `ifRev` → 写 → 没写成时重读）。`updateLanguage` 加 `ifRev` 条件，写法同 `updateNickname`。
- [ ] Verify：同一命令连同 `test/integration/language.test.ts` 全过。
- [ ] Commit：`feat(auth): 秘书和 App 可以保存账号语言`

### Task 5: 令牌带账号语言

- OpenSpec tasks: 1.5
- Proves: auth-service / 访问令牌带账号语言（两个场景）
- Files: Modify `apps/auth/src/tokens/access-token.service.ts`、`test/unit/access-token.test.ts`、`test/integration/language.test.ts`
- Interfaces: `AccessTokenService.sign` 的 `user` 参数多 `language: Language | null; languageRev: number`
- [ ] RED：单元：`language: 'en', languageRev: 2` 得两个声明；`null`（及 `undefined`）时没有 `language` 键，`language_rev: 0`。集成：注册拿到的令牌 `language_rev` 为 0；保存后续期的令牌带新值。
- [ ] Run：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/unit/access-token.test.ts test/integration/language.test.ts`；预期 FAIL。
- [ ] GREEN：和 `nickname` / `nickname_rev` 同样的写法。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 访问令牌带账号语言`

### Task 6: 主页保存后续期，退出与注销中止它

- OpenSpec tasks: 2.1、2.2
- Proves: home-page / 保存语言后换新访问令牌、晚到的续期不盖过退出、主页不需要登录
- Files: Modify `apps/home/src/lib/auth-api/client.ts`、`client.test.ts`、`src/features/account/NicknameEditor.tsx`、`NicknameEditor.test.tsx`、`src/app/AccountLanguage.test.tsx`、`vitest.setup.ts`
- Interfaces（Produces）: `AuthApi` 的签名不变；`client.ts` 另导出 `resetRenewal(): void`（只给测试清掉模块级状态，`vitest.setup.ts` 的 `afterEach` 调它）
- 行为：
  - 模块级状态，所有 `createAuthApi` 实例共用：在途续期的 `AbortController`、退出次数、是否正在退出或注销。
  - `setLanguage()`（仍 `keepalive`）和 `setNickname()` 成功后由客户端发续期、不等它：先中止上一个这样的续期；发起保存之后开始过退出或注销、或现在正在退出注销，就不发。这个续期用自己的 `signal`，仍带 15 秒超时。
  - `logout()`、`deleteAccount()`：先中止，再马上发；结束后（成败都算）清掉「正在」。
  - `refresh()` 不变，不受中止影响。`NicknameEditor` 删掉 `void api.refresh()`。
- [ ] RED：`client.test.ts`（假 `fetch` 记录 `signal`，手动控制答复）：
  - 「保存语言后换新访问令牌：保存成功后续期」：保存答复前 1 个请求；200 后第 2 个是 `POST /api/auth/refresh`。改昵称同样。
  - 「… ：不续期的情况」`it.each` 500、401、403、网络错误：只有 1 个请求。
  - 「… ：连点两次」：第二个续期发出时第一个的 `signal.aborted` 为 true。
  - 「晚到的续期不盖过退出：续期还在路上时退出」：续期 `signal` 已中止，`auth/logout` 不等任何答复就发出；`deleteAccount` 同样。
  - 「… ：保存成功晚于退出开始」：没有续期请求；退出失败后这次仍不补。
  - 「… ：等着结果的续期不被中止」：`refresh()` 后 `logout()`，前者 `signal.aborted` 为 false。
  - 「退出失败后再点语言」：照常续期。
  - `AccountLanguage.test.tsx`：访客和未同意协议时点切换，请求里没有 `auth/refresh`。`NicknameEditor.test.tsx`：改昵称成功后仍恰好一次续期。
- [ ] Run：`pnpm --dir apps/home exec vitest run src/lib/auth-api/client.test.ts src/app/AccountLanguage.test.tsx src/features/account/NicknameEditor.test.tsx`；预期 FAIL。
- [ ] GREEN：按上面的行为写；`lib/i18n` 不改。
- [ ] Verify：同一命令全过；`pnpm --dir apps/home exec vitest run` 全过。
- [ ] Commit：`feat(home): 保存语言后续期，晚到的续期不盖过退出`

### Task 7: 端到端

- OpenSpec tasks: 2.3
- Proves: home-page / 保存语言后换新访问令牌 / 保存成功后续期；晚到的续期不盖过退出 / 续期还在路上时退出
- Files: Modify `apps/home/e2e/language.spec.ts`、`e2e/support/fake-auth/server.ts`、`server.test.ts`
- Interfaces: 假认证服务的 `Fault` 加 `holdMs?: number`：照常处理完，扣住答复这么久再发。现有 `delayMs` 是处理前等，退出先处理时续期会得 401，复现不了。
- [ ] RED：`server.test.ts` 一条：带 `holdMs` 的续期先于随后的退出处理完（续期答复 200 且发 `cx_access`），答复晚到。实现 `holdMs`。
- [ ] 写两条端到端：点语言后 `auth.requests` 依次有 `auth/language`、`auth/refresh`；`auth.fault('auth/refresh', { status: 200, holdMs: 1200 })`，用 `page.route` 让主页 HTML 晚 2500 毫秒返回，账号页点语言、续期发出 200 毫秒后点退出，到主页后再等过扣住的时间，浏览器没有 `cx_access`。
- [ ] 证明用例有效：临时换回 Task 6 之前的 `client.ts`，在 Chromium 上第二条必须失败；确认后换回。没失败就停下查，不能照过。
- [ ] Verify：`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_ARGS="e2e/language.spec.ts"` 全过。
- [ ] Commit：`test(home): 晚到的续期不盖过退出的端到端`

### Task 8: 协议 V3.4

- OpenSpec tasks: 3.1
- Proves: legal-documents 全部增量需求
- Files: Modify `apps/auth/src/legal/content/{terms,privacy}.{zh,en}.html`、`src/legal/legal.service.ts`、`test/unit/legal-content.test.ts`、`test/unit/legal-clauses.test.ts`
- Interfaces: `LEGAL_VERSION = '2026-12-30'`
- [ ] RED：
  - `legal-content.test.ts`：版本行改 `（V3.4）` / `(V3.4)`，日期断言改 `2026-12-30`、晚于 `2026-12-29`；界面语言那组改成需求「载明账号语言的保存和共用」的字句，去掉主要变化那条。
  - `legal-clauses.test.ts`：按增量规格逐个场景改断言；「主要变化」只在一个 describe「载明本次更新的主要变化」里断言，删掉别处对 `privacyChanges`、`termsChanges` 的引用。博客部分拆成两段后，按段落定位的辅助改成两段都能找到。
- [ ] Run：`pnpm --dir apps/auth exec vitest run test/unit/legal-content.test.ts test/unit/legal-clauses.test.ts`；预期新断言 FAIL。
- [ ] GREEN：按 design.md「隐私政策改动」逐字改四份正文。规格字句与定稿不一致时停下，先用 `/openspec-update-change` 改规格。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 隐私政策 V3.4`

### Task 9: 约定、运维说明与基线

- OpenSpec tasks: 4.1、4.2、4.3
- Proves: 文档与 design.md D1 至 D7、Migration Plan、基线改动一致
- Files: Modify `docs/contracts/login.md`、`infra/README.md`、`docs/baseline/prod.md`、`docs/baseline/arch.md`
- Interfaces: Consumes Task 1 至 5 的接口、表结构
- 纯文档，不走 RED；用下面的核对代替。
- [ ] `login.md`：开头改为第 7 版（本 change 尚未发布上线；第 6 版已于 2026-12-29 上线）。3 节表加 `signed-in`、`language/sync`；3.2 节写两个新接口、更新计数、D6 的优先顺序、秘书要做的（`language_rev` 为 0 按没选过处理，不管带没带 `language`；按计数只往大了写；令牌不带 `language_rev` 是旧版登录服务，只用本地；测试账户跟主人），删掉「语言不进访问令牌」；4 节加两个声明与不变式；7 节名单与跨域；12 节表结构加 `language_rev`。
- [ ] `infra/README.md` 加 V3.4 一段：`release-all`，先迁移数据库；发布前记下两个版本号作退回版本；退回后各站的表现（design.md 问题 1）；退回期间和迁移到换服务之间改的语言不加计数，「我的秘书」等下次点击才跟上；`LEGAL_VERSION` 与日期断言。
- [ ] Verify：`grep -n "语言不进访问令牌\|尚未发布上线" docs/contracts/login.md` 只剩第 7 版那一处「尚未发布上线」；`git diff --quiet -- infra/smoke.sh` 退出码 0。
- [ ] 合 `main`（PR 37 也改这两个基线文件）后，按 design.md「基线改动」改三处，版本行各升一个小版本并注明 owner 已同意（待办 116，e2713）。
- [ ] Commit：`docs: 登录约定第 7 版、V3.4 发布说明与基线`

### Task 10: 整体检查

- OpenSpec tasks: 5.1
- Proves: 全部
- Files: Create `openspec/changes/add-shared-language/verification.md`
- [ ] `openspec validate add-shared-language --strict` 与 `.sdd/scripts/check.sh` 通过。
- [ ] `pnpm --dir apps/home build`（排队）记下首屏体积，和开工时比较。
- [ ] 经协调者同意后推分支，在 GitHub 上确认 `make check`、`make e2e` 通过。
- [ ] 把命令、结果、提交号写进 verification.md。
- [ ] Commit：`docs(spec): 记录 add-shared-language 的实施证据`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 1.2 | Task 2 |
| 1.3 | Task 3 |
| 1.4 | Task 4 |
| 1.5 | Task 5 |
| 2.1、2.2 | Task 6 |
| 2.3 | Task 7 |
| 3.1 | Task 8 |
| 4.1、4.2、4.3 | Task 9 |
| 5.1 | Task 10 |
