# Verification: add-account-language

## Implementation Evidence

记录时间 2026-12-28。代码头 `0ede29a`（已含 `origin/main` `785603b`）。**还没有合入 PR 27。**

### GitHub 检查（草稿 PR 31）

| commit | 覆盖 | 结果 |
|---|---|---|
| `aca0c9d` | Task 1、2 | 通过（run 52216003544） |
| `0146539` | Task 3、4 | 通过（run 52217579653） |
| `6b62107` | Task 5、6 | `check`、`security` 通过；`e2e` 有一条失败（`account.spec.ts` 版式断言的时间差，`0ede29a` 改稳） |
| `726830a` | Task 7 | `ci`、`sdd-check` 全部通过（run 52222337239、52222337107） |
| `ac957f9` | 整分支评审的修复、版式断言、文档 | `check`、`e2e`、`security`、`sdd-check` 全部通过，没有重跑（run 52224774465、52224774194） |

### 本机定向检查（`0ede29a`）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 45 个文件、889 个用例通过 |
| `apps/home` 的 `typecheck`、`lint`、`format:check` | 通过 |
| `pnpm --dir apps/auth exec vitest run test/unit` | 19 个文件、440 个用例通过 |
| `vitest run` `language`、`migration`、`session` 三个集成测试 | 51 个通过 |
| `apps/auth` 的 `tsc --noEmit`、`eslint`、`prettier --check` | 通过 |
| `make e2e E2E_APP=home`，`account`、`language`、`sign-in` 三个文件 | 42 个通过 |

本机没有跑整套 `make check`、`make e2e`（在 GitHub 上跑）。

### 首屏 JS（gzip）

改代码前（已合页眉分支）127456 B，现在 128125 B，增加 669 B；上限 153600 B。PR 27 的 `/news` 还没合入，合入后要重测。

### Scenario → 测试

| 能力 / Scenario | 用例位置 |
|---|---|
| auth-service：保存成功、不认识的值、没有会话或协议过期 | `apps/auth/test/integration/language.test.ts`「网页保存账号语言」 |
| auth-service：记过与没记过、注销后重新注册 | 同上「会话状态带账号语言」 |
| legal-documents：账号信息里列出、主要变化里说明 | `apps/auth/test/unit/legal-content.test.ts`「载明账号里的界面语言」 |
| 换设备 | `e2e/language.spec.ts`；`AccountLanguage.test.tsx` |
| 登录了但没改过、账号里的选择盖过登录前点的、没同意新协议时点的 | `AccountLanguage.test.tsx` |
| 老用户打开不闪、退出后跟系统走、填到一半语言变了 | `AccountLanguage.test.tsx`、`e2e/language.spec.ts` |
| 会话已失效、登录服务连不上、旧登录服务没有账号语言 | `AccountLanguage.test.tsx` |
| 答复前就点了、保存失败 | `AccountLanguage.test.tsx` |
| 登录后要确认协议、在确认页退出 | `AccountLanguage.test.tsx`「页面内登录状态变化时页眉跟上」 |
| 切换并记住、下次打开、旧选择作废、禁止存储 | `lib/i18n/i18n.test.ts`、`e2e/home.spec.ts` |
| 主页不需要登录、直接打开和刷新、不存在的地址 | `e2e/home.spec.ts`、`e2e/routing.spec.ts`（现有用例） |
| 直接打开某一期早报 | PR 27 合入后由 `news.spec.ts`「直接打开某一期早报」覆盖（GitHub `e2e`，`c924c6b`） |
| sign-in-pages：英文浏览器、其他中文变体、选择优先于浏览器、填到一半切换、协议页面切换 | 现有用例（`LoginPage.test.tsx`、`i18n.test.ts`、`e2e`） |

### 基线自检（对照 design.md 的表）

