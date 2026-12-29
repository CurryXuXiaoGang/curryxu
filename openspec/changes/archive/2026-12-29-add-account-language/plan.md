# Implementation Plan: add-account-language

Spec: openspec/changes/add-account-language/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** curryxu.com 默认用系统语言；登录后改过的语言跟着账号走。

**Architecture:** 登录服务 `users` 加可空列 `language`，一个保存接口，会话答复多带一项。网页的 `I18nProvider` 管三层来源（这次访问的选择 > 本机账号语言 > 系统语言），页眉那一次会话答复负责校正，点击时保存。

**Tech Stack:** NestJS + TypeORM、React 19、Vitest、Playwright。

## Global Constraints

- 「绿灯 = `make check` 通过。」（arch.md §2）全量检查和整套端到端在 GitHub 上跑，本机只跑定向测试。
- 本机的端到端、构建、要起数据库的集成测试一律排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「迁移必须向前兼容」「已应用的迁移文件不得修改」（arch.md §3）。
- 「日志为结构化 JSON，不记录密码、验证码、令牌、邮箱、密钥和完整请求体。」（arch.md §3）保存语言的日志不含语言值。
- 「不 mock 数据库」「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「首屏 JS（gzip，含框架） ≤ 150 KB」（arch.md §6）。
- 「`<html lang>` 与界面语言一致。」（docs/baseline/design.md §7）
- 语言只认 `zh`、`en`。本机键 `accountLang`（localStorage）、`visitLang`（sessionStorage）；旧键 `lang` 删掉。
- `LEGAL_VERSION = '2026-12-29'`，必须等于实际上线那天。协议正文标 `V3.3`。
- 提交用 Conventional Commits。不新增界面文案和样式。

## 开工（Task 1 之前）

- [ ] `git merge feature/update-header-sign-in`（含 `5fbd690`）；它若已合进 `main`，改为 `git merge main`。之后它合进 `main` 时再 `git merge main`。
- [ ] `lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build`，记下首屏体积（合并后、改代码前）。

## Review Focus

1. 会话查询进行中点了两次：最后一次生效并保存，答复不能盖掉。（Task 5）
2. 存储被禁用时点切换，之后页眉答复到达：不能换回去。（Task 4）
3. 从后退缓存回来、重查失败：语言不变。（Task 4）
4. 200 但 `language` 是不认识的值（`"fr"`、数字）：当没记过。（Task 4）
5. 页眉重查时旧查询后到：不能盖掉新答复的语言。（Task 6）

## Tasks

### Task 1: 登录服务保存账号语言

- OpenSpec tasks: 1.1、1.2、1.3
- Proves: auth-service / 网页保存账号语言（三个场景）、会话状态带账号语言（两个场景）
- Files:
  - Create: `apps/auth/src/migrations/1766966400000-user-language.ts`、`apps/auth/test/integration/language.test.ts`
  - Modify: `apps/auth/src/database.ts`、`src/entities/user.entity.ts`、`src/auth/user.repository.ts`、`src/auth/auth.service.ts`、`src/auth/auth.controller.ts`、`test/integration/migration.test.ts`、`test/integration/session.test.ts`、`docs/contracts/login.md`
- Interfaces（Produces）:
  - `POST /api/auth/language`，请求 `{language: 'zh'|'en'}`，200 `{language}`；400 `request.invalid`、401 `auth.refreshExpired`（清 Cookie）、403 `terms.required` / 来源不对
  - `GET /api/auth/session` 的 `user.language: 'zh'|'en'|null`
  - `UserRepository.updateLanguage(id: string, language: 'zh'|'en', now: Date): Promise<boolean>`（只更新 `status = 1`）
  - `AuthService.changeLanguageBySession(token: string|undefined, raw: unknown): Promise<{language: 'zh'|'en'}|null>`
- [ ] RED：`language.test.ts` 照 `nickname.test.ts` 的 `insertUser` / `newToken` / `captureOutput`：
  - 「网页保存账号语言：保存成功」：alice 提交 `{language:'en', userId: bob}` → 体恰为 `{language:'en'}`、无 `set-cookie`；库里 alice `en`、bob `null`；会话 `expires_at` 不变；日志一行 `{event:'language_changed', userId}`、context `Account`，不含 `"en"`、邮箱、令牌。
  - 「… ：不认识的值」`it.each` `'zh-CN'`、`'fr'`、`''`、`5`、缺字段 → 400 `{statusCode:400,message:'请求格式不正确'}`，仍为 `en`。
  - 「… ：没有会话或协议过期」：无 Cookie → 401；`X-Client: app` → 401；旧版协议 → 403；`Origin` 为博客 → 403；库不变。
  - 「会话状态带账号语言：记过与没记过」：`en` 与 `null`。
  - 「… ：注销后重新注册」：注销后同邮箱插入/注册，`language` 为 `null`。
  - `migration.test.ts` 的 users 列清单末尾加 `varchar('language', 2, { nullable: 'YES' })`；直接 `UPDATE users SET language='fr'` 被约束拒绝。`session.test.ts` 里逐字比较 `user` 的期望加 `language: null`。
