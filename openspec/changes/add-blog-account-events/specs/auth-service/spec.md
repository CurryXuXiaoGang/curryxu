# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