- 分层：网页经 `lib/auth-api/`，登录服务 controller → service → repository，`docs/contracts/login.md` 已更新。
- 迁移只加可空列；没有改过已应用的迁移文件；没有加依赖，没有 `any`。
- 语言保存的日志只有事件名和账号编号（集成测试断言）。
- 没有新增界面文案和样式。
- 只本人可读写；401、403 有用例。

### 还差的步骤

1. 上线当天核对 `LEGAL_VERSION`（现为 `2026-12-29`）。

### 合并每日 AI 新闻的分支

2026-12-29。在 `154ec3b` 上合并 `origin/feature/add-ai-news-page`（`4d2ba2e`，已含 `main` 的 `e66684d`），合并提交 `982a50a`。**这时每日 AI 新闻（PR #27）还没有合并、没有上线。** 只在本机做，没有推送；PR 27 如果不上，这次合并整个退掉。

**冲突**只在 `infra/README.md`，两处：「协议版本」一段用 `main` 的写法，后面接本 change 的 V3.3 一段；「退回」一节用 `main` 的写法，账号页改版的旧上线步骤没有带回来。`apps/home/e2e/home.spec.ts` 自动合并，两边的用例名都在（本分支 54 个、新闻页分支 52 个，合并后 55 个，无缺失）。

**规格**（逐条和主规格、新闻页的 delta 对照）：

- 「地址可直接打开」：以新闻页 delta 为基准（含 `/news` 和早报场景），本 change 只在「不存在的地址」的 GIVEN 多「没有账号语言和这次访问的选择」。
- 「顶部导航」：本 change 的 delta 没有这一条，归档不会改到它。
- 「主页不需要登录」：新闻页没有改它；相对主规格只多语言部分（保存账号语言的请求、「界面语言相同时」）。
- 其余条目相对主规格只多语言部分；`daily-news` 的「页面语言」与本 change 不冲突。
- `openspec validate add-account-language --strict` → valid；`.sdd/scripts/check.sh` → 31 passed, 0 failed。

**检查**（`982a50a`，`lockf` 排队，构建与端到端没有同时跑）：

| 命令 | 结果 |
|---|---|
| `apps/home`：`pnpm test` | 48 个文件通过、1 个跳过；1191 个通过、1 个跳过 |
| `apps/auth`：`pnpm test` | 44 个文件、885 个通过 |
| 两处的 `pnpm lint`、`pnpm typecheck`、`prettier --check .`、`pnpm build` | 全部通过 |
| `make e2e E2E_APP=home` 跑 `home`、`news`、`routing`、`sign-in`、`account` | **1 个失败**，其余 109 个通过 |

**失败的用例**：`home.spec.ts:91`「顶部导航：放大字号后语言按钮换到下一行时靠右」。这条是新闻页分支带来的，用 `localStorage` 的旧键 `lang` 把页面设成英文；本 change 读到旧键就删掉（D13），页面还是中文，找不到「Sign in」。页面行为符合本 change 的规格，所以改用例不改实现。

经协调者同意，只改了这一行：换成 `sessionStorage.setItem('visitLang', 'en')`，和同一文件里另一处的写法一致（`a3d0e32`）。专门测旧键作废的用例没有动。改之前上面五个文件里 1 条失败；改之后重跑 `make e2e E2E_APP=home` 的 `home.spec.ts`、`news.spec.ts` → 70 个全部通过，`apps/home` 的 lint、类型检查、格式检查通过。另外三个文件没有重跑，它们不受这一行影响。

**首屏 JS（gzip，上限 153600 B）**：主页 123307 B；`/news` 149713 B（余量 3887 B）；账号页 129983 B。前两个是 `scripts/check-size.mjs` 的输出；账号页按同一算法临时计算（入口脚本加 `account` 块及其静态引用）。

**`/news` 切换语言**（临时端到端用例，4 个通过，跑完已删）：