- [ ] 运行 `lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/auth exec vitest run test/integration/language.test.ts test/integration/migration.test.ts test/integration/session.test.ts`，预期 FAIL（404、缺列）。
- [ ] GREEN：迁移类 `UserLanguage1766966400000`：`ALTER TABLE users ADD COLUMN language varchar(2) CONSTRAINT users_language_check CHECK (language IN ('zh','en'))`，`down` 删列；登记进 `database.ts`。实体加 `language`（nullable）和同名 `@Check`。service 顺序照改昵称：会话 → 协议版本 → 值 → 写 → 记日志；控制器照 `changeNickname`，加 `@HttpCode(200)`。`sessionStatus` 的 `user` 与 `SessionStatus` 类型加 `language`。约定文档的接口表、§3.2、§12 表结构同步。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 账号保存界面语言`

### Task 2: 协议 V3.3

- OpenSpec tasks: 2.1
- Proves: legal-documents / 载明账号里的界面语言（两个场景）
- Files: Modify `apps/auth/src/legal/content/{terms,privacy}.{zh,en}.html`、`src/legal/legal.service.ts`、`test/unit/legal-content.test.ts`、`infra/README.md`
- Interfaces: 无
- [ ] RED：`legal-content.test.ts`：版本行期望改 `（V3.3）` / `(V3.3)`；「版本号晚于上一版」改 `> '2026-12-28'`，另断言 `LEGAL_VERSION === '2026-12-29'`。新增 describe「载明账号里的界面语言」：隐私政策中文含 `您登录后在网页上选过的界面语言`、`换设备也用它`；英文含 `the interface language you chose on the web pages while logged in`、`used on your other devices`。
- [ ] 运行 `pnpm --dir apps/auth exec vitest run test/unit/legal-content.test.ts test/unit/legal-clauses.test.ts`，预期新断言 FAIL。
- [ ] GREEN：`LEGAL_VERSION = '2026-12-29'`。三处句子按 design.md「隐私政策改动」逐字改（中英文）。四份的版本行与页脚 `V3.2`→`V3.3`；隐私政策九节改为「本政策自{{DATE_ZH}}起生效（V3.3）」，历史版本最前面补 `2026年12月28日生效的V3.2、`（英文 `V3.2 effective December 28, 2026`，原有 `the previous versions are` 之后）。结构数量（`h1`/`p`/`tr`/`strong`）不变。`infra/README.md` 协议版本段补一句：V3.3（账号语言）现为 `2026-12-29`，发布日期不同就先改；本次用 `release-all`。
- [ ] Verify：同一命令全过。
- [ ] Commit：`feat(auth): 协议 V3.3，载明账号里的界面语言`

### Task 3: 网页默认系统语言，访问内选择

- OpenSpec tasks: 3.1
- Proves: home-page / 语言选择（四个场景）、地址可直接打开；sign-in-pages / 页面语言跟随访客选择
- Files: Modify `apps/home/src/lib/i18n/detect.ts`、`index.tsx`、`i18n.test.ts`、`src/features/sign-in/LoginPage.test.tsx`、`src/features/account/AccountPage.test.tsx`、`e2e/home.spec.ts`、`e2e/routing.spec.ts`
- Interfaces（Produces，`detect.ts`）:
  - `readVisitLang(): Lang|null`、`storeVisitLang(lang: Lang|null): void`（`sessionStorage['visitLang']`，null 为删除）
  - `readAccountLang(): Lang|null`、`storeAccountLang(lang: Lang|null): void`（`localStorage['accountLang']`）
  - `dropLegacyLang(): void`
  - 删掉 `STORAGE_KEY`、`readStoredLang`、`storeLang`；存储抛异常一律吞掉
- [ ] RED（`i18n.test.ts`，替换旧的五条存储用例）：
  - 「语言选择 / 切换并记住」：`setLang('en')` 后 `sessionStorage.visitLang === 'en'`，`localStorage` 没有 `lang`、`accountLang`；重新 `renderHook` 仍是 `en`。
  - 「… / 下次打开回到系统语言」：`sessionStorage.clear()` 后重开是系统语言。
  - 「… / 以前记住的选择作废」：`localStorage.lang='en'`、浏览器 `zh-CN` → `zh`，且 `getItem('lang')` 为 `null`。
  - 「… / 浏览器禁止本地存储」保留。
  - 本机账号语言：`accountLang='en'`、浏览器 `zh-CN` → `en`；再加 `visitLang='zh'` → `zh`；`accountLang='fr'` → 系统语言。
  - 后退缓存：别处写了 `visitLang` → `pageshow(persisted)` 后跟上；两处都空 → 保持当前语言。
- [ ] 运行 `pnpm --dir apps/home exec vitest run src/lib/i18n`，预期 FAIL。
- [ ] GREEN：初值 `readVisitLang() ?? readAccountLang() ?? detectLang(navigator)`，初始化时 `dropLegacyLang()`；`setLang` 写访问选择；`restoreLang` 读前两层，都没有就不动。其他两个测试文件里的 `localStorage.setItem('lang', x)` 改 `sessionStorage.setItem('visitLang', x)`，`home.spec.ts:537` 同样改。端到端补「关掉标签页再开回到系统语言」（同一 context 开新 page）、旧键作废；`routing.spec.ts` 补英文浏览器访问不存在地址点过「中文」后仍是中文。
- [ ] Verify：`pnpm --dir apps/home test` 全过；`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/home.spec.ts e2e/routing.spec.ts"` 通过。
- [ ] Commit：`feat(home): 默认系统语言，点的切换只管这次访问`

