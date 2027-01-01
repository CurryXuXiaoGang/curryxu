# curryxu.com 登录接口约定

2026-12-31 第 8 版（注销时也通知博客：第 10 节写明博客的接收地址和受众；对应 change `add-blog-account-events`，尚未发布。第 7 版博客和秘书共用账号语言：新增 `GET /api/auth/signed-in`、`POST /api/auth/language/sync`，`POST /api/auth/language` 放行博客，访问令牌带 `language` 与 `language_rev`；对应 change `add-shared-language`，已于 2026-12-29 22:11 发布上线。第 6 版账号保存界面语言，对应 change `add-account-language`，已于 2026-12-29 发布上线。第 5 版增补昵称修改与账号资料，对应 change `update-account-page`，已于 2026-12-28 发布上线。第 4 版增补的两步验证，对应 change `add-two-step-verification`，已于 2026-12-28 发布上线）。curryxu（登录服务和主页）、mysecretary、blog 三个项目都照这份做。主人审过规划后，由 curryxu 仓库维护；要改先在 curryxu 的 change 里改，再通知另外两边。

## 1. 分工

- 只有登录服务能签发令牌。秘书和博客只拿公钥校验，不查登录库。
- 接口都在 `https://curryxu.com/api/` 下，由 CloudFront 转到共用 ALB 上的登录服务。
- 网页 `/login`、`/register`、`/forgot-password`、`/account`、`/legal/terms`、`/legal/privacy` 都在 `https://curryxu.com`，是静态 React 页面。

## 2. 两种客户端

- **App**：请求带 `X-Client: app`。令牌只走请求体和 JSON 响应，登录服务不读也不发 Cookie。
- **网页**：不带这个头。令牌只走 Cookie，JSON 里没有令牌。

## 3. 接口

| 接口 | 谁用 | 用什么认证 | 请求体 | 成功时返回 |
|---|---|---|---|---|
| `POST /api/auth/email/send-code` | App、curryxu.com | 无 | `email`、`purpose`（`register` 或 `reset_password`） | `resendAfterSeconds` |
| `POST /api/auth/register` | App、curryxu.com | 无 | `email`、`code`、`password`、`nickname`、`termsVersion` | App：`accessToken`、`refreshToken`。网页：`status: active`，发两个 Cookie |
| `POST /api/auth/login` | App、curryxu.com | 无 | `email`、`password`、`code`（可选，见 3.1） | App：同上。网页：`status` 是 `active`（发两个 Cookie）或 `terms_required`（只发 `cx_refresh`） |
| `POST /api/auth/password/reset` | App、curryxu.com | 无 | `email`、`code`、`newPassword` | `success`。不自动登录，这个账号的所有会话失效；两步验证仍开启，验证码输错次数清零 |
| `POST /api/auth/refresh` | App、三个站的网页 | 刷新令牌 | App 传 `refreshToken` | App：`accessToken`、`refreshToken`。网页：`success`，发新的 `cx_access` |
| `POST /api/auth/logout` | App、三个站的网页 | 刷新令牌 | App 传 `refreshToken` | `success`，令牌无效也算成功。网页会清掉两个 Cookie |
| `POST /api/auth/account/delete` | App、curryxu.com、秘书网页 | 刷新令牌 | App 传 `refreshToken` | `success`。网页会清掉两个 Cookie |
| `GET /api/auth/session` | 只给 curryxu.com 的页面 | `cx_refresh` | 无 | `status` 是 `anonymous`、`active` 或 `terms_required`，后两种带 `user`（`id`、`email`、`nickname`、`createdAt`、`passwordUpdatedAt`、`termsVersion`、`termsAgreedAt`、`nicknameRev`、`language`，见 3.2）、`totpEnabled`（账号是否开启两步验证）和 `mfa`（本会话是否通过）。账号是部署时指定的站点所有者时另带 `owner: true`，其他情况没有这个字段；它只用来决定账号页是否显示后台入口，不用于后台接口的准入。不延长会话 |
| `GET /api/auth/signed-in` | 博客的页面 | `cx_refresh` | 无 | `signedIn`、`language`（见 3.2） |
| `POST /api/auth/terms/agree` | 只给 curryxu.com 的页面 | `cx_refresh` | `version` | `success` |
| `POST /api/auth/nickname` | 只给 curryxu.com 的页面 | `cx_refresh` | `nickname` | `nickname`、`nicknameRev`（见 3.2） |
| `POST /api/auth/language` | curryxu.com 和博客的页面 | `cx_refresh` | `language`（`zh` 或 `en`） | `language`（见 3.2） |
| `POST /api/auth/nickname/sync` | 秘书的服务器、App | 访问令牌（Bearer） | `nickname`、`ifRev`（可选） | `applied`、`nickname`、`nicknameRev`（见 3.2） |
| `POST /api/auth/language/sync` | 秘书的服务器、App | 访问令牌（Bearer） | `language`、`ifRev`（可选） | `applied`、`language`、`languageRev`（见 3.2） |
| `GET /api/auth/totp` | 只给 curryxu.com 的页面 | `cx_refresh` | 无 | `enabled`、`recoveryCodesLeft`（未用的恢复码个数） |
| `POST /api/auth/totp/setup` | 只给 curryxu.com 的页面 | `cx_refresh` | `password` | `secret`（base32）、`otpauthUri` |
| `POST /api/auth/totp/enable` | 只给 curryxu.com 的页面 | `cx_refresh` | `code` | `recoveryCodes`（10 个） |
| `POST /api/auth/totp/disable` | 只给 curryxu.com 的页面 | `cx_refresh` | `password`、`code` | `success` |
| `POST /api/auth/totp/recovery-codes` | 只给 curryxu.com 的页面 | `cx_refresh` | `password`、`code` | `recoveryCodes`（10 个，旧的全部作废） |
| `GET /api/auth/jwks.json` | 秘书和博客的服务器 | 无 | 无 | 公钥（JWKS） |
| `GET /api/legal/terms`、`/privacy` | 所有人 | 无 | 无 | `version`、`html`、`language` |
| `GET /api/legal/version` | 所有人 | 无 | 无 | `termsVersion`、`privacyVersion` |
| `POST /api/legal/agree` | 只给 App | 访问令牌（Bearer） | `version` | `success` |

