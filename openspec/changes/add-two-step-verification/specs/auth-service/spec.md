# Spec Delta

## ADDED Requirements

### Requirement: 开启两步验证
系统 MUST 让持有效网页会话的账号本人先凭当前密码取得一个验证器密钥，再提交由它算出的 6 位验证码（TOTP，30 秒一换）后开启两步验证；开启时返回 10 个恢复码且只返回这一次。提交验证码之前两步验证 MUST NOT 生效；密钥 10 分钟内未确认即作废，超过 24 小时的未确认记录由每天一次的清理删除。所有账号都可以开启。

#### Scenario: 开启成功
- **GIVEN** alice 未开启，网页会话有效
- **WHEN** 凭正确密码取得密钥，再提交该密钥当前的验证码
- **THEN** 响应含 10 个互不相同的恢复码，状态查询为已开启

#### Scenario: 密码错误或未确认
- **GIVEN** alice 未开启
- **WHEN** 用错误密码请求密钥，或取得密钥后提交错误的验证码
- **THEN** 响应 400（分别为「密码错误」「验证码错误或已用过」），之后只凭邮箱和密码仍能登录

#### Scenario: 超过 10 分钟或已开启
- **GIVEN** 密钥取得已超过 10 分钟，或账号已开启
- **WHEN** 分别提交验证码、再次请求密钥
- **THEN** 分别得 400 与 409，原有设置不变

#### Scenario: 清理未确认的密钥
- **GIVEN** 一条 25 小时前取得、没有确认的密钥，和一个已开启的账号
- **WHEN** 每天一次的清理运行
- **THEN** 前者的记录被删除，后者的密钥和恢复码保留

### Requirement: 两步验证管理只给本人的网页会话
查询、开启、关闭两步验证与换恢复码 MUST 只接受本站网页的有效会话。没有有效会话或带 `X-Client: app` 时 MUST 返回 401 且不透露任何账号信息；来源不是登录服务自己地址的写请求 MUST 返回 403。

#### Scenario: 未登录
- **GIVEN** 请求没有 `cx_refresh`，或只带访问令牌
- **WHEN** 请求任一两步验证管理接口
- **THEN** 响应 401，体只含 `statusCode` 与 `message`

#### Scenario: 子站来源
- **GIVEN** 网页持有效会话，`Origin` 为配置的博客地址
- **WHEN** 请求关闭两步验证
- **THEN** 响应 403，两步验证仍为开启

#### Scenario: 只能操作自己
- **GIVEN** 甲和乙都开启了两步验证
- **WHEN** 甲凭自己的会话查询状态并关闭
- **THEN** 只返回和改动甲的设置，乙仍为开启

### Requirement: 开启后登录需要验证码
开启两步验证的账号，`POST /api/auth/login` 在密码正确时 MUST 另要求 `code`（当前验证码或一个未用过的恢复码）。缺少或错误时 MUST 返回 401、体带 `mfaRequired: true`，不建会话、不发令牌和 Cookie。密码错误时的响应 MUST 与未开启的账号完全相同。

#### Scenario: 缺验证码
- **GIVEN** alice 已开启
- **WHEN** 只提交正确的邮箱和密码
- **THEN** 响应 401，体含 `mfaRequired: true`，没有 `Set-Cookie`、没有令牌

#### Scenario: 带正确验证码
- **GIVEN** alice 已开启
- **WHEN** 同时提交当前验证码
- **THEN** 登录成功，返回形式与未开启的账号相同

#### Scenario: 密码错误不泄露
- **GIVEN** alice 已开启
- **WHEN** 提交错误密码和正确验证码
- **THEN** 响应 401「邮箱或密码错误」，体里没有 `mfaRequired`

### Requirement: 旧版 App 把验证码接在密码后面
开启两步验证的账号，带 `X-Client: app` 的登录请求没有 `code` 时，系统 MUST 接受「密码后直接接 6 位验证码」的写法，视为通过两步验证。只给了正确密码时 MUST 返回 401，`message` 为「请把验证器里的 6 位验证码直接接在密码后面再登录」。网页请求 MUST NOT 接受这种写法。