### Task 4: 从页眉的会话答复取账号语言

- OpenSpec tasks: 4.1
- Proves: home-page / 打开页面时账号语言的取得（六个场景）；登录后的语言跟着账号走 / 登录了但没改过、账号里的选择盖过登录前点的
- Files:
  - Create: `apps/home/src/app/AccountLanguage.test.tsx`
  - Modify: `src/lib/auth-api/types.ts`、`guards.ts`、`client.test.ts`、`src/lib/i18n/index.tsx`、`src/app/useAccountEntry.ts`、`src/features/account/AccountPanel.tsx`、`DeleteAccountPanel.tsx`、`AccountPage.test.tsx`
- Interfaces:
  - Consumes：Task 3 的四个读写函数
  - `User.language?: Lang`（`parseSession` 只认 `'zh'`、`'en'`，否则不带这一项）
  - Produces `useI18n().beginSessionQuery: () => (result: Result<Session>) => void`，引用稳定。发查询时调用，拿到的函数在答复到达时调用。`Result`、`Session` 从 `../auth-api/types` 用 `import type`
- [ ] RED：`AccountLanguage.test.tsx` 照 `AccountEntry.test.tsx` 的 `open`（`vi.stubGlobal('fetch')`，经 `I18nProvider` + `Shell`），浏览器 `zh-CN`：
  - 「打开页面时账号语言的取得 / 老用户打开不闪」：`accountLang='en'`、答复挂起 → 立即 `en`；答复 active `en` 后仍 `en`。
  - 「… / 会话已失效」：anonymous → `zh`，`accountLang` 删掉。
  - 「… / 登录服务连不上」：500 → 仍 `en`，`accountLang` 还在，无 `alert`。
  - 「… / 旧登录服务没有账号语言」与 `language:'fr'`：active → 系统语言，`accountLang` 删掉。
  - 「… / 填到一半语言变了」：`Shell` 里放一个 `<input>`，输入后答复 `en` → 值还在。
  - 「登录后的语言跟着账号走 / 登录了但没改过」：`visitLang='en'`、active 无语言 → `en`。
  - 「… / 账号里的选择盖过登录前点的」：`visitLang='en'`、active `zh` → `zh`，`visitLang` 删掉。
  - 「… / 没同意新协议时点的」之读取一半：`visitLang='en'`、terms_required `zh` → `en`；无访问选择 → `zh`。
  - 整个过程 `fetch` 只调 1 次。
  - 存储抛异常时点切换，再放行 anonymous 答复 → 语言不换回。
  - 后退缓存后第二次答复 500 → 语言不变。
  - `AccountPage.test.tsx`：「退出后跟系统走」：退出成功与注销成功后 `accountLang` 为 `null`；失败时保留。
