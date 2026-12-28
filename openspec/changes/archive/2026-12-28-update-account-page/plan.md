# Implementation Plan: update-account-page

Spec: openspec/changes/archive/2026-12-28-update-account-page/（proposal、specs、design、tasks）
Execution: superpowers:subagent-driven-development
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## 开工前提（不满足就不要开工）

1. change `add-two-step-verification` 的 plan Task 7 到 10 都过了评审（写本计划时，分支头 `e15d0be`，Task 8、9 还没提交）。
2. 它多半还没合进 `main`：实施第一步先 `git merge feature/add-two-step-verification` 到本分支。
3. 合完核对下面这些引用，有变化**先改本 plan 再写代码**：
   - `apps/auth`：`AccessTokenService.sign(user, mfa)`、`SessionService`、`AuthService.sessionStatus`（返回顶层 `totpEnabled`、`mfa`）、`database.ts` 的迁移列表（末尾 `Totp1766793600000`）、`LEGAL_VERSION`、`legal/content/privacy.{zh,en}.html`。
   - `apps/home`：`lib/auth-api/{types,guards,client}.ts`、假认证服务 `e2e/support/fake-auth/{state,server}.ts`、`features/account/` 的 `TwoStepPanel.tsx`（它的组件名、props、怎么让退出和注销停用）、`AccountPanel.tsx`、`DeleteAccountPanel.tsx`、`account.module.css`。
   - `docs/contracts/login.md`、`infra/README.md` 的「两步验证」与「发布与回滚」两节。
4. 合并顺序：两步验证先合进 `main`，本 change 后合。
5. **核对结果（2026-12-28）**：已把 `feature/add-two-step-verification`（`310d822`）合进本分支。上列引用都在；与写 plan 时不同或原来没写明的：
   - `TwoStepPanel` 的 props 是 `{ api, loginHref, disabled, onHoldChange(hold) }`；`disabled` 传 `pending !== null`。恢复码正在生成或还没确认保存时它回调 `onHoldChange(true)`，`AccountPanel` 记为 `codesUnsaved`，停用退出、注销，**以及「修改密码」链接**（保留 `href`、`aria-disabled`、取消点击）。Task 8 搬动「修改密码」时原样带上。
   - `LEGAL_VERSION` 现为 `2026-12-28`。
   - 开始 Task 6 之前、全部做完之前，各再合一次该分支的最新提交。

## Global Constraints

- 「昵称规则」照注册：去首尾空白，1 到 20 个码点，不含控制字符和行段分隔符（`parseProfileName`；页面用 `validateNickname`）。
- arch.md：分层 `controllers → services → repositories`；手写 SQL 只出现在 `*.repository.ts`；TypeScript 禁 `any`；组件内不散落 `fetch`，接口经 `lib/auth-api/`；「绿」以 `make check` 为准；数据库用真实 PostgreSQL，不 mock。
- arch.md：日志不记密码、验证码、令牌和邮箱。本 change 改昵称只记事件名和账号编号，不记昵称。
- docs/baseline/design.md：只用令牌，不写裸色值和像素字号；一屏一个主要按钮；骨架屏超过 1 秒才显示；320px 无横向滚动；点击目标 ≥ 44px；WCAG 2.2 AA。
- 首屏 JS ≤ 150 KB（`pnpm --dir apps/home build` 检查）。不加依赖。
- 词条加在 `zh.ts`、`en.ts` 末尾自己的一组里，不重排别人的。
- 测试名包含所证的 Requirement 或 Scenario 名。
- 测试里的假令牌、假密码要短（沿用现有的 `abc12345`、`Passw0rd1`），或者多重复几个字符（如 `'a'.repeat(43)`），免得密钥扫描误报。
- 全量检查在 GitHub 上跑：每个 Task 过了评审并提交后，停下报告提交号；由协调者推送，再把结果告诉会话。会话自己不推送。
- 本机跑端到端、构建或全量检查时排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 不跑任何 AWS 命令，不发布。
- 秘书仓库不改。不等秘书：用假认证服务和接口约定做完、测完。