#### Scenario: App 拼接登录
- **GIVEN** alice 已开启，密码 abc12345，当前验证码 246810
- **WHEN** App 以密码 `abc12345246810` 登录
- **THEN** 返回 `accessToken` 与 `refreshToken`，访问令牌的 `amr` 含 `mfa`

#### Scenario: App 只给密码
- **GIVEN** 同上
- **WHEN** App 以密码 `abc12345` 登录
- **THEN** 响应 401，`message` 为上述提示，没有令牌

#### Scenario: 网页拼接与未开启账号
- **GIVEN** 网页对已开启账号提交拼接写法，或 App 对未开启账号提交拼接写法
- **WHEN** 登录
- **THEN** 都返回 401「邮箱或密码错误」

### Requirement: 同一个验证码只能用一次
系统 MUST 接受当前及前后各一个 30 秒时段的验证码；一个账号成功用过某个时段的验证码后，该时段及更早时段的验证码 MUST NOT 再被任何操作接受，并发提交时至多一个成功。

#### Scenario: 重放
- **GIVEN** alice 刚用验证码 C 登录成功
- **WHEN** 30 秒内再用 C 登录
- **THEN** 响应 401，`message` 为「验证码错误或已用过」

#### Scenario: 并发提交与时间偏差
- **GIVEN** 两个带同一验证码的登录请求，另有一个早 90 秒时段的验证码
- **WHEN** 前两个同时到达，随后提交旧验证码
- **THEN** 恰好一个成功，旧验证码返回 401

### Requirement: 验证码试错次数限制
从第一次输错起的 24 小时内，一个账号提交错误的验证码或恢复码累计 10 次后，系统 MUST 在窗口结束前拒绝一切验证码和恢复码，返回 429、`retryAfterSeconds` 和「验证码错误次数过多，请 24 小时后再试」。重置密码成功 MUST 清零。并发请求 MUST NOT 突破上限。

#### Scenario: 第 11 次
- **GIVEN** 从第一次输错起的 24 小时内已错 10 次（跨多次锁定）
- **WHEN** 账号未锁定时用正确密码和正确验证码登录
- **THEN** 响应 429，`retryAfterSeconds` 不超过 86400

#### Scenario: 重置密码后恢复
- **GIVEN** 同上
- **WHEN** 重置密码后用新密码和正确验证码登录
- **THEN** 登录成功

### Requirement: 恢复码
每个恢复码 MUST 只能用一次，可在登录和关闭两步验证时代替验证码，大小写和连字符不影响匹配；系统只存摘要。账号本人凭密码和当前验证码 MUST 能换一组新的 10 个，旧的全部作废。状态查询 MUST 返回剩余个数。

#### Scenario: 恢复码登录一次
- **GIVEN** alice 有 10 个恢复码
- **WHEN** 用其中一个登录，再用同一个登录
- **THEN** 第一次成功、剩余 9 个，第二次 401

#### Scenario: 换一组
- **GIVEN** alice 的恢复码只剩 1 个或已用完
- **WHEN** 凭密码和当前验证码换新
- **THEN** 得到 10 个新码，旧码登录返回 401

#### Scenario: 恢复码不能用来换码
- **GIVEN** alice 已开启
- **WHEN** 用恢复码代替验证码请求换新
- **THEN** 响应 400，原有恢复码仍有效

### Requirement: 关闭两步验证
账号本人凭当前密码加验证码或恢复码 MUST 能关闭两步验证；关闭后密钥与恢复码删除，该账号所有会话此后签发的访问令牌 MUST NOT 带 `mfa`。

#### Scenario: 关闭成功
- **GIVEN** alice 已开启，有两个通过两步验证的会话
- **WHEN** 凭密码和验证码关闭，两个会话再续期
- **THEN** 两个新访问令牌都没有 `amr`；只凭密码即可登录

#### Scenario: 凭据不对
- **GIVEN** alice 已开启
- **WHEN** 只给密码、只给验证码，或任一错误时请求关闭
- **THEN** 响应 400，两步验证仍开启

### Requirement: 两步验证状态跟随会话
只有经验证码或恢复码登录的会话，以及本人在其中完成开启的那个会话，MUST 视为通过两步验证，续期后保持。开启之前已有的其他会话 MUST 继续可用但视为未通过。`GET /api/auth/session` 在已登录时 MUST 另返回布尔值 `totpEnabled` 与 `mfa`。

