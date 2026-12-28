# Design

## Context

动机见 proposal.md。语言在 `apps/home/src/lib/i18n/`：`detect.ts` 读浏览器首选语言，`localStorage` 的 `lang` 记住点过的选择。页面之间是整页跳转。`update-header-sign-in`（规划 `be3f13c`，实施中）让页眉每次打开查一次 `GET /api/auth/session`；实施开始时先合它的分支（代码在 `5fbd690`），它合进 `main` 以后再合一次 `main`。`home-page` 的「主页不需要登录」按它改过的版本再改，归档须在它之后。PR 27（`feature/add-ai-news-page`）先上线，它也改「地址可直接打开」「顶部导航」；本 change 的「地址可直接打开」已并入它的 `/news` 和早报场景，归档须在它之后。

## Goals / Non-Goals

见 proposal.md。

## owner 批准记录

2026-12-28，待办 96，问题在事件 e2131/e2132，回答在 e2135，协调者转达。问：「主页语言这样做、隐私政策这样改，可以开始写代码吗？做好以后要不要直接上线？」答：「可以，检查通过就直接上线」。

问题正文里逐条写明、记「人确认」的：

- 没登录跟系统走，点了切换只管这一次访问，关掉标签页就忘；登录了没改过跟系统走；登录后改过用最后一次改的，手机、电脑都一样。
- 新设备第一次打开会先按系统的语言显示一下，马上再换过来；退出回到系统的语言；以前在浏览器里点过的选择作废。
- curryxu.com 的所有页面都这样，博客和「我的秘书」不动。
- 隐私政策一（一）加的那一句、「主要变化」那一句、用户协议「主要变化」那一句，中文原句 owner 看过。英文只告诉 owner「意思相同」，措辞为 Agent 自定。
- 上线时做：合并代码；线上账号表加一列存 `zh` 或 `en`；发布登录服务和网页；新协议生效、重新同意一次；不用加新密钥；最早 12 月 29 日；检查通过直接上线，不再问 owner。

没有写进问题、协调者替 owner 定的：D9、D10。

## 看到什么语言（给 owner）

「系统语言」指浏览器首选语言（默认和操作系统一致；浏览器里单独改过的，以浏览器为准）。

| 情况 | 看到的语言 | 点了切换 |
|---|---|---|
| 没登录 | 系统语言 | 马上换，只管这一次访问（关掉标签页就忘） |
| 登录了、没改过 | 系统语言；这次访问里登录前点过的，仍用点的那个 | 马上换，记到账号 |
| 登录了、改过 | 账号里最后一次的 | 同上 |
| 换设备（已改过） | 登录后是账号里的。这台设备第一次打开会先按系统语言显示，再换过来 | 同上 |
| 退出 | 系统语言 | 按没登录 |
| 登录服务连不上 | 这台设备记着账号语言就用它，否则按没登录 | 照换，不提示；下次打开以账号里的为准 |
| 登录了但还没同意新协议 | 这次访问点过的优先，其次账号里的，再次系统语言 | 只管这一次访问，不记到账号 |

## Decisions

「人确认」只指 owner 说过，或在 e2115、e2131/e2132 两题里逐条看过的。

