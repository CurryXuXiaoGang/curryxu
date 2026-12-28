# Verification: update-header-sign-in

## Implementation Evidence

时间 2026-12-28；实现提交 `8b26a12`（自 `be3f13c`：`0b24f98`、`62acea0`、`8b26a12`）。`79fccb2` 及之后只有文档。分支已由协调者推送（`79fccb2`），草稿 PR 已开。

### 本机命令（产品代码与 `8b26a12` 相同）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 44 个文件、823 条通过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 三条都退出码 0 |
| `pnpm --dir apps/home build` | 退出码 0；首屏 JS 127456 B，上限 153600 B |
| `make e2e E2E_APP=home E2E_ARGS="e2e/home.spec.ts e2e/sign-in.spec.ts e2e/account.spec.ts e2e/acceptance.spec.ts e2e/reset-password.spec.ts"` | 97 条通过（`79fccb2`） |
| `.sdd/scripts/check.sh` | 27 项通过、0 项失败 |

以上都经 `lockf` 排队或为离线检查。`make check` 与整套 `make e2e` 按协调者安排在 GitHub 上跑，本机未跑。

### GitHub 检查（协调者推送并回报）

| 提交 | 结果 |
|---|---|
| `79fccb2` | `check`、`e2e`、`security` 全部通过，没有重跑（[run 52210958445](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52210958445)）。日志：`apps/home` 单元 823 条、端到端 home 172 条、web 204 条通过；首屏 JS 127456 B |
| `5fbd690` | 全部通过（[run 52211635487](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52211635487)） |

tasks.md 的 3.2 与 4.1 据此勾选。

### 首屏 JS（gzip）

| 改动前（`be3f13c`） | 改动后（`8b26a12`） | 增加 |
|---|---|---|
| 127214 B | 127456 B | 242 B（本次预算 1536 B） |

### TDD 与评审

- Task 1、2 先确认单元测试按预期失败再实现；Task 1 有 3 条已登录用例在改之前就通过（页眉原来总是「账号」）。Task 3 改断言前跑过一次 `home.spec.ts`：9 条按旧文字失败。
- 每个 Task 由没参与实现的子代理评审，三个都通过。
- 整分支终审：无 Critical；1 条 Important（design.md D18，协调者定今天接受）；Minor 见下。

留着没改的小问题（终审认为不挡合并）：
- `fake-auth.spec.ts` 第一条用例打开 `/` 时页眉的匿名查询会清 Cookie，若答复晚于注册会让用例偶发失败。
- 「答复前空着且不跳动」没有单独断言「其他项」列表非空；中文两个词同宽，占位宽度只有英文 1280px 能证明。

### Scenario → 测试覆盖

单元测试在 `apps/home/src/app/AccountEntry.test.tsx`、`Header.test.tsx`；端到端在 `apps/home/e2e/home.spec.ts`。

| Scenario | 测试 |
|---|---|
| 页眉的账号入口 / 未登录时点登录 | 端到端同名用例 |
| 页眉的账号入口 / 已登录时显示账号 | 单元、端到端同名用例 |
| 页眉的账号入口 / 需要重新确认协议算已登录 | 单元同名用例 |
| 页眉的账号入口 / 英文界面与手机菜单 | 单元、端到端同名用例 |
| 页眉的账号入口 / 查询失败显示登录 | 单元同名用例（500、网络错误、返回 HTML） |
| 查询登录状态期间 / 答复前空着且不跳动 | 单元「答复前空着」；端到端同名用例（1280、375px × 中英文） |
| 查询登录状态期间 / 超过一秒先显示登录 | 单元两条 |
| 查询登录状态期间 / 切换语言与改变宽度不再查询 | 单元同名用例 |
| 从后退缓存回来 / 退出后按返回、恢复后查询迟迟没有答复 | 单元同名用例（派发 `pageshow`，没有用真实浏览器的后退缓存） |
| 主页不需要登录 / 认证服务不可用时主页照常、已登录时内容相同 | 端到端同名用例 |
| 顶部导航 / 桌面导航、手机菜单 | `Header.test.tsx` 与端到端同名用例 |

### 截图