#### Scenario: 旧会话不掉线也不算通过
- **GIVEN** alice 在 App 和网页各有会话，在网页开启两步验证
- **WHEN** 两边续期
- **THEN** 都成功；网页的访问令牌含 `mfa`，App 的没有 `amr`

#### Scenario: 续期后保持
- **GIVEN** 通过两步验证登录的会话
- **WHEN** 续期 3 次，并查询会话状态
- **THEN** 每个访问令牌都含 `mfa`，状态里 `totpEnabled` 与 `mfa` 为 `true`

#### Scenario: 关闭后重开
- **GIVEN** 会话 S 曾通过，之后两步验证被关闭又重新开启（在另一个会话）
- **WHEN** S 续期
- **THEN** 访问令牌没有 `amr`

### Requirement: 重置密码与注销不绕过两步验证
重置密码 MUST NOT 关闭两步验证，且照旧使全部会话失效。注销账号 MUST 删除验证器密钥和恢复码；注销仍只需有效刷新令牌。

#### Scenario: 重置后仍要验证码
- **GIVEN** alice 已开启
- **WHEN** 用邮箱验证码重置密码后只凭新密码登录
- **THEN** 响应 401 且 `mfaRequired: true`；重置前的会话续期返回 401

#### Scenario: 注销删干净
- **GIVEN** alice 已开启
- **WHEN** 注销账号后用同一邮箱重新注册
- **THEN** 新账号未开启；库里没有旧账号的密钥和恢复码

### Requirement: 验证器密钥加密存放
验证器密钥 MUST 加密存放，加密用的密钥不在数据库里，一个账号的密文换到另一账号下 MUST 无法解开。生产环境缺少加密密钥或长度不对时 MUST 拒绝启动，日志只写变量名。

#### Scenario: 库里看不到明文
- **GIVEN** alice 已开启
- **WHEN** 查看登录库
- **THEN** 任何列都不含密钥明文和恢复码明文

#### Scenario: 缺密钥或密文被挪用
- **GIVEN** 生产环境未配置加密密钥，或乙的记录里放了甲的密文
- **WHEN** 分别启动服务、乙提交验证码
- **THEN** 前者非零退出并指出变量名；后者不通过

### Requirement: 两步验证操作记入日志
开启、关闭、换恢复码、使用恢复码、验证码错误、达到试错上限和运维清除 MUST 各写一行 JSON 日志，含事件名与账号编号，MUST NOT 含密码、验证码、恢复码、密钥、邮箱。

#### Scenario: 开启与关闭
- **GIVEN** 日志被收集
- **WHEN** alice 开启后再关闭
- **THEN** 各有一行对应事件，带账号编号，不含上述敏感内容

#### Scenario: 试错
- **GIVEN** alice 已开启
- **WHEN** 连续提交错误验证码直到达到上限
- **THEN** 有错误与达到上限的日志行，不含提交过的数字

### Requirement: 运维清除两步验证
系统 MUST 提供只有能操作生产环境的人可运行的命令，按邮箱指定一个账号，删除它的密钥与恢复码并使它的全部会话失效。MUST NOT 有任何网络接口能做到这件事。

#### Scenario: 找回账号
- **GIVEN** owner 的验证器和恢复码都丢了
- **WHEN** 对 owner 邮箱运行清除命令
- **THEN** 只凭密码即可登录，旧会话续期返回 401，其他账号不变

#### Scenario: 账号不存在
- **GIVEN** 指定的邮箱没有账号
- **WHEN** 运行命令
- **THEN** 命令以非零状态退出，不改任何数据

## MODIFIED Requirements

### Requirement: 邮箱密码登录
系统 MUST 让账号状态正常的用户以邮箱和密码经 `POST /api/auth/login` 登录；开启了两步验证的账号另按「开启后登录需要验证码」处理。邮箱不存在、密码错误、账号被封禁 MUST 返回同一个 401「邮箱或密码错误」。网页登录时账号同意的协议版本不是当前版本的，MUST 返回 `status: terms_required` 且只下发 `cx_refresh`。