| 情况 | 看到的 |
|---|---|
| 没登录，系统中文或英文 | 按系统语言；点切换后标题、说明、部分标题、标签页标题、`<html lang>` 跟着换，停在同一期；中文系统下点 English 后刷新、回主页保留，新标签页回中文；没有保存请求 |
| 登录了、没改过（系统英文） | 英文；没有保存请求 |
| 登录后在 `/news` 改 | 记到账号；另一个浏览器环境登录后是英文，改回中文后原来那个刷新也是中文；退出后回系统语言 |

早报正文在切换前后逐字相同，语言声明仍是 `zh-CN`。

### 合并 `main` 与 GitHub 结果

2026-12-29，每日 AI 新闻（PR #27）已经合并、归档并发布（发布运行 52427069959，`612f5490`，success）。上一节的分支合并因此保留。

- 合并 `origin/main`（`612f549`），合并提交 `4632164`，没有冲突。
- 新闻页归档后，`home-page` 主规格已含 `/news` 和早报场景。再逐字对照：「地址可直接打开」「主页不需要登录」相对主规格只多语言部分；「顶部导航」本 change 没有 delta。
- `infra/README.md` 改为新闻页已上线；design.md 的 Migration Plan 第 4 条改了网页退回版本（`c924c6b`）。
- 本机（`lockf` 排队）：`apps/home` 单元测试 1191 通过、1 跳过；`apps/auth` 885 通过；两处 lint、类型检查、格式检查通过；`make infra-check` 通过；`.sdd/scripts/check.sh` 32 项通过。端到端交给 GitHub。

GitHub（PR 31，`c924c6b`，第一次运行就通过，没有重跑）：

| 检查 | 结果 |
|---|---|
| ci 52428363013 `check`（`make check`） | 通过：api 77、web 721、home 1191（1 跳过）、auth 885 |
| ci 52428363013 `e2e`（`make e2e`） | 通过：web 204、home 228 |
| ci 52428363013 `security` | 通过 |
| sdd-check 52428363018 | 通过 |

首屏 JS（gzip，上限 153600 B），改前取 `main`（`612f549`，运行 52426569074）：

| 页面 | 改前 | 改后（`c924c6b`） |
|---|---|---|
| 主页 | 122305 B | 123307 B |
| `/news` | 148712 B | 149713 B |

账号页改后 129983 B（本机临时计算，GitHub 不量，改前没有量）。

## OpenSpec Verify

2026-12-28，代码头 `ac957f9`。**新上下文，没有参与实现。**

### 结论

| 维度 | 结果 |
|---|---|
| Completeness | tasks 9/10；5.1 待 PR 27 合入 |
| Correctness | 四份 spec 的需求都有实现；Scenario 除「直接打开某一期早报」（待 PR 27 合入）外都有用例，其中一条没有测到它说的事（W2） |
| Coherence | 实现与 design.md 的 D1–D24 一致；主规格有一句话会和本 change 冲突（W1） |

CRITICAL 0 条，WARNING 4 条，SUGGESTION 5 条。没有发现可被利用的安全问题。待 PR 27 合入的部分（tasks 5.1、`/news` 的语言切换与首屏大小、「地址可直接打开」的 delta）不算没通过，但归档前要做完。

### CRITICAL

无。

### WARNING

