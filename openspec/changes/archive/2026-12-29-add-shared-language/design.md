# Design

## Context

动机见 proposal.md。登录服务（`apps/auth`）现有 `users.language` 和只给主页用的 `POST /api/auth/language`；来源名单在 `http/origin.middleware.ts`，跨域在 `http/cors.middleware.ts`（方法写死 `POST`，接口名单另写了一份）。主页在 `lib/i18n/` 里点了就发保存、不看结果；改昵称保存后发一次续期、不等它。

本 change 最先上线（最早 2026-12-30），之后是博客的英文界面和「登录」，再是「我的秘书」。它们等的是两件事：政策生效、接口上线。

## Goals / Non-Goals

见 proposal.md。

## owner 说过的话

只有下面几句是 owner 的原话，其余决定标「协调者定」或「Agent 自定」。

- 博客待办 113，e2618：「……整个系统是支持中英文切换的。」「……不是的，要做到跟用户的选择一致，和我的秘书一样。」「……按照账号为准」
- 同上，e2653（回答博客的规划）：「可以，就这样」
- 待办 116，e2625：「没登录时在主页点了语言，也改成一直记住吗？ → 不改，关掉就忘」「我的秘书的语言，也合成一份、跟着账号走吗？ → 要，三个网站和 App 都一样」「隐私政策里不够准的几处措辞，这次一起改吗？ → 一起改」
- 待办 116，问题 e2737、回答 e2739（2026-12-29）：「隐私政策里这一句，可以这样改吗？ → 可以，就这样改」

- 待办 116，问题 e2709、回答 e2713（2026-12-29）：「规划和条款原句，可以照这样做吗？ → 可以，照这样做」「写完并请没参与的会话核对、检查都通过后，要直接合并并上线吗？ → 直接上线，不用再问」

问题附的是条款改动页（和本 change 当时改后的四份全文逐字相同；之后只改了隐私政策第一条第（十一）项里的一句，见 e2739），问题里写明了两份基线怎么改、上线时账号表加一个数字、所有账号重新同意一次。

## Decisions

