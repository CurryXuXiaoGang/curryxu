# auth-service Specification

## Purpose

登录服务为 curryxu.com、秘书、博客三个站和 App 提供统一的账号与会话：邮箱注册登录、重置密码、签发与续期令牌、提供公钥。只有它能签发令牌，其他站只凭公钥识别用户。

## Requirements

### Requirement: 发送邮箱验证码
系统 MUST 在访客以格式正确的邮箱和用途（`register` 或 `reset_password`）请求 `POST /api/auth/email/send-code` 时发出 6 位数字验证码邮件，返回 `resendAfterSeconds: 60`。邮件署名 MUST 为 curryxu.com，语言随 `Accept-Language`。响应与存储中 MUST NOT 出现验证码明文。

#### Scenario: 注册验证码发到规范化后的邮箱
- **GIVEN** 邮箱 `alice@example.com` 未注册
- **WHEN** 以邮箱「 Alice@Example.com 」、用途 `register` 请求发送
- **THEN** 响应为 2xx 且体为 `{"resendAfterSeconds":60}`，`alice@example.com` 收到一封标题为「【curryxu.com】验证码」、含 6 位数字的邮件

#### Scenario: 已注册邮箱申请注册验证码
- **GIVEN** `alice@example.com` 已注册
- **WHEN** 以用途 `register` 请求发送
- **THEN** 响应 409，`message` 为「该邮箱已注册」，没有邮件发出

#### Scenario: 重置用途不泄露邮箱是否注册
- **GIVEN** `nobody@example.com` 未注册，且发信正常
- **WHEN** 以用途 `reset_password` 请求发送
- **THEN** 响应的状态码与体和已注册邮箱时相同，但没有邮件发出

### Requirement: 验证码的有效期与发送次数限制
验证码 MUST 10 分钟内有效、最多尝试 5 次、只能用一次，新码发出后旧码作废。同一邮箱同一用途 MUST 间隔至少 60 秒且每小时至多 5 次，超限返回 429 与 `retryAfterSeconds`。任何校验失败 MUST 返回 400「验证码错误或已过期」。

#### Scenario: 60 秒内重复发送
- **GIVEN** 40 秒前向某邮箱发过注册验证码
- **WHEN** 再次请求发送
- **THEN** 响应 429，`retryAfterSeconds` 为 20，`message` 为「发送太频繁，请 20 秒后再试」

#### Scenario: 一小时内第 6 次
- **GIVEN** 某邮箱在过去一小时内已发过 5 次，最近一次在 60 秒以前
- **WHEN** 请求第 6 次
- **THEN** 响应 429，`message` 为「该邮箱发送验证码次数过多，请稍后再试」，`retryAfterSeconds` 为距最早一次满 1 小时的秒数

#### Scenario: 过期与次数用尽
- **GIVEN** 一个发出超过 10 分钟的验证码，或一个已经输错 5 次的验证码
- **WHEN** 用正确的数字提交注册
- **THEN** 响应 400「验证码错误或已过期」

### Requirement: 邮件发送失败可立即重试
发信失败时系统 MUST 返回 503「邮件发送失败，请稍后重试」，MUST NOT 计入冷却和每小时次数，MUST NOT 使之前的验证码失效。

#### Scenario: 失败后立即重试成功
- **GIVEN** 邮件服务本次返回错误
- **WHEN** 请求发送验证码，收到 503 后邮件服务恢复，立即再请求一次
- **THEN** 第二次响应 2xx 并收到邮件

#### Scenario: 旧验证码仍可用
- **GIVEN** 70 秒前成功收到过验证码
- **WHEN** 重新发送时邮件服务出错，随后用之前的验证码注册
- **THEN** 注册成功

### Requirement: 全站发信总量上限
系统 MUST 限制全站任意连续 24 小时内受理的验证码发送不超过配置的数量（默认 200）。达到上限后，`send-code` 对任何邮箱和用途 MUST 返回 503「邮件发送失败，请稍后重试」且不发邮件。计数 MUST 存在数据库里；发信失败的请求 MUST NOT 计入。

#### Scenario: 超出上限
- **GIVEN** 上限为默认值，过去 24 小时内已受理 200 次
- **WHEN** 请求第 201 次
- **THEN** 响应 503，`message` 为「邮件发送失败，请稍后重试」，没有邮件发出

#### Scenario: 已注册与未注册邮箱结果相同
- **GIVEN** 已达上限
- **WHEN** 分别用已注册和未注册的邮箱、两种用途请求发送
- **THEN** 四个响应的状态码与体完全相同，都是 503

#### Scenario: 重启后不清零
- **GIVEN** 已达上限
- **WHEN** 服务重启后再请求发送
- **THEN** 仍返回 503

#### Scenario: 上限可配置且随时间恢复
- **GIVEN** 上限配置为 2，已受理 2 次
- **WHEN** 最早一次满 24 小时后再请求
- **THEN** 响应 2xx

### Requirement: 邮箱验证码注册
系统 MUST 在访客向 `POST /api/auth/register` 提交正确的验证码、合规的密码与昵称、当前版本的 `termsVersion` 后创建账号并使其处于登录状态，记录同意的版本与时间。新账号编号从 10001 起。

#### Scenario: App 注册成功
- **GIVEN** `alice@example.com` 收到了注册验证码，请求带 `X-Client: app`
- **WHEN** 提交该验证码、密码 `abc12345`、昵称「 小艾 」、`termsVersion` 为当前版本号
- **THEN** 响应 2xx，体只含 `accessToken` 与 `refreshToken`，不带任何 Cookie；账号昵称为「小艾」

#### Scenario: 网页注册成功
- **GIVEN** 同上，但请求不带 `X-Client`，`Origin` 为 `https://curryxu.com`
- **WHEN** 提交注册
- **THEN** 响应体为 `{"status":"active"}`，下发 `cx_access` 与 `cx_refresh` 两个 Cookie，体里没有令牌

#### Scenario: 同一验证码并发提交
- **GIVEN** 一个有效的注册验证码
- **WHEN** 两个相同的注册请求同时到达
- **THEN** 恰好一个成功，账号只有一个

### Requirement: 注册输入校验
系统 MUST 在消耗验证码之前校验：邮箱格式、密码 8 到 64 位且含字母和数字、昵称 1 到 20 个字符且不含换行、`termsVersion` 等于当前版本。任一不符返回 400 与对应提示，不创建账号，验证码保持可用。