| 编号 | 问题与位置 | 重现 | 影响 | 处理结论 |
|---|---|---|---|---|
| W1 | 主规格 `openspec/specs/home-page/spec.md:323` 写「每次打开页面，页眉 MUST 只查询一次登录状态（错误页例外）」，本 change 新增「页面内登录状态变化时页眉跟上」要求再查一次，但没有 MODIFIED 那一条 | 读两份规格 | 归档后主规格自相矛盾；不影响访客 | 已改（`9afd57f`）：补 MODIFIED「查询登录状态期间的账号入口」 |
| W2 | 「登录了但没改过」的用例（`AccountLanguage.test.tsx:118`）用的是中文浏览器加一个「访问内选过 en」，也不在 `/account`；Scenario 说的是英文浏览器打开 `/account` | 读用例 | 按浏览器语言这一路没有用例。行为本身是对的（临时用例实测：页面英文、没有发保存请求） | 已改（`717269c`）：按 Scenario 补用例（en-US、`/account`、账号仍没有语言）；原用例改名，继续验证 D9 |
| W3 | 只退回登录服务（新网页 + `d09e67e1`）时，已登录用户点的切换换页就丢：网页当成已记到账号，删掉了访问内选择（`lib/i18n/index.tsx` 的 `saveToAccount`），旧服务没有保存接口 | 本机实测：回退后点 English，换到 `/download` 变回中文。design.md D16 只写了显示，没写点击 | 回退期间，已同意旧版协议的登录用户切换语言只在当前页有效 | 已改文档（`9afd57f`）：design.md Migration Plan 写明 |
| W4 | 没登录时点过、账号没记过语言：登录再退出后仍是点的语言，同一标签页换人登录（也没记过）也看到它。design.md 表里和 owner 批准记录里写的是「退出回到系统的语言」 | 本机实测：中文浏览器，`/login` 点 English → alice 登录 → 退出（仍英文）→ bob 登录（英文）。两个账号都没有被写入 | 只限同一标签页；来自 D9（协调者定，owner 未看过） | 已改代码（`717269c`、`70b7a10`）：退出、注销、发现会话失效时一起忘掉登录期间沿用的选择；组件与端到端用例先失败后通过 |

### SUGGESTION

| 编号 | 问题 | 重现与影响 | 处理结论 |
|---|---|---|---|
| S1 | 注册请求在途时页眉答复换了语言，之后回来的错误提示不显示（`useLangBound` 丢掉旧语言的写入） | 临时用例实测：已填内容保留、按钮恢复，但没有任何提示。手动切换时原本就这样，本 change 起也可能由答复触发。窗口很窄 | 接受：窗口很窄，内容不丢，再点一次即可 |
| S2 | 页面开着时会话在别处失效，再点切换：下一页答复后换回系统语言 | 临时用例实测。design.md Risks 已写 | 接受：design.md Risks 已写，下一页按会话实际状态显示 |
| S3 | 登录状态答复前点了马上换页：这次点击不记账号，下一页按账号语言盖掉 | 本机实测（答复延迟 3 秒）。design.md Risks 已写；「答复前就点了」只在停留到答复时成立 | 接受：design.md Risks 已写，再点一次即可 |
| S4 | 两个标签页：B 还显示着上一个账号的页面，A 里换成另一个人登录后在 B 点切换，记到现在登录的账号 | 本机实测：bob 被写成 en，alice 不变。写的是当前会话本人，不越权 | 接受：写的是当前会话本人，不越权 |
| S5 | 「账号里的选择盖过登录前点的」的用例没有断言「之后退出，页面按浏览器首选语言」 | 本机实测这一步是对的 | 已改（`717269c`）：补退出后的断言 |

### 处理后的复核

修复由核对的会话做，另派子 Agent 评审（没有参与实现和核对）：`ec3db0a..9afd57f` 一轮，`70b7a10` 复审一轮。两轮都没有 Critical，结论可以合并。

| 评审意见 | 处理 |
|---|---|
| I-1 用例之间可能串 `sessionStorage` | 不成立：`vitest.setup.ts` 每条用例后清掉 |
| I-2 三处直接写存储，内存里的记号没跟上 | 改（`70b7a10`）：实测有一个角落（禁止存储、登录后跳走、别处退出、后退回来沿用旧选择），补失败用例后改走 `tieVisit()` |
| M-1 情况表措辞 | 改（`70b7a10`） |
| M-2、M-4 个别 Scenario 只有组件或单元测试 | 接受：arch.md §5 要求至少一个自动化测试 |
| M-3 改密使会话失效没有单独的用例 | 接受：网页只看会话答复是不是未登录，和过期走同一处 |