成功都是 2xx，客户端不要写死具体数字。

站长后台的接口（`/api/auth/admin/*`，只给过了两步验证的站长）和登录服务向两个子站取数的约定，见 [owner-console.md](owner-console.md)。

### 3.1 两步验证

验证器验证码（TOTP：HMAC-SHA1、30 秒、6 位，前后各容许 1 个时段）。所有账号都可以自己开启，不强制。

**登录。** 开启了两步验证的账号，`POST /api/auth/login` 要在 `code` 里带 6 位验证码或一个恢复码（最长 32 个字符，空格忽略；恢复码不分大小写，连字符可省）。只有一个接口，没有中间状态：缺验证码时，客户端带上 `code` 把邮箱和密码重发一次。没开启的账号忽略 `code`。

| 情况 | 状态码 | 说明 |
|---|---|---|
| 账号已锁定 | 429 | 带 `retryAfterSeconds`。先于密码和验证码检查 |
| 邮箱或密码错误 | 401 | 没有 `mfaRequired`，和未开启的账号一样 |
| 密码对，没带 `code` | 401 | `mfaRequired: true`。不算一次失败，也不清零 |
| 密码对，`code` 错误或已用过 | 401 | `mfaRequired: true` |
| 验证码错误次数用满 | 429 | 带 `retryAfterSeconds`，没有 `mfaRequired` |

客户端按 `mfaRequired` 判断要不要显示验证码输入框，不要比对提示文字。

**旧版 App。** 已装的 App 没有验证码输入框：把验证器里的 6 位验证码直接接在密码后面。只在带 `X-Client: app`、没有 `code` 字段、账号已开启时这样拆分；只认验证码，不认恢复码。这种登录缺验证码时，提示文字就是这个写法。（还没在手机上实机试过，上线时验收。）

**管理接口**（3 节表里的 `/api/auth/totp*`）。只认网页会话：App 请求或没有有效会话一律 401。不看协议版本。四个 POST 要带 `Origin: https://curryxu.com`，和登录等接口共用按 IP 的限流。