- **D1 `GET /api/auth/signed-in` 返回 `{signedIn, language}`，两种都是 200**；按 `cx_refresh` 认人，要重新同意协议的算已登录；不写不清 Cookie、不续期、不记日志、`no-store`；带 `X-Client: app` 按没登录；跨域只放行博客地址、带凭证、只有 GET —— 备选：复用会话接口（会返回邮箱等资料、清 Cookie） —— 理由：博客只需要这两项 —— 来源：协调者定 —— 依据：arch.md §7。
- **D2 `POST /api/auth/language` 多放行博客地址**，401、403（没同意协议）也带跨域头；秘书地址不放行；返回仍是 `{language}` —— 来源：协调者定 —— 依据：arch.md §7。
- **D3 `POST /api/auth/language/sync`**，Bearer 访问令牌，`{language, ifRev?}` → `{applied, language, languageRev}`，检查顺序、错误码、不读 Cookie、不查 `Origin`、不开跨域、不看协议版本，都和 `nickname/sync` 一样 —— 来源：协调者定 —— 依据：约定 §3.2。
- **D4 访问令牌多带 `language`（没选过不带）和 `language_rev`（总是带）**；约定写明 `language_rev` 为 0 就按没选过处理，不管令牌里带没带 `language`（退回旧版期间可能出现带 `language` 而计数为 0） —— 来源：协调者定 —— 依据：约定 §4。
- **D5 加列 `users.language_rev integer NOT NULL DEFAULT 0`，迁移时已有语言的账号设为 1**；保存语言的那条 `UPDATE` 里写 `language_rev = language_rev + 1`，和 `nickname_rev` 一样 —— 来源：协调者定 —— 依据：arch.md §3。
- **D6 优先顺序写进约定，实现在对方仓库**：`language_rev > 0` 时账号的盖过各站本地的；为 0 时谁也不自动往账号里推，只有用户点了才写；秘书的测试账户跟主人的语言，写也写到主人账号（和昵称不同） —— 来源：协调者定 —— 依据：约定 §3.2。
- **D7 退回旧版和「先迁移、后换服务」那几分钟里，旧版写语言不加计数，不补** —— 备选：数据库触发器计数 —— 理由：同一张表两个计数用两套做法，以后容易漏掉库里那一套；后果只是「我的秘书」要等用户下次再点才跟上，主页和博客读账号里的值、不受影响，昵称现在也是这样 —— 来源：协调者定 —— 依据：arch.md §3「迁移必须向前兼容」。
- **D8 来源与跨域合成一张表**：每条路径一行，写明方法和放行哪几个站；来源校验和跨域中间件都读它，不在表里的路径只认主页地址、不开跨域；两个只认 Bearer 的 `sync` 接口另列一个集合 —— 备选：继续两处各写一份 —— 理由：加接口只改一处 —— 来源：Agent 自定 —— 依据：arch.md §4。
- **D9 主页保存语言成功后续期一次；保存语言、改昵称之后那种发了不等结果的续期只留最后一次**：发新的就中止上一次。登录页、确认协议处等着结果的续期不归它管，不能被中止 —— 备选：续期排队 —— 理由：中止掉的答复写不了 Cookie，`cx_access` 停在最后一次续期上 —— 来源：协调者定 —— 依据：arch.md §4。
- **D10 退出和注销先中止那个续期，马上发自己的请求**；退出或注销开始以后，之前点的语言、改的昵称才保存成功的，不再续期；退出失败也不补，下次续期自然带上 —— 备选：退出等续期结束（网络慢时要多等最长 15 秒）；不处理 —— 理由：见问题 2 的实测 —— 来源：协调者定（改昵称一并按此：Agent 自定） —— 依据：arch.md §7。
- **D11 语言保存请求照旧点一次发一次、不排队**（`keepalive`） —— 备选：保存也排队（点完马上换页面时，排着的那次发不出去） —— 来源：Agent 自定 —— 依据：主规格「切换不等待也不报错」。
- **D12 「主要变化」收成一条需求「载明本次更新的主要变化」** —— 备选：照旧散在各条里 —— 理由：以后每版只改一处；这次只多改三条本来就要改的需求 —— 来源：Agent 自定（协调者让看） —— 依据：sdd-standard §3.2。
- **D13 「载明博客不收集个人数据」改名为「载明博客的数据处理」；「载明账号里的界面语言」删掉、换成「载明账号语言的保存和共用」** —— 备选：沿用旧名 —— 理由：旧名说的已经不对；MODIFIED 不允许丢掉旧场景 —— 来源：Agent 自定 —— 依据：sdd-standard §3.2。
- **D14 `LEGAL_VERSION` 沿用 `2026-12-29`**，V3.4 当天盖掉上午发布的 V3.3；过了零点才发布就先改成实际发布日，测试里的日期断言一起改 —— 来源：人确认 —— 依据：D25。
- **D15 `infra/smoke.sh` 不加新接口的检查**：退回旧版时也会跑它，旧版没有这个接口；上线后的核对由协调者在外面跑（见 Migration Plan） —— 来源：协调者定 —— 依据：arch.md §8。
- **D16 `release-all`，先迁移数据库** —— 来源：协调者定 —— 依据：arch.md §8。
- **D17 `signed-in` 和两个保存接口不按 IP 限流** —— 备选：限流 —— 理由：和会话查询、改语言现状一致；`signed-in` 博客每开一页问一次 —— 来源：Agent 自定 —— 依据：约定 §11。
- **D18 「晚到的续期不盖过退出」放在 `home-page`** —— 备选：放 `sign-in-pages`（本 change 上限 3 个能力） —— 理由：它只管 curryxu.com 页面自己发起的请求 —— 来源：Agent 自定 —— 依据：sdd-standard §2。
- **D19 续期由网页的接口客户端在保存成功后自己发，账号页不再单独调续期** —— 备选：账号页和语言状态各自调 —— 理由：改语言和改昵称走同一条规则，中止与「退出开始后不续期」只写一处 —— 来源：Agent 自定 —— 依据：arch.md §4。
- **D20 两份基线在本 change 里一起改，实施时先合 `main`（PR 37 也改这两个文件）再改；改法见「基线改动」，owner 已同意（e2713）** —— 备选：只记偏离 —— 来源：协调者定 —— 依据：sdd-standard §1。
- **D21 退出或注销请求还没答复时发起的保存，即使退出失败后才成功也不续期** —— 备选：只看「发起之后开始过退出」和「现在正在退出」两条，退出失败后成功的那次照常续期 —— 理由：这次保存是在退出开始之后成功的，规格写的是不再续期；下次续期自然带上 —— 来源：Agent 自定 —— 依据：home-page「晚到的续期不盖过退出」。
- **D22 约定写明秘书在 `language/sync` 成功后按返回的计数存语言** —— 备选：只靠下一个令牌 —— 理由：不存的话，较早的令牌会把本地语言改回去；和昵称的规则一样 —— 来源：Agent 自定 —— 依据：约定 §3.2。
- **D23 约定补两句：网页保存语言成功后续期一次、退出前中止它；主页和博客按账号 `language` 非空即已选，计数规则只用于读访问令牌的一方** —— 备选：只靠计数规则 —— 理由：博客读不到计数，照原文做不了 —— 来源：Agent 自定 —— 依据：约定 §3.2。
- **D24 约定补秘书不得自动推、`language/sync` 失败怎么办，并加「博客要做的（账号语言）」一节** —— 备选：秘书开工时再改约定 —— 理由：另外两个仓库照约定写代码 —— 来源：协调者定 —— 依据：verification.md W1、S1。
- **D25 V3.4 与 V3.3 同一天发布、版本号相同，今天已同意过的账号不用再同意；这是一次性的例外**。owner 2026-12-29 原话：「没事，之前的覆盖掉就好了，现在没有真实用户的」。偏离主规格「正文版本号一致」里「晚于上一版的版本号」，主规格的规则不变 —— 备选：等到 2026-12-30 发布 —— 来源：人确认 —— 依据：owner 原话。

## 五个单独想清楚的问题

### 1. 退回旧登录服务期间，不变式会不会破

会。旧代码只写 `language`、不加计数，两种后果：没选过的账号变成有语言而计数 0；选过的账号语言变了而计数不变。发布时先迁移、后换服务，中间那几分钟同样。

