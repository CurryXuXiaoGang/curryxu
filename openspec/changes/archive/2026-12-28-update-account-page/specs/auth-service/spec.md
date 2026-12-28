# Spec Delta

## ADDED Requirements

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
- **GIVEN** 分别是签名错误、过期超过 30 秒、受众为 `mysecretary-events`、账号已注销的令牌，以及只带 `cx_access` Cookie 的请求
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

## MODIFIED Requirements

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

### Requirement: 网页写请求的来源校验
不带 `X-Client: app` 的写请求 MUST 带名单内的 `Origin`，否则返回 403 且不产生任何作用；只认 Bearer 访问令牌的 `/api/auth/nickname/sync` 除外。名单由配置的三个站地址得出：续期与退出接受三个站，注销接受自己的地址和秘书的地址，其余只接受自己的地址。App 请求 MUST NOT 检查 `Origin`。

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