代码头 `70b7a10`：`pnpm --dir apps/home exec vitest run` → 45 个文件、904 个通过；`tsc --noEmit`、`eslint .`、`prettier --check .` 通过；`make e2e E2E_APP=home` 跑 `language`、`account`、`sign-in`、`home` 四个文件 → 92 个通过，首屏 JS 最大 128292 B；`openspec validate add-account-language --strict` → valid。没有跑整套 `make check`、`make e2e`，推送后看 GitHub。上面「实测」一节的走查是在修复前的 `ac957f9` 上做的，修复后没有重走。

### Scenario 与测试的核对

逐条读了用例内容，不只对名字。

- auth-service 五条：`apps/auth/test/integration/language.test.ts`，断言与 Scenario 一致。
- legal-documents 两条：`legal-content.test.ts` 查的是整篇正文，不是「账号部分」「更新一节」；另外读了正文确认句子位置正确。
- sign-in-pages 五条：`sign-in.spec.ts`（英文浏览器、其他中文变体）、`home.spec.ts`（选择优先于浏览器）、`RegisterPage.test.tsx`（填到一半切换）、`LegalPage.test.tsx`（协议页面切换）。
- home-page：`AccountLanguage.test.tsx`、`i18n.test.ts`、`language.spec.ts`、`home.spec.ts`、`routing.spec.ts`、`download.spec.ts`。W2、S5 是例外。

协议英文与中文逐句对照，意思相同（主要变化的英文多一个 now）。

### 实测

命令：`pnpm --dir apps/home test` → 45 个文件、889 个通过；`vitest run` `legal-content`、`language`、`migration`、`session` → 78 个通过；`pnpm --dir apps/home build` → 首屏 JS 128125 B / 153600 B；`openspec validate add-account-language --strict` → valid。临时脚本和用例跑完已删，没有进提交。

**浏览器走查**（本机真登录服务 + PostgreSQL 16.16 + 构建出的网页，Chromium；没有 CloudFront）：

| 走过的情况 | 看到的 |
|---|---|
| 没登录，浏览器 zh-CN、zh-TW、en-US、fr-FR | 中、中、英、英；点切换后换页保留，新标签页回到系统语言 |
| 登录没改过；点 English | 系统语言；页面英文，账号记下 en |
| 换设备（zh-CN、fr-FR）、退出、重新登录 | 登录后英文；退出回到系统语言；重登又是英文 |
| 会话过期 | 系统语言，本机记录清掉 |
| 协议要重新同意：点 English 再看隐私政策、回确认页、同意 | 三页英文，账号仍是 zh；同意后回到中文 |
| 注销后重新注册 | 系统语言，账号语言为空 |
| 没登录点过后登录已有语言的账号 | 用账号里的；退出后回系统语言 |
| 改过语言的 alice 退出、bob 同标签页登录 | bob 看到系统语言，账号没被写 |
| 两个标签页 | 另一页不实时变，换页后跟上；另见 S4 |
| 后退缓存（确认 `persisted`）：退出后后退、账号页改语言后后退、没登录改语言后后退 | 后退到的页面都是当时应有的语言 |
| 已知登录后点了马上换页，10 次 | 10 次都落库，下一页都是英文 |
| 答复延迟 3 秒时点了马上换页 | 见 S3 |
| `/api` 全部 502 | 保持本机语言，能切换，没有错误提示 |

**填写中的内容**（临时组件用例）：改昵称输入、恢复码未保存的画面、登录的验证码一步、注册表单，语言改变后都还在。

**接口**（临时集成用例）：没有会话、伪造、过期、封禁 → 401；旧协议 → 403；数组、对象、大小写、空格、NUL、null、布尔、长串、原型键、坏 JSON、text/plain → 400；200 KB → 413；缺 Origin、`null`、别的域名、相似域名、博客、大小写或斜杠变体路径 → 403；`X-Client: app` 不读 Cookie → 401；多带的 `userId`、`status`、`termsVersion`、`nickname` 被忽略，别人的账号不变；GET、预检 → 404，不带 CORS 头。表单编码的请求可以成功（仍要过 Origin 和 `SameSite=Strict`，和同类接口一样）。整组请求只产生成功写入的两条日志，内容是事件名和账号编号。接口不限流（约定写明，和改昵称一样）。