结论：接受，不补（D7）。计数 0 按没选过处理；计数不变的，「我的秘书」要等用户下次再点才跟上。主页和博客读账号里的值，不受影响。再次发布后不用做任何事，下一次保存起计数照常。

退回期间的其他表现写进 `infra/README.md`：旧版令牌不带这两个声明（对方按「旧版登录服务」处理，只用本地）；博客页面查 `signed-in`（404）和保存语言都没有跨域头，保存在预检就被浏览器拦下、POST 不会发出，页面只看到网络错误；`language/sync` 秘书服务器调用得 403，App 得 404；同意过 V3.4 的账号会被要求同意旧版，重新发布后再同意一次。

### 2. 续期还在路上就点退出，会不会把 `cx_access` 写回去

会。改昵称现在就是发出续期后不等它。协调者用 Playwright 实测（续期 1.2 秒后答复，发出 0.2 秒后点退出，每格 5 次，数 Cookie 被写回的次数）：

| 做法 | Chromium | WebKit |
|---|---|---|
| 不处理，留在本页 | 5 | 5 |
| 不处理，换页，下一页 2 秒才出来 | 5 | 0 |
| 不处理，换页，下一页马上出来 | 0 | 0 |
| 退出前中止续期，留在本页 | 0 | 0 |
| 退出前中止续期，换页，下一页 2 秒才出来 | 0 | 0 |

结论：退出和注销先中止续期（D9、D10），不用等。别的标签页或别的站正在续期不在这次处理范围：已签发的访问令牌本来最长还能用 15 分钟（约定 §5）。

### 3. 连点几次，令牌里最后是哪个

- 每次保存都让计数加 1，账号里的值以数据库最后处理的那次为准；令牌里的 `language` 和 `language_rev` 是续期时从同一行一起读的，两者总是配套。
- 发新的续期就中止上一次（D9）：被中止的答复写不了 Cookie，最后一次保存成功后发的续期读到最终值，`cx_access` 停在它上面。
- 别的站拿到较早的令牌时，计数较小：已经见过更大的就忽略，没见过的先用旧值，下一个令牌再跟上。不会倒退。
- 仍有两处可能不一致，接受：两次保存乱序到达服务端时，账号里是先点的那个（现状如此，再点一次即可）；点完马上整页换走时续期发不出去，`cx_access` 里的语言最多旧 15 分钟（`signed-in` 读数据库，不受影响）。

### 4. `signed-in` 会不会被别的网站探测；来源校验还挡不挡得住

- 别的网站（不同站点）发起的请求带不上 `cx_refresh`（`SameSite=Strict`），只能得到「没登录」；浏览器也不让它读响应（跨域只放行博客）。两种答案都是 200、无 Cookie 写入。
- `curryxu.com` 的子域算同站，请求会带 Cookie，但只有博客地址能读到响应。
- `language` 放行博客后，来源校验仍是整串相等比较，名单只多博客一个：秘书地址、别的网站、`Origin: null` 都是 403。跨站请求另外带不上 Cookie，两层都在。跨域允许的请求头仍只有 `Content-Type`，网页冒充不了 App。
- 放行后博客页面能改访问者自己账号的语言，改不了别的。

### 5. 跨域中间件怎么改才不容易漏

见 D8。单元测试按表逐行核对「路径 × 来源」，集成测试核对表外的路径没有跨域头。加接口时只加一行。`sync` 接口放在只认 Bearer 的控制器里，绝不读 Cookie。

## 隐私政策改动

以下是定稿的逐句改文（隐私政策中英文各 25 处，用户协议各 5 处），实施时原样套用。版本标 V3.4。条款原句 **owner 已同意**（待办 116，e2713；第一条第（十一）项后来改过的那一句见 e2739）。

### 隐私政策

#### 1. 第一条（一）账号信息

原文：

```
您登录后在网页上选过的界面语言；
```

改为：

```
您登录后选过的界面语言和它的更新计数（从博客和我的秘书支持共用时起，它们也用这个语言，改一处，其他地方跟着变）；
```

英文原文（Section 1(1), account information）：

```
the interface language you chose on the web pages while logged in;
```

英文改为：

```
the interface language you chose while logged in and its update counter (once the blog and mysecretary support sharing it, they use this language too, and changing it in one place changes it everywhere);
```

#### 2. 第一条（二）开头

原文：

```
它们只用于让您保持登录，网页脚本读不到，只经加密连接发送。
```

改为：

```
它们只用于让您保持登录，以及让三个站认出您的账号和您选的语言。网页脚本读不到它们，它们只经加密连接发送。
```

英文原文（Section 1(2), opening）：

```
They are used only to keep you logged in, page scripts cannot read them, and they are sent only over encrypted connections.
```

英文改为：

```
They are used only to keep you logged in, and to let the three sites recognize your account and the language you chose. Page scripts cannot read them, and they are sent only over encrypted connections.
```

#### 3. 第一条（二）表格 cx_access

原文：

```
里面含您的账号编号、昵称和昵称修改过的次数；通过两步验证的登录
```

改为：

```
里面含您的账号编号、昵称和昵称修改过的次数、您选过的界面语言和它的更新计数；通过两步验证的登录
```

英文原文（Section 1(2), table, cx_access）：

```
your nickname and how many times it has been changed, and a two-step verification marker
```

