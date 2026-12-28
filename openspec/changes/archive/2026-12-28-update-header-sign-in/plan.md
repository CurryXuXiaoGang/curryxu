# Implementation Plan: update-header-sign-in

Spec: openspec/changes/archive/2026-12-28-update-header-sign-in/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** curryxu.com 页眉的账号入口：没登录显示「登录」，登录了显示「账号」。

**Architecture:** 新 hook `useAccountEntry` 用现成的 `session()` 查一次；`Header` 把结果传给电脑导航与手机菜单，`label === 'account'` 这一项换成 `AccountLink` 渲染。`nav.ts`、登录页、账号页不改。

**Tech Stack:** React 19、CSS Modules、Vitest + Testing Library、Playwright。

## Global Constraints

- 「绿灯 = `make check` 通过。」端到端是 `make e2e`（arch.md §2）。
- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」（docs/baseline/design.md §2.1）
- 「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「首屏 JS（gzip，含框架） | ≤ 150 KB」（arch.md §6）。新增代码尽量少。
- 文字用现成的 `t.signIn`、`t.account`；链接是 `/login`（不带 `next`）与 `/account`。
- 提交用 Conventional Commits：代码 feat / test。
- 本机跑端到端、构建或全量检查一律排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。

## Review Focus

1. 答复晚于 1 秒：先「登录」，之后仍要换成「账号」，定时器不能盖掉已到的答复。（Task 2 单元）
2. 登录服务返回 200 但内容不认识（网关的 HTML）：显示「登录」。（Task 1 单元）
3. 开发模式 effect 跑两遍：仍只发一次请求。（Task 2 单元）
4. 从后退缓存回来两次，前一次的答复后到：不能盖掉后一次的。（Task 2 单元）
5. 手机菜单在答复前就展开：答复到达后菜单里的项变成正确的词，菜单不收起。（Task 2 单元）

## Tasks

以下路径省略前缀 `apps/home/`。`UNIT` 指 `pnpm --dir apps/home exec vitest run src/app`。`E2E <文件>` 指 `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/<文件>"`。

### Task 1: 按登录状态显示账号入口

- OpenSpec tasks: 1.1
- Proves: home-page / 页眉的账号入口（已登录时显示账号、需要重新确认协议算已登录、英文界面与手机菜单、查询失败显示登录）；顶部导航 / 两个场景
- Files:
  - Create: `src/app/useAccountEntry.ts`、`src/app/AccountEntry.test.tsx`
  - Modify: `src/app/Header.tsx`、`src/app/Header.test.tsx`
- Interfaces:
  - Produces `type AccountEntry = 'pending' | 'signed-in' | 'signed-out'`
  - Produces `useAccountEntry(): AccountEntry`
  - `Header.tsx` 内部：`AccountLink({ entry: AccountEntry, className: string })`；`DesktopNav`、`MobileMenu` 各收 `{ entry }`

- [ ] 改代码前先记体积：`lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build`，抄下「首屏 JS 合计 N B」。
- [ ] RED：`AccountEntry.test.tsx` 用 `vi.stubGlobal('fetch', …)` 回 JSON，经 `<I18nProvider><Shell>` 渲染，浏览器语言 `zh-CN`：
  - 「页眉的账号入口 / 已登录时显示账号」：`{status:'active', user:{id:'1', email:'alice@example.com', nickname:'小艾'}, mfa:false}` → `findByRole('link', {name:'账号'})` 的 `href` 为 `/account`；页眉文字不含 `alice`、`小艾`。
  - 「… / 需要重新确认协议算已登录」：同上但 `status:'terms_required'` → 「账号」。
  - 「… / 未登录显示登录」：`{status:'anonymous'}` → 「登录」，`href` 为 `/login`。
  - 「… / 查询失败显示登录」：`it.each`：500、`fetch` 抛错、200 但体为 `<html>` → 「登录」，没有 `alert`。
  - 「… / 英文界面与手机菜单」：语言 `en-US`、窄屏，展开菜单：anonymous → `Sign in`（`/login`）；active → `Account`（`/account`）。