- `setup` 取得的密钥 10 分钟内用 `enable` 确认，过期返回 400「设置已过期，请重新开始」；重新 `setup` 换一个密钥。超过 24 小时仍未确认的密钥由每天一次的清理删除。
- `disable` 的 `code` 可以是验证码或恢复码；`recovery-codes` 只认验证码。
- 恢复码只在 `enable` 和 `recovery-codes` 的响应里出现一次，格式 `xxxxx-xxxxx`，每个只能用一次。
- `enable` 把当前会话记为已通过，但不发新的访问令牌，续期后才带 `amr`。

| 状态码 | 什么时候 |
|---|---|
| 400 | 密码错误（`setup`、`disable`、`recovery-codes`）；验证码错误或已用过（`enable`、`disable`、`recovery-codes`）；设置已过期（`enable`）；请求格式不对 |
| 401 | 没有有效的网页会话（包括处理途中失效） |
| 403 | `Origin` 不对 |
| 409 | 已经开启（`setup`、`enable`）；没有开启（`disable`、`recovery-codes`） |
| 429 | 账号已锁定、验证码错误次数用满、按 IP 限流，都带 `retryAfterSeconds` |

密码或验证码错用 400，401 只表示会话失效。

**试错限制。** 两层：

- 密码、验证码、恢复码输错都计入账号的连续失败次数，连错 5 次锁定 15 分钟。管理接口单独输对密码或验证码不清零。
- 验证码（含恢复码）另计：固定 24 小时窗口，从第一次输错起算，最多错 10 次，登录和管理接口合计。用满后到窗口结束前，正确的验证码和恢复码也返回 429，`retryAfterSeconds` 是窗口剩下的秒数（提示文字固定写 24 小时，倒计时以这个字段为准）。到期后重新计数。重置密码清零。

成功用过的验证码，以及比它更早时段的验证码，任何操作都不再接受。

验证器和恢复码都丢了时，没有网络接口可以清除，由运维运行命令（见 `infra/README.md`「两步验证」）。

### 3.2 昵称和账号资料

昵称以登录服务为准，账号页和秘书用同一个昵称，秘书里存的是副本。

**规则。** 去掉首尾空白后 1 到 20 个字符（按 Unicode 码点数，不截断），不能含控制字符（包括换行、制表）和行、段分隔符（U+2028、U+2029）。注册和两个改昵称的接口用同一套，返回和保存的是去掉首尾空白后的值。

**修改次数 `nicknameRev`。** 非负整数，从未改过为 0。两个改昵称的接口每写成功一次加 1，和原来同名也加，返回写完之后的次数。注册时填昵称不算。

**会话里的账号资料。** `GET /api/auth/session` 的 `user`：`createdAt`（注册时间）、`passwordUpdatedAt`（改密时间）、`termsVersion`（已同意的协议版本）、`termsAgreedAt`（同意时间）、`nicknameRev`、`language`（账号语言，`zh` 或 `en`）。时间是 ISO 8601 字符串；`nickname`、`passwordUpdatedAt`、`termsVersion`、`termsAgreedAt`、`language` 没有值时为 `null`。

**网页改昵称 `POST /api/auth/nickname`。** 只认网页会话，要带 `Origin: https://curryxu.com`。按下表从上到下检查（请求体不是合法 JSON 时，在 `Origin` 之后、会话之前就返回 400）。不延长会话，也不发新的访问令牌，页面保存后自己续期拿新的 `cx_access`。

| 状态码 | 什么时候 | 中文提示 |
|---|---|---|
| 403 | `Origin` 不对 | 没有权限 |
| 401 | App 请求（不读 Cookie），或没有有效会话（包括处理途中账号被封禁或注销）。网页会清掉两个 Cookie | refresh token 已过期，请重新登录 |
| 403 | 没同意当前版本的协议 | 请先阅读并同意最新版用户协议 |
| 400 | 昵称不合规则（包括没传、不是字符串） | 名字需要 1 到 20 个字符，不能包含换行 |

**账号语言和更新计数 `languageRev`。** 账号语言是三个站和 App 共用的界面语言，`zh` 或 `en`，没选过为空。更新计数是非负整数，没选过为 0；下面两个保存接口每写成功一次加 1，和原来相同也加。第 7 版上线时已经选过语言的账号从 1 起。账号注销时语言和计数随账号一起删除。