`.superpowers/screenshots/`（不进 git），用临时 spec 在假登录服务上拍，拍完已删：`{1280,390}-{zh,en}-{signed-out,signed-in}.png` 共 8 张，390 的菜单为展开状态。逐张看过，文字与登录状态、语言一致。

### 基线自检（design.md 的 Baseline Compliance）

| 条款 | 依据 |
|---|---|
| arch.md §2 绿灯与端到端 | 等 GitHub 结果 |
| arch.md §3 分层 | 页眉经 `lib/auth-api` 的 `session()`，没有新的 `fetch` |
| arch.md §4 TypeScript、不加依赖 | `typecheck`、`lint` 通过；`package.json` 与锁文件无改动 |
| arch.md §5 测试可追溯 | 上表 |
| arch.md §6 首屏 JS ≤ 150 KB | 127456 B |
| arch.md §7 账号与隐私 | 不写浏览器存储，不渲染昵称邮箱（单元与端到端断言）；登录服务与 CSP 无改动 |
| arch.md §8 发布与回滚 | 未发布；按 D16 |
| docs/baseline/design.md §2 令牌 | 新样式只有排版属性 |
| docs/baseline/design.md §6、§7 | 1 秒内空着、之后显示「登录」；答复前键盘与读屏跳过（端到端断言） |

### 和规划不一样的地方

- 全量检查改在 GitHub 上跑；推送与开 PR 由协调者做。
- 多改了 `reset-password.spec.ts`：「已登录时打开找回密码页」原来断言没有新请求，现在断言恰好一次 `auth/session`（页眉的查询）。
- design.md 增加 D18（页面不重载的退出不更新页眉，协调者定）、D19（错误页会再查一次，Agent 自定）。

## OpenSpec Verify

2026-12-28；代码头 `79fccb2`（HEAD `5fbd690`，之后只有文档）；**新上下文，没有参与实现**。

### Summary

| Dimension | Status |
|---|---|
| Completeness | 6/6 tasks（3.2、4.1 依 GitHub 结果勾选）；6 条 ADDED / MODIFIED 需求都找到实现 |
| Correctness | 6/6 需求、13/13 Scenario 有测试；其中「超过一秒先显示登录」的一句没有测试证明（W2） |
| Coherence | 实现与 D1–D19 一致；`openspec validate --strict` 通过 |

CRITICAL 0、WARNING 2、SUGGESTION 4。没有发现可利用的安全问题。verify 时只记录、没有改代码或测试；协调者定的处理结论写在各条后面。

### WARNING

- **W1 `/account` 上页眉与正文可以说法不一。** 页眉和账号页各查一次（D10），页眉那次失败后不再查。重现（本机浏览器，假登录服务）：已登录打开 `/account`，让两次 `session` 都返回 500，再点正文的「重试」→ 账号面板出来了，页眉仍是「登录」；只让第一次请求失败时结果相同。影响：登录服务短暂出错时停在账号页的已登录用户，到下一次整页打开为止；点页眉「登录」会经 `/login` 续期跳回首页，不丢会话。符合 spec「查询失败按未登录显示」，但 design.md 没有记这个情形。处理结论：由 `add-account-language` 处理（它会加一个通知页眉重查的事件，也要改假登录服务）。本 change 不改。
- **W2 「超过一秒先显示登录」里「页眉其他各项没有移动」没有测试证明。** 单元用例（`AccountEntry.test.tsx`）只查文字，jsdom 量不了位置；端到端（`home.spec.ts`「答复前空着且不跳动」）冻住了时钟，1 秒兜底不会触发。本次临时探查在 40 种组合下量过「占位 → 兜底 → 答复」三个时刻，位置都没变，所以行为是对的，缺的是回归保护。处理结论：已补（提交 `ad999e9`）：端到端「超过一秒先显示登录且不跳动」，1280px、中英文。

### SUGGESTION