#### Scenario: 密码过短不消耗验证码
- **GIVEN** 一个有效的注册验证码
- **WHEN** 用密码 `abc1234` 提交
- **THEN** 响应 400「密码至少需要 8 位」，随后用 `abc12345` 和同一验证码注册成功

#### Scenario: 协议版本缺失或过期
- **GIVEN** 一个有效的注册验证码
- **WHEN** 不带 `termsVersion`，或带 `2026-01-01` 提交
- **THEN** 响应 400「请先阅读并同意最新版用户协议」，没有账号被创建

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

### Requirement: 用验证码重置密码
系统 MUST 在用户向 `POST /api/auth/password/reset` 提交正确的重置验证码和合规的新密码后更新密码，返回 `success`，不登录，并使该账号全部刷新令牌立即失效。

#### Scenario: 重置后旧会话失效
- **GIVEN** 用户在 App 和网页各有一个会话
- **WHEN** 用正确验证码把密码改为 `newpass123`
- **THEN** 响应体为 `{"success":true}` 且不带令牌和登录 Cookie；两个旧刷新令牌续期都返回 401；旧密码登录 401，新密码登录成功

#### Scenario: 用途不符或账号不存在
- **GIVEN** 一个注册用途的验证码，或一个未注册的邮箱
- **WHEN** 提交重置
- **THEN** 响应 400「验证码错误或已过期」

### Requirement: 两种客户端的令牌传递
带 `X-Client: app` 的请求 MUST 只从请求体读刷新令牌、只在 JSON 响应里给令牌，不读也不发 Cookie；不带该头的请求 MUST 只从 Cookie 读、只以 Cookie 发令牌，JSON 里不含令牌。

#### Scenario: App 请求忽略 Cookie
- **GIVEN** 请求带 `X-Client: app` 和一个有效的 `cx_refresh` Cookie，请求体没有 `refreshToken`
- **WHEN** 请求续期
- **THEN** 响应 401，且没有任何 `Set-Cookie`

#### Scenario: 网页请求忽略请求体里的令牌
- **GIVEN** 网页请求不带 Cookie，请求体里放了一个有效的 `refreshToken`
- **WHEN** 请求续期
- **THEN** 响应 401

### Requirement: 网页会话 Cookie 的属性
系统下发 `cx_access` MUST 带 `Path=/; HttpOnly; SameSite=Lax; Max-Age=900`；`cx_refresh` MUST 带 `Path=/api/auth; HttpOnly; SameSite=Strict; Max-Age=34560000`、不带 `Domain`，且只在登录或注册时下发。`cx_access` 的 `Domain` 取配置的 Cookie 域；自己的地址是 `https` 时两者带 `Secure`。会话失效时 MUST 清除两者；`terms_required` 时 MUST 保留 `cx_refresh`。

#### Scenario: 线上配置下登录
- **GIVEN** 自己的地址为 `https://curryxu.com`、Cookie 域为 `curryxu.com`
- **WHEN** 网页登录成功
- **THEN** `cx_access` 带 `Domain=curryxu.com`，两个 Cookie 都带 `Secure`，其余属性与上述一致

#### Scenario: 本机配置下登录
- **GIVEN** 自己的地址为 `http://localhost:5174`、没有配置 Cookie 域
- **WHEN** 网页登录成功
- **THEN** 两个 Cookie 都不带 `Domain` 和 `Secure`，其余属性不变

#### Scenario: 续期只重发访问令牌
- **GIVEN** 网页持有有效的 `cx_refresh`
- **WHEN** 请求续期
- **THEN** 只下发新的 `cx_access`，没有 `cx_refresh` 的 `Set-Cookie`

#### Scenario: 会话失效时清除
- **GIVEN** 网页持有一个已过期的 `cx_refresh`
- **WHEN** 请求续期
- **THEN** 响应 401，两个 Cookie 都以过期时间清除，清除时的 `Domain` 与 `Path` 与下发时一致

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

### Requirement: 公开签名公钥
系统 MUST 在 `GET /api/auth/jwks.json` 以 JWKS 提供当前签名公钥和所有配置中的备用公钥，各带 `kid`，MUST NOT 含私钥参数。

#### Scenario: 换密钥期间同时提供
- **GIVEN** 配置了一个新签名私钥和一个旧公钥
- **WHEN** 请求公钥接口
- **THEN** 返回两个 `kid` 不同的公钥，旧私钥签出的未过期令牌仍能用其中之一校验

#### Scenario: 不泄露私钥
- **GIVEN** 服务正常运行
- **WHEN** 请求公钥接口
- **THEN** 每个键只有 `kty`、`n`、`e`、`kid`、`use`、`alg`

### Requirement: 启动时校验密钥与配置
生产环境缺少签名私钥、验证码摘要密钥、回源密钥、发信配置或任一站点地址，或者任一地址不是 `https`、Cookie 域不是 `curryxu.com` 时，系统 MUST 拒绝启动并指出是哪一项。生产环境缺少 `DB_HOST`、`DB_NAME`、`DB_USER`、`DB_PASSWORD` 任一项时，服务和迁移命令 MUST 拒绝启动，日志只写变量名；本机运行时用默认值。`AUTH_ORIGIN_SECRETS` 的每个有效值 MUST 至少 32 个字符，否则系统 MUST 拒绝启动并指出是这一项。错误信息 MUST NOT 含密钥内容。仓库与镜像 MUST NOT 含私钥。未指明运行环境时按生产处理。

#### Scenario: 缺私钥拒绝启动
- **GIVEN** 运行环境为生产且未配置签名私钥
- **WHEN** 启动服务
- **THEN** 进程以非零状态退出，日志指出缺少该配置项

#### Scenario: 生产缺数据库配置拒绝启动
- **GIVEN** 运行环境为生产且未配置 `DB_HOST`
- **WHEN** 启动服务或执行迁移命令
- **THEN** 进程以非零状态退出，日志指出 `DB_HOST`，不含任何配置值

#### Scenario: 线上地址或 Cookie 域不对
- **GIVEN** 运行环境为生产，博客地址为 `http://blog.curryxu.com`，或 Cookie 域为 `example.com`
- **WHEN** 启动服务
- **THEN** 进程以非零状态退出，日志指出不合格的配置项

#### Scenario: 回源密钥过短
- **GIVEN** 运行环境为生产，`AUTH_ORIGIN_SECRETS` 里有一个值不足 32 个字符
- **WHEN** 启动服务
- **THEN** 进程以非零状态退出，日志指出 `AUTH_ORIGIN_SECRETS`，不含该值