**查询是否已登录 `GET /api/auth/signed-in`。** 给博客页面用。返回 `{signedIn, language}`，两种结果都是 200：按 `cx_refresh` 认人，要重新同意协议的也算已登录；没有有效会话时是 `{"signedIn": false, "language": null}`，带 `X-Client: app` 的请求同样按没登录；已登录但没选过语言时 `language` 为 `null`。不写也不清 Cookie，不续期、不延长会话，不记日志，响应 `Cache-Control: no-store`，不按 IP 限流。跨域只放行博客地址、带凭证、只有 GET。

**网页保存账号语言 `POST /api/auth/language`。** 只认网页会话，要带 `Origin`，值为 `https://curryxu.com` 或 `https://blog.curryxu.com`（秘书地址不放行），检查顺序和网页改昵称相同。只改本人账号，返回 `{language}`；不延长会话，也不发令牌。不按 IP 限流。博客跨域调用时，401、403（没同意协议）这些错误应答同样带跨域头。curryxu.com 的页面保存成功后续期一次（`POST /api/auth/refresh`），换一个带新语言的 `cx_access`；退出前先中止这次续期，免得晚到的应答把 Cookie 写回去；退出或注销开始以后才保存成功的，不再续期。博客保存成功后不续期。

| 状态码 | 什么时候 | 中文提示 |
|---|---|---|
| 403 | `Origin` 不对 | 没有权限 |
| 401 | App 请求（不读 Cookie），或没有有效会话（包括处理途中账号被封禁或注销）。网页会清掉两个 Cookie | refresh token 已过期，请重新登录 |
| 403 | 没同意当前版本的协议 | 请先阅读并同意最新版用户协议 |
| 400 | `language` 不是 `zh` 或 `en`（包括没传、不是字符串） | 请求格式不正确 |

**凭访问令牌改昵称 `POST /api/auth/nickname/sync`。** 头是 `Authorization: Bearer <该用户的访问令牌>`，只改令牌本人的昵称。不读 Cookie，不检查 `Origin`，不开跨域，不看协议版本，不需要另外的密钥。

- 不带 `ifRev`：直接写。
- 带 `ifRev`：只有账号当前的修改次数等于它时才写。`ifRev` 必须是非负整数（不超过 2^53−1），传 `null`、字符串、负数或小数返回 400。
- 返回 `applied: true` 表示写了，`nickname`、`nicknameRev` 是写完之后的值；`applied: false` 表示次数对不上、没有写，返回账号当前的值（`nickname` 可能是 `null`）。两种都是成功。
- 不发新的访问令牌，下次续期才带新昵称。

| 状态码 | 什么时候（按从上到下检查） | 中文提示 |
|---|---|---|
| 401 | 没有令牌、令牌无效或过期，账号已封禁或已注销 | token 无效或已过期 |
| 400 | 昵称不合规则 | 名字需要 1 到 20 个字符，不能包含换行 |
| 400 | `ifRev` 不合格 | 请求格式不正确 |

**凭访问令牌保存账号语言 `POST /api/auth/language/sync`。** 请求体 `{language, ifRev?}`，返回 `{applied, language, languageRev}`。和 `nickname/sync` 一样：头是 `Authorization: Bearer <该用户的访问令牌>`，只改令牌本人；不读 Cookie，不检查 `Origin`，不开跨域，不看协议版本；`ifRev` 的取值和含义相同（比的是更新计数）。`applied: false` 时返回账号当前的值（`language` 可能是 `null`）。不发新的访问令牌，下次续期才带新语言。不按 IP 限流。

| 状态码 | 什么时候（按从上到下检查） | 中文提示 |
|---|---|---|
| 401 | 没有令牌、令牌无效或过期，账号已封禁或已注销 | token 无效或已过期 |
| 400 | `language` 不是 `zh` 或 `en`（包括没传、不是字符串） | 请求格式不正确 |
| 400 | `ifRev` 不合格 | 请求格式不正确 |

两个改昵称、两个保存语言的接口，请求体不是合法 JSON 时返回 400「请求格式不正确」，这一项先于认证检查：没有会话或令牌时也是 400，不是 401。两个改昵称接口都不按 IP 限流。

**语言以谁为准。** 优先顺序（各站自己实现）：

- 账号的更新计数大于 0 时，账号语言盖过各站本地保存的。
- 计数为 0 时按没选过处理：各站用自己本地的，谁也不自动往账号里写；只有用户点了才写。