## Tasks

顺序：1 → 4 是登录服务，5 是协议正文，6 → 9 是账号页，10 是手册与验收清单。

### Task 1: 昵称修改次数、令牌声明与会话字段

- OpenSpec tasks: 1.1
- Proves: auth-service / 访问令牌带昵称修改次数（从未改过、改过之后续期）、会话状态带账号页资料（改过密码的账号、从未改过密码、未登录）
- Files（`apps/auth/`）:
  - Create: `src/migrations/1766880000000-nickname-rev.ts`
  - Modify: `src/database.ts`、`src/entities/user.entity.ts`、`src/tokens/access-token.service.ts`、`src/auth/auth.service.ts`
  - Test: `test/integration/migration.test.ts`、`test/integration/session.test.ts`、`test/unit/access-token.test.ts`
- Interfaces:
  - Produces: 列 `users.nickname_rev integer NOT NULL DEFAULT 0`；`User.nicknameRev: number`；`AccessTokenService.sign(user: { id: string; nickname: string | null; nicknameRev: number }, mfa: boolean)`，声明 `nickname_rev` 总是带。
  - Produces: 会话响应 `user = { id, email, nickname, createdAt, passwordUpdatedAt, termsVersion, termsAgreedAt, nicknameRev }`；时间是 ISO 8601 UTC 字符串，没有为 `null`。顶层字段不变。
- RED: `users` 列清单多 `nickname_rev`（`integer`、`NO`、默认 `0`）；迁移前插入的账号迁移后为 0；令牌 `nickname_rev` 为 0，库里改成 2 后续期得 2 且 `nickname` 为库里的值；会话五个字段与账号行一致，重置过密码的 `passwordUpdatedAt` 晚于 `createdAt`，新账号为 `null`；匿名响应恰为 `{"status":"anonymous"}`。预期：缺列、缺声明、缺字段。
- GREEN: 迁移只加列，`down` 删列；时间字段直接交给 JSON 序列化。
- Verify: `pnpm --dir apps/auth exec vitest run`（需要 Docker）全过；`pnpm --dir apps/auth exec tsc --noEmit` 无输出。
- Commit: `feat(auth): 访问令牌和会话带昵称修改次数与账号资料`

### Task 2: 网页改昵称接口

- OpenSpec tasks: 1.2
- Proves: auth-service / 网页修改昵称（改昵称成功、同名再存一次、不合规的昵称、没有会话或协议过期、只改本人）、网页写请求的来源校验（网页改昵称只接受自己的地址）
- Files（`apps/auth/`）:
  - Create: `test/integration/nickname.test.ts`
  - Modify: `src/auth/auth.controller.ts`、`src/auth/auth.service.ts`、`src/auth/user.repository.ts`
- Interfaces:
  - Consumes: Task 1 的列和实体字段。
  - Produces: `UserRepository.updateNickname(id: string, nickname: string, now: Date, ifRev?: number): Promise<{ nickname: string; nicknameRev: number } | null>`。一条 `UPDATE … SET nickname_rev = nickname_rev + 1 … WHERE id = $1 AND status = 1`（给了 `ifRev` 再加 `AND nickname_rev = ifRev`）`RETURNING`；没改到返回 `null`。同值写入也加 1。
  - Produces: `POST /api/auth/nickname`，体 `{nickname}`，200 `{nickname, nicknameRev}`。