#### Scenario: 本地环境自动生成临时密钥
- **GIVEN** 运行环境为本地且未配置签名私钥
- **WHEN** 启动服务
- **THEN** 服务启动成功，公钥接口返回一个公钥，日志提示使用的是临时密钥

### Requirement: 会话续期
系统 MUST 用有效的刷新令牌经 `POST /api/auth/refresh` 发新的访问令牌，并把会话有效期重置为 30 天；刷新令牌本身不更换。刷新令牌为至少 32 字节的随机串，服务端只存摘要。

#### Scenario: 并发续期都成功
- **GIVEN** 一个有效的刷新令牌
- **WHEN** 两个续期请求同时到达
- **THEN** 两个都返回 2xx；App 响应里的 `refreshToken` 与提交的相同

#### Scenario: 续期延长有效期
- **GIVEN** 会话签发后第 29 天续期过一次
- **WHEN** 第 58 天再续期
- **THEN** 响应 2xx

#### Scenario: 失效的会话
- **GIVEN** 刷新令牌超过 30 天未续期、已退出，或账号已封禁
- **WHEN** 请求续期
- **THEN** 响应 401

#### Scenario: 网页未同意新版协议
- **GIVEN** 账号同意的版本不是当前版本
- **WHEN** 网页请求续期，以及 App 用自己的刷新令牌请求续期
- **THEN** 网页得 401，`cx_access` 被清除、`cx_refresh` 保留；App 得 2xx

### Requirement: 退出登录
`POST /api/auth/logout` MUST 使提交的刷新令牌立即失效并返回 `success`；令牌缺失或无效也返回成功。网页请求 MUST 清除两个 Cookie。

#### Scenario: 退出后不能续期
- **GIVEN** 用户有两个会话
- **WHEN** 用其中一个退出
- **THEN** 该令牌续期返回 401，另一个仍可续期

#### Scenario: 无效令牌退出
- **GIVEN** 网页带着一个伪造的 `cx_refresh`
- **WHEN** 请求退出
- **THEN** 响应体为 `{"success":true}`，两个 Cookie 被清除

### Requirement: 查询当前会话状态
`GET /api/auth/session` MUST 按 `cx_refresh` 返回 `status`：`anonymous`、`active` 或 `terms_required`，后两种带 `user`（`id`、`email`、`nickname`）。查询 MUST NOT 延长会话。

#### Scenario: 已登录与需要同意协议
- **GIVEN** 两个有效会话，账号分别已同意当前版本与旧版本
- **WHEN** 分别查询
- **THEN** 分别得 `active` 与 `terms_required`，`user` 里是各自的编号、邮箱、昵称

#### Scenario: 未登录或会话失效
- **GIVEN** 请求没有 `cx_refresh`，或它已失效
- **WHEN** 查询
- **THEN** 体为 `{"status":"anonymous"}`；带了失效 Cookie 时两个 Cookie 被清除

#### Scenario: 查询不续命
- **GIVEN** 会话还有 1 天到期
- **WHEN** 查询会话状态，2 天后续期
- **THEN** 续期返回 401

### Requirement: 网页写请求的来源校验
不带 `X-Client: app` 的写请求 MUST 带名单内的 `Origin`，否则返回 403 且不产生任何作用；只认 Bearer 访问令牌的 `/api/auth/nickname/sync` 和 `/api/auth/language/sync` 除外。名单由配置的三个站地址得出：续期与退出接受三个站，注销接受自己的地址和秘书的地址，保存语言接受自己的地址和博客的地址，其余只接受自己的地址。App 请求 MUST NOT 检查 `Origin`。

#### Scenario: 子站可续期但不能登录
- **GIVEN** `Origin` 为配置的博客地址
- **WHEN** 分别请求续期（带有效 Cookie）与登录
- **THEN** 续期 2xx，登录 403

#### Scenario: 缺失或名单外的来源
- **GIVEN** 网页请求不带 `Origin`，或为 `https://evil.example`
- **WHEN** 请求退出
- **THEN** 响应 403，会话仍可续期

#### Scenario: 名单随配置变化
- **GIVEN** 按本机地址配置，博客地址为 `http://localhost:3001`
- **WHEN** 分别以 `Origin` `http://localhost:3001` 与 `https://blog.curryxu.com` 请求续期
- **THEN** 前者 2xx，后者 403

#### Scenario: App 不带 Origin
- **GIVEN** 请求带 `X-Client: app`、没有 `Origin`
- **WHEN** 以正确密码登录
- **THEN** 响应 2xx

#### Scenario: 博客不能注销账号
- **GIVEN** 网页持有效 `cx_refresh`，`Origin` 为配置的博客地址或 `https://evil.example`
- **WHEN** 请求注销
- **THEN** 响应 403，账号仍在

#### Scenario: 重新确认协议只接受自己的地址
- **GIVEN** `Origin` 为配置的秘书地址
- **WHEN** 请求网页确认协议接口
- **THEN** 响应 403，账号记录的版本不变

#### Scenario: 网页改昵称只接受自己的地址
- **GIVEN** 网页持有效 `cx_refresh`，`Origin` 为配置的博客地址或秘书地址
- **WHEN** 请求 `POST /api/auth/nickname`
- **THEN** 响应 403，昵称不变

#### Scenario: 秘书地址和其他网站不能保存语言
- **GIVEN** 网页持有效 `cx_refresh`，`Origin` 为配置的秘书地址或 `https://evil.example`
- **WHEN** 请求 `POST /api/auth/language`
- **THEN** 响应 403，账号语言不变

### Requirement: 跨域访问只开放给列明的接口
系统 MUST 只对续期、退出、注销、网页保存语言和登录状态查询返回跨域许可：允许携带凭证、回显名单内的具体来源、允许的请求头只有 `Content-Type`，登录状态查询只许 `GET`，其余只许 `POST`。前四个的名单与来源校验相同，状态查询只给博客地址。

#### Scenario: 秘书站的预检
- **GIVEN** `Origin` 为 `https://mysecretary.curryxu.com`
- **WHEN** 对续期接口发预检请求
- **THEN** `Access-Control-Allow-Origin` 为该来源、`Access-Control-Allow-Credentials` 为 `true`、`Access-Control-Allow-Headers` 为 `Content-Type`