- **S1** 页面渲染出错换成错误页时页眉会再查一次（D19，读代码得出，没有实跑），与 spec「每次打开页面只查询一次」有出入。D19 标「Agent 自定」，是 G1 之后加的，没有人批准的记录。 **处理结论**：已改 spec：页面出错换成错误页时可以再查一次（提交 `65e2fd8`）；D19 不变。协调者定。
- **S2** Migration Plan：第 3 步没写工作流必填的 `url`（`https://curryxu.com`）；第 1 步只提防 PR 27，发布前宜确认 `d09e67e1..origin/main` 只有本 PR（别的分支先合进去会一起发布，因为 `version` 只能是 `main` 当前提交）。 **处理结论**：已补进 design.md 的 Migration Plan（提交 `65e2fd8`）。
- **S3** 两处断言偏松：「已登录时内容相同」只比 `main` 和页脚，没比页眉其他项；「答复前空着且不跳动」没断言「其他项」非空（本次探查页眉里量到 7 或 9 个元素）。 **处理结论**：已收紧（提交 `ad999e9`）：「已登录时内容相同」另比页眉文字（只有「登录」换成「账号」）；两条不跳动用例断言量到的项数（1280px 6 个、375px 8 个，含页眉本身）。
- **S4** 假登录服务对不带 `cx_refresh` 的匿名查询也清 Cookie，线上服务只在带了 `cx_refresh` 时清（`auth.controller.ts` 的 `session`）。实现记录里说的 `fake-auth.spec.ts` 可能偶发失败源于这个差别，线上没有这个情形。 **处理结论**：由 `add-account-language` 处理（它会加一个通知页眉重查的事件，也要改假登录服务）。本 change 不改。

### 没有证实

- 带着失效 `cx_refresh` 打开 `/login`（含 `reset=1`）时，页眉这次查询的答复若晚于用户登录成功的答复到达，会清掉刚发的 Cookie。需要这一个请求比「填表加登录」还慢，没有重现，不计入上面的数目。 **处理结论**：接受，已记入 design.md 的 Risks（提交 `65e2fd8`）：出现时重新登录一次即可。

### 处理后的检查（提交 `ad999e9`，产品代码与 `79fccb2` 相同）

- 先证明新断言会失败：临时撤掉等宽占位、让登录后的页眉多一段文字，「超过一秒先显示登录且不跳动」中英文两条和「已登录时内容相同」失败；随后还原产品代码。
- `lockf … make e2e E2E_APP=home E2E_ARGS="e2e/home.spec.ts"`：47 条通过。
- `pnpm --dir apps/home lint`、`typecheck`、`format:check`：退出码 0。

### 实际试过什么

临时 Playwright 脚本（假登录服务、线上 CSP 头、正式域名指向本机，经 `lockf` 排队），跑完已删，不进提交。

- **会不会显示错**：未登录、刚登录、登录后按返回、会话过期（假时钟过 31 天）、协议更新后打开首页、刚注销、另一标签页退出后刷新，文字都对。另一标签页退出后本标签不刷新仍是「账号」（Non-goals：不做跨标签页同步）。打开浏览器后退缓存后真实触发了 `persisted=true`：退出后按返回变「登录」；恢复后查询慢 3 秒时，200 ms 为「账号」、1.4 秒为「登录」、3.6 秒回到「账号」，与 spec 一致。已登录用户遇到 500、429、502 HTML、200 HTML、空体、`null`、`{}`、缺 `user`、未知状态、断网、一直不返回，都在 1.3 秒内（挂起的查到 16.5 秒）显示「登录」，没有错误提示。确认页点退出页眉仍是「账号」（D18，已知）。
- **跳不跳、挤不挤**：320、375、768、1024、1280 × 中英文 × 根字号 100%、200% × 登录与否，共 40 组（窄屏展开菜单）：占位、兜底、答复三个时刻页眉元素的位置和大小相同，页面无横向溢出；占位宽度等于两个词里较宽的。电脑和手机菜单悬停时下划线正常。`style-src 'self'` 下占位照常隐藏。
- **首页在登录服务不通时**：上面每种故障下（含一直挂着）`load` 在 40 ms 内完成，标题和三个区块照常，没有 `alert`。
- **登录页、账号页**：源文件没有改动；页眉只发 `GET /api/auth/session`，不续期；该接口没有限流守卫，也不延长会话；跳转保护只在登录页的查询里。GitHub 端到端整套通过。
- **上线和退回**（只读代码和 GitHub 日志，没有运行，没有用 AWS）：`main` 仍是 `d09e67e1`；最近一次发网页的运行（52194755438）记着「版本 d09e67e1 已发布」（更晚的 52197178286 跳过了静态页）；`release-web.sh` 会留 `releases/<版本>/`，`rollback-web.sh` 从那里换回；`check-version.sh` 的要求与第 2 步一致。桶里那份副本是否还在没有查。PR 27 仍是开着的草稿。
- **本机命令**：`pnpm --dir apps/home exec vitest run src/app` 4 个文件 51 条通过；`openspec validate update-header-sign-in --strict` 通过。全量检查按安排没有在本机重跑。