英文改为：

```
your nickname and how many times it has been changed, the interface language you chose and its update counter, and a two-step verification marker
```

#### 4. 第一条（二）表格 cx_refresh 用途

原文：

```
<td>在 cx_access 过期后换取新的，让您不用重新输入密码</td>
```

改为：

```
<td>在 cx_access 过期后换取新的，让您不用重新输入密码；也让 curryxu.com 的登录接口认出您，用来查询是否已登录、管理账号（例如修改昵称、设置两步验证、注销）和保存界面语言</td>
```

英文原文（Section 1(2), table, cx_refresh purpose）：

```
<td>Gets a new cx_access after it expires so you do not have to enter your password again</td>
```

英文改为：

```
<td>Gets a new cx_access after it expires so you do not have to enter your password again; also lets the login endpoints on curryxu.com recognize you, to check whether you are logged in, manage your account (for example changing your nickname, setting up two-step verification, or deleting the account), and save your interface language</td>
```

#### 5. 第一条（二）表格 cx_refresh 发给谁

原文：

```
（三个站的网页向这个接口续期或退出时也会带上）
```

改为：

```
（三个站的网页向这个接口续期或退出时，以及博客页面询问您是否已登录、保存界面语言时，也会带上）
```

英文原文（Section 1(2), table, cx_refresh recipients）：

```
(it is also sent when a page on any of the three sites renews or ends your session there)
```

英文改为：

```
(it is also sent when a page on any of the three sites renews or ends your session there, and when a blog page asks whether you are logged in or saves your interface language)
```

#### 6. 第一条（二）设备上记住的语言

原文：

```
手机 App 不使用 Cookie，登录凭证保存在您的设备上。
```

改为：

```
手机 App 不使用 Cookie，登录凭证保存在您的设备上。我的秘书 App 和网页版会在设备上记住您选过的界面语言，退出登录后仍保留。
```

英文原文（Section 1(2), language kept on the device）：

```
The mobile app does not use cookies; it keeps the login credential on your device.
```

英文改为：

```
The mobile app does not use cookies; it keeps the login credential on your device. The mysecretary app and web version remember on your device the interface language you chose, and keep it there after you log out.
```

#### 7. 第一条（二）设备上的使用记录何时删除，并新增一段讲博客的 Cookie

原文：

```
没发出的使用记录，以及为使用统计保存的用户编号和权限结果，都会从设备上删除。</p>
```

改为：

```
没发出的使用记录，以及为使用统计保存的用户编号和权限结果，会立即从您当时使用的设备上删除。在其他设备上，或者您是在 curryxu.com 退出登录、注销账号的，要等那台设备下次打开我的秘书、发现统计已关闭或那台设备上的登录已失效时才删除；一直没有再打开的，会留到您清除网站数据或卸载 App。手机系统自带的备份里可能还有一份，由您在系统里管理。</p>
<p>博客支持切换中英文后，还会用一个不用于登录的 Cookie：blog_lang。它只发给 blog.curryxu.com，网页脚本可以读写，用来记住博客用中文还是英文显示。内容是 zh 或 en，有的还带一个标记：没有标记的，是您在博客点选的语言；带 account 标记的，是您账号里的语言；带 unsaved 标记的，是您登录后点选、还没存进账号的语言。关掉浏览器时它会被删除，但有的浏览器恢复上次的标签页时会一并恢复。博客页面发现您没有登录时，删除带标记的内容；发现您已登录但账号里没有语言时，删除带 account 标记的内容。</p>
```

英文原文（Section 1(2), when usage records on devices are deleted, and a new paragraph on the blog's cookie）：

```
the unsent usage records, and the user ID and permission results kept for usage statistics, are deleted from your device.</p>
```

英文改为：

```
the unsent usage records, and the user ID and permission results kept for usage statistics, are deleted immediately from the device you are using. On your other devices, or if you log out or delete your account on curryxu.com, they are deleted only when mysecretary is next opened on that device and finds that the statistics are off or that your login on that device is no longer valid; if it is never opened there again, they stay until you clear the site's data or uninstall the app. Your phone system's own backup may also hold a copy, which you manage in your system settings.</p>
<p>Once the blog can be switched between Chinese and English, it also uses a cookie that is not for logging in: blog_lang. It is sent only to blog.curryxu.com, can be read and written by page scripts, and remembers whether the blog is shown in Chinese or English. It contains zh or en, sometimes with a marker: without a marker, it is the language you picked on the blog; marked "account", it is the language in your account; marked "unsaved", it is a language you picked while logged in that has not been saved to your account. It is deleted when you close your browser, although some browsers bring it back when they restore your previous tabs. When a blog page finds that you are not logged in, it deletes marked content; when it finds that you are logged in but your account has no language, it deletes content marked "account".</p>
```

#### 8. 第一条（三）界面语言

原文：

```
选择的预置头像、界面语言、时区、
```

改为：

```
选择的预置头像、界面语言（从支持共用时起，与账号是同一个语言，在三个站或 App 改一处，其他地方跟着变）、时区、
```

英文原文（Section 1(3), interface language）：

```
the preset avatars you choose, your interface language, time zone,
```

英文改为：

