# Implementation Plan: add-home-site

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Spec: openspec/changes/archive/2026-12-25-add-home-site/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 新增纯静态站点 `apps/home`：curryxu.com 主页，以及三站通用的登录、注册、找回密码、账号和协议页。

**Architecture:** Vite + React + React Router 的静态页面，浏览器用同源相对路径直接调登录接口，会话只在 HttpOnly Cookie。`edge/` 放部署要用的路径改写函数和安全响应头；测试用按约定实现的假登录服务，登录服务本身不在本 change。

**Tech Stack:** Vite 8、React 19、React Router 8（library 模式）、TypeScript strict、pnpm@12.29.0、Node 26、dompurify、Vitest + Testing Library、Playwright、axe。

## Global Constraints

- **登录接口约定**：实施期间只读 `../add-login-service/docs/contracts/login.md`（相对本 worktree 根目录），不复制、不改；`add-login-service` 合并后随 `main` 合入 `docs/contracts/login.md`。和本计划冲突时停下来问人。每个子代理的任务简报要带上这个路径。
- arch.md §2：「**绿灯 = `make check` 通过。**」「测试**不得访问真实的 AWS 资源、外部服务与 AI**」。端到端另跑 `make e2e`。
- arch.md §4：「`strict` 打开；禁止 `any`（确需时用 `unknown` 加收窄，或写明理由）。」「禁止：组件内散落 `fetch`、在渲染路径里改全局状态、未经消毒的 `dangerouslySetInnerHTML`。」「依赖要锁版本」。「注释只写「为什么」，不解释「是什么」。」
- arch.md §5：「每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」
- arch.md §9：「tsconfig、测试 runner、lint、构建、格式化都**必须排除**：`.worktrees/`、`.superpowers/`、`.sdd/`、`.claude/`。」
- docs/baseline/design.md §2.1：「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」
- docs/baseline/design.md §7：「目标：**WCAG 2.2 AA**。」「控件有显式 `label`；错误信息与控件关联；错误出现时通知读屏。」「尊重 `prefers-reduced-motion`」。可点击元素移动端按 44 × 44。
- docs/baseline/design.md §8：「最小支持宽度 320px：不出现横向滚动条」。§9：按钮用动词，不用感叹号和表情符号。
- sdd-standard §4：每个 Task 按 RED → GREEN → 重构推进；证据是命令 + 输出摘要 + commit SHA。
- 本 change 不动 `apps/web`、`apps/api`、`deploy/`；`apps/home` 不得引用 `apps/web` 的任何文件（移植 = 复制后改写；`tokens.css` 在测试里做逐字节比对是唯一例外）。
- 首屏 JS（gzip，含框架）≤ 150 KB（150 × 1024 字节）；`dompurify` 只随协议路由懒加载。
- 接口客户端：同源相对路径 `/api/...`，`credentials: 'same-origin'`，不带 `X-Client`，15 秒超时，带与界面一致的 `Accept-Language`，任意 2xx 算成功。
- 页面之间一律整页跳转（`<a href>` 或 `lib/navigate`）；React Router 只负责按地址渲染页面。自动跳转用 `replace`。
- 中文文案以 spec 和现站为准，英文以 design.md「注销的二次确认文案」「其他新增文案」为准；产品名英文一律写 mysecretary。
- 提交用 Conventional Commits（`feat` / `test` / `refactor`），结尾带会话要求的署名行。

## File Structure

```
apps/home/
  package.json  pnpm-lock.yaml  index.html  .env.development
  vite.config.ts  vitest.config.ts  vitest.setup.ts  playwright.config.ts
  tsconfig.json  eslint.config.mjs  .prettierrc.json  .prettierignore
  public/404.css
  edge/{viewer-request.js, headers.json, load.ts, edge.test.ts}
  scripts/check-size.mjs
  src/main.tsx
  src/app/{routes.tsx, Shell.tsx}
  src/features/{home,sign-in,account,legal}/   各有 index.ts
  src/components/form/{TextField,PasswordField,FormAlert}.tsx, form.module.css
  src/components/useRevealOnChange.ts
  src/lib/{auth-api,next-url,i18n,config}/  src/lib/navigate.ts
  src/styles/{tokens.css, globals.css, contrast.ts}
  e2e/support/{fixtures.ts, site-server.ts, fake-auth/{state.ts,server.ts,cli.ts}}
  e2e/*.spec.ts
```

`features` 之间只经对方的 `index.ts` 引用；`components` 不导入 `features`。

## Tasks

### Task 1: 基线修订、工程骨架与门禁

- OpenSpec tasks: 1.1、1.2
- Proves: home-page / 主页内容与入口（工程可构建、可测试）
- Files:
  - Modify: `docs/baseline/prod.md`、`docs/baseline/arch.md`、`docs/baseline/design.md`、`Makefile`、`scripts/e2e.sh`、`.github/workflows/ci.yml`
  - Create: `apps/home/` 下的工程配置、`src/main.tsx`、`src/app/routes.tsx`、`scripts/check-size.mjs`、`src/lint-rules.test.ts`、`e2e/smoke.spec.ts`、`playwright.config.ts`