- [ ] `Header.test.tsx`：`beforeEach` 让 `fetch` 回 `{status:'anonymous'}`；断言「账号」处改为 `await findByRole` 的「登录」（`/login`），英文 `Sign in`；手机菜单的 `href` 列表里 `/account` 改 `/login`，并在读列表前先等到「登录」。
- [ ] 运行 `UNIT`，预期失败：页眉仍是「账号」。
- [ ] GREEN：
  - `useAccountEntry`：初值 `'pending'`；effect 里 `createAuthApi({ lang: 'zh' }).session()`，`ok && value.status !== 'anonymous'` 为 `'signed-in'`，其余 `'signed-out'`。结果的 promise 放 `useRef`，effect 重跑不重发（写法同 `features/account/AccountPage.tsx` 的 `started`）。`lang` 固定的原因写一行注释：页眉不显示认证服务的提示文字。
  - `Header` 调一次 hook 传给两套导航；两处渲染链接时 `label === 'account'` 改用 `AccountLink`。`signed-in` → `href="/account"`、`t.account`，否则 `href="/login"`、`t.signIn`。
- [ ] Verify：`UNIT` 全过。
- [ ] Commit：`feat(home): 页眉账号入口按登录状态显示登录或账号`

### Task 2: 查询期间、等宽与后退缓存

- OpenSpec tasks: 2.1、2.2
- Proves: home-page / 查询登录状态期间的账号入口（三个场景）；从后退缓存回来时重新确认账号入口（两个场景）
- Files:
  - Modify: `src/app/useAccountEntry.ts`、`src/app/Header.tsx`、`src/app/Header.module.css`、`src/app/AccountEntry.test.tsx`
- Interfaces:
  - Consumes：Task 1 的 `useAccountEntry`、`AccountLink`；`components/useBackCacheRestore(onRestore)`
  - Produces：`.accountLabel` 类；接口签名不变

- [ ] RED（假时钟，`fetch` 返回手动 resolve 的 promise）：
  - 「查询登录状态期间的账号入口 / 答复前空着」：999 ms 时 `queryByRole('link', {name: /登录|账号/})` 为 `null`，页眉里 `a[href="/login"]` 的 `style.visibility` 为 `hidden`。
  - 「… / 超过一秒先显示登录」：1000 ms 时有链接「登录」；之后 resolve active → 「账号」；resolve 后再走 2000 ms 仍是「账号」。另一条：500 ms 就 resolve active，走到 2000 ms 仍是「账号」。
  - 「… / 切换语言与改变宽度不再查询」：`StrictMode` 下渲染，点「English」，再触发媒体查询的 `change` 变窄屏并展开菜单 → `Account`，`fetch` 调用 1 次。
  - 「… / 菜单先展开后答复」：窄屏先展开菜单再 resolve → 菜单仍展开，含「账号」。
  - 「从后退缓存回来时重新确认账号入口 / 退出后按返回」：先 active，派发 `new PageTransitionEvent('pageshow', {persisted: true})`；答复前仍是「账号」，resolve anonymous 后是「登录」，`fetch` 共 2 次。
  - 「… / 恢复后查询迟迟没有答复」：同上但第二次不答复，1000 ms 时为「登录」，之后 resolve active → 「账号」。
  - 「… / 旧答复后到」：连续两次 `pageshow`，先 resolve 后一次为 anonymous，再 resolve 前一次为 active → 仍是「登录」。
- [ ] 运行 `UNIT`，预期新用例失败：答复前已可见；`pageshow` 后不重查。
- [ ] GREEN：
  - `useAccountEntry` 加 `attempt` state，`useBackCacheRestore` 里加 1（回调用 `useCallback` 固定）；effect 依赖 `[attempt]`，`started` 按 `attempt` 缓存 promise。
  - effect 里 `setTimeout(() => setEntry('signed-out'), 1000)`，答复到达时 `clearTimeout`；清理函数同时作废本次答复并清定时器。恢复时不把状态重置为 `pending`（原因写一行注释：清空会让带焦点的链接丢焦点）。
  - `AccountLink`：`pending` 时 `style={{ visibility: 'hidden' }}`。链接内容为 `<span className={styles.accountLabel} data-other={另一个词}><span>{当前词}</span></span>`。
  - `Header.module.css`：`.accountLabel { display: inline-grid; justify-items: start; }`，`.accountLabel > span, .accountLabel::after { grid-area: 1 / 1; }`，`.accountLabel::after { content: attr(data-other); visibility: hidden; }`，并注释为什么（两个词取宽的，位置不跳）。
- [ ] Verify：`UNIT` 与 `pnpm --dir apps/home test` 全过。
- [ ] Commit：`feat(home): 账号入口查询期间占位不跳，从后退缓存回来重新查`

### Task 3: 端到端