```
the preset avatars you choose, your interface language (once sharing is supported, the same one as on your account; changing it on any of the three sites or in the app changes it everywhere), time zone,
```

#### 9. 第一条（八）curryxu.com 的日志

原文：

```
识别字数等用量信息，不含音频和识别出的文字。
```

改为：

```
识别字数等用量信息，不含音频和识别出的文字。您修改昵称或保存界面语言时，curryxu.com 的服务日志记录事件名称和您的账号编号，不含昵称和语言的内容。
```

英文原文（Section 1(8), curryxu.com logs）：

```
number of recognized characters), but not the audio or the recognized text.
```

英文改为：

```
number of recognized characters), but not the audio or the recognized text. When you change your nickname or save your interface language, curryxu.com service logs record the event name and your account number, not the nickname or the language itself.
```

#### 10. 第一条（十一）博客

原文：

```
（十一）博客：博客目前不收集个人数据——不需要登录，没有评论，也不要求您填写任何内容。和访问其他网站一样，
```

改为：

```
（十一）博客：阅读博客不需要登录，没有评论，也不要求您填写任何内容。从博客按登录状态显示「登录」或「账号」时起，您登录后在博客切换语言，会保存到您的账号（见第（一）项）；打开博客的页面时，您的浏览器会问 curryxu.com 的登录接口：您是否已登录、账号里选的是哪种语言。答复用来决定显示「登录」还是「账号」、用哪种语言显示。博客的页面不保存答复里的「是否已登录」，也不把它发给博客的服务器；账号里的语言会记进 Cookie blog_lang（见第（二）项），博客的服务器能从它看到语言和标记，从标记能看出您登录过账号。</p>
<p>和访问其他网站一样，
```

英文原文（Section 1(11), blog）：

```
(11) Blog: the blog currently collects no personal data: there is no login and no comments, and you are not asked to enter anything. As with any website,
```

英文改为：

```
(11) Blog: you do not need to log in to read the blog, there are no comments, and you are not asked to enter anything. Once the blog shows "Sign in" or "Account" depending on whether you are logged in, a language you choose on the blog while logged in is saved to your account (see item (1)), and when you open a page of the blog, your browser asks the login endpoint on curryxu.com whether you are logged in and which language your account has chosen. The answer decides whether "Sign in" or "Account" is shown and which language is used. The blog's pages do not store the part of the answer that says whether you are logged in, and do not send it to the blog's server. The language in your account is recorded in the blog_lang cookie (see item (2)); from it, the blog's server can see the language and its marker, and a marker shows that you have logged in to an account.</p>
<p>As with any website,
```

#### 11. 第二条（一）用途

原文：

```
让您用同一个账号登录三个站；记录并提醒
```

改为：

```
让您用同一个账号登录三个站；按您选的语言显示界面和回复您；记录并提醒
```

英文原文（Section 2(1), purpose）：

```
letting you log in to all three sites with one account; recording and reminding
```

英文改为：

```
letting you log in to all three sites with one account; showing the interface and replying to you in the language you chose; recording and reminding
```

#### 12. 第二条（一）发给 DeepSeek 的上下文

原文：

```
（当前日期时间、睡眠和工作时段、习惯文字，您设置的昵称和秘书名字，
```

改为：

```
（当前日期时间、界面语言、睡眠和工作时段、习惯文字，您设置的昵称和秘书名字，
```

英文原文（Section 2(1), context sent to DeepSeek）：

```
(current date and time, sleep and work hours, habits, the nickname and assistant name you set,
```

英文改为：

```
(current date and time, interface language, sleep and work hours, habits, the nickname and assistant name you set,
```

#### 13. 第三条（三）表格 服务日志

原文：

```
<tr><td>服务日志（含客户端错误信息）</td>
```

改为：

```
<tr><td>服务日志（含客户端错误信息；部分记录带您的用户编号）</td>
```

英文原文（Section 3(3), table, service logs）：

```
<tr><td>Service logs (including client error information)</td>
```

英文改为：

```
<tr><td>Service logs (including client error information; some entries carry your user ID)</td>
```

#### 14. 第三条（三）表格 秘书的资料和设置

原文：

```
等设置随不含身份信息的记录保留</td>
```

改为：

```
等设置和您的用户编号一起保留，不再对应您的邮箱和昵称</td>
```

英文原文（Section 3(3), table, mysecretary profile and settings）：

```
and the voice-reply switch are kept with a record that contains no identity information</td>
```

英文改为：

```
and the voice-reply switch are kept together with your user ID and are no longer linked to your email or nickname</td>
```

#### 15. 第三条（三）表格 订单和点数

原文：

```
<td>注销后匿名保留，用于退款和法定的交易记录保存</td>
```

改为：

```
<td>注销后保留，带有您的用户编号，不再对应您的邮箱和昵称；用于退款和法定的交易记录保存</td>
```

英文原文（Section 3(3), table, orders and points）：

```
<td>Kept anonymously after account deletion for refunds and statutory transaction record keeping</td>
```

英文改为：

```
<td>Kept after account deletion with your user ID, no longer linked to your email or nickname, for refunds and statutory transaction record keeping</td>
```

#### 16. 第三条（四）注销：保留下来的设置

原文：

```
它们随不含身份信息的记录保留。curryxu.com 当即删除
```