上面按计数判断的规则用于读访问令牌的一方（秘书和 App）。主页和博客的页面查会话或 `signed-in`，答复里没有计数：账号的 `language` 非空就按选过处理。「谁也不自动往账号里写，只有用户点了才写」适用于所有站，不只是按计数判断的一方。

**秘书要做的。**

- 自己的库里存昵称和 `nickname_rev`（整数，默认 0）。新建资料时一并存令牌里的昵称和次数。
- 每次解析会话（含语音握手）：账号正常、令牌带 `nickname`、且 `nickname_rev` 大于库里的次数，才更新昵称和次数（条件更新，只往大了写）；小于等于一律忽略（旧令牌不能把新昵称改回去）。唯一的例外是下面首次对齐里「自己昵称为空」的情况。
- 用户改昵称（`PATCH /users/me/settings` 带 `nickname`）：令牌带 `nickname_rev` 就先调 `/api/auth/nickname/sync`（不带 `ifRev`，超时 5 秒），成功后，返回的次数大于自己库里的才存返回的昵称和次数，没有更大就不存，改名仍算成功；400 原样给客户端；其他失败返回 503，这次请求什么都不改。令牌不带 `nickname_rev`（登录服务还是旧版）时只存本地。
- 首次对齐（库里次数为 0、令牌的 `nickname_rev` 也是 0）：
  - 秘书昵称非空且与令牌里的不同（含令牌没有昵称）：带 `ifRev: 0` 调上面的接口，返回的次数大于自己库里的才存返回的昵称和次数（`applied: false` 也这样比；首次对齐的回复可能比用户改名的回复晚到）。返回 400 就保留本地、不再重试。其他失败不能拖慢或弄坏原请求（超时 2 秒，同一人 1 分钟内不重试）。
  - 秘书昵称为空而令牌有昵称：直接存令牌里的昵称。
- 测试账户（`X-Test-Account`、编号 0）改昵称只改本地，**绝不能**拿发起人的令牌调 `/api/auth/nickname/sync`；解析会话时的更新和首次对齐只作用于本人的真实资料。
- 调 `/api/auth/nickname/sync` 时带上用户的 `Accept-Language`，400 的提示才是用户的语言。

在账号页改的昵称，秘书网页续期后跟上，App 最多晚 15 分钟。

**秘书要做的（账号语言）。**

- 看访问令牌的 `language_rev` 和 `language`（见 4 节）。`language_rev` 为 0 时按没选过处理，不管令牌里带没带 `language`。
- 自己的库里存语言和更新计数（整数，默认 0）；只有令牌的 `language_rev` 大于库里的次数才更新语言和次数（条件更新，只往大了写）。
- 用户自己点了语言才调 `/api/auth/language/sync` 写回账号，不自动推。成功后，返回的 `languageRev` 大于自己库里的次数才存返回的语言和次数（和昵称的规则一样）。
- 启动、登录、解析会话时，**不得把设备上或自己库里的语言自动写回账号**；现有的自动同步要停掉。只有用户在界面上点了语言，才调 `/api/auth/language/sync`。
- `/api/auth/language/sync` 超时 5 秒。失败或超时的处理和昵称一样：给客户端返回 503，这次请求什么都不改；400 原样给客户端。
- 令牌不带 `language_rev`（登录服务还是旧版）时只用本地的；用户点语言只存本地，算成功。
- 测试账户跟主人的语言，用户在测试账户里改语言也写到主人账号（和昵称不同）。

**博客要做的（账号语言）。**

- 查 `GET /api/auth/signed-in` 要带凭证，不加请求头。
- 账号的 `language` 非空就用它；本页刚点的、以及没能存进账号的点击优先于它。
- 用户点了语言且已登录时才调 `POST /api/auth/language`。语言先在本页生效；401、403、网络失败都不提示。
- 保存成功后不续期；别的站令牌里的语言最多旧 15 分钟。
- 不把「是否已登录」存进 Cookie，也不发给博客服务器。

## 4. 访问令牌