#### Scenario: 其他接口与名单外来源
- **GIVEN** 对登录接口和 `/api/auth/language/sync` 的预检来自 `https://blog.curryxu.com`，或对续期接口的预检来自 `https://evil.example`
- **WHEN** 发预检
- **THEN** 响应没有 `Access-Control-Allow-Origin`

#### Scenario: 注销接口对秘书开放对博客关闭
- **GIVEN** 两个对注销接口的预检，分别来自 `https://mysecretary.curryxu.com` 与 `https://blog.curryxu.com`
- **WHEN** 发预检
- **THEN** 前者有上述三个跨域许可头，后者没有 `Access-Control-Allow-Origin`

#### Scenario: 博客的两个语言相关接口
- **GIVEN** `Origin` 为博客地址
- **WHEN** 对保存语言和登录状态查询发预检
- **THEN** 两者都有上述三个跨域许可头，`Access-Control-Allow-Methods` 依次为 `POST` 和 `GET`

#### Scenario: 秘书地址读不到登录状态
- **GIVEN** `Origin` 为秘书地址、`https://curryxu.com` 或 `https://evil.example`
- **WHEN** 查询登录状态
- **THEN** 响应没有 `Access-Control-Allow-Origin`

### Requirement: 按访客地址限流
发验证码、注册、登录、重置密码 MUST 合计按访客地址限每分钟 10 次，超出返回 429 与 `retryAfterSeconds`。被来源校验拒绝的请求 MUST NOT 占用额度；续期、退出与查询不受此限。

#### Scenario: 四个接口共用额度
- **GIVEN** 同一地址一分钟内已请求 10 次（四个接口混合）
- **WHEN** 第 11 次请求登录
- **THEN** 响应 429，`message` 为「请求太频繁，请稍后再试」，带 `retryAfterSeconds`

#### Scenario: 续期不受限，跨站请求不耗额度
- **GIVEN** 某地址被名单外来源的页面连续提交 20 次登录
- **WHEN** 该地址随后正常登录，并连续续期 20 次
- **THEN** 登录与续期都成功

### Requirement: 按 CloudFront 记录的地址识别访客
配置了回源密钥时，系统 MUST 取 `X-Forwarded-For` 从右往左数第二个地址作为访客地址；更靠左的内容 MUST NOT 改变计数对象。未配置回源密钥时（只允许本地环境）取实际连接地址。

#### Scenario: 不同访客分别计数
- **GIVEN** 请求带正确回源密钥，`X-Forwarded-For` 倒数第二项分别是两个访客地址
- **WHEN** 访客甲用满 10 次后访客乙请求
- **THEN** 访客乙不被限流

#### Scenario: 在前面追加伪造地址无效
- **GIVEN** 访客甲已用满 10 次
- **WHEN** 访客甲每次在 `X-Forwarded-For` 最左边加一个新地址再请求
- **THEN** 仍返回 429

### Requirement: 拒绝绕过 CloudFront 的请求
配置了回源密钥时，`/api` 下不带正确回源密钥的请求 MUST 返回 403 且不产生任何作用。健康检查接口 MUST NOT 要求回源密钥。

#### Scenario: 直连被拒绝
- **GIVEN** 服务配置了回源密钥
- **WHEN** 不带密钥或带错误密钥请求登录与公钥接口
- **THEN** 都返回 403，没有 `Set-Cookie`，也不占用限流额度

#### Scenario: 健康检查与换密钥
- **GIVEN** 配置了新旧两个回源密钥
- **WHEN** 分别带两个密钥请求公钥接口，并不带密钥请求 `/healthz`
- **THEN** 三个请求都返回 200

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

### Requirement: 响应不缓存
`/api` 下的所有响应 MUST 带 `Cache-Control: no-store`。

#### Scenario: 成功响应
- **GIVEN** 一次成功登录和一次公钥查询
- **WHEN** 查看响应头
- **THEN** 两者的 `Cache-Control` 都是 `no-store`

#### Scenario: 错误响应与协议接口
- **GIVEN** 一次 401 响应和一次协议查询
- **WHEN** 查看响应头
- **THEN** 都是 `no-store`

### Requirement: 日志不含敏感信息
系统日志 MUST 是结构化 JSON，MUST NOT 含密码、验证码、令牌、Cookie、邮箱地址或请求体。本地环境的假发信输出除外。

#### Scenario: 发信失败
- **GIVEN** 邮件服务返回的错误文字里带有收件邮箱
- **WHEN** 请求发送验证码
- **THEN** 日志记录了发信失败与错误类型，不含该邮箱和验证码

#### Scenario: 内部错误
- **GIVEN** 数据库在处理登录时报错
- **WHEN** 查看日志
- **THEN** 不含请求里的邮箱与密码

### Requirement: 健康检查
系统 MUST 提供 `GET /healthz`（只表示进程存活）与 `GET /readyz`（含数据库连通），无需认证。

#### Scenario: 正常
- **GIVEN** 服务与数据库都正常
- **WHEN** 请求两个接口
- **THEN** 都返回 200

#### Scenario: 数据库不可达
- **GIVEN** 数据库连接不上
- **WHEN** 请求两个接口
- **THEN** `/healthz` 为 200，`/readyz` 为 503

### Requirement: 账号表接收迁入的账号
账号表 MUST 与 docs/contracts/login.md §12 的结构一致，由显式迁移建立。按该结构写入的秘书老账号（编号小于 10001、原密码摘要）MUST 能直接用原密码登录。

#### Scenario: 迁入账号直接登录
- **GIVEN** 按 §12 插入一个编号 7、`password_hash` 为秘书格式的账号
- **WHEN** 用原密码登录
- **THEN** 登录成功，访问令牌的 `sub` 为 `"7"`

#### Scenario: 迁移后新账号编号与重复执行
- **GIVEN** 已插入编号 7 的账号
- **WHEN** 再次执行迁移，然后注册一个新账号
- **THEN** 迁移不改动任何数据，新账号编号为 10001

### Requirement: 过期数据每天清理
系统 MUST 每天清理一次过期数据：创建超过 24 小时的验证码记录和发信时间记录，以及 `expires_at` 早于当前时间的会话记录。未到期的数据 MUST NOT 被删除。

#### Scenario: 清理过期的三种数据
- **GIVEN** 存在创建超过 24 小时的验证码记录和发信时间记录，以及一个 `expires_at` 早于当前时间的会话
- **WHEN** 每天的清理执行
- **THEN** 这三条记录都被删除