- OpenSpec tasks: 3.1、3.2
- Proves: home-page / 主页不需要登录（两个场景）；页眉的账号入口 / 未登录时点登录、已登录时显示账号；查询登录状态期间 / 答复前空着且不跳动
- Files:
  - Modify: `e2e/home.spec.ts`、`e2e/sign-in.spec.ts`、`e2e/account.spec.ts`、`e2e/acceptance.spec.ts`
  - 不改 `e2e/support/`
- Interfaces: Consumes `e2e/support/pages.ts` 的 `signIn(page)`、夹具 `auth.fault(op, fault, times)`

- [ ] 改既有断言（`home.spec.ts`）：
  - `ENTRIES` / `ENTRIES_EN` 的账号项改为 `['登录','/login']` / `['Sign in','/login']`；手机菜单的 `toHaveText` 列表、键盘顺序（22 项那条与小屏菜单那条）里的「账号」改「登录」，按 Tab 之前先等「登录」链接可见。
  - 「认证服务不可用时主页照常」：等到「登录」可见后，`/api` 请求列表恰为一条 `GET https://curryxu.com/api/auth/session`。
  - 「已登录时内容相同」：假 Cookie 换成 `signIn(page)`；比较 `main` 与 `contentinfo` 的 `innerText` 逐字相同；页眉为「账号」；`body` 不含 `alice@example.com` 和「小艾」。
- [ ] 改只让 `session` 出一次故障的用例。页眉会先用掉一次，所以次数改 2；前面停在过别的页面时，先 `await page.waitForLoadState('networkidle')`，免得那一页的页眉请求用掉名额：
  - `sign-in.spec.ts`「状态查询失败显示表单」：`fault(..., 2)`。
  - `sign-in.spec.ts`「续期被拒绝」：先等 networkidle；`{ times: 1 }` 改 `{ times: 2 }`。
  - `account.spec.ts`「状态查询失败」、`acceptance.spec.ts`「账号页与确认说明」：先等 networkidle；`fault(..., 2)`。
- [ ] 新增（`home.spec.ts`）：
  - 「页眉的账号入口 / 未登录时点登录」：`/` 点页眉「登录」→ 路径 `/login`、查询串为空、没有「需要登录后才能访问该页面」；填 `ALICE` 提交 → `https://curryxu.com/`，页眉「账号」。
  - 「页眉的账号入口 / 已登录时显示账号」：`signIn` 后依次 `/`、`/download`、`/legal/terms`，页眉链接「账号」`href` 为 `/account`（`exact: true`）。
  - 「查询登录状态期间的账号入口 / 答复前空着且不跳动」：1280 与 375 × 中文与英文，已登录。`page.clock.install()` 后 `pauseAt` 冻住 1 秒定时器；`page.route('**/api/auth/session')` 挡住请求，手动放行后 `route.continue()`。375 先展开菜单。放行前：页眉没有名为「登录」「账号」（`Sign in`、`Account`）的链接，记下页眉其他可见链接和按钮的 `boundingBox`，以及 `a[href="/login"]` 的 `boundingBox`。放行后：链接「账号」可见；其他项的框逐一相等；账号链接的宽高与放行前相等。
  - 英文手机菜单：`en-US`、375，未登录与 `signIn` 之后各展开一次，分别是 `Sign in`、`Account`（`exact: true`）。
- [ ] Verify：`E2E home.spec.ts`、`E2E sign-in.spec.ts`、`E2E account.spec.ts`、`E2E acceptance.spec.ts` 通过。这几条按精确名称断言，也证明隐藏的 `::after` 没被读进链接名；若读进去了，停下来按 design.md Risks 处理。
- [ ] Commit：`test(home): 端到端跟上账号入口的新行为`

本任务是行为已实现后的验收用例，「先失败」由 Task 1、2 的单元测试承担；改既有断言前先跑一次 `E2E home.spec.ts`，记下按旧文字失败的用例。

### Task 4: 整体检查

- OpenSpec tasks: 4.1
- Proves: home-page / 顶部导航；全部场景的回归
- Files: Create `openspec/changes/update-header-sign-in/verification.md` 的 Implementation Evidence（由 apply 收尾动作写）
- Interfaces: 无
- [ ] `lockf -k -t 3600 /tmp/curryxu-full-check.lock make check`，预期通过；抄下首屏 JS 合计，与 Task 1 记的数对比。
- [ ] `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e`，预期通过。漏改的旧断言在这里暴露时，回到 Task 3 修。
- [ ] 证据（命令、输出摘要、commit）写入 verification.md。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 2.1 | Task 2 |
| 2.2 | Task 2 |
| 3.1 | Task 3 |
| 3.2 | Task 3 |
| 4.1 | Task 4 |