- RED: 上列场景。状态码与提示：不合规 400 `user.nameInvalid`（空白串、21 个字符、含换行、数字 5；20 个字符成功）；没有会话或 App 请求（`X-Client: app`，不读 Cookie）401 `auth.refreshExpired`；协议旧版 403 `terms.required`；博客、秘书来源 403。另断言：响应不带 `Set-Cookie`、会话 `expires_at` 不变；请求体多带 `id`、`email` 不起作用；两个并发改名后次数为 2；同名再存一次次数仍加 1，返回写完之后的次数。预期：404。
- GREEN: 先查会话（`sessions.find`），再查协议版本，再校验昵称；会话无效时照 `agreeTerms` 清两个 Cookie。`@Body('nickname') unknown` 交 `parseProfileName`，不建 DTO。成功记 `logger.log({ event: 'nickname_changed', userId }, 'Account')`。`originMiddleware` 默认只放行本站，不用改。
- Verify: `pnpm --dir apps/auth exec vitest run test/integration/nickname.test.ts test/integration/origin.test.ts` 全过。
- Commit: `feat(auth): 网页可以修改昵称`

### Task 3: 凭访问令牌改昵称接口

- OpenSpec tasks: 1.3
- Proves: auth-service / 凭访问令牌修改昵称（秘书代本人修改、秘书提交相同的昵称、条件不满足时不写、令牌无效或只带 Cookie）、网页写请求的来源校验（旧场景不变）
- Files（`apps/auth/`）:
  - Create: `src/auth/nickname-sync.controller.ts`、`test/integration/nickname-sync.test.ts`
  - Modify: `src/auth/auth.module.ts`、`src/auth/auth.service.ts`、`src/http/origin.middleware.ts`、`test/unit/origin.test.ts`
- Interfaces:
  - Consumes: Task 2 的 `updateNickname`。
  - Produces: `POST /api/auth/nickname/sync`，头 `Authorization: Bearer <访问令牌>`，体 `{nickname, ifRev?}`，200 `{applied, nickname, nicknameRev}`。取令牌的写法同 `LegalAgreeController`。
- RED: 上列场景；401 一律 `auth.tokenInvalid`（签名错、过期超过 30 秒、受众 `mysecretary-events`、账号已注销、已封禁 `status = 3`、只带 `cx_access` 或 `cx_refresh` Cookie）且账号不变；先认证后校验（无效令牌加坏昵称仍是 401）；400 `user.nameInvalid`；`ifRev` 给了但不是非负整数 400 `request.invalid`；两个并发 `ifRev: 0` 只有一个 `applied`；同名提交 `applied` 为 true、次数加 1、返回写完之后的次数；`Accept-Language: en` 时 400 提示是英文，不带该头是中文（现有 `parseLanguage`，不另写）；不带 `Origin`、带名单外 `Origin` 都成功且响应没有 `Access-Control-Allow-Origin`；路径写成 `/API/auth/nickname/sync/` 行为相同。预期：403（来源校验）。
- GREEN: `originMiddleware` 对 `routeOf(req.path) === '/api/auth/nickname/sync'` 放行，只这一条；`cors.middleware.ts` 不改。`ifRev` 不满足时回当前行的 `nickname`、`nicknameRev`，`applied: false`。当前昵称为空时响应 `nickname: null`。日志同 Task 2。CloudFront 的 `/api/*` 行为已放行 POST 并用现成的源请求策略，本 Task 不改 `infra/`。
- Verify: `pnpm --dir apps/auth exec vitest run` 全过。
- Commit: `feat(auth): 秘书可以凭访问令牌修改本人昵称`

### Task 4: 接口约定

- OpenSpec tasks: 1.4
- Proves: auth-service / 凭访问令牌修改昵称（约定与实现一致，供秘书照做）
- Files: Modify `docs/contracts/login.md`
- Interfaces: Consumes Task 1 到 3 已实现的形状。改动见 design.md「接口约定改动」：§3 接口表两行、会话五个字段；§4 `nickname_rev`；§7 `/api/auth/nickname/sync` 不查 `Origin`、不开跨域；§12 新列；文件头版本说明标「尚未发布上线」。
- RED: 纯文档，没有自动化测试。先跑 `grep -c 'nickname_rev\|nickname/sync' docs/contracts/login.md`，预期 `0`。
- GREEN: 按实现写，含状态码（400、401、403）、「写一次加 1，同值也加，返回写完之后的次数」，以及秘书要做的两点：只在返回的次数大于自己库里的时才存；调 sync 带上用户的 `Accept-Language`。
- Verify: 同一条 `grep` 非 0；评审逐行对照 Task 1 到 3 的代码。
- Commit: `docs(auth): 接口约定补昵称修改与账号资料`

