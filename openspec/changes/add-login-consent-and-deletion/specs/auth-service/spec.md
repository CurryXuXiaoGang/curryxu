# Spec Delta

## ADDED Requirements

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
- **THEN** 恰好一个返回 `success`，另一个返回 401；秘书只对应收到一个事件编号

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
每次成功注销 MUST 同时记下一条发给秘书的通知，两者要么都发生要么都不发生。系统 MUST 立即发送，对方没有返回 2xx（含超时、连不上、重定向、404）时 MUST 一直重试直到成功：间隔从 30 秒起翻倍，最长不超过 1 小时。服务重启后 MUST 继续发送。

#### Scenario: 立即送达
- **GIVEN** 秘书接口可用
- **WHEN** 用户注销
- **THEN** 不等任何重试间隔，秘书收到一个请求体为空的 `POST /api/internal/account-events`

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
通知请求 MUST 带 `Authorization: Bearer` 令牌：RS256 签名、头带 `kid`、公钥在同一个公钥接口；声明为 `iss`（配置的自己的地址）、`aud=mysecretary-events`、`sub`（用户编号字符串）、`jti`（事件编号）、`type=account.deleted`、`iat`、`exp`，有效 300 秒。每次发送 MUST 重新签名且 `jti` 不变。登录服务 MUST NOT 把它当访问令牌接受。

#### Scenario: 秘书能校验
- **GIVEN** 一条通知第一次发送失败
- **WHEN** 重试发出
- **THEN** 两次令牌都能用公钥接口里同 `kid` 的公钥验签，`jti` 相同，第二次的 `iat` 晚于第一次，`exp - iat` 为 300

#### Scenario: 事件令牌不能当访问令牌
- **GIVEN** 一个未过期的通知令牌
- **WHEN** 用它请求 `POST /api/legal/agree`
- **THEN** 响应 401

### Requirement: 通知送达后删除记录
秘书返回 2xx 后，系统 MUST 立即删除这条通知记录；注销完成且通知送达后，登录库里 MUST NOT 再有该用户编号、昵称，以及注销前留下的邮箱。注销时还没处理完、或注销之后才发起的发码请求，会留下一行验证码记录，按验证码的保存期限清理（超过 24 小时，在每天的清理中删除）。

#### Scenario: 送达后不留记录
- **GIVEN** 一个用户注销
- **WHEN** 秘书返回 200
- **THEN** 登录库的任何表里都查不到这个用户编号和邮箱

#### Scenario: 送达前只留编号
- **GIVEN** 秘书接口不可用
- **WHEN** 用户注销后查看登录库
- **THEN** 只有通知记录带该用户编号，任何表里都没有该账号的邮箱和昵称

#### Scenario: 注销时有在途的发码请求
- **GIVEN** 已注册邮箱的重置密码发码请求还没处理完
- **WHEN** 账号注销并且通知送达，之后发码请求处理完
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

## RENAMED Requirements

- FROM: ### Requirement: 跨域访问只开放给续期与退出
- TO: ### Requirement: 跨域访问只开放给续期、退出与注销

## MODIFIED Requirements

### Requirement: 网页写请求的来源校验
不带 `X-Client: app` 的写请求 MUST 带名单内的 `Origin`，否则返回 403 且不产生任何作用。名单由配置的三个站地址得出：续期与退出接受三个站，注销接受自己的地址和秘书的地址，其余只接受自己的地址。App 请求 MUST NOT 检查 `Origin`。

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

### Requirement: 跨域访问只开放给续期、退出与注销
系统 MUST 只对续期、退出与注销返回跨域许可：允许携带凭证、回显名单内的具体来源、允许的请求头只有 `Content-Type`。每个接口的名单与来源校验相同。其他接口 MUST NOT 返回跨域许可头。

#### Scenario: 秘书站的预检
- **GIVEN** `Origin` 为 `https://mysecretary.curryxu.com`
- **WHEN** 对续期接口发预检请求
- **THEN** `Access-Control-Allow-Origin` 为该来源、`Access-Control-Allow-Credentials` 为 `true`、`Access-Control-Allow-Headers` 为 `Content-Type`

#### Scenario: 其他接口与名单外来源
- **GIVEN** 对登录接口的预检来自 `https://blog.curryxu.com`，或对续期接口的预检来自 `https://evil.example`
- **WHEN** 发预检
- **THEN** 响应没有 `Access-Control-Allow-Origin`

#### Scenario: 注销接口对秘书开放对博客关闭
- **GIVEN** 两个对注销接口的预检，分别来自 `https://mysecretary.curryxu.com` 与 `https://blog.curryxu.com`
- **WHEN** 发预检
- **THEN** 前者有上述三个跨域许可头，后者没有 `Access-Control-Allow-Origin`