- [ ] 运行 `pnpm --dir apps/home exec vitest run src/app/AccountLanguage.test.tsx src/features/account/AccountPage.test.tsx`，预期 FAIL。
- [ ] GREEN：provider 用 ref 记 `status`（`'unknown'|'anonymous'|'active'|'terms_required'`）、点击计数、访问选择（初值 `readVisitLang()`，`setLang` 同时写 ref 与存储）。`beginSessionQuery` 置 `status='unknown'`、记下当时的计数，返回的函数按下表处理（`clicked` = 计数变了；`!result.ok` 什么都不做）：

  | 答复 | 存储 | 语言（`clicked` 时一律不换） |
  |---|---|---|
  | anonymous | 删 `accountLang`；`clicked` 时访问选择写成当前语言 | 访问选择 ?? 系统 |
  | terms_required | `accountLang` 记账号值，没有就删；`clicked` 时访问选择写成当前语言 | 访问选择 ?? 账号 ?? 系统 |
  | active，有账号语言，没点过 | 删访问选择，记 `accountLang` | 账号 |
  | active，没有账号语言，没点过 | 删 `accountLang` | 访问选择 ?? 系统 |
  | active，点过 | Task 5 保存 | 不换 |

  `useAccountEntry` 在发新查询的同一处调 `beginSessionQuery()`，和 promise 一起存进 `started`，在现有 `current` 判断之后调用。两个面板在 `ok` 后 `storeAccountLang(null)` 再跳转。
- [ ] Verify：`pnpm --dir apps/home test` 全过。
- [ ] Commit：`feat(home): 打开页面时跟上账号里的语言`

### Task 5: 点切换时保存到账号

- OpenSpec tasks: 4.2
- Proves: home-page / 登录后的语言跟着账号走（换设备的保存一半、没同意新协议时点的）、切换不等待也不报错（两个场景）
- Files: Modify `apps/home/src/lib/auth-api/types.ts`、`client.ts`、`guards.ts`、`client.test.ts`、`src/lib/i18n/index.tsx`、`src/app/AccountLanguage.test.tsx`
- Interfaces:
  - Produces `AuthApi.setLanguage(language: Lang): Promise<Result<true>>`：`POST /api/auth/language`，体 `{language}`，`fetch` 带 `keepalive: true`
- [ ] RED：
  - `client.test.ts`：`setLanguage('en')` 的地址、方法、体、`keepalive: true`。
  - 「切换不等待也不报错 / 答复前就点了」：账号 `zh`、答复挂起，点 English → 立即 `en`；放行后仍 `en`，发出一次 `{"language":"en"}`，`accountLang='en'`，无 `visitLang`。点两次（en、zh）后放行 → 只发一次 `zh`。
  - 「… / 保存失败」：保存回 500 → 语言仍为 `en`、无 `alert`；重新渲染并答复账号 `zh` → `zh`。
  - 「登录后的语言跟着账号走 / 换设备」：active 时点击 → 立即发保存。
  - anonymous、terms_required、查询失败时点击 → 没有保存请求，`visitLang` 写入；terms_required 时 `accountLang` 仍为原值。
- [ ] 运行 `pnpm --dir apps/home exec vitest run src/app/AccountLanguage.test.tsx src/lib/auth-api`，预期 FAIL。
- [ ] GREEN：provider 里一个 `saveToAccount(lang)`：删访问选择、`storeAccountLang(lang)`、`void createAuthApi({ lang }).setLanguage(lang)`，不看结果。`setLang` 在 `status === 'active'` 时调它，否则写访问选择；Task 4 表里「active，点过」调它（用当前语言）。
- [ ] Verify：`pnpm --dir apps/home test` 全过。
- [ ] Commit：`feat(home): 登录后切换语言记到账号`

### Task 6: 页面内登录状态变化时页眉重查

- OpenSpec tasks: 4.4
- Proves: home-page / 页面内登录状态变化时页眉跟上（两个场景）
- Files:
  - Create: `apps/home/src/lib/session-changed.ts`
  - Modify: `src/app/useAccountEntry.ts`、`src/features/sign-in/LoginPage.tsx`、`TermsConfirm.tsx`、`src/app/AccountLanguage.test.tsx`
- Interfaces（Produces）:
  - `notifySessionChanged(): void`：`window.dispatchEvent(new Event('cx:session-changed'))`
  - `useSessionChanged(onChange: () => void): void`