### Task 5: 隐私政策昵称两处共用

- OpenSpec tasks: 3.1
- Proves: legal-documents / 载明昵称两处共用（两处修改、修改次数与旧说法）、载明设置两步验证时的输错次数（设置或使用两步验证）
- Files（`apps/auth/`）:
  - Modify: `src/legal/content/privacy.{zh,en}.html`、`test/unit/legal-clauses.test.ts`
- Interfaces: `LEGAL_VERSION`、版本标签 V3.2、用户协议都**不改**。
- RED: 加 `describe('载明昵称两处共用：…')` 和 `describe('载明设置两步验证时的输错次数：…')`，断言字符串逐字取自本 change 的 delta（含应有和不应有的两组）。预期：旧措辞仍在。
- GREEN: 改动逐字照 design.md「隐私政策改前改后」表，中英各五处；别的一个字不动。动手前核对五处「改前」原文还在，对不上就停下问人。两步验证现有断言「还包括验证码和恢复码」和 `including wrong verification or recovery codes` 仍成立，不改。中文改后措辞 owner 已确认，英文 owner 只知道「意思相同」：照表写，不自行润色。
- Verify: `pnpm --dir apps/auth exec vitest run`、`pnpm --dir apps/home exec vitest run src/features/legal` 全过；`git diff --stat` 只有这两份正文和测试。
- Commit: `feat(auth): 隐私政策写明昵称两处共用`

### Task 6: 账号页版式、名片与站点入口

- OpenSpec tasks: 2.1
- Proves: sign-in-pages / 账号页名片（中文昵称、表情开头、没有昵称）、账号页的站点入口（去两个站、只用键盘）、账号页缺少数据时的显示（旧版认证服务、读取超过 1 秒）、账号页与退出（四个旧场景不变）
- Files（`apps/home/`）:
  - Create: `src/features/account/{ProfileCard.tsx,SiteLinks.tsx,AccountSkeleton.tsx,profile.ts,profile.test.ts}`
  - Move: `src/features/download/app-icon.png` → `src/components/app-icon.png`（同步改 `DownloadPage.tsx`、`DownloadPage.test.tsx` 的路径）
  - Modify: `src/features/account/{AccountPage.tsx,AccountPanel.tsx,account.module.css,AccountPage.test.tsx}`、`src/lib/auth-api/{types,guards,client.test}.ts`、`src/lib/i18n/{zh,en}.ts`
  - Modify: `docs/baseline/design.md` §4（owner 已批准 D18）：「`radius-lg`（20px）用于对话框、首页与下载页的方格、面板」改为「`radius-lg`（20px）用于对话框、首页、下载页与账号页的方格、面板」
- Interfaces:
  - Produces: `User = { id; email; nickname: string | null; createdAt?: string; passwordUpdatedAt?: string | null; termsVersion?: string | null; termsAgreedAt?: string | null; nicknameRev?: number }`。**字段缺失是 `undefined`，不能补成 `null` 或 0**；类型不对按缺失处理。
  - 本 Task 里 `TwoStepPanel` 的接法只改一处：`totpEnabled === undefined` 时不渲染它。
  - Produces: `avatarText(nickname: string | null, email: string): string`（`Intl.Segmenter` 取第一个字素，拉丁字母大写；`tsconfig` 的 `lib` 已含 `esnext`）；`formatDay(iso: string): string`（Asia/Shanghai 的 `YYYY-MM-DD`）。
  - Produces: `ProfileCard` 底部接 `children`（退出按钮放这里，Task 7 在其上方加编辑）。