- JWT，RS256 签名，头里带 `kid`，有效期 15 分钟。
- 声明：`iss=https://curryxu.com`、`aud=curryxu`、`sub`（用户编号，字符串）、`iat`、`exp`、`nickname`、`nickname_rev`、`language`、`language_rev`。没有昵称的账号不带 `nickname`；`nickname_rev` 是昵称修改次数（整数，见 3.2），总是带，从未改过为 0。没选过语言的账号不带 `language`；`language_rev` 是账号语言的更新计数（整数，见 3.2），总是带，没选过为 0。
- 校验方按这两条读语言声明：`language_rev` 为 0 就按没选过处理，不管带没带 `language`（登录服务退回过旧版的话，可能出现带 `language` 而计数为 0）；令牌不带 `language_rev` 说明登录服务是旧版，只用本地的语言。
- 通过两步验证的会话，令牌带 `amr`，值为 `["pwd","otp","mfa"]`（RFC 8176；用恢复码通过的也一样）；否则没有这个声明。判断方法：`amr` 是数组且含 `"mfa"`，没有就是没通过。
- **博客**：后台接口要求令牌有效且 `amr` 含 `"mfa"`，并自己判断 `sub` 是不是作者。令牌有效但没有 `mfa` 时返回 403（不是 401，也不要自动跳转），页面给链接 `https://curryxu.com/login?mfa=1&next=<当前网址>`。
- **秘书**：两步验证方面网页和后端不用改，多出的声明不影响校验（昵称和账号语言要做的见 3.2）。已装的 App 不用改，登录写法见 3.1。建议以后的版本：收到 `mfaRequired` 时显示验证码输入框，带 `code` 重发。
- 校验方固定只接受 RS256，检查 `iss`、`aud`、`exp`，时间误差最多容许 30 秒。
- 公钥按 `kid` 缓存，遇到没见过的 `kid` 再取一次，并限制频率。换密钥时新旧公钥同时提供，至少 15 分钟。
- 它用来识别用户，也能用来同意协议（`/api/legal/agree`）和修改本人昵称、账号语言（3.2），不能用来注销账号。

## 5. 会话（刷新令牌）

- 不透明的随机串，至少 32 字节随机数，数据库只存摘要。
- 有效期 30 天，每次续期重新计算。续期不换令牌，所以多个标签页、多个站同时续期不会出错。
- App 仍要保存每次返回的 `refreshToken`，不要假定它不变。
- 是否通过两步验证记在会话上，续期沿用，不单独设期限。注册建的会话不算通过。
- 开启两步验证不让已有会话下线。除了执行开启操作的那个网页会话（续期后带 `amr`），开启之前就登录着的会话不算通过，要重新登录一次。
- 关闭两步验证后，续期仍然成功，但不再带 `amr`；之后重新开启，这些会话也不会恢复通过状态。已签发的访问令牌最多还能用 15 分钟（加 30 秒时钟误差），重置密码和运维清除后也一样。
- 下列情况续期返回 401：过期、已退出、重置过密码、运维清除过两步验证、被封禁、已注销；网页还包括没同意新版协议。
- 改密码和封禁最多 15 分钟后在秘书和博客生效。

## 6. Cookie

- `cx_access`：访问令牌。`Domain=curryxu.com; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900`。
- `cx_refresh`：刷新令牌。不写 `Domain`，`Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=34560000`（400 天）。
- `cx_refresh` 只在 curryxu.com 的页面登录或注册时发，续期时不重发；真正的有效期由服务端按 30 天算。原因：Safari 会把其他子域页面请求里发的 Cookie 限制在 7 天。
- 会话失效时两个 Cookie 都清掉；`terms_required` 时保留 `cx_refresh`。

## 7. 来源校验和跨域

- 网页发的写请求必须带 `Origin`，不在名单里返回 403：
  - `refresh`、`logout`：三个站都可以。
  - `account/delete`：只有 `https://curryxu.com` 和 `https://mysecretary.curryxu.com`。
  - `language`：只有 `https://curryxu.com` 和 `https://blog.curryxu.com`。
  - 其余（包括两步验证的写接口和 `nickname`）：只有 `https://curryxu.com`。
- 例外：`nickname/sync`、`language/sync` 只认 Bearer 访问令牌、不读 Cookie，不检查 `Origin`，也不开跨域。
- 跨域（CORS）只对上面 `refresh`、`logout`、`account/delete`、`language` 和 `signed-in` 开放，前四个按上面各自的名单、方法 POST，`signed-in` 只放行 `https://blog.curryxu.com`、方法 GET；允许带凭证，返回具体的来源，不用 `*`。允许的请求头只有 `Content-Type`，不放行 `X-Client`。
- App 的请求不读 Cookie，不检查 `Origin`。