改为：

```
它们和您的用户编号一起保留，不再对应您的邮箱和昵称。curryxu.com 当即删除
```

英文原文（Section 3(4), settings that are kept）：

```
which are kept with a record that contains no identity information. curryxu.com deletes
```

英文改为：

```
which are kept together with your user ID and are no longer linked to your email or nickname. curryxu.com deletes
```

#### 17. 第三条（四）注销：用于通知的编号

原文：

```
为通知我的秘书清除数据，您的用户编号会保留到通知送达
```

改为：

```
为通知我的秘书清除数据，curryxu.com 上您的用户编号会保留到通知送达
```

英文原文（Section 3(4), user ID used for the notice）：

```
so that mysecretary can be told to clear its data, your user ID is kept until that notice is delivered
```

英文改为：

```
so that mysecretary can be told to clear its data, on curryxu.com your user ID is kept until that notice is delivered
```

#### 18. 第三条（四）注销：订单、点数和日志里的编号

原文：

```
充值订单和点数流水匿名保留（不再与您的邮箱和昵称关联），备份最长再留7天。
```

改为：

```
充值订单、点数流水和点数余额也会保留，带有您的用户编号，不再对应您的邮箱和昵称；备份最长再留7天。服务日志里的用户编号随日志保留14天；亚马逊云科技的操作记录里可能留有的用户编号（见第一条第（十四）项）不随注销删除。
```

英文原文（Section 3(4), user ID in orders, points, and logs）：

```
Top-up orders and points transactions are kept anonymously (no longer linked to your email or nickname), and backups may keep deleted data for up to another 7 days.
```

英文改为：

```
Top-up orders, points transactions, and the points balance are also kept, with your user ID and no longer linked to your email or nickname; backups may keep deleted data for up to another 7 days. The user ID in service logs is kept with the logs for 14 days; any user ID in Amazon Web Services activity records (see Section 1(14)) is not removed when you delete your account.
```

#### 19. 第三条（四）注销：博客和您的设备

原文：

```
博客目前没有保存您的个人数据。
```

改为：

```
博客的服务器没有保存读者的账号数据。留在您设备上的内容何时删除，见第一条第（二）项。
```

英文原文（Section 3(4), the blog and your devices）：

```
the blog currently holds no personal data of yours.
```

英文改为：

```
the blog's server holds no account data about its readers. For when what is left on your devices is deleted, see Section 1(2).
```

#### 20. 第四条（一）DeepSeek

原文：

```
必要的上下文（当前日期时间、睡眠和工作时段、习惯文字）；聊天时
```

改为：

```
必要的上下文（当前日期时间、界面语言、睡眠和工作时段、习惯文字）；聊天时
```

英文原文（Section 4(1), DeepSeek）：

```
necessary context (current date and time, sleep and work hours, habits); for chat,
```

英文改为：

```
necessary context (current date and time, interface language, sleep and work hours, habits); for chat,
```

#### 21. 第四条（一）GitHub

原文：

```
客户端错误信息（错误类型、代码位置、平台、版本号、页面和时间）
```

改为：

```
客户端错误信息（错误类型、代码位置、相关程序文件的名称和构建编号、平台、版本号、页面和时间）
```

英文原文（Section 4(1), GitHub）：

```
client error information (error type, code location, platform, version number, page, and time)
```

英文改为：

```
client error information (error type, code location, names and build identifiers of the program files involved, platform, version number, page, and time)
```

#### 22. 第七条 本次更新

原文：

```
本次更新（V3.3）的主要变化：登录后在网页上选的界面语言会记在账号里，换设备也用它；我的秘书将记录功能的使用情况（默认打开，可以关闭）；我的秘书 App 和网页版出错时，会把错误信息发给我们。
```

改为：

```
本次更新（V3.4）的主要变化：博客将支持切换中英文，用一个 Cookie 记住语言，并询问您是否已登录；登录后选的界面语言将由 curryxu.com、博客和我的秘书共用；写清楚了注销后哪些记录还带您的用户编号、您的其他设备上的数据何时删除、发给 DeepSeek 的内容包括界面语言，以及公开的错误信息包含什么。
```

英文原文（Section 7, this update）：

```
Main changes in this update (V3.3): the interface language you choose on the web pages while logged in is now saved to your account and used on your other devices; mysecretary will record how its features are used (on by default, and you can turn it off); and when the mysecretary app or web version hits an error, it will send us error information.
```

英文改为：

```
Main changes in this update (V3.4): the blog will be available in Chinese and English, remember the language in a cookie, and ask whether you are logged in; the interface language you choose while logged in will be shared by curryxu.com, the blog, and mysecretary; and this version makes clear which records still carry your user ID after you delete your account, when data on your other devices is deleted, that what is sent to DeepSeek includes your interface language, and what published error information contains.
```

#### 23. 第九条 历史版本

原文：

```
起生效（V3.3）；此前版本为2026年12月28日生效的V3.2、
```

改为：

```
起生效（V3.4）；此前版本为2026年12月29日生效的V3.3、2026年12月28日生效的V3.2、
```

英文原文（Section 9, earlier versions）：

```
(V3.3); the previous versions are V3.2 effective December 28, 2026,
```

英文改为：

