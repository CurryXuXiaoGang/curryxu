# Spec Delta

## ADDED Requirements

### Requirement: 网页保存账号语言
持有效 `cx_refresh` 且已同意当前协议的网页请求经 `POST /api/auth/language` 提交 `language`（`zh` 或 `en`）时，系统 MUST 只保存到本人账号并返回 `language`，MUST NOT 延长会话或下发令牌。保存成功记一条含账号编号、不含语言值的日志。

#### Scenario: 保存成功
- **GIVEN** alice 与 bob 都已登录，账号都没有语言
- **WHEN** alice 提交 `en`，请求体里另带 bob 的用户编号
- **THEN** 响应 `{"language":"en"}`，只有 alice 的账号语言为 `en`

#### Scenario: 不认识的值
- **GIVEN** alice 账号语言为 `en`
- **WHEN** 分别提交 `zh-CN`、`fr`、空串、数字、缺字段
- **THEN** 都返回 400，账号语言仍为 `en`

#### Scenario: 没有会话或协议过期
- **GIVEN** 分别是：没有有效 `cx_refresh`、带 `X-Client: app`、账号同意的是旧版协议、`Origin` 为博客地址
- **WHEN** 提交 `zh`
- **THEN** 依次返回 401、401、403、403，没有账号被修改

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