#### Scenario: 保留未过期的数据
- **GIVEN** 存在创建不足 24 小时的验证码记录和发信时间记录，以及一个未到期的会话
- **WHEN** 每天的清理执行
- **THEN** 这些记录都还在，该会话仍可续期

### Requirement: 网页确认新版协议
系统 MUST 让持有效 `cx_refresh` 的网页请求经 `POST /api/auth/terms/agree` 提交当前版本号，记录该账号同意的版本与时间，返回 `success`。版本号缺失或不是当前版本 MUST 返回 400。没有有效会话 MUST 返回 401 并清除两个 Cookie。本接口 MUST NOT 延长会话或下发令牌。

#### Scenario: 同意后可以续期
- **GIVEN** 账号同意的是旧版本，网页持有效 `cx_refresh`
- **WHEN** 以当前版本号请求同意，再请求续期
- **THEN** 第一个响应体为 `{"success":true}` 且没有 `Set-Cookie`，续期返回 2xx 并下发 `cx_access`

#### Scenario: 版本号不对
- **GIVEN** 同上
- **WHEN** 提交 `2026-01-01`，或不带 `version`
- **THEN** 响应 400「请先阅读并同意最新版用户协议」，之后续期仍返回 401

#### Scenario: 没有有效会话
- **GIVEN** `cx_refresh` 缺失、过期、已退出，或请求带 `X-Client: app`
- **WHEN** 请求同意
- **THEN** 响应 401；网页请求的两个 Cookie 被清除，带 `X-Client: app` 的请求没有 `Set-Cookie`

#### Scenario: 同意不延长会话
- **GIVEN** 会话还有 1 天到期
- **WHEN** 请求同意，2 天后续期
- **THEN** 续期返回 401

### Requirement: App 确认新版协议
系统 MUST 让持有效访问令牌（Bearer）的 App 经 `POST /api/legal/agree` 提交当前版本号，记录该账号同意的版本与时间，返回 `success`。令牌缺失、签名不对、过期超过 30 秒、受众不是 `curryxu`，或账号已注销、已封禁，MUST 返回 401；版本号不对 MUST 返回 400。两种情况都不改数据。

#### Scenario: 同意后网页也视为已同意
- **GIVEN** 账号同意的是旧版本，App 持有访问令牌
- **WHEN** 带 `X-Client: app` 以当前版本号请求同意，再用网页密码登录
- **THEN** 同意返回 `{"success":true}`，网页登录返回 `{"status":"active"}`

#### Scenario: 令牌无效
- **GIVEN** 分别是不带令牌、签名错误、过期超过 30 秒、账号已注销后仍未过期的访问令牌
- **WHEN** 请求同意
- **THEN** 都返回 401

#### Scenario: 版本号不对
- **GIVEN** 有效的访问令牌
- **WHEN** 提交 `2026-01-01`
- **THEN** 响应 400「请先阅读并同意最新版用户协议」，账号记录的版本不变

#### Scenario: 重复同意
- **GIVEN** 账号已同意当前版本
- **WHEN** 再次提交当前版本号
- **THEN** 响应 `{"success":true}`，记录的同意时间不变

### Requirement: 注销账号
系统 MUST 让持有效刷新令牌的用户经 `POST /api/auth/account/delete` 注销账号：删除账号、它的全部会话和它邮箱的验证码，返回 `success`；网页请求 MUST 清除两个 Cookie。是否同意过当前版本协议 MUST NOT 影响注销。删除失败时 MUST 返回错误且什么都不删。

#### Scenario: App 注销
- **GIVEN** 用户在 App 和网页各有一个会话，邮箱上有一个未用的重置验证码
- **WHEN** App 带 `refreshToken` 请求注销
- **THEN** 响应体为 `{"success":true}`；两个刷新令牌续期都返回 401；原密码登录返回 401；该验证码重置密码返回 400

#### Scenario: 秘书网页注销
- **GIVEN** 网页持有效 `cx_refresh`，`Origin` 为 `https://mysecretary.curryxu.com`
- **WHEN** 请求注销
- **THEN** 响应体为 `{"success":true}`，两个 Cookie 被清除

#### Scenario: 未同意新版协议也能注销
- **GIVEN** 账号同意的是旧版本
- **WHEN** 网页请求注销
- **THEN** 响应体为 `{"success":true}`

#### Scenario: 只删除自己
- **GIVEN** 用户甲和用户乙各有会话
- **WHEN** 甲注销
- **THEN** 乙仍能续期和用原密码登录

#### Scenario: 删除中途失败
- **GIVEN** 删除过程中数据库报错
- **WHEN** 网页请求注销
- **THEN** 响应 500，没有清除 Cookie；账号、会话、验证码仍在，没有通知发出

### Requirement: 注销需要有效会话
刷新令牌缺失、无效、过期、已退出，或账号已封禁时，注销 MUST 返回 401 且不删任何数据；网页请求 MUST 清除两个 Cookie。访问令牌 MUST NOT 能用来注销。

#### Scenario: 只有访问令牌
- **GIVEN** 请求带有效访问令牌（Bearer 或 `cx_access`），没有刷新令牌
- **WHEN** 请求注销
- **THEN** 响应 401，账号仍能登录

#### Scenario: 会话已失效或账号已封禁
- **GIVEN** 已退出的刷新令牌，或已封禁账号的刷新令牌
- **WHEN** 请求注销
- **THEN** 响应 401，账号数据仍在

### Requirement: 注销与并发操作
同一账号的注销与其他请求同时发生时，账号 MUST 至多被删除一次，且注销返回成功后 MUST NOT 有任何刷新令牌还能续期、任何密码登录还能成功。

#### Scenario: 同时注销两次
- **GIVEN** 同一账号的两个会话
- **WHEN** 两个注销请求同时到达
- **THEN** 恰好一个返回 `success`，另一个返回 401；秘书和博客各只对应收到一个事件编号

#### Scenario: 注销时正在续期
- **GIVEN** 一个有效的刷新令牌
- **WHEN** 续期与注销同时到达
- **THEN** 注销成功；续期返回 2xx 或 401；注销返回后再续期一律 401

#### Scenario: 注销时正在登录
- **GIVEN** 一个账号
- **WHEN** 密码登录与注销同时到达
- **THEN** 注销成功；登录返回 2xx 或 401；注销返回后，登录拿到的刷新令牌续期返回 401

### Requirement: 注销后重新注册
账号注销后，同一邮箱 MUST 能重新注册；新账号 MUST 得到从未用过的新编号，并与旧账号的密码、昵称、协议记录、锁定状态和会话无关。