```
(V3.4); the previous versions are V3.3 effective December 29, 2026, V3.2 effective December 28, 2026,
```

#### 24. 开头的版本号

原文：

```
<p>版本号：{{DATE}}（V3.3）</p>
```

改为：

```
<p>版本号：{{DATE}}（V3.4）</p>
```

英文原文（Version line at the top）：

```
<p>Version: {{DATE}} (V3.3)</p>
```

英文改为：

```
<p>Version: {{DATE}} (V3.4)</p>
```

#### 25. 结尾的版本号

原文：

```
<p>curryxu.com 隐私政策（V3.3）</p>
```

改为：

```
<p>curryxu.com 隐私政策（V3.4）</p>
```

英文原文（Version line at the end）：

```
<p>curryxu.com Privacy Policy (V3.3)</p>
```

英文改为：

```
<p>curryxu.com Privacy Policy (V3.4)</p>
```

### 用户协议

#### 1. 注销：用于通知的编号

原文：

```
为通知我的秘书清除数据，您的用户编号会保留到通知送达
```

改为：

```
为通知我的秘书清除数据，curryxu.com 上您的用户编号会保留到通知送达
```

英文原文（Deleting your account: user ID used for the notice）：

```
so that mysecretary can be told to clear its data, your user ID is kept until that notice is delivered
```

英文改为：

```
so that mysecretary can be told to clear its data, on curryxu.com your user ID is kept until that notice is delivered
```

#### 2. 注销：保留下来的设置、订单和点数

原文：

```
它们随不含身份信息的记录保留。充值订单和点数流水匿名保留，点数余额一并保留，用于退款和法定的交易记录保存；备份最长再保留7天。
```

改为：

```
它们和您的用户编号一起保留，不再对应您的邮箱和昵称。充值订单、点数流水和点数余额也会保留，带有您的用户编号，不再对应您的邮箱和昵称，用于退款和法定的交易记录保存；备份最长再保留7天。日志里的用户编号保留多久，见《隐私政策》第三条。
```

英文原文（Deleting your account: settings, orders, and points that are kept）：

```
which are kept with a record that contains no identity information. Top-up orders and points transactions are kept anonymously, together with the points balance, for refunds and statutory transaction record keeping; backups may keep deleted data for up to another 7 days.
```

英文改为：

```
which are kept together with your user ID and are no longer linked to your email or nickname. Top-up orders, points transactions, and the points balance are also kept, with your user ID and no longer linked to your email or nickname, for refunds and statutory transaction record keeping; backups may keep deleted data for up to another 7 days. For how long the user ID in logs is kept, see Section 3 of the Privacy Policy.
```

#### 3. 本次更新

原文：

```
本次更新（V3.3）的主要变化：本协议内容没有变化；《隐私政策》补充记录登录后在网页上选的界面语言、我的秘书的使用记录和客户端错误信息。
```

改为：

```
本次更新（V3.4）的主要变化：注销账号的说明写清楚了哪些记录还带用户编号；《隐私政策》补充博客的语言 Cookie 和登录状态询问、各站共用的界面语言，并把几处说法写得更准确。
```

英文原文（This update）：

```
Main changes in this update (V3.3): this agreement itself is unchanged; the Privacy Policy now covers the interface language you choose on the web pages while logged in, mysecretary usage records, and client error information.
```

英文改为：

```
Main changes in this update (V3.4): the account deletion clause now says which records still carry your user ID; the Privacy Policy now covers the blog's language cookie and its check of whether you are logged in, and the interface language shared across the sites, and states several points more accurately.
```

#### 4. 开头的版本号

原文：

```
<p>版本号：{{DATE}}（V3.3）</p>
```

改为：

```
<p>版本号：{{DATE}}（V3.4）</p>
```

英文原文（Version line at the top）：

```
<p>Version: {{DATE}} (V3.3)</p>
```

英文改为：

```
<p>Version: {{DATE}} (V3.4)</p>
```

#### 5. 结尾的版本号

原文：

```
<p>curryxu.com 用户协议（V3.3）</p>
```

改为：

```
<p>curryxu.com 用户协议（V3.4）</p>
```

英文原文（Version line at the end）：

```
<p>curryxu.com Terms of Service (V3.3)</p>
```

英文改为：

```
<p>curryxu.com Terms of Service (V3.4)</p>
```

## 基线改动（owner 已同意，e2713）

实施时先合 `main` 再改。依据 owner 原话（e2618）。