- Interfaces:
  - Produces: `routes: { path: string; element: ReactNode }[]`，七个路径 `/`、`/login`、`/register`、`/forgot-password`、`/account`、`/legal/terms`、`/legal/privacy`（本 Task 只放占位标题）。
  - Produces: `pnpm --dir apps/home dev|build|test`；dev 固定 5174（`strictPort: true`），`/api` 代理到 `http://localhost:4000`，`changeOrigin: false`。
  - Produces: `make e2e` 依次跑 web 与 home；`E2E_APP=web|home` 只跑一个（home 不起 compose）；只给 `E2E_ARGS` 不给 `E2E_APP` 时仍只跑 web。
- 文档与配置不做 TDD，替代验证：`git diff docs/` 与 design.md「基线修订文本」逐条比对。
- RED:
  - `src/lint-rules.test.ts`：用 ESLint API 检查一段样例，断言组件里的 `fetch`、`any`、`dangerouslySetInnerHTML` 各报错一次，`src/lib/` 下的 `fetch` 不报。预期失败：还没有 eslint 配置。
  - `e2e/smoke.spec.ts`：`工程骨架可启动`，对 `vite preview`（端口 4173）访问 `/`，断言 `h1` 为 `curryxu`。预期失败：应用不存在。
- GREEN:
  - 版本沿用 `apps/web/package.json` 里同名依赖；新增 `vite@^8`、`react-router@^8`、`dompurify`。`engines.node >=26`，`packageManager: pnpm@12.29.0`。
  - `check-size.mjs`：读 `dist/index.html` 引用的脚本与 `modulepreload`，gzip 后求和，超过 153600 字节退出码 1 并打印各文件大小；`pnpm build` 末尾执行它。
  - `Makefile` 的 `lint`、`typecheck`、`test`、`build` 各加 `apps/home` 一段；CI 三个作业都 `pnpm --dir apps/home install --frozen-lockfile`，`security` 加 `pnpm --dir apps/home audit --audit-level=high`，e2e 失败时一并上传 `apps/home/playwright-report`。
- Verify: `make check`、`make e2e` 均退出码 0；输出里能看到 `apps/home` 的 test、build 与首屏体积。
- [ ] 改三份基线并比对
- [ ] 写两个失败测试并确认按预期失败
- [ ] 建工程、接入 Makefile / e2e.sh / CI
- [ ] `make check`、`make e2e` 通过后提交 `feat(home): 站点骨架与门禁`

### Task 2: 路径改写、响应头、404 与 HTTPS 假站点

- OpenSpec tasks: 2.2
- Proves: home-page / 地址可直接打开 / 直接打开和刷新登录页、不存在的地址
- Files:
  - Create: `apps/home/edge/{viewer-request.js,headers.json,load.ts,edge.test.ts}`、`public/404.css`、`src/styles/tokens.css`（从 `apps/web` 复制）、`e2e/support/{site-server.ts,fixtures.ts}`、`e2e/routing.spec.ts`
  - Modify: `playwright.config.ts`、`vitest.config.ts`（收 `edge/**/*.test.ts`、`e2e/support/**/*.test.ts`）、`e2e/smoke.spec.ts`
- Interfaces:
  - Produces: `viewer-request.js` 定义 `function handler(event)`（CloudFront Functions runtime 2.0 语法，无 import / export）；`load.ts` 导出 `loadViewerRequest(): (event) => request | response`（用 `node:vm`）。
  - Produces: `startSite(options: { port: number; api?: (req, res) => void }): Promise<{ close(): Promise<void> }>`：HTTPS，启动时用 `openssl` 在临时目录生成自签证书；按 Host 分流：`curryxu.com` 走 `handler` + `headers.json` + `dist/`，`/api/*` 交给 `api`（缺省返回 503 JSON）；`mysecretary.curryxu.com`、`blog.curryxu.com` 返回一页固定 HTML。
  - Produces: fixtures 导出 `test`，每个 worker 在 3443 端口起站点；`playwright.config.ts` 用 `ignoreHTTPSErrors: true`、`baseURL: https://curryxu.com`、`--host-resolver-rules=MAP * 127.0.0.1:3443`、`--no-proxy-server`、`workers: 1`，e2e 前按缺省线上地址 `pnpm build`。去掉 Task 1 的 `vite preview`。
- RED（`edge.test.ts`，预期失败：文件不存在）:
  - `地址可直接打开 / 页面路径改写`：七个路径及尾斜杠形式 → `uri === '/index.html'`。
  - `地址可直接打开 / 静态文件放行`：`/assets/a-1b2c.js`、`/404.css` 原样。
  - `地址可直接打开 / 未知地址 404`：`/no-such-page` → `statusCode 404`；`accept-language: zh-CN` 或缺省时正文含 `页面不存在`，`en-US` 时含 `Page not found`；都含指向 `/` 的链接和 `/404.css`。
  - `404 响应带安全头`：响应头与 `headers.json` 五项逐一相等。
  - `改写函数与路由表一致`：函数里的页面列表等于 `routes` 的 path 集合。
  - `404.css 颜色与令牌一致`：浅色、深色的背景与文字色等于 `tokens.css` 的 `--bg`、`--fg` 取值（`#F7F8F8` / `#0F1011`）。`tokens.css` 在本 Task 从 `apps/web/src/styles/tokens.css` 复制。
  - e2e `routing.spec.ts`：`/login` 访问并刷新两次状态码 200、标题为「登录」；`/no-such-page` 状态码 404；`/` 的响应带 `headers.json` 里的 CSP。