- **单独一步：改两步验证写的解析代码。** `Session` 的 `totpEnabled` 改为 `totpEnabled?: boolean`：响应里没有这个字段（或不是布尔）→ `undefined`；有且为 `false` → `false`。`mfa` 不变（缺省 `false`）。两步验证现有测试「按要求重新做两步验证：session 带 totpEnabled 和 mfa，缺省 false」与 `client.test.ts` 里期望 `totpEnabled: false` 的旧形状用例要跟着改：缺字段时期望 `totpEnabled` 为 `undefined`。`features/sign-in/entry.ts` 用 `totpEnabled ? 'form' : 'mfa-setup'`，缺失仍走 `mfa-setup`，行为不变，跑它的测试确认。
- RED: 上列场景（`2026-12-25T17:00:00Z` → `2026-12-26`；家庭表情整个作头像；无昵称时头像「A」、「还没有昵称」、邮箱只出现一次；旧版响应不显示日期且无报错）；`session` 解析三种输入（缺失、`false`、`true`）分别得 `undefined`、`false`、`true`。预期：页面没有这些内容，缺失被解析成 `false`。
- 恢复码未确认时（D22）：两个站点入口保留 `href`、`aria-disabled`、取消点击和回车、看上去不可点；`onSaved` 后恢复。`codesUnsaved` 从 `AccountPanel` 传给 `SiteLinks`。测到（含确认后恢复）。
- GREEN: `h1` 保留「账号」、只给读屏（`globals.css` 没有现成类就在 `account.module.css` 里写）；昵称是 `h2`。≥ 768px 两列（左名片右内容），以下单列。站点地址用 `origins.secretary`、`origins.blog`，当前标签页；两个方格用 `radius-lg`、`surface-warm` 底；文字照样图：「我的秘书 / 用说话就能管日程的 AI 秘书」（现有词条）、「博客 / 文章和笔记」。加载用 `<Delayed>` 包骨架屏加 `role="status"` 的 `t.checkingSignIn`。「设置昵称」按钮由 Task 7 接上，本 Task 只显示「还没有昵称」。
- Verify: `pnpm --dir apps/home exec vitest run` 全过；`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build` 通过。
- Commit: `feat(home): 账号页换成名片加站点入口`

### Task 7: 就地修改昵称

- OpenSpec tasks: 2.2
- Proves: sign-in-pages / 账号页修改昵称（保存成功、不合格或取消、保存失败、会话已失效）、账号页名片（没有昵称的「设置昵称」）
- Files（`apps/home/`）:
  - Create: `src/features/account/NicknameEditor.tsx`、`src/features/account/NicknameEditor.test.tsx`
  - Modify: `src/features/account/{ProfileCard.tsx,AccountPanel.tsx,account.module.css}`、`src/lib/auth-api/{types,guards,client,client.test}.ts`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: Task 6 的 `User`、`ProfileCard`；Task 2 的接口。
  - Produces: `AuthApi.setNickname(nickname: string): Promise<Result<{ nickname: string; nicknameRev: number }>>`。
  - Produces: `NicknameEditor` props `{ api, user, loginHref, onSaved(next: { nickname: string; nicknameRev: number }) }`。只有 `user.nicknameRev !== undefined` 时渲染。昵称保存在 `AccountPanel` 的 state 里，`onSaved` 更新名片和头像。