- **D1 没登录跟系统语言，点的只管这一次访问；登录没改过也跟系统；改过的用最后一次、跨设备** —— 备选：记在本机 —— 理由：owner 要求 —— 来源：人确认 —— 依据：prod.md §1。
- **D2 「系统语言」读浏览器首选语言；判断规则不变（zh 开头或取不到为中文）** —— 备选：无（网页读不到系统设置） —— 来源：人确认 —— 依据：主规格「语言选择」。
- **D3 登录服务多存一项，隐私政策加一句，上线后重新同意一次** —— 来源：人确认 —— 依据：arch.md §7。
- **D4 「主页」指 curryxu.com 所有页面，博客和「我的秘书」不动** —— 来源：人确认 —— 依据：prod.md §1。
- **D5 `users` 加可空列 `language`（`CHECK` 只许 `zh`、`en`）；`POST /api/auth/language`，条件与改昵称相同，来源校验用现成默认；会话 `user` 多带 `language`** —— 备选：放进访问令牌（秘书不需要） —— 来源：协调者定（路径、列名、`CHECK`：Agent 自定） —— 依据：arch.md §3。
- **D6 打开时先用本机记的账号语言，会话答复后校正；问不到保持不变** —— 备选：等答复再画（主页会空着） —— 来源：协调者定 —— 依据：prod.md BR-10。
- **D7 只认页眉那一次答复，账号页、登录页自己的查询不参与** —— 备选：每个查询都应用 —— 理由：一处生效，不多发请求；页面不重新加载的登录、退出由 D18 让页眉重查 —— 来源：Agent 自定 —— 依据：arch.md §3。
- **D8 一套顺序：这次访问的选择 > 本机账号语言 > 系统语言。答复为 `active` 且账号有语言时删掉访问选择；已登录且同意协议时点击，删访问选择、记本机、发保存** —— 备选：分情况写判断 —— 理由：顺序固定就覆盖上表各行 —— 来源：Agent 自定 —— 依据：arch.md §4。
- **D9 这次访问里登录前点过、账号没记过时，登录后仍用点的那个，且不自动存进账号** —— 备选：登录即换回系统语言；或登录时存进账号 —— 理由：访问没结束；owner 说的是「登录之后改过」 —— 来源：协调者定，owner 未看过 —— 依据：D1。
- **D10 没同意当前协议时点的只管这次访问，同意后也不补存** —— 备选：同意后补存 —— 理由：新政策还没同意，不该先存 —— 来源：协调者定，owner 未看过 —— 依据：arch.md §7。
- **D11 答复前点了就先记在访问里；答复到达后是 `active` 才存账号。查询发出后点过的，这次答复里的语言不用** —— 备选：等答复再换 —— 来源：协调者定 —— 依据：design.md 基线 §6。
- **D12 保存用 `keepalive` 请求，不等结果、不重试、不提示** —— 备选：普通请求 —— 理由：点完马上换页面也要发得出去 —— 来源：协调者定（`keepalive`：Agent 自定） —— 依据：prod.md BR-12。
- **D13 本机键名 `accountLang`（`localStorage`）、`visitLang`（`sessionStorage`）；旧键 `lang` 读到就删** —— 备选：沿用 `lang`（旧的访客选择会被当成账号语言） —— 来源：协调者定（键名：Agent 自定） —— 依据：arch.md §4。
- **D14 退出、注销成功时页面立即清 `accountLang`** —— 备选：等下一页的答复清 —— 理由：否则主页会先闪一下账号语言 —— 来源：Agent 自定 —— 依据：D6。
- **D15 404 页保持按浏览器首选语言** —— 备选：让 404 页跟着走（多写一个 Cookie 给边缘函数读） —— 理由：404 页由 CloudFront 函数按浏览器首选语言生成，读不到这次访问的选择和账号语言，是「curryxu.com 所有页面」的唯一例外；要跟着走就得多写一个 Cookie，还要改隐私政策，不值得 —— 来源：协调者定，2026-12-28 已告诉 owner —— 依据：design.md 基线 §7。
- **D16 旧登录服务没有 `language` 时按没记过处理** —— 备选：保持本机记录 —— 来源：协调者定 —— 依据：arch.md §3。
- **D17 `release-all`（先登录服务后网页）；`LEGAL_VERSION` 写 `2026-12-29`，必须等于实际上线那天，推迟就再改；正文标 V3.3** —— 备选：分开发，先网页（中间的保存会失败） —— 理由：版本号按日期且必须比上一版晚 —— 来源：版本号与日期规则 Agent 自定；上线不再问 owner 为人确认 —— 依据：arch.md §8、主规格「正文版本号一致」。
- **D18 在 `/login` 上不重新加载页面的登录（确认协议、`mfa=1`）和退出，发一个页面内事件，页眉收到后重查一次** —— 备选：保持下一次打开才变（`update-header-sign-in` 的 D15、D18） —— 理由：上线当天每个账号都会走一次重新确认 —— 来源：协调者定（事件名与触发点：Agent 自定） —— 依据：arch.md §3。
- **D19 账号页正文「重试」查到已登录时，也让页眉重查** —— 备选：等下一页 —— 理由：否则页眉一直写「登录」 —— 来源：协调者定（实施时转来）。
- **D20 登录请求发出时作废页眉在途的查询答复（事件 `cx:login-starting`，不触发重查）；重查通知到达时同步作废旧查询** —— 备选：只靠重查盖掉旧答复 —— 理由：登录请求发出后才返回的旧查询不能影响页眉 —— 代价：登录失败且当时页眉查询仍在途时，页眉按 1 秒兜底显示「登录」，账号语言到下次打开才校正 —— 来源：要求为协调者定（事件名与做法：Agent 自定）。
- **D21 退出、注销成功走 i18n 的 `forgetAccount()`：清 `accountLang`、状态置为未登录、作废在途答复** —— 备选：面板里只删本机键 —— 理由：页面离开前的旧答复或再点一次会把账号语言写回 —— 来源：Agent 自定 —— 依据：D14。
- **D22 登录页自己续期被拒（401）且复查为未登录时，让页眉重查；打开 `/login` 时直接查到要确认协议不通知** —— 理由：前者是「在那里发现会话已失效」，后者登录状态没变 —— 来源：Agent 自定 —— 依据：D18。