- GREEN:
  - `headers.json` 五个头逐字取 design.md「给部署 change 的约束」第 4 条。CloudFront Function 不能读文件，函数内写同样的五个值，由上面的测试守住。
- Verify: `pnpm --dir apps/home exec vitest run edge` 全过；`make e2e E2E_APP=home` 全过；`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现函数、响应头、404.css、假站点
- [ ] 通过后提交 `feat(home): 路径改写函数、安全响应头与 HTTPS 假站点`

### Task 3: 主页与深浅色外观

- OpenSpec tasks: 2.1
- Proves: home-page / 主页内容与入口（两个场景）、主页不需要登录（两个场景）、外观与小屏可访问（两个场景）
- Files:
  - Create: `src/features/home/{HomePage.tsx,HomePage.module.css,index.ts,HomePage.test.tsx}`、`src/app/Shell.tsx`、`src/styles/{globals.css,contrast.ts,tokens.test.ts,no-hardcoded-values.test.ts}`、`src/lib/config/{origins.ts,origins.test.ts}`、`.env.development`、`e2e/home.spec.ts`
- Interfaces:
  - Produces: `type Origins = { home: string; secretary: string; blog: string }`；`readOrigins(env: Record<string, string | undefined>): Origins`，变量 `VITE_HOME_ORIGIN`、`VITE_SECRETARY_ORIGIN`、`VITE_BLOG_ORIGIN`，缺省 `https://curryxu.com`、`https://mysecretary.curryxu.com`、`https://blog.curryxu.com`；`origins: Origins`。
  - `.env.development`：`http://localhost:5174`、`http://localhost:5173`、`http://localhost:3001`。
  - Produces: `Shell({ children })`：「跳到正文」链接、`header`、`main`。
- 移植来源：`apps/web/src/styles/{tokens.css,contrast.ts}`、`app/globals.css`、两个样式契约测试、`components/SiteHeader.module.css`。
- RED:
  - `主页内容与入口 / 三个入口`：`h1` 为 `curryxu`；链接「博客」`href` 为 `origins.blog`、「我的秘书」为 `origins.secretary`、「账号」为 `/account`。
  - `主页不需要登录`：渲染主页后 `fetch` 调用次数为 0。
  - `地址缺省值与覆盖`：`readOrigins({})` 返回三个线上地址；给了变量则用变量。
  - `tokens.css 与博客一致`：两个文件逐字节相同。`apps/web` 删除后这条随之删掉。
  - e2e `home.spec.ts`：`en-US` 下链接文字仍是中文；`/api/*` 全部返回 500 时入口照常且没有任何 `/api` 请求；种下会话 Cookie 后 `main` 文本与匿名时逐字相同；浅色 / 深色背景为 `rgb(247, 248, 248)` / `rgb(15, 16, 17)`，`/` 与 `/no-such-page` 的 axe 0 项 serious / critical；320px 下 `scrollWidth <= clientWidth`，Tab 可到三个链接且 `outline-width` 为 `2px`。