**上线与退回**（本机实测；发布脚本只读代码）：

| 情况 | 用户看到的 |
|---|---|
| 只跑了迁移，服务还是旧版 | 旧服务正常登录、打开账号页 |
| 迁移失败或登录服务发布失败 | 发布脚本停下，网页不发；用户看到现状 |
| 登录服务发了、网页没发 | 旧网页忽略新字段；需重新同意 V3.3，语言还不跟账号（只读代码，没有实测旧网页） |
| 新协议生效后第一次访问 | `/login` 和带 `next` 跳回秘书、博客两条路都是确认页，同意后到达目标；账号语言不受影响 |
| 只退回登录服务 | 账号要求同意旧版 V3.2；语言按浏览器；另见 W3；重发新版再同意一次 |

### 没有验证的

真机换设备（**待上线后验收**）；Safari、iOS、Firefox 上的保存与后退缓存；秘书和博客真实发起的跳转；线上 CloudFront 与数据库；旧网页配新登录服务；本机没有跑整套 `make check`、`make e2e`（用 GitHub 结果）。

## Baseline Compliance

| 条款 | 结论 | 证据 |
|---|---|---|
| arch.md §2 绿灯 | 通过 | `c924c6b` 的 GitHub `check`、`e2e` 通过 |
| arch.md §3 分层与接口 | 通过 | controller → service → repository；网页经 `lib/auth-api/`；`docs/contracts/login.md` 第 6 版 |
| arch.md §3 迁移向前兼容 | 通过 | 只加可空列，新增迁移文件一个、没改旧的；迁移后旧版服务实测可用 |
| arch.md §3 个人数据 | 通过 | `users` 表按账号 id 读写；注销删整行，「注销后重新注册」用例 |
| arch.md §4 编码与日志 | 通过 | diff 里没有新增 `any`、`console.log`；没加依赖；日志只有事件名和账号编号 |
| arch.md §5 测试 | 基本通过 | 集成测试连真实 PostgreSQL，含只改本人；Scenario 缺口见 W2 |
| arch.md §6 首屏 ≤ 150 KB | 通过 | 合入每日 AI 新闻后：主页 123307 B、`/news` 149713 B、账号页 129983 B（见「合并 `main` 与 GitHub 结果」） |
| arch.md §7 账号与隐私、CORS | 通过 | 只认本人网页会话；新接口不开跨域；隐私政策已载明 |
| arch.md §8 发布与回滚 | 通过，回退有一处注意 | 先迁移后换服务；见 W3 |
| docs/baseline/design.md §5、§6 | 通过 | 切换按钮位置与样式未变；没有新增样式和文案；切换不等待 |
| docs/baseline/design.md §7 `<html lang>` | 通过 | 走查里随语言更新 |
| docs/baseline/design.md §2、§8、§9、§10 | 不适用 | 与 origin/main 相比没有改样式文件和界面文案 |
| prod.md BR-7、BR-9 | 通过 | 只本人可读写；只存 `zh`/`en` |
| prod.md BR-8、AC-5 | 删除通过；导出缺 | 现状，全站都没有，和 `update-account-page` 同样记录，不在这次补 |
| prod.md AC-2、AC-3 | 通过 | 401、403、连不上、保存失败的用例和实测 |
| prod.md AC-1、AC-4 | 不适用 | 不展示内容，无费用 |

## Human Acceptance

- 2026-12-28，待办 96，问题在事件 e2131、e2132，owner 在 e2135 答「可以，检查通过就直接上线」。owner 看过做法和协议的三句中文原句，没有看过真实页面。
- **一处例外（协调者定，2026-12-28 已告诉 owner）**：404 页由 CloudFront 函数按浏览器首选语言生成，读不到这次访问的选择和账号语言，所以它不跟账号语言走。
- [ ] 上线后验收：用手机和电脑各看一次换设备场景。