#### Scenario: 同一邮箱得到新编号
- **GIVEN** 编号 7 的账号已注销
- **WHEN** 用同一邮箱重新注册
- **THEN** 注册成功，访问令牌的 `sub` 不小于 `10001`

#### Scenario: 旧凭据无效
- **GIVEN** 账号注销后用同一邮箱以新密码重新注册
- **WHEN** 用旧密码登录，或用旧刷新令牌续期
- **THEN** 都返回 401

### Requirement: 注销通知不丢失
每次成功注销 MUST 同时给秘书和博客各记下一条通知（事件编号不同），注销和两条通知要么都发生要么都不发生。系统 MUST 立即发送，对方没有返回 2xx（含超时、连不上、重定向、404）时 MUST 一直重试直到成功：间隔从 30 秒起翻倍，最长不超过 1 小时。服务重启后 MUST 继续发送。

#### Scenario: 立即送达
- **GIVEN** 秘书和博客接口可用
- **WHEN** 用户注销
- **THEN** 不等任何重试间隔，秘书和博客各收到一个请求体为空的通知请求

#### Scenario: 接口上线前注销的补送到
- **GIVEN** 秘书接口返回 404，用户已注销三天
- **WHEN** 接口上线返回 200
- **THEN** 1 小时内秘书收到该通知并返回 200，之后不再发送

#### Scenario: 重定向和超时算失败
- **GIVEN** 秘书返回 302，或超过 5 秒不响应
- **WHEN** 发送通知
- **THEN** 30 秒后再发一次，事件编号不变

#### Scenario: 重启后继续
- **GIVEN** 一条未送达的通知
- **WHEN** 服务重启且到了重试时间
- **THEN** 秘书收到该通知

### Requirement: 通知令牌与访问令牌互不通用
通知请求 MUST 带 `Authorization: Bearer` 令牌：RS256 签名、头带 `kid`、公钥在同一个公钥接口；声明为 `iss`（配置的自己的地址）、`aud`（发给秘书为 `mysecretary-events`，发给博客为 `blog-events`）、`sub`（用户编号字符串）、`jti`（事件编号）、`type=account.deleted`、`iat`、`exp`，有效 300 秒。每次发送 MUST 重新签名且 `jti` 不变。登录服务 MUST NOT 把它当访问令牌接受。

#### Scenario: 秘书能校验
- **GIVEN** 一条通知第一次发送失败
- **WHEN** 重试发出
- **THEN** 两次令牌都能用公钥接口里同 `kid` 的公钥验签，`jti` 相同，第二次的 `iat` 晚于第一次，`exp - iat` 为 300

#### Scenario: 事件令牌不能当访问令牌
- **GIVEN** 一个未过期的通知令牌（受众为 `mysecretary-events` 或 `blog-events`）
- **WHEN** 用它请求 `POST /api/legal/agree`
- **THEN** 响应 401

### Requirement: 通知送达后删除记录
目标返回 2xx 后，系统 MUST 立即删除发给它的那条通知记录；注销完成且两条通知都送达后，登录库里 MUST NOT 再有该用户编号、昵称，以及注销前留下的邮箱。注销时还没处理完、或注销之后才发起的发码请求，会留下一行验证码记录，按验证码的保存期限清理（超过 24 小时，在每天的清理中删除）。

#### Scenario: 送达后不留记录
- **GIVEN** 一个用户注销
- **WHEN** 秘书和博客都返回 2xx
- **THEN** 登录库的任何表里都查不到这个用户编号和邮箱

#### Scenario: 送达前只留编号
- **GIVEN** 秘书和博客接口都不可用
- **WHEN** 用户注销后查看登录库
- **THEN** 只有通知记录带该用户编号，任何表里都没有该账号的邮箱和昵称

#### Scenario: 注销时有在途的发码请求
- **GIVEN** 已注册邮箱的重置密码发码请求还没处理完
- **WHEN** 账号注销并且两条通知都送达，之后发码请求处理完
- **THEN** 注销和发码都返回 200，登录库里带该邮箱的只有这一行验证码记录，没有该用户编号和昵称；超过 24 小时后执行每天的清理，这一行被删除

### Requirement: 通知长期失败可见
通知记下超过 1 小时仍未送达时，每次发送失败 MUST 写一行 JSON 错误日志，顶层字段 `event` 为 `account_event_stuck`，并带事件编号、目标、已尝试次数、已等待秒数和失败原因；MUST NOT 含令牌、邮箱、昵称、用户编号或对方的响应内容。

#### Scenario: 超过 1 小时
- **GIVEN** 一条通知一直发送失败
- **WHEN** 注销满 1 小时后的下一次发送失败
- **THEN** 日志多一行，按顶层字段解析得 `event` 等于 `account_event_stuck`，含上述字段

#### Scenario: 1 小时内不报
- **GIVEN** 同上
- **WHEN** 注销不满 1 小时内的发送失败
- **THEN** 没有 `event` 为 `account_event_stuck` 的日志

#### Scenario: 只有博客卡住
- **GIVEN** 秘书已返回 2xx，博客一直返回 500
- **WHEN** 注销满 1 小时后的下一次发送失败
- **THEN** 日志的 `target` 为 `blog`，没有 `target` 为 `mysecretary` 的卡住日志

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
从第一次输错起的 24 小时内，一个账号提交错误的验证码或恢复码累计 10 次后，系统 MUST 在窗口结束前拒绝一切验证码和恢复码，返回 429、`retryAfterSeconds` 和「验证码错误次数过多，请 24 小时后再试，或重置密码」。重置密码成功 MUST 清零。并发请求 MUST NOT 突破上限。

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

### Requirement: 网页修改昵称
持有效 `cx_refresh` 且已同意当前协议的网页请求经 `POST /api/auth/nickname` 提交昵称时，系统 MUST 按注册时的昵称规则校验并去掉首尾空白后保存。每写成功一次昵称修改次数 MUST 加 1（新昵称与原来相同也加），返回写完之后的 `nickname` 与 `nicknameRev`。本接口 MUST NOT 延长会话。

#### Scenario: 改昵称成功
- **GIVEN** alice 的昵称为「小艾」，修改次数 0
- **WHEN** 提交「 小明 」
- **THEN** 响应体为 `{"nickname":"小明","nicknameRev":1}`，随后续期得到的访问令牌里 `nickname` 为「小明」