## Baseline Compliance

对照 design.md 的表逐条核对（代码头 `79fccb2`，新上下文）。

| 条款 | 证据 | 结论 |
|---|---|---|
| arch.md §2 绿灯与端到端 | GitHub `79fccb2` 的 `check`、`e2e` 通过 | 符合 |
| arch.md §3 分层 | `useAccountEntry.ts` 经 `createAuthApi().session()`，组件里没有 `fetch` | 符合 |
| arch.md §4 TypeScript / React、不加依赖 | 差异里没有 `any`；`package.json`、锁文件无改动；`check`（含 lint、类型检查）通过 | 符合 |
| arch.md §5 测试分层与可追溯 | 13 个 Scenario 都有同名或对应用例 | 符合；缺口见 W2、S3 |
| arch.md §6 首屏 JS ≤ 150 KB | GitHub 与本机构建都是 127456 B（上限 153600 B）；改动前 127214 B 沿用实现记录 | 符合 |
| arch.md §7 账号与隐私 | 新代码不读写浏览器存储，只取 `status`，不渲染昵称邮箱（单元、端到端有断言）；CSP 与登录服务无改动 | 符合 |
| arch.md §8 发布与回滚 | D16 与工作流、脚本一致 | 符合；文字见 S2 |
| arch.md §3 带登录态的响应不可共享缓存 | 登录服务 `no-store.middleware.ts` 设 `Cache-Control: no-store`，本次没改 | 符合 |
| design 基线 §2 令牌 | `Header.module.css` 新增只有排版属性 | 符合 |
| design 基线 §5 顶部导航 | 已登录「账号」，未登录「登录」（D1，人确认） | 符合 |
| design 基线 §6 超过 1 秒才显示状态 | 1 秒内占位，之后显示「登录」 | 符合 |
| design 基线 §7、§8 可访问性与 320px | 占位时 Tab 与无障碍树里都没有该项（端到端）；320px 与 200% 无横向溢出；GitHub 端到端里的 axe 通过 | 符合 |
| design 基线 §9 文案 | 用现有 `t.signIn`、`t.account` | 符合 |
| prod.md §8 AC-3、AC-6 | 故障时显示「登录」，其他内容照常，刷新即重试（D3，人确认） | 符合 |
| prod.md §8 AC-1、AC-2、AC-4、AC-5 | 页眉不显示内容或个人数据 | 不适用 |

没有发现需要批准而未批准的基线偏离。与本 change 自己 spec 的出入见 S1。

## Human Acceptance

- owner 2026-12-28 在待办 94 同意做法，并在问题 e2083 上选「可以，检查通过就直接上线」（回答 e2088）。
- 没有给 owner 看过真实页面的截图和代码，同意的是文字写的做法。
- 同意的范围：归档、合并 PR 30、只发布网页。不含登录服务。
- GitHub 检查：`79fccb2`（run 52210958445）与 `5fbd690`（run 52211635487）全部通过。之后的提交只改了 `apps/home/e2e/home.spec.ts` 和文档，推送后的结果不在本记录里。

### 上线后验收（`owner-checklist.md`，已做）

2026-12-28：PR 30 合并为 `785603be`，11:43 发布网页，线上检查全部通过（run 52217796702）。owner 看过线上导航栏，对 `owner-checklist.md` 的 4 条回「都对」（待办 94，问题 e2142，回答 e2144），是整体回答，没有说用的什么设备。

- [x] 没登录时导航栏是「登录」；点它去登录页，登录完回到首页，变成「账号」
- [x] 点「账号」进账号页，退出登录回到首页，又是「登录」
- [x] 换成英文：没登录是「Sign in」，登录后是「Account」
- [x] 手机上打开菜单，看到的也是对的那个词
- [ ] iPhone 和安卓真机：owner 的回答没有说用的什么设备，仍未单独确认