## 8. 登录跳转

- 没登录就跳到 `https://curryxu.com/login?next=<完整网址>`。`next` 的协议、域名和端口必须和三个站的地址之一完全一致，不能带用户名；其他一律忽略，登录后回主页。
- 登录页打开时先调 `GET /api/auth/session`（刚重置完密码回到登录页时除外：地址带 `reset=1`，直接显示重置成功的提示和登录表单）：
  - `active`：先续期拿到新的访问令牌，再跳到 `next`，不用输密码。
  - `terms_required`：显示协议确认，同意后续期，再跳到 `next`。
  - `anonymous`：显示登录表单。
- 地址带 `mfa=1`（`/login?mfa=1&next=…`）时：只有当前会话已通过两步验证才续期并跳到 `next`；账号已开启但本会话没通过，显示登录表单；账号没开启，提示需要先开启两步验证并给账号页链接，不自动跳转。
- 秘书和博客续期成功、重发后仍是 401 时，要显示错误，不要再跳登录页，否则会来回跳。
- 秘书和博客只在重新登录能解决时返回 401。取不到公钥返回 503，不允许的操作返回 403。

## 9. 用户协议

- 三个站共用一份用户协议和隐私政策，中英文共用一个版本号，文本放在登录服务的代码里，按 `Accept-Language` 返回中文或英文，默认中文。同意记录存在登录库。
- 注册时 `termsVersion` 必填，不是当前版本返回 400。
- 版本更新后：网页在登录页重新确认；App 用自己的重新确认页，走 `/api/legal/version` 和 `/api/legal/agree`，续期不受影响。

## 10. 注销

- 登录服务在一个事务里删掉账号、会话、验证码和两步验证数据（密钥、恢复码），并记下要发的通知，然后返回成功。二次确认由调用的页面做。注销只认刷新令牌，不另要两步验证码。
- 通知：秘书和博客各一条，事件编号不同。`POST`，头是 `Authorization: Bearer <登录服务签名的令牌>`，请求体为空。

  | 接收方 | 地址 | 受众 `aud` |
  |---|---|---|
  | 秘书 | `https://mysecretary.curryxu.com/api/internal/account-events` | `mysecretary-events` |
  | 博客 | `https://blog.curryxu.com/api/v1/internal/account-events` | `blog-events` |

- 这个令牌和访问令牌一样用 RS256 签名、头里带 `kid`，公钥在同一个 JWKS。声明：`iss=https://curryxu.com`、`aud`（见上表）、`sub`=用户编号、`jti`=事件编号、`type=account.deleted`，5 分钟过期。
- 不是 2xx 就一直重试，每次重新签名，`jti` 不变；对方要能处理重复通知。两条各自发送、各自重试，一边失败不影响另一边。
- 通知接口只接受发给自己的受众，拒绝 `aud=curryxu` 的令牌；普通接口拒绝 `aud=mysecretary-events` 和 `aud=blog-events` 的令牌。

## 11. 错误、语言和限制

- 错误格式：`{statusCode, message, retryAfterSeconds, mfaRequired}`。`retryAfterSeconds` 只在 429 时有；`mfaRequired` 只在登录缺验证码或验证码错时有，值为 `true`（见 3.1）。
- `message` 按 `Accept-Language` 返回中文或英文，默认中文。
- 状态码、提示文案和下面这些规则都和秘书现在的一样：
  - 验证码 6 位，10 分钟有效，最多试 5 次；同一邮箱 60 秒发一次，每小时最多 5 次。
  - 连续输错 5 次密码锁定 15 分钟。
  - 发验证码、注册、登录、重置密码合计每个 IP 每分钟 10 次。
  - 密码 8 到 64 位，要有字母和数字；昵称 1 到 20 个字符；邮箱去首尾空格并转小写。
- 比秘书多两条：
  - 按 IP 限流时返回 429，提示「请求太频繁，请稍后再试」，带 `retryAfterSeconds`。
  - 全站每 24 小时最多发 200 封验证码邮件，数量可以配置。超出时返回 503，提示和发信失败一样；不管邮箱有没有注册，结果都相同。
- 两步验证另加（秘书没有）：
  - 两步验证的四个写接口和上面的接口共用同一个按 IP 的每分钟 10 次。
  - 两步验证码的试错限制见 3.1。