- GREEN: 主页只有站名与三个链接，不出现个人经历与联系方式。
- Verify: `pnpm --dir apps/home exec vitest run src` 全过；`make e2e E2E_APP=home` 全过；`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现
- [ ] 通过后提交 `feat(home): 主页与深浅色外观`

### Task 4: 语言、接口客户端与假登录服务

- OpenSpec tasks: 3.1、3.2
- Proves: sign-in-pages / 页面语言跟随浏览器；失败提示在操作处可见（超时、限流）；凭据不外泄
- Files:
  - Create: `src/lib/i18n/{detect.ts,zh.ts,en.ts,index.tsx,i18n.test.ts}`、`src/lib/auth-api/{client.ts,guards.ts,types.ts,index.ts,client.test.ts}`、`e2e/support/fake-auth/{state.ts,server.ts,cli.ts,server.test.ts}`
  - Modify: `package.json`（脚本 `fake-auth`）、`e2e/support/fixtures.ts`
- Interfaces:
  - Produces: `type Lang = 'zh' | 'en'`；`detectLang(nav: { languages?: readonly string[]; language?: string }): Lang`；`type Messages`（以 `zh.ts` 的键为准，`en.ts` 标注同一类型）；`I18nProvider`、`useI18n(): { lang: Lang; t: Messages }`。`<html lang>` 设为 `zh-CN` 或 `en`。
  - Produces:
    ```ts
    type Failure = { ok: false; status: number | null; message: string | null; retryAfterSeconds?: number }
    type Result<T> = { ok: true; value: T } | Failure
    type User = { id: string; email: string; nickname: string | null }
    type Session = { status: 'anonymous' } | { status: 'active' | 'terms_required'; user: User }
    createAuthApi(o: { lang: Lang; timeoutMs?: number; fetchImpl?: typeof fetch }): AuthApi
    // AuthApi:
    session(): Promise<Result<Session>>
    refresh(): Promise<Result<true>>
    logout(): Promise<Result<true>>
    deleteAccount(): Promise<Result<true>>
    login(i: { email: string; password: string }): Promise<Result<{ status: 'active' | 'terms_required' }>>
    register(i: { email: string; code: string; password: string; nickname: string; termsVersion: string }): Promise<Result<true>>
    sendCode(i: { email: string; purpose: 'register' | 'reset_password' }): Promise<Result<{ resendAfterSeconds: number }>>
    resetPassword(i: { email: string; code: string; newPassword: string }): Promise<Result<true>>
    agreeTerms(version: string): Promise<Result<true>>
    legalVersion(): Promise<Result<{ termsVersion: string; privacyVersion: string }>>
    legalDocument(kind: 'terms' | 'privacy'): Promise<Result<{ version: string; html: string; language: string }>>
    ```
    `message === null` 表示页面显示自己的「服务暂时不可用，请稍后重试」/ `Service is temporarily unavailable. Please try again later.`。
  - Produces: `createFakeAuth(o: { origins: Origins; cookieDomain: string | null; secure: boolean; now?: () => number })`，返回 `{ handle(req, res): void; seedUser(...); codeFor(email, purpose): string; setTermsVersion(v); setLegalHtml(kind, html); fault(op, f: { status: number; message?: string; delayMs?: number }, times?: number); requests: { op: string; body: unknown; headers: Record<string, string> }[]; reset() }`。`op` 取接口路径去掉 `/api/` 的部分，如 `auth/login`。fixtures 增加 `auth` 对象，每个测试前 `reset()`。
  - `pnpm --dir apps/home fake-auth`：HTTP，端口 4000，home 源 `http://localhost:5174`，Cookie 不带 `Domain` 与 `Secure`。
- RED:
  - `页面语言跟随浏览器 / 语言选择`：`zh-CN`、`zh-TW`、`[]` 且 `language` 为空 → `zh`；`en-US`、`fr` → `en`。
  - 客户端：`失败提示在操作处可见 / 超时`（`timeoutMs: 10` → `status: null, message: null`）；429 保留 `message` 与 `retryAfterSeconds`；`sendCode` 503 带 `message` 照传，`login` 503 为 `null`；500 与网络错误为 `null`；201 与 200 都算成功；请求带 `Accept-Language`、`credentials: 'same-origin'`、没有 `X-Client`。
  - `响应不是 JSON`（Review Focus 1）：403 与 200 返回 HTML 时得到 `ok: false, message: null`，不抛异常。
  - 假服务（`server.test.ts`，照约定 §3、§6、§7、§11 逐条）：线上配置的 `cx_access` 为 `Domain=curryxu.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900`，`cx_refresh` 为 `Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=34560000` 且无 `Domain`；本机配置两者无 `Domain`、`Secure`；`terms_required` 只发 `cx_refresh`；`refresh` 在需要同意时 401；写请求缺 `Origin` 或不在名单 403（`refresh`、`logout` 三站；`account/delete` 主页与秘书；其余只主页）；跨域预检只对这两类放行，允许凭证、返回具体来源、只允许 `Content-Type`；JSON 里没有令牌；`session` 不延长会话；重置密码后该账号会话全部失效；同邮箱 60 秒一次、每小时 5 次（429 带 `retryAfterSeconds`）；验证码 10 分钟、最多试 5 次；连错 5 次锁 15 分钟；四个接口合计每分钟 10 次；全站 24 小时第 201 封返回 503「邮件发送失败，请稍后重试」且不区分邮箱是否注册；`register` 的 `termsVersion` 过期与 `terms/agree` 版本过期返回 400；注册已存在邮箱的 `send-code` 返回 409「该邮箱已注册」；`account/delete` 会话无效 401，成功时清两个 Cookie。提示按 `Accept-Language` 给中文或英文。