- RED: 上列场景；另：成功后调用一次 `auth/refresh`，续期失败仍显示「昵称已保存」；前后空格去掉后提交；21 个字符和换行给现有词条 `nicknameTooLong`、`nicknameHasLineBreak` 且不发请求；`isComposing` 时按回车不提交；保存中连点只发一次；切换语言保留已填内容、丢掉服务端提示；没有 `nicknameRev` 时没有按钮。预期：没有「修改昵称」按钮。
- 恢复码未确认时（D22）：`NicknameEditor` 另收 `held: boolean`，停用「修改昵称」「设置昵称」入口和已展开的「保存」（回车同样不提交），「取消」可用；确认后恢复。测到。
- GREEN: 校验用 `features/sign-in/validation.ts` 的 `validateNickname`，经 `features/sign-in/index.ts` 导出。输入框 `autoComplete="nickname"`、`enterKeyHint="done"`、不设 `maxlength`、字号 `text-lg`。「保存」「取消」都用次要按钮，输入框下有「1 到 20 个字符」。400 显示服务端提示；401 跳 `loginHref`；403 同其他失败；其余「保存失败，请稍后重试」，服务端提示用 `useLangBound`。成功后焦点回「修改昵称」，提示放 `role="status"`。下方常驻「我的秘书用同一个昵称，那边最多 15 分钟后跟着变」（英文 `mysecretary uses the same nickname and updates within 15 minutes.`）。
- Verify: `pnpm --dir apps/home exec vitest run` 全过。
- Commit: `feat(home): 账号页可以修改昵称`

### Task 8: 登录和安全、协议和数据

- OpenSpec tasks: 2.3
- Proves: sign-in-pages / 账号页的登录和安全（改过与没改过、恢复码未确认时）、账号页的协议状态（已同意当前版本、需要重新确认）、账号页与退出
- Files（`apps/home/`）:
  - Create: `src/features/account/{SecuritySection.tsx,AgreementSection.tsx}`
  - Modify: `src/features/account/{AccountPage.tsx,AccountPanel.tsx,DeleteAccountPanel.tsx,account.module.css,AccountPage.test.tsx}`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: Task 6 的 `User`、`totpEnabled`、`formatDay`；Task 7 的 `NicknameEditor`；两步验证的 `TwoStepPanel`（props 以合并后的代码为准；它是独立一块、不带卡片和页面标题）。
  - `AccountPanel` 另收 `status: 'active' | 'terms_required'` 和 `totpEnabled?: boolean`。
- RED: 上列场景；改密日期行「上次修改：YYYY-MM-DD」与「注册后还没改过」，`passwordUpdatedAt` 缺失时整行说明不显示；`totpEnabled` 为 `undefined` 时没有两步验证一行、`false` 时有；`termsVersion` 缺失时只有两个链接；`terms_required` 时顶部有「协议有更新，确认后才能继续使用三个站。」和「去确认」（`href` 为 `loginHref`，次要按钮样式，D16），没有改昵称按钮，退出和注销可用；注销确认就地展开，焦点与取消行为沿用。现有「注销账号需二次确认」「页面语言跟随访客选择」各用例保持通过。预期：没有这两块。
- 恢复码未确认时（D22）：「用户协议」「隐私政策」「去确认」和「修改密码」同样停用（保留 `href`、`aria-disabled`、取消点击、看上去不可点），确认后恢复；改 `totpCodesHint` 中英文（原句见 D22），引用旧文字的断言一起改。测到场景「恢复码未确认时」全部各项和「确认保存后恢复」。
- GREEN: 注销入口搬进「协议和数据」，`DeleteAccountPanel` 去掉自带的卡片外框；说明行「清除账号和个人数据，不能恢复。」。协议行「已同意 <版本> 版，<日期> 同意」；`terms_required` 时「有新版协议，尚未同意。上次同意的是 <版本> 版。」（版本为 `null` 时只留前一句）；「用户协议」「隐私政策」两个链接，不做整行可点。`TwoStepPanel` 让退出、注销和「修改密码」停用的机制（`onHoldChange`）原样接上，不另写一套。一屏只有两步验证「开启」一个主要按钮。
- Verify: `pnpm --dir apps/home exec vitest run` 全过。
- Commit: `feat(home): 账号页分出安全与协议两块`

### Task 9: 假认证服务、端到端与无障碍

- OpenSpec tasks: 2.4
- Proves: sign-in-pages / 账号页布局与可访问性（电脑与手机、小屏与无障碍）、账号页的站点入口、账号页修改昵称（端到端各一次）、账号页缺少数据时的显示（旧版认证服务）
- Files（`apps/home/`）:
  - Modify: `e2e/support/fake-auth/{state.ts,server.ts,server.test.ts}`、`e2e/account.spec.ts`
