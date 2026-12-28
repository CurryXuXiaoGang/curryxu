# Spec Delta

## ADDED Requirements

### Requirement: 登录时输入验证码
认证服务要求验证码时，登录页 MUST 保留邮箱和密码，显示「验证码」输入框（说明可填恢复码）并聚焦，用户提交后带上它重新登录；验证码错误时在按钮旁提示原因，可重试。

#### Scenario: 两步登录
- **GIVEN** alice 已开启两步验证
- **WHEN** 在 /login 提交邮箱密码，再填当前验证码提交
- **THEN** 出现验证码框时页面不跳转；提交后按「登录后的去向」跳转

#### Scenario: 验证码错误
- **GIVEN** 验证码框已出现
- **WHEN** 提交错误的验证码
- **THEN** 按钮旁显示「验证码错误或已用过」，邮箱、密码保留

#### Scenario: 英文界面
- **GIVEN** 浏览器语言为 en-US
- **WHEN** 走到验证码这一步
- **THEN** 标签、按钮和错误提示都是英文

### Requirement: 按要求重新做两步验证
打开 `/login?mfa=1&next=…` 时，仅当当前会话已通过两步验证才 MUST 自动跳去 next；否则账号已开启时显示登录表单，未开启时提示「需要先开启两步验证」并给出账号页链接，MUST NOT 自动跳转。

#### Scenario: 旧会话被要求验证
- **GIVEN** 用户的会话未通过两步验证，账号已开启
- **WHEN** 打开带 `mfa=1` 和博客 next 的登录页
- **THEN** 显示登录表单；带验证码登录后跳回博客

#### Scenario: 已通过
- **GIVEN** 会话已通过两步验证
- **WHEN** 打开同一地址
- **THEN** 续期后直接跳到 next

#### Scenario: 账号未开启
- **GIVEN** 已登录但未开启两步验证
- **WHEN** 打开同一地址
- **THEN** 停在本页显示提示和「账号」链接

### Requirement: 账号页开启两步验证
账号页 MUST 显示两步验证状态；开启流程依次为输入密码、显示二维码与可复制的密钥、输入验证码、显示 10 个恢复码。二维码 MUST 在浏览器内生成。离开恢复码页面前 MUST 要求用户确认「我已保存」。旧版 App 的登录写法 MUST 在开启流程里说明。

#### Scenario: 开启
- **GIVEN** 未开启的用户位于 /account
- **WHEN** 输入密码、用验证器扫码、输入验证码
- **THEN** 显示 10 个恢复码和「复制」按钮；确认后状态为「已开启」

#### Scenario: 密码错误与刷新
- **GIVEN** 开启流程中
- **WHEN** 输错密码，或在恢复码页刷新
- **THEN** 前者提示「密码错误」停在原步；后者状态为已开启，恢复码不再显示

### Requirement: 账号页关闭两步验证与换恢复码
已开启时账号页 MUST 显示剩余恢复码个数，提供「关闭两步验证」和「重新生成恢复码」，两者都要输入密码和验证码后才发请求；剩余 2 个及以下时 MUST 提示重新生成。

#### Scenario: 关闭
- **GIVEN** 已开启
- **WHEN** 输入密码和验证码确认关闭
- **THEN** 状态变为「未开启」

#### Scenario: 快用完
- **GIVEN** 恢复码剩 2 个
- **WHEN** 打开账号页
- **THEN** 出现重新生成的提示；生成后显示新的 10 个

#### Scenario: 未登录
- **GIVEN** 访客没有会话
- **WHEN** 打开 /account
- **THEN** 跳到登录页，不显示两步验证的任何状态

### Requirement: 两步验证界面的安全与可访问性
密钥、验证码、恢复码 MUST NOT 出现在地址、脚本可读的持久存储或控制台中。新增界面 MUST 有中英文、浅色与深色对比度 ≥ 4.5:1、320px 宽无横向滚动条、可只用键盘完成、错误能被读屏读到。

#### Scenario: 不外泄
- **GIVEN** 完成一次开启和一次两步登录
- **WHEN** 检查地址、localStorage、sessionStorage 和控制台
- **THEN** 不含密钥、验证码、恢复码

#### Scenario: 小屏与无障碍
- **GIVEN** 视口宽 320px，浅色与深色
- **WHEN** 对开启流程每一步和验证码登录运行自动化无障碍检查
- **THEN** 0 项 serious 或 critical，没有横向滚动条

## MODIFIED Requirements

### Requirement: 已登录时不再要求输密码
系统 MUST 在打开 /login、/register 时先确认登录状态：已登录则续期后直接跳到去向，不显示表单；未登录显示表单。/forgot-password 与带 reset=1 的 /login MUST 直接显示表单，不自动跳转。带合法 next 打开登录页且未登录时 MUST 显示「需要登录后才能访问该页面」。带 mfa=1 的 /login 按「按要求重新做两步验证」处理。

#### Scenario: 已登录时直接回到来路
- **GIVEN** 用户已登录，访问令牌已过期
- **WHEN** 用户打开 /login?next=https%3A%2F%2Fmysecretary.curryxu.com%2F
- **THEN** 认证服务收到一次续期请求，浏览器地址变为 https://mysecretary.curryxu.com/，途中没有出现密码输入框

#### Scenario: 状态查询失败
- **GIVEN** 登录状态接口返回 500
- **WHEN** 访客打开 /login
- **THEN** 显示登录表单，浏览器没有跳转

#### Scenario: 已登录时打开找回密码页
- **GIVEN** 用户已登录
- **WHEN** 用户打开 /forgot-password
- **THEN** 显示重置密码表单，地址不变