- `docs/baseline/prod.md` §1：「curryxu.com 全站支持中文与英文，默认跟随浏览器语言、访客可切换；其余两个站不做多语言。」改为「三个站都支持中文与英文，默认跟随浏览器语言、访客可切换，登录后跟账号里选的走。」
- `docs/baseline/prod.md`「已确认的默认值」：「curryxu.com 全站支持中英文、其余站不做，2026-12-27 修订」改为「三个站都支持中英文，登录后跟账号里选的走，按 owner 2026-12-29 的要求修订」。
- `docs/baseline/arch.md` §7 CORS：「登录服务另对 `refresh`、`logout`（及以后的 `account/delete`）向约定 §7 列出的站点开放，返回具体来源，不用 `*`。」改为「登录服务另对约定 §7 列出的接口和站点开放，返回具体来源，不用 `*`。」

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 `make check`、端到端 `make e2e` | 合并前两者通过 | 否 |
| arch.md §3 分层与接口 | controller → service → repository；网页经 `lib/auth-api/`；更新 `docs/contracts/login.md` | 否 |
| arch.md §3 迁移向前兼容 | 只加带默认值的列，旧代码照常运行 | 否 |
| arch.md §3 个人数据登记制 | 不新增表，随账号行删除 | 否 |
| arch.md §4 编码与日志 | 不加依赖；日志不含语言值 | 否 |
| arch.md §5 测试 | 见 Test Strategy；含只改本人 | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 只改接口客户端几行，记录前后体积 | 否 |
| arch.md §7 账号与隐私 | 只认本人会话或本人令牌；政策写明 | 否 |
| arch.md §7 CORS | 只向约定 §7 列出的本站地址开放、返回具体来源；条款改法见「基线改动」 | 否（同时改基线，owner 已同意） |
| arch.md §8 发布与回滚 | D16、Migration Plan | 否 |
| design.md 基线 §5、§6、§7 | 界面与文案不变；切换不等待、不提示 | 否 |
| prod.md §1 语言 | 本 change 只给接口和政策；说法改法见「基线改动」 | 否（同时改基线，owner 已同意） |
| prod.md BR-7、BR-9 | 只本人可读写；只存语言和次数 | 否 |
| prod.md BR-8、AC-5 | 随账号注销删除；本人经会话接口查看语言 | 否。全站还没有数据导出，本 change 不补 |
| prod.md AC-2 | 401、403 场景 | 否 |
| prod.md AC-3、AC-6 | 保存、续期失败的场景；没有列表页 | 否 |
| prod.md AC-1、AC-4 | 不展示内容，无费用 | 不适用 |

## Risks / Trade-offs

- [改语言后多一次续期，续期会把会话再延 30 天] → 只在用户本人点了、保存成功后发生，改昵称现在就这样。
- [别的地方直接调续期而不经过客户端的规则] → 发了不等结果的续期只在客户端里发（D19）。
- [退回旧版或发布中间那几分钟改的语言不加计数] → 接受（D7），写进 `infra/README.md`。
- [`signed-in` 不续期，30 天没续期后答「没登录」] → 这就是会话的有效期。
- [博客和秘书上线前，政策里写的共用还没发生] → 条款写成从它们支持时起。

## Migration Plan

1. 实施前先合一次 `main`（应已含 PR 37：旧博客代码删掉后 `make e2e` 只跑主页，`E2E_APP` 去掉）。
2. 发布前记下登录服务和网页当前运行的版本号，作为退回版本。现在线上的登录服务是 `fa0c428a`、网页是 `077315ba`（2026-12-29 改写历史之前的编号，产物在 ECR、S3，退回时照旧号填）。
3. 确认 `LEGAL_VERSION` 等于当天，`release-all`（作业先迁移、再换服务、再发网页）。迁移到换服务之间旧服务照常工作，这几分钟里改的语言不加计数（D7）。
4. 上线后协调者在外面核对（不需要 AWS 凭证）：
   - `GET /api/auth/signed-in` 不带 Cookie：200、`{"signedIn":false,"language":null}`、`Cache-Control: no-store`、没有 `Set-Cookie`。
   - 同一请求带 `Origin: https://blog.curryxu.com`：`Access-Control-Allow-Origin` 为它；换成秘书地址：没有这个头。
   - `OPTIONS /api/auth/language` 带博客 `Origin`：204，`Access-Control-Allow-Methods: POST`。
   - `POST /api/auth/language` 带博客 `Origin`、没有 Cookie：401 且带跨域头。
   - `POST /api/auth/language/sync` 带 `{}`、没有令牌：401。
   - `GET /api/legal/version` 是发布当天。
   - owner 登录、重新同意一次、点一次语言，换一台设备打开看到同一种语言。
5. 退回：`rollback-auth`、`rollback-web` 到第 2 步记下的版本；不回退数据库（`language_rev` 留着）。只退网页：没有保存语言后的续期和退出前的中止。只退登录服务：见问题 1。

## Test Strategy

| Requirement | 测试层 | 证明方式 |
|---|---|---|
| auth-service 查询是否已登录、不留下作用 | 登录服务集成 | 接口 + 真实 PostgreSQL；响应头、会话过期时间、日志输出 |
| auth-service 网页保存账号语言、来源校验、跨域 | 登录服务单元 + 集成 | 单元逐行核对路径表；集成核对状态码与响应头 |
| auth-service 凭访问令牌保存、更新计数 | 登录服务集成 | 接口；迁移测试从旧结构升级 |
| auth-service 令牌带账号语言 | 登录服务单元 + 集成 | 解开令牌看声明 |
| home-page 续期、晚到的续期不盖过退出 | 前端单元 + 端到端 | 单元看传给 `fetch` 的 `signal` 有没有中止、退出有没有马上发出；端到端让主页 HTML 晚 2 秒以上返回 |
| home-page 主页不需要登录 | 端到端 | 现有 `home.spec.ts` |
| legal-documents 各条 | 登录服务单元 | `legal-content.test.ts`、`legal-clauses.test.ts` |

## Open Questions

无。