- Interfaces:
  - 假服务按接口约定补：会话 `user` 五个字段（注册、重置密码、同意协议时记时间）；`POST auth/nickname`（只收本站来源，规则用现有 `validNickname`，需会话且协议当前）。`auth/nickname/sync` 页面不用，不做。
  - `seedUser` 可选 `createdAt`、`passwordUpdatedAt`。旧版服务的样子在用例里用 `page.route` 改会话响应，不给假服务加开关。
- RED: `server.test.ts` 加会话字段和改昵称（200、400、401、403）用例；`account.spec.ts` 加：1280px 名片在左内容在右、390px 单列；两个入口到达两个站、键盘焦点环；改昵称后刷新仍是新名；320px、浅色与深色、中文与英文、邮箱长 60 个字符，默认、编辑昵称、两步验证已开启、注销确认四种状态用 `expectAccessible`（0 项 serious 或 critical、无横向滚动）和 `overlaps`（空）。预期：假服务 404 或缺字段。
- GREEN: 只修用例发现的页面问题。长邮箱用 `'a'.repeat(48) + '@example.com'`。
- Verify: `pnpm --dir apps/home exec vitest run`；`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home` 全过。
- Commit: `test(home): 账号页端到端与无障碍`

### Task 10: 上线手册与验收清单

- OpenSpec tasks: 4.1
- Proves: sign-in-pages / 账号页缺少数据时的显示（三步发布中间状态可用）
- Files:
  - Modify: `infra/README.md`
  - Create: `openspec/changes/archive/2026-12-28-update-account-page/acceptance.md`
- Interfaces: 顺序与退回照 design.md「Migration Plan」。
- RED: `grep -c 'update-account-page' infra/README.md` 预期 `0`。
- GREEN:
  - README 在「两步验证」上线步骤前写明本次三件事同一天上线：秘书 → 网页（`release-web`）→ 登录服务（`release-auth`），期间不做别的发布，**不用 `release-all`**；`infra/secrets.sh totp-key` 仍在发布登录服务之前。同时改掉两步验证步骤 2 里的 `release-all`，以免照着发错顺序。退回先退登录服务（`rollback-auth`），登录服务没退时不单独退秘书。
  - `acceptance.md`：owner 上线当天逐条打勾，含：账号页改昵称 → 手机 App 15 分钟内变、秘书网页刷新后变；手机 App 改昵称 → 账号页刷新即变；旧版 App 不更新也行；iPhone Safari 上账号页版式、改昵称（中文输入法）、两步验证一行、注销确认（只看不确认）；打开一次秘书后账号页换成秘书里的昵称；只重新同意一次协议。两个方向一起变只能在这一步证明。
- Verify: `lockf -k -t 3600 /tmp/curryxu-full-check.lock make infra-check` 通过；评审对照 design.md。
- Commit: `docs(infra): 账号页改版的上线顺序与验收清单`

## Review Focus

- 页面开着时会话过期或在别处退出，再点「保存」：应去登录页，不停在「保存失败」。（Task 7「会话已失效」）
- 中文输入法组字时按回车选词：不提交、不退出编辑。（Task 7）
- 三步发布的中间状态（新网页、旧登录服务）：不出现 `undefined`、`Invalid Date` 或空的两步验证行。（Task 6、8）
- 没有昵称又没有任何日期的老账号、很长的邮箱、昵称里有组合表情：版式不破。（Task 6、9）
- 秘书和账号页前后脚改：旧 `ifRev` 不覆盖新名。（Task 3）

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 2 |
| 1.3 | 3 |
| 1.4 | 4 |
| 2.1 | 6 |
| 2.2 | 7 |
| 2.3 | 8 |
| 2.4 | 9 |
| 3.1 | 5 |
| 4.1 | 10 |