#### Scenario: 同名再存一次
- **GIVEN** 昵称「小明」，修改次数 1
- **WHEN** 再提交「小明」
- **THEN** 响应体为 `{"nickname":"小明","nicknameRev":2}`

#### Scenario: 不合规的昵称
- **GIVEN** 同上
- **WHEN** 分别提交空白串、21 个字符、含换行的串、数字 5
- **THEN** 都返回 400 与昵称提示，昵称和修改次数不变；20 个字符的昵称返回 2xx

#### Scenario: 没有会话或协议过期
- **GIVEN** 一个请求没有有效 `cx_refresh`，另一个账号同意的是旧版协议
- **WHEN** 分别提交
- **THEN** 前者 401，后者 403，两个账号都不变

#### Scenario: 只改本人
- **GIVEN** alice 与 bob 都已登录
- **WHEN** alice 提交昵称，请求体里另带 bob 的用户编号和 `email`
- **THEN** 只有 alice 的昵称改变，bob 的账号和 alice 的邮箱不变

### Requirement: 凭访问令牌修改昵称
`POST /api/auth/nickname/sync` MUST 按 Bearer 访问令牌只修改该令牌用户的昵称。请求带 `ifRev` 时，仅当当前修改次数等于它才写入。每写成功一次修改次数 MUST 加 1（新昵称与原来相同也加）。响应为 `applied`、写完之后（未写时为当前）的 `nickname` 与 `nicknameRev`。账号已注销、已封禁或令牌无效 MUST 返回 401。本接口 MUST NOT 读取 Cookie，也不要求 `Origin`。

#### Scenario: 秘书代本人修改
- **GIVEN** 有效访问令牌，修改次数 1
- **WHEN** 不带 `Origin`、不带 `ifRev` 提交「阿明」
- **THEN** 响应 `applied` 为 true、`nicknameRev` 为 2，账号邮箱、密码摘要和协议记录不变

#### Scenario: 秘书提交相同的昵称
- **GIVEN** 有效访问令牌，昵称「阿明」，修改次数 2
- **WHEN** 不带 `ifRev` 再提交「阿明」
- **THEN** 响应 `applied` 为 true、`nickname` 为「阿明」、`nicknameRev` 为 3

#### Scenario: 条件不满足时不写
- **GIVEN** 修改次数为 1，昵称「小明」
- **WHEN** 带 `ifRev: 0` 提交「旧名」
- **THEN** 响应 2xx，体为 `{"applied":false,"nickname":"小明","nicknameRev":1}`

#### Scenario: 令牌无效或只带 Cookie
- **GIVEN** 分别是签名错误、过期超过 30 秒、受众为 `mysecretary-events` 或 `blog-events`、账号已注销的令牌，以及只带 `cx_access` Cookie 的请求
- **WHEN** 提交昵称
- **THEN** 都返回 401，没有账号被修改

### Requirement: 访问令牌带昵称修改次数
访问令牌 MUST 带整数声明 `nickname_rev`，值为签发时账号的昵称修改次数，从未改过为 0。

#### Scenario: 从未改过
- **GIVEN** 上线前就有的账号
- **WHEN** 登录拿到访问令牌
- **THEN** `nickname_rev` 为 0

#### Scenario: 改过之后续期
- **GIVEN** 昵称改过两次
- **WHEN** 用原刷新令牌续期
- **THEN** 新令牌的 `nickname_rev` 为 2，`nickname` 是最后一次的值

### Requirement: 会话状态带账号页资料
`GET /api/auth/session` 在 `active` 与 `terms_required` 时的 `user` MUST 另带本人的 `createdAt`、`passwordUpdatedAt`、`termsVersion`、`termsAgreedAt`、`nicknameRev`；没有值的字段为 null。时间为 ISO 8601 UTC 字符串。

#### Scenario: 改过密码的账号
- **GIVEN** 账号注册后重置过一次密码
- **WHEN** 查询会话
- **THEN** 五个字段与账号记录一致，`passwordUpdatedAt` 晚于 `createdAt`

#### Scenario: 从未改过密码
- **GIVEN** 刚注册的账号
- **WHEN** 查询会话
- **THEN** `passwordUpdatedAt` 为 null

#### Scenario: 未登录
- **WHEN** 没有 `cx_refresh` 时查询
- **THEN** 体为 `{"status":"anonymous"}`，不含上述任何字段

### Requirement: 网页保存账号语言
持有效 `cx_refresh` 且已同意当前协议的网页请求经 `POST /api/auth/language` 提交 `language`（`zh` 或 `en`）时，系统 MUST 只保存到本人账号并返回 `language`，MUST NOT 延长会话或下发令牌。来源 MUST 只接受自己的地址和博客的地址。保存成功记一条含账号编号、不含语言值的日志。

#### Scenario: 保存成功
- **GIVEN** alice 与 bob 都已登录，账号都没有语言
- **WHEN** alice 提交 `en`，请求体里另带 bob 的用户编号
- **THEN** 响应 `{"language":"en"}`，只有 alice 的账号语言为 `en`

#### Scenario: 不认识的值
- **GIVEN** alice 账号语言为 `en`
- **WHEN** 分别提交 `zh-CN`、`fr`、空串、数字、缺字段
- **THEN** 都返回 400，账号语言仍为 `en`

#### Scenario: 没有会话或协议过期
- **GIVEN** 分别是：没有有效 `cx_refresh`、带 `X-Client: app`、账号同意的是旧版协议、`Origin` 为秘书地址
- **WHEN** 提交 `zh`
- **THEN** 依次返回 401、401、403、403，没有账号被修改

#### Scenario: 从博客保存
- **GIVEN** `Origin` 为博客地址
- **WHEN** 分别以有效会话、没有会话、旧版协议的会话提交 `en`
- **THEN** 依次返回 200、401、403，三个响应的 `Access-Control-Allow-Origin` 都是博客地址

### Requirement: 会话状态带账号语言
`GET /api/auth/session` 在 `active` 与 `terms_required` 时的 `user` MUST 另带本人的 `language`：`zh`、`en`，没记过为 null。账号注销时该值 MUST 一并删除。

#### Scenario: 记过与没记过
- **GIVEN** alice 账号语言为 `en`，bob 没记过
- **WHEN** 分别查询会话
- **THEN** `user.language` 依次为 `en` 和 null

#### Scenario: 注销后重新注册
- **GIVEN** 账号语言为 `en` 的账号已注销
- **WHEN** 用同一邮箱重新注册后查询会话
- **THEN** `user.language` 为 null