## 隐私政策改动

用户协议只改版本号、生效日期和「主要变化」；隐私政策另在九节的历史版本里补 V3.2（2026年12月28日）。第一（二）节「网页还会用浏览器本地存储记住界面语言等偏好」仍成立，不改。

**隐私政策一（一），插一个分句**（放在「和修改过的次数；」之后）

- 中文改前：`您的昵称（注册时填写，之后可以修改）和修改过的次数；注册时间和修改密码的时间；`
- 中文改后：`您的昵称（注册时填写，之后可以修改）和修改过的次数；您登录后在网页上选过的界面语言；注册时间和修改密码的时间；`
- 英文改前：`and how many times it has been changed; the time you registered and last changed your password;`
- 英文改后：`and how many times it has been changed; the interface language you chose on the web pages while logged in; the time you registered and last changed your password;`

**隐私政策七、主要变化**

- 中文改前：`本次更新（V3.2）的主要变化：补充两步验证数据如何收集、使用、保存和删除；说明博客写作后台会读取登录用的 cx_access，确认是不是博客作者、是否通过了两步验证；昵称可以在账号页面修改，账号和我的秘书用同一个昵称。`
- 中文改后：`本次更新（V3.3）的主要变化：登录后在网页上选的界面语言会记在账号里，换设备也用它。`
- 英文改前：`Main changes in this update (V3.2): added how two-step verification data is collected, used, kept, and deleted; and explained that the blog writing dashboard reads the cx_access login cookie to check whether you are the blog author and passed two-step verification; the nickname can now be changed on the account page, and your account and mysecretary use the same nickname.`
- 英文改后：`Main changes in this update (V3.3): the interface language you choose on the web pages while logged in is now saved to your account and used on your other devices.`

**用户协议的「主要变化」**