- [ ] RED（连页眉渲染 `LoginPage`，路由用法照 `LoginPage.test.tsx`）：
  - 「页面内登录状态变化时页眉跟上 / 登录后要确认协议」：首次 session anonymous，登录回 `terms_required`，之后 session 回 terms_required `en` → 页眉链接 `Account`、界面英文。
  - 「… / 在确认页退出」：点退出成功后 session 回 anonymous → 页眉「登录」、中文、`accountLang` 为 `null`。
  - `it.each`：确认页同意时发现 401；`mfa=1` 登录成功；`mfa=1` 同意协议成功 → 各多一次 `session` 查询且页眉按新答复。
  - 旧查询后到：连发两次通知，先回后一次，再回前一次 → 按后一次。
- [ ] 运行 `pnpm --dir apps/home exec vitest run src/app/AccountLanguage.test.tsx`，预期 FAIL。
- [ ] GREEN：`useAccountEntry` 里 `useSessionChanged` 与后退缓存共用同一个「`attempt` 加一」回调。调用点只有：`LoginPage` 的 `onTermsRequired` 和 `requireMfa` 时的 `onSignedIn`；`TermsConfirm` 在走 `onAgreed` 前，以及每个 `onSignedOut()` 前（退出成功、同意或续期 401；同时 `storeAccountLang(null)`）。页面马上跳走的路径不通知。
- [ ] Verify：`pnpm --dir apps/home test` 全过。
- [ ] Commit：`feat(home): 登录页内登录和退出后页眉跟着变`

### Task 7: 假认证服务与端到端

- OpenSpec tasks: 4.3
- Proves: home-page / 换设备、退出后跟系统走、填到一半语言变了、主页不需要登录、直接打开某一期早报（仅当 PR 27 已合入）
- Files: Modify `apps/home/e2e/support/fake-auth/state.ts`、`server.ts`、`server.test.ts`；Create `apps/home/e2e/language.spec.ts`
- Interfaces: `seedUser({ …, language?: 'zh'|'en' })`；`auth/session` 的 `user.language`；写接口 `auth/language`（`origins: [home]`，401 / 403 `termsOutdated` / 400 `badRequest`，200 `{language}`）
- [ ] RED：`server.test.ts` 照 `auth/nickname` 的用例覆盖保存、三种错误、会话带值。运行 `pnpm --dir apps/home exec vitest run e2e/support/fake-auth`，预期 FAIL。
- [ ] GREEN：`state.setLanguage(token, body)` 与 `writes['auth/language']`。同一命令全过。
- [ ] `language.spec.ts`（`zh-CN`）：
  - 「换设备」：context A 登录后点 English；context B 登录后开 `/` 为英文、`<html lang="en">`。
  - 「保存在离开页面时不丢」：点 English 后立刻 `goto('/download')`，假服务收到一次 `auth/language`。
  - 「退出后跟系统走」：账号 `en`，`/account` 退出 → 主页中文。
  - 「填到一半语言变了」：本机 `accountLang='zh'`、账号 `en`、`fault('auth/session', {delayMs:2000,…}, …)`，在 `/register` 填邮箱 → 换英文后值还在。
  - 「老用户打开不闪」：第二次打开时在答复前就是英文。
- [ ] Verify：`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/language.spec.ts e2e/home.spec.ts e2e/sign-in.spec.ts e2e/account.spec.ts"` 通过。
- [ ] Commit：`test(home): 账号语言端到端`

本任务是验收用例，「先失败」由 Task 4–6 承担。

### Task 8: 整体检查

- OpenSpec tasks: 5.1
- Proves: 全部场景回归
- Files: `openspec/changes/add-account-language/verification.md`
- Interfaces: 无
- [ ] 确认已合入最新 `main`（含 `update-header-sign-in`，及已上线的 PR 27）。PR 27 合入后核对：「地址可直接打开」的 delta 与它的版本一致；它的页面语言随切换变化；需要时补一条 `/news` 的端到端。
- [ ] `lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build`：首屏在预算内（合了 PR 27 后 `/news` ≤ 153600 B），与开工时的数对比。
- [ ] 推分支开 PR，GitHub 上 `make check` 与 `make e2e` 通过；失败回到对应 Task。
- [ ] 证据（命令或运行链接、输出摘要、commit）写入 verification.md。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2、1.3 | Task 1 |
| 2.1 | Task 2 |
| 3.1 | Task 3 |
| 4.1 | Task 4 |
| 4.2 | Task 5 |
| 4.3 | Task 7 |
| 4.4 | Task 6 |
| 5.1 | Task 8 |