### Requirement: 查询是否已登录和账号语言
`GET /api/auth/signed-in` MUST 按 `cx_refresh` 返回 200 和 `{"signedIn","language"}`：有效会话（含要重新同意协议的）`signedIn` 为 true，`language` 是账号语言或 null；否则为 false 和 null。带 `X-Client: app` 的请求 MUST NOT 读 Cookie，按没登录答。

#### Scenario: 已登录与要同意协议
- **GIVEN** 两个有效会话：alice 账号语言为 `en`，已同意当前协议；bob 没记过语言，同意的是旧版
- **WHEN** 分别查询
- **THEN** alice 得 `{"signedIn":true,"language":"en"}`，bob 得 `{"signedIn":true,"language":null}`

#### Scenario: 没有会话或会话失效
- **GIVEN** 分别是：没有 `cx_refresh`、会话已过期、账号已封禁、带 `X-Client: app` 且带有效 Cookie
- **WHEN** 查询
- **THEN** 都是 200 和 `{"signedIn":false,"language":null}`

### Requirement: 登录状态查询不留下作用
`GET /api/auth/signed-in` MUST NOT 写或清 Cookie、延长会话或记日志，响应 MUST 带 `Cache-Control: no-store`。

#### Scenario: 失效的 Cookie 保留
- **GIVEN** 请求带已失效的 `cx_refresh`
- **WHEN** 查询
- **THEN** 响应没有 `Set-Cookie`，`Cache-Control` 为 `no-store`，服务日志没有新增记录

#### Scenario: 查询不续命
- **GIVEN** 会话还有 1 天到期
- **WHEN** 查询一次，2 天后续期
- **THEN** 续期返回 401

### Requirement: 凭访问令牌保存账号语言
`POST /api/auth/language/sync` MUST 凭 `Authorization: Bearer` 访问令牌保存本人账号语言，返回 `applied`、`language`、`languageRev`。带 `ifRev` 时 MUST 只在当前计数等于它时写。MUST NOT 读 Cookie、查 `Origin`、开跨域或看协议版本。

#### Scenario: 直接写与条件写
- **GIVEN** alice 同意的是旧版协议，账号没记过语言（计数 0）
- **WHEN** 带她的令牌提交 `{"language":"en","ifRev":0}`，再提交 `{"language":"zh","ifRev":0}`
- **THEN** 依次返回 `{"applied":true,"language":"en","languageRev":1}` 和 `{"applied":false,"language":"en","languageRev":1}`

#### Scenario: 按顺序拒绝
- **GIVEN** 分别是：只带 Cookie 没有令牌、令牌已过期、账号已注销；有效令牌提交 `fr`；有效令牌提交 `ifRev` 为 `null`、`"1"`、`-1`、`1.5`
- **WHEN** 请求
- **THEN** 前三种返回 401「token 无效或已过期」，其余返回 400「请求格式不正确」，没有账号被修改

### Requirement: 账号语言的更新计数
每个账号 MUST 有非负整数的语言更新计数，没选过语言时为 0。经网页接口或凭访问令牌的接口每写成功一次 MUST 加 1（写同样的值也加）。

#### Scenario: 已有语言的账号
- **GIVEN** 上线前账号语言为 `en` 的 alice 和没记过的 bob
- **WHEN** 数据库迁移完成
- **THEN** alice 的计数为 1，bob 的为 0

#### Scenario: 两个接口和同样的值
- **GIVEN** alice 账号语言为 `en`，计数为 1
- **WHEN** 经网页接口再提交 `en`，之后带她的访问令牌经 `language/sync` 提交 `zh`
- **THEN** 计数依次为 2 和 3

### Requirement: 访问令牌带账号语言
访问令牌 MUST 总是带非负整数声明 `language_rev`（账号语言的更新计数）；账号有语言时另带 `language`（`zh` 或 `en`），没有时 MUST NOT 带。

#### Scenario: 记过语言
- **GIVEN** alice 账号语言为 `en`，计数为 2
- **WHEN** 续期拿到访问令牌
- **THEN** 声明 `language` 为 `en`，`language_rev` 为 2

#### Scenario: 没记过语言
- **GIVEN** 刚注册的账号
- **WHEN** 查看它的访问令牌
- **THEN** `language_rev` 为 0，没有 `language`

### Requirement: 按目标发送账号事件
通知 MUST 按记录的目标发送：`mysecretary` 发到秘书地址的 `/api/internal/account-events`，`blog` 发到博客地址的 `/api/v1/internal/account-events`。各条通知 MUST 各自发送和重试，一条失败或超时不影响另一条。目标不认识时 MUST NOT 发送，按发送失败处理。

#### Scenario: 地址与受众
- **GIVEN** 两个接口可用
- **WHEN** 用户注销
- **THEN** 秘书地址收到受众 `mysecretary-events` 的令牌，博客地址收到受众 `blog-events` 的令牌，两个令牌的 `sub` 都是该用户，`jti` 不同

#### Scenario: 一边失败一边成功
- **GIVEN** 博客返回 500，秘书返回 204
- **WHEN** 发送通知
- **THEN** 秘书那条被删除；博客那条保留，30 秒后以同一 `jti` 重发，秘书不再收到

#### Scenario: 一边超时
- **GIVEN** 秘书超过 5 秒不响应，博客返回 204
- **WHEN** 发送通知
- **THEN** 博客那条被删除，秘书那条记一次失败并重试

#### Scenario: 不认识的目标
- **GIVEN** 库里一条目标不认识的到期通知，以及一条发给博客的到期通知
- **WHEN** 扫描
- **THEN** 前者不发出任何请求、记一次失败并按退避重试（超过 1 小时照常记卡住日志），后者照常送达

### Requirement: 会话查询标出站点所有者
`GET /api/auth/session` 已登录且账号就是部署时指定的站点所有者时 MUST 另返回 `owner: true`。其他任何情况 MUST NOT 出现 `owner` 字段，回复与没有这项功能时逐字相同。这个字段 MUST NOT 用于后台接口的准入判断。

#### Scenario: 所有者
- **GIVEN** 部署时指定了所有者
- **WHEN** 所有者查询会话状态（过没过两步验证、是否需要同意协议都一样）
- **THEN** 回复里 `owner` 为 `true`

#### Scenario: 别人与没有配置
- **GIVEN** 普通用户、没登录的人；或部署时没有指定所有者
- **WHEN** 查询会话状态
- **THEN** 回复里没有 `owner` 这个字段