- 中文改前：`本次更新（V3.2）的主要变化：本协议内容没有变化；《隐私政策》补充两步验证数据的处理，以及博客写作后台读取登录 Cookie。`
- 中文改后：`本次更新（V3.3）的主要变化：本协议内容没有变化；《隐私政策》补充记录登录后在网页上选的界面语言。`
- 英文改前：`Main changes in this update (V3.2): this agreement itself is unchanged; the Privacy Policy now explains how two-step verification data is handled and that the blog writing dashboard reads the login cookie.`
- 英文改后：`Main changes in this update (V3.3): this agreement itself is unchanged; the Privacy Policy now covers the interface language you choose on the web pages while logged in.`

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 `make check`、端到端 `make e2e` | 合并前两者通过 | 否 |
| arch.md §3 分层与接口 | 网页经 `lib/auth-api/`；登录服务 controller → service → repository；更新 `docs/contracts/login.md` | 否 |
| arch.md §3 迁移向前兼容 | 只加可空列 | 否 |
| arch.md §3 个人数据登记制 | 不新增表；随账号行删除 | 否 |
| arch.md §4 编码与日志 | 无 `any`、不加依赖；日志不含语言值和请求体 | 否 |
| arch.md §5 测试 | 见 Test Strategy；含只改本人 | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 只改现有 provider 和页眉 hook，构建时记录前后体积 | 否 |
| arch.md §7 账号与隐私 | 只认本人网页会话；政策写明 | 否 |
| arch.md §8 发布与回滚 | D17、Migration Plan | 否 |
| design.md 基线 §5 导航里的语言切换 | 位置与样式不变 | 否 |
| design.md 基线 §6 加载与状态 | 切换不等待、保存不提示 | 否 |
| design.md 基线 §7 `<html lang>` 与界面一致 | 现有逻辑随语言状态更新 | 否 |
| design.md 基线 §2、§8、§9 | 不新增样式、版式和界面文案 | 否 |
| prod.md BR-7、BR-9 | 只本人可读写；只存 `zh`/`en` | 否 |
| prod.md BR-8、AC-5 | 删除：随注销；查看：本人会话接口 | 否。基线缺口：全站还没有数据导出功能，本 change 不补 |
| prod.md AC-2 | 401、403 场景 | 否 |
| prod.md AC-3、AC-6 错误状态 | 连不上、保存失败两个场景；没有空状态 | 否 |
| prod.md AC-1、AC-4 | 不展示内容，无费用 | 不适用 |

## Risks / Trade-offs

- [在新设备或清过存储后，第一次打开先闪系统语言] → 只发生一次。
- [连点两次，两个保存乱序到达；或换页后的查询早于保存提交] → 账号里可能是旧值，再点一次即可。
- [换页后的查询早于保存提交，且账号此前没记过语言] → 那一页按「没记过」忘掉本机记录、显示系统语言；保存随后落库，下一页恢复。评审发现，接受。
- [会话答复前点击并立刻换页] → 这次点击只留在访问里，下一页答复带账号语言时被盖掉。
- [浏览器禁止存储] → 页面内照常切换，换页后回到账号语言或系统语言。
- [会话答复使语言改变，清掉已显示的接口提示] → 现有规则；已填内容保留。
- [重新同意协议] → 按契约 App 也会走自己的确认页。
- [退回登录服务] → 已同意 V3.3 的网页账号会被要求同意旧版，重发时再同意一次。

## Migration Plan

1. 实施开始时合 `feature/update-header-sign-in`；它合进 `main` 后再合一次 `main`。
2. 排在 PR 27 后面：它上线后、本 change 合并前再合一次 `main`，核对「地址可直接打开」「顶部导航」和首屏体积。
3. 合并前确认 `LEGAL_VERSION` 等于当天；推迟就改日期。检查通过后合并并 `release-all`（作业先迁移后换服务），按 owner 的答复不再问。
4. 退回：先记下两个旧版本号；`rollback-web`、`rollback-auth`。新列留着。网页的退回版本是 `785603be`（PR 30，2026-12-28 11:43 发布的线上版本）；上线前若又发过网页，以最近一次成功发布的为准。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| auth-service 两条需求 | 登录服务集成 | 接口 + 真实 PostgreSQL；含迁移、注销后重注册、日志 |
| legal-documents 两个场景 | 登录服务单元 | `legal-content.test.ts` 查原句与 V3.3 |
| home-page 语言选择 | 前端单元 + 端到端 | 两种存储、旧键、禁止存储；端到端关标签页再开 |
| home-page 账号语言、打开时取得、切换不等待 | 前端单元 + 端到端 | 单元用假 `fetch`（延迟、500、缺字段、请求次数）；端到端用假认证服务走换设备、退出、填表中变化 |
| home-page 页面内登录状态变化时页眉跟上 | 前端单元 | 登录页连同页眉渲染，数 `session` 请求次数 |
| home-page 主页不需要登录、地址可直接打开 | 端到端 | `home.spec.ts`、`routing.spec.ts` |
| sign-in-pages 页面语言 | 前端单元 + 端到端 | 现有用例改为访问内选择 |

## Open Questions

无。