#### Scenario: 网页登录成功
- **GIVEN** 账号已同意当前版本协议，请求来自 `https://curryxu.com`
- **WHEN** 以邮箱「 ALICE@example.com 」和正确密码登录
- **THEN** 响应体为 `{"status":"active"}`，下发两个 Cookie

#### Scenario: 网页登录需重新同意协议
- **GIVEN** 账号同意的版本是 `2026-01-01`
- **WHEN** 网页以正确密码登录
- **THEN** 响应体为 `{"status":"terms_required"}`，下发 `cx_refresh`，清除 `cx_access`

#### Scenario: App 登录不受协议版本影响
- **GIVEN** 账号同意的版本是 `2026-01-01`
- **WHEN** 带 `X-Client: app` 登录
- **THEN** 响应体含 `accessToken` 与 `refreshToken`

#### Scenario: 失败时不区分原因
- **GIVEN** 三个请求：邮箱不存在、密码错误、账号已封禁
- **WHEN** 分别登录
- **THEN** 都是 401「邮箱或密码错误」

### Requirement: 连续输错密码后锁定
同一账号连续认证失败 5 次（密码、验证码或恢复码错误，含两步验证管理接口里的）后系统 MUST 锁定 15 分钟：期间即使凭据正确也返回 429 与 `retryAfterSeconds`。完整登录成功或重置密码 MUST 清零计数；只给对密码、没给验证码 MUST NOT 清零。

#### Scenario: 第 5 次后锁定
- **GIVEN** 账号连续输错 5 次
- **WHEN** 立即用正确密码登录
- **THEN** 响应 429，`retryAfterSeconds` 在 1 到 900 之间，`message` 为「登录失败次数过多，账号已临时锁定，请 15 分钟后再试」

#### Scenario: 4 次不锁，锁定期满可再登录
- **GIVEN** 账号连续输错 4 次，或锁定已超过 15 分钟
- **WHEN** 用正确密码登录
- **THEN** 登录成功

#### Scenario: 不带验证码的请求不能清零
- **GIVEN** 已开启两步验证的账号已错 4 次
- **WHEN** 只用正确密码请求一次，再提交错误验证码
- **THEN** 账号被锁定

### Requirement: 访问令牌的格式
访问令牌 MUST 是 RS256 签名的 JWT，头带 `kid`，有效期 900 秒，声明为 `iss`（配置的自己的地址，线上即 `https://curryxu.com`）、`aud=curryxu`、`sub`（字符串形式的用户编号）、`iat`、`exp`，有昵称的账号另带 `nickname`。通过两步验证的会话签发的令牌另带 `amr`，值为 `["pwd","otp","mfa"]`；其他令牌 MUST NOT 带 `amr`。

#### Scenario: 用公钥可校验
- **GIVEN** 一次成功登录拿到访问令牌
- **WHEN** 用公钥接口里 `kid` 相同的公钥校验
- **THEN** 签名通过，`alg` 为 `RS256`，`exp - iat` 为 900，`sub` 为该账号编号的字符串

#### Scenario: 没有昵称的账号
- **GIVEN** 账号昵称为空
- **WHEN** 签发访问令牌
- **THEN** 声明里没有 `nickname`

#### Scenario: 两步验证声明
- **GIVEN** 一个带验证码登录的账号和一个未开启的账号
- **WHEN** 查看两者的访问令牌
- **THEN** 前者 `amr` 为 `["pwd","otp","mfa"]`，后者没有 `amr`

### Requirement: 错误格式与语言
`/api` 的所有错误响应 MUST 为 `{statusCode, message}`，429 时另有 `retryAfterSeconds`，登录缺少或给错验证码时另有 `mfaRequired: true`；`message` 是一个字符串，按 `Accept-Language` 返回中文或英文，默认中文，MUST NOT 含内部错误细节。

#### Scenario: 英文提示
- **GIVEN** 请求头 `Accept-Language: en`
- **WHEN** 用错误密码登录
- **THEN** 体为 `{"statusCode":401,"message":"Incorrect email or password"}`

#### Scenario: 无法解析的请求与内部错误
- **GIVEN** 请求体不是合法 JSON，或数据库不可用
- **WHEN** 请求登录
- **THEN** 分别返回 400「请求格式不正确」与 500「服务暂时不可用，请稍后再试」，体里没有其他字段
