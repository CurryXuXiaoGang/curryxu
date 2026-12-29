# Spec Delta

## ADDED Requirements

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

## RENAMED Requirements

- FROM: `### Requirement: 跨域访问只开放给续期、退出与注销`
- TO: `### Requirement: 跨域访问只开放给列明的接口`

## MODIFIED Requirements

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