- GREEN: 假服务只实现网页形态（不读 `X-Client`），不提供 `jwks.json` 与 `/api/legal/agree`（本站不用）。
- Verify: `pnpm --dir apps/home exec vitest run src/lib e2e/support` 全过；另开两个终端跑 `pnpm --dir apps/home fake-auth` 与 `pnpm --dir apps/home dev`，执行 `curl -i -X POST http://localhost:5174/api/auth/email/send-code -H 'Origin: http://localhost:5174' -H 'Content-Type: application/json' -d '{"email":"a@example.com","purpose":"register"}'` 得 2xx 与 `resendAfterSeconds`，再用假服务打印的验证码调 `/api/auth/register`，响应的两个 `Set-Cookie` 都不含 `Domain`、`Secure`；`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现字典、客户端、假服务
- [ ] 通过后提交 `feat(home): 语言选择、接口客户端与假登录服务`

### Task 5: 协议页面与 HTML 净化

- OpenSpec tasks: 3.3
- Proves: sign-in-pages / 协议页面安全展示 / 正文含恶意内容、加载失败后重试
- Files:
  - Create: `src/features/legal/{LegalPage.tsx,LegalBody.tsx,sanitize.ts,legal.module.css,index.ts,sanitize.test.ts,LegalPage.test.tsx}`、`e2e/legal.spec.ts`
  - Modify: `src/app/routes.tsx`、`eslint.config.mjs`
- Interfaces:
  - Consumes: `createAuthApi().legalDocument`、`useI18n`。
  - Produces: `sanitizeLegalHtml(html: string): string`；`LegalPage({ kind: 'terms' | 'privacy' })`，经 `React.lazy` 挂到两个路由。
- 移植来源：`apps/web/src/features/account/legal/{sanitize.ts,sanitize.test.ts}`、`components/{LegalDocument.tsx,legal-document.module.css}`。
- RED:
  - 现站 `sanitize.test.ts` 的用例原样搬过来（白名单 `h2 h3 p ul ol li strong em br a table thead tbody tr th td`；只留 `a[href]`；协议 `http https mailto`；`h1` 降 `h2`；完整文档只取 `body`；`script`、`style`、`title` 连内容丢弃；表格外包 `div[data-table-scroll]`），再加：`data-*`、`aria-*`、`onerror`、`img`、`javascript:` 链接被移除。
  - `协议页面安全展示 / 版本与语言`：显示版本号；正文容器 `lang` 等于响应的 `language`。
  - `协议页面安全展示 / 加载失败`：第一次 500 显示「协议内容暂时无法加载，请稍后重试」与「重试」，点击后显示版本与正文。
  - e2e：恶意正文下没有脚本执行、没有 `img` 与 `javascript:` 链接、文字可见、控制台没有 CSP 违规。
- GREEN: `dompurify` 的 `ALLOWED_TAGS`、`ALLOWED_ATTR: ['href']`、`ALLOW_DATA_ATTR: false`、`ALLOW_ARIA_ATTR: false`、`ALLOWED_URI_REGEXP` 只放 `http|https|mailto`、`FORBID_CONTENTS` 含 `script style title textarea option noscript`。`dangerouslySetInnerHTML` 只在 `LegalBody.tsx`，带一行写明理由的 eslint 例外。
- Verify: `pnpm --dir apps/home exec vitest run src/features/legal`、`make e2e E2E_APP=home`、`make check` 通过；构建输出里 `dompurify` 不在首屏文件中。
- [ ] 失败测试 → 确认失败
- [ ] 实现
- [ ] 通过后提交 `feat(home): 协议页面与 HTML 净化`

### Task 6: next 校验、登录页与防来回跳

- OpenSpec tasks: 4.1、4.2
- Proves: sign-in-pages / 邮箱密码登录、失败提示在操作处可见、登录后的去向、已登录时不再要求输密码、登录不来回跳（全部场景）
- Files:
  - Create: `src/lib/next-url/{index.ts,next-url.test.ts}`、`src/lib/navigate.ts`、`src/features/sign-in/{LoginPage.tsx,LoginForm.tsx,entry.ts,jumpGuard.ts,validation.ts,sign-in.module.css,index.ts}` 及测试、`src/components/form/{TextField.tsx,PasswordField.tsx,FormAlert.tsx,form.module.css}` 及测试、`src/components/useRevealOnChange.ts`、`e2e/sign-in.spec.ts`
  - Modify: `src/app/routes.tsx`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: `AuthApi`、`Origins`、`useI18n`。
  - Produces:
    ```ts
    parseNext(search: string, origins: Origins): string | null   // 规范化后的 href；不合法为 null
    withNext(path: string, next: string | null): string
    navigate: { assign(url: string): void; replace(url: string): void }
    createJumpGuard(storage: Storage | null, now?: () => number): { allow(target: string): boolean }
    type Entry = { kind: 'form' } | { kind: 'terms' } | { kind: 'jumped' } | { kind: 'signed-in'; href: string } | { kind: 'unavailable' }
    resolveEntry(d: { api: AuthApi; destination: string; guard: ReturnType<typeof createJumpGuard> }): Promise<Entry>
    validateLogin(i: { email: string; password: string }): { email?: MessageKey; password?: MessageKey }
    useRevealOnChange(ref: RefObject<HTMLElement | null>, seq: number): void
    ```
    校验函数返回字典键，不返回文字。去向为 `parseNext(...) ?? '/'`。`{ kind: 'terms' }` 本 Task 只渲染占位，Task 7 替换。
- 移植来源：`apps/web` 的 `features/account/{validation.ts,components/LoginForm.tsx,components/account-form.module.css}`、`components/form/*`（含各自测试）。
- RED:
  - `登录后的去向 / next 校验`：线上与本机两套地址各测。接受 `https://mysecretary.curryxu.com/tasks?id=7`、`https://curryxu.com:443/account`；拒绝 `https://evil.example/`、`https://curryxu.com.evil.example/`、`http://blog.curryxu.com/`、`https://blog.curryxu.com:8443/`、`https://a@blog.curryxu.com/`、`//evil.example`、`/account`、`https://curryxu.com/login`、`/register`、`/forgot-password`、`https://curryxu.com/api/x`、长度 2049、本机配置下的 `http://localhost:5175/`；两个 `next` 只取第一个。
  - `登录不来回跳 / 30 秒兜底`：同一去向 29999 毫秒内第二次 `allow` 为 false，30000 毫秒后为 true，不同去向为 true。
  - `会话存储不可用`（Review Focus 2）：`storage` 为 `null` 或 `setItem` 抛异常时 `allow` 返回 true，页面不报错。
  - `resolveEntry`：`active` + 续期成功 → 跳且 `replace` 一次；续期 401 后再查 `anonymous` → `form`、`terms_required` → `terms`，续期只调一次；再查仍是 `active` 或续期 500 → `unavailable`；`session` 失败 → `form`；`anonymous` 不跳。
  - 组件：`邮箱密码登录 / 输入不合格不发请求`（`alice@` →「请输入正确的邮箱地址」，0 请求）；邮箱去首尾空格、密码原样；合法 `next` 且未登录显示「需要登录后才能访问该页面」；「去注册」「忘记密码？」保留合法 `next`、丢弃不合法的；超过 1 秒未返回显示「正在检查登录状态」；`reset=1` 不调 `session`，只显示「密码已重置，请用新密码登录」和表单。
  - `连点只发一次`（Review Focus 3）：按钮连点两次、回车两次，各只有 1 个请求。
  - `从后退缓存回来`（Review Focus 4）：派发 `pageshow`（`persisted: true`）后页面重新判断登录状态，按钮可再次提交。
  - e2e `sign-in.spec.ts`：登录成功到 `https://curryxu.com/`；回到 `https://mysecretary.curryxu.com/tasks?id=7`；不合法 `next` 八个值都回主页；已登录且无 `cx_access` 打开带 `next` 的 `/login`，一次续期后到秘书页，途中没有密码框；假秘书页立即跳回时只自动跳一次，停在「已登录」+「继续前往」；375 × 480 密码错误时提示与按钮都在视口内且间距 ≤ 40px、输入保留；接口延迟 20 秒时 15–17 秒出现提示、再点再发一次（测试超时设 30 秒）；429 显示「请求太频繁，请稍后再试」；`en-US` 标题与按钮为「Sign in」、提示为英文、`lang="en"`；`zh-TW` 为「登录」、`zh-CN`。
- GREEN:
  - `parseNext` 照 design.md「`next` 校验」六步。跳转前 `guard.allow`，记录写 `sessionStorage`，键 `cx.autojump`，值只有去向和时间。
  - 表单服务端错误放在提交按钮旁，`useRevealOnChange` 调 `scrollIntoView({ block: 'nearest' })`，`prefers-reduced-motion` 时 `behavior: 'auto'`；同一文字再次出现也要滚动。
- Verify: `pnpm --dir apps/home exec vitest run src` 与 `make e2e E2E_APP=home`、`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现纯函数与状态机
- [ ] 实现表单组件与页面
- [ ] 通过后提交 `feat(home): 登录页与跨站跳转`

### Task 7: 重新确认新版协议

- OpenSpec tasks: 4.3
- Proves: sign-in-pages / 重新确认新版协议 / 同意后回到来路、确认期间版本又更新
- Files:
  - Create: `src/features/sign-in/{TermsConfirm.tsx,useTermsVersion.ts,TermsConfirm.test.tsx}`、`e2e/terms.spec.ts`
  - Modify: `src/features/sign-in/LoginPage.tsx`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: `resolveEntry` 的 `terms`、`login` 返回的 `terms_required`、`destination`、`navigate`。
  - Produces: `useTermsVersion(api: AuthApi): { version: string | null; reload(): Promise<string | null> }`（打开时取一次，Task 8 复用）；`TermsConfirm({ api, destination })`。
- RED:
  - 显示「用户协议已更新」、两份协议链接（新标签页）、「同意并继续」「退出登录」、指向 `/account` 的链接；同意前不跳。
  - `同意后回到来路`：`agreeTerms('2026-12-25')` 一次、`refresh` 一次、然后跳。
  - `确认期间版本又更新`：400 后重新取版本，变了显示「协议已更新，请阅读后再确认」不跳，再点提交 `2026-12-26`；版本没变则显示接口的 `message`。
  - 版本没取到时点「同意并继续」：按钮旁显示「服务暂时不可用，请稍后重试」并重新取，不发同意请求。
  - 「退出登录」成功后回到表单，失败显示「退出失败，请稍后重试」。
  - e2e：登录得到 `terms_required` → 确认 → 到秘书页；版本更新场景。
- GREEN: 同意成功后 `refresh` 2xx 才跳；`refresh` 失败显示提示并可重试，不跳。
- Verify: `pnpm --dir apps/home exec vitest run src/features/sign-in`、`make e2e E2E_APP=home`、`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现
- [ ] 通过后提交 `feat(home): 重新确认新版协议`

### Task 8: 注册页

- OpenSpec tasks: 5.1
- Proves: sign-in-pages / 邮箱验证码注册、发送邮箱验证码（发送成功、邮箱已注册、发信上限）、注册须同意协议、验证码前后的空白被去掉
- Files:
  - Create: `src/features/sign-in/{RegisterPage.tsx,RegisterForm.tsx,useCooldown.ts}` 及测试、`e2e/register.spec.ts`
  - Modify: `src/features/sign-in/validation.ts`、`src/app/routes.tsx`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: `useTermsVersion`、`resolveEntry`、`parseNext`、`withNext`、表单组件。
  - Produces: `normalizeCode(raw: string): string`（`trim()`，含全角空格）；`validatePassword(raw: string): MessageKey | null`；`validateNickname(raw: string): MessageKey | null`；`validateRegister(i): { field: 'agreed' | 'email' | 'code' | 'nickname' | 'password'; message: MessageKey } | null`；`useCooldown(): { secondsLeft: number; start(seconds: number): void }`（只接受 1–60）。
- 移植来源：`apps/web` 的 `RegisterForm.tsx`、`useCooldown.ts`、`validation.ts` 及三份测试。
- RED:
  - 现站校验测试搬过来（顺序：协议、邮箱、验证码、昵称、密码；昵称 1–20 码点、不含换行；密码 8–64 含字母与数字）。
  - `注册须同意协议`：两个按钮可点；未勾选点任一个 → 按钮附近出现「请先勾选同意《用户协议》和《隐私政策》」、勾选框 `aria-invalid` 且获焦、0 请求；勾选后消失；协议链接 `target="_blank"`。
  - `昵称与密码都不合格`：只在昵称框下出现「请输入昵称」且焦点在昵称框。
  - `注册成功`：提交昵称「小艾」、`termsVersion` `2026-12-25`，跳到去向。
  - `协议版本已过期`：400 且版本变了 → 取消勾选、按钮旁「协议已更新，请阅读后再确认」、其他输入保留。版本没取到时提交 → 「服务暂时不可用」并重新取，不发注册请求。
  - `发送邮箱验证码`：成功后「60 秒后重发」、再点 0 请求；429 `retryAfterSeconds` 超过 60 只显示提示；409 在邮箱框下显示「该邮箱已注册」和带 `next` 的「去登录」；503 带 `message` 显示在按钮旁且不倒计时。
  - 打开时 `session` 为 `active` 走续期跳转；`terms_required` 转 `withNext('/login', next)`。
  - `连点只发一次`：注册与发验证码各只发一个。
  - e2e：注册全流程；375 × 480 未勾选提示在按钮下方 40px 内且提示与勾选框都在视口内；点《用户协议》开新标签页、原页输入保留。
- GREEN: 倒计时按钮用 `aria-disabled`（不用 `disabled`，避免焦点丢失）；发送成功提示沿用现站「验证码已发送，请查收邮件（可能在垃圾邮件里）」；表单错误放在触发按钮旁。
- Verify: `pnpm --dir apps/home exec vitest run src/features/sign-in`、`make e2e E2E_APP=home`、`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现
- [ ] 通过后提交 `feat(home): 邮箱验证码注册`

### Task 9: 找回密码页

- OpenSpec tasks: 5.2
- Proves: sign-in-pages / 用验证码重置密码、发送邮箱验证码 / 发送成功后倒计时、验证码前后的空白被去掉、已登录时不再要求输密码 / 已登录时打开找回密码页
- Files:
  - Create: `src/features/sign-in/{ForgotPasswordPage.tsx,ResetPasswordForm.tsx}` 及测试、`e2e/reset-password.spec.ts`
  - Modify: `src/features/sign-in/validation.ts`、`src/app/routes.tsx`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: `normalizeCode`、`validatePassword`、`useCooldown`、`parseNext`、`withNext`、`navigate`。
  - Produces: `validateReset(i: { email: string; code: string; newPassword: string }): { field: 'email' | 'code' | 'password'; message: MessageKey } | null`。
- 移植来源：`apps/web` 的 `ResetPasswordForm.tsx` 及其测试、`reset-copy.ts`。
- RED:
  - 打开页面不调 `session`，已登录也显示表单、地址不变。
  - `从邮件复制带空格`：「　123456 」提交后请求里是 `123456`；`123 456` 在框下显示「请输入邮箱收到的 6 位验证码」、0 请求。
  - `发送成功后倒计时`：按钮下方「如果该邮箱已注册，验证码已发送，请查收邮件（可能在垃圾邮件里）」、「60 秒后重发」、再点 0 请求。
  - `重置成功`：`navigate.replace` 到 `/login?reset=1`，有合法 `next` 时带同一个 `next`。
  - `验证码错误`：按钮正上方出现接口提示，三个输入框保留。
  - 连点只发一次。
  - e2e：从 `/forgot-password?next=https%3A%2F%2Fblog.curryxu.com%2F` 走完到带 `reset=1` 的登录页；已登录打开显示表单。
- GREEN: 同 Task 8 的按钮与提示位置规则。
- Verify: `pnpm --dir apps/home exec vitest run src/features/sign-in`、`make e2e E2E_APP=home`、`make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现
- [ ] 通过后提交 `feat(home): 用邮箱验证码重置密码`

### Task 10: 账号页、注销与整体验收

- OpenSpec tasks: 6.1、6.2
- Proves: sign-in-pages / 账号页与退出、注销账号需二次确认、账号页面的外观与可访问性、凭据不外泄（全部场景）
- Files:
  - Create: `src/features/account/{AccountPage.tsx,DeleteAccountPanel.tsx,account.module.css,index.ts}` 及测试、`src/features/home/AccountDeletedNotice.tsx`、`e2e/{account.spec.ts,acceptance.spec.ts}`
  - Modify: `src/features/home/HomePage.tsx`、`src/app/routes.tsx`、`src/lib/i18n/{zh,en}.ts`
- Interfaces:
  - Consumes: `AuthApi.{session,logout,deleteAccount}`、`navigate`、`withNext`、`origins`。
  - Produces: 注销成功 `navigate.replace('/?notice=account-deleted')`。
- 移植来源：`apps/web` 的 `app/account/`、`DeleteAccountPanel.tsx`、`delete-account.module.css`、`LogoutButton.tsx`、`AccountDeletedNotice.tsx` 及测试。
- RED:
  - `未登录访问账号页`：`replace('/login?next=https%3A%2F%2Fcurryxu.com%2Faccount')`，跳走前 DOM 里没有邮箱、昵称和「注销账号」。
  - `active` 与 `terms_required` 都显示昵称（无昵称显示邮箱）、「修改密码」(`/forgot-password`)、「退出登录」「注销账号」。
  - `状态查询失败`：「服务暂时不可用，请稍后重试」+「重试」，不跳。
  - 退出：成功到 `/`；失败按钮旁「退出失败，请稍后重试」。
  - `取消`：面板消失、焦点回「注销账号」、0 请求；打开时焦点在标题；`确认注销` 连点只发一次，进行中显示「注销中…」；500 →「注销失败，请稍后重试」、可再点。
  - `会话已在别处失效`（Review Focus 5）：`deleteAccount` 401 → `replace` 到带 `next` 的 `/login`。
  - 中英文说明逐字等于 design.md 的表；主页带 `notice=account-deleted` 显示「账号已注销。」/「Your account has been deleted.」，不带时不显示。
  - e2e `account.spec.ts`：从账号页改密码；退出后再开 `/account` 到登录页；确认注销后到主页有提示且浏览器没有 `cx_*` Cookie。
  - e2e `acceptance.spec.ts`：
    - `两种外观与小屏`：320px、浅深两色，逐页打开五个账号页面和两个协议页、各自错误状态与确认说明，axe 0 项 serious / critical，无横向滚动条，宽表格在自己的容器里滚动。
    - `只用键盘登录和注销`：焦点环 2px 实线，确认说明打开时焦点在标题。
    - `完整流程的地址与控制台`：注册 → 退出 → 重置密码 → 登录，全部地址与控制台不含密码、验证码、令牌，且没有 CSP 违规。
    - `登录后的浏览器存储`：`document.cookie`、`localStorage`、`sessionStorage` 不含令牌和密码。
- GREEN: 账号页拿到 `session` 前不渲染账号内容，超过 1 秒显示「正在检查登录状态」。
- Verify: `make check`、`make e2e`（web 与 home 全量）通过；`pnpm --dir apps/home audit --audit-level=high` 无 high 及以上。
- [ ] 失败测试 → 确认失败
- [ ] 实现账号页与注销
- [ ] 跑整体验收并修问题
- [ ] 通过后提交 `feat(home): 账号页、注销与整体验收`

## Review Focus

按最可能先咬到人排序；每条的测试已写进对应 Task。

1. `/api` 返回的不是 JSON（网关的 HTML 错误页）：显示「服务暂时不可用」，不白屏（Task 4）。
2. `sessionStorage` 不可用或写入抛异常：登录与跳转照常，不报错（Task 6）。
3. 连点或连按回车：同一操作只发一个请求，避免白白消耗限流和发信额度（Task 6、8、9、10）。
4. 跳到别的站后按后退，页面从后退缓存恢复：重新判断登录状态，按钮不卡死（Task 6）。
5. 账号页开着，会话已在别处失效，再点注销：去登录页，而不是一直提示「注销失败」（Task 10）。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 1 |
| 2.1 | 3 |
| 2.2 | 2 |
| 3.1 | 4 |
| 3.2 | 4 |
| 3.3 | 5 |
| 4.1 | 6 |
| 4.2 | 6 |
| 4.3 | 7 |
| 5.1 | 8 |
| 5.2 | 9 |
| 6.1 | 10 |
| 6.2 | 10 |
