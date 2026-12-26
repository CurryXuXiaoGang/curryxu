# Spec Delta

## MODIFIED Requirements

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