- CloudFront 不缓存 `/api/*`，并把请求头、Cookie 和查询参数全部转给登录服务。公钥由校验方自己缓存。
- 按 IP 限流时，取 `X-Forwarded-For` 从右往左数第二个地址：最右边是 CloudFront 的，它左边那个是访客的，再往左的可能是伪造的。绕过 CloudFront 直接访问登录服务的请求一律拒绝。

## 12. 数据库

共用的 PostgreSQL 16.16 实例，库名 `curryxu`，应用账号 `curryxu_app`，密钥 `curryxu/db`。库和账号由 mysecretary 仓库的脚本建，库的所有者要设成 `curryxu_app`，表由登录服务自己建。

搬账号的脚本也在 mysecretary 仓库，只写 `users` 这张表，所以它的结构要两边一致：

```sql
CREATE TABLE users (
  id bigint GENERATED BY DEFAULT AS IDENTITY (START WITH 10001) PRIMARY KEY,
  email varchar(254) NOT NULL UNIQUE,
  password_hash varchar(255) NOT NULL,         -- scrypt$N$r$p$salt$hash，和秘书现在的格式一样
  password_updated_at timestamptz,
  nickname varchar(64),
  status smallint NOT NULL DEFAULT 1,          -- 1 正常，3 已封禁；注销时整行删除
  failed_login_count smallint NOT NULL DEFAULT 0,
  locked_until timestamptz,
  terms_version varchar(20),
  terms_agreed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  nickname_rev integer NOT NULL DEFAULT 0,     -- 昵称修改次数
  language varchar(2) CONSTRAINT users_language_check CHECK (language IN ('zh','en')),  -- 账号语言
  language_rev integer NOT NULL DEFAULT 0      -- 账号语言的更新计数
);
```

秘书的老账号保留原编号，都小于 10001；新账号从 10001 开始，不会撞号。

`nickname_rev`、`language`、`language_rev` 由登录服务自己迁移添加，带默认值或可空，搬账号脚本不用写它们。

站长后台的用户名单按注册时间翻页，登录服务自己给 `users` 加索引 `idx_users_created_at (created_at, id)`，不改列。

两步验证不改 `users`，只新增 `user_totp`、`totp_recovery_codes` 两张表和 `auth_sessions.mfa_at` 列，由登录服务自己迁移。

## 13. 上线顺序

1. 登录服务和主页先上线，不影响现在的秘书和博客。
2. 博客单独切换：删掉登录、注册、找回密码、账号和协议页面，也删掉会话 Cookie 和所有调用秘书接口的代码，链接改到 curryxu.com。它现在没有要登录的功能，所以这次不接登录服务。
3. 切换窗口：先确认前两步都已上线并检查过，再搬账号、合并秘书的 PR、装新 App。

## 14. 本机联调

三个项目在本机一起跑时，只改配置里的地址，不另设「开发模式」开关：

- 登录服务配四项：自己的地址、秘书的地址、博客的地址、Cookie 的域。`iss`、来源名单、跨域和注销通知的地址都从前三个地址得出。
- 秘书和博客各配两项：自己的地址（校验 `Origin` 用）、登录服务的地址（默认 `https://curryxu.com`）。`iss`、公钥、登录页和续期的地址都从登录服务的地址得出。
- 主页和登录页在构建时写入同样的三个地址，用来校验 `next`。
- 本机的 Cookie 不写 `Domain`，也不带 `Secure`，其他属性不变。Cookie 不区分端口，所以三个本机地址能共用登录状态；但都要用 `localhost`，不要混用 `127.0.0.1`。
- 线上环境里，三个地址必须是 `https`，Cookie 的域必须是 `curryxu.com`，否则登录服务拒绝启动。

建议的本机地址：

| 项目 | 地址 |
|---|---|
| 主页和登录页 | `http://localhost:5174`，`/api` 转给登录服务（4000 端口） |
| 秘书网页 | `http://localhost:5173`，`/api` 转给秘书后端（3000 端口） |
| 博客 | `http://localhost:3001` |

登录服务「自己的地址」填主页的 `http://localhost:5174`，因为线上接口和页面也是同一个地址。秘书和博客取公钥、续期都会经过主页的开发服务器，所以联调时要先启动主页。
