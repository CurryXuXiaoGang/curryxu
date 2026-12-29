# Spec Delta

## ADDED Requirements

### Requirement: 保存语言后换新访问令牌
已登录用户点语言切换、账号保存成功后，页面 MUST 续期一次，让 `cx_access` 带上新语言；上一次这样的续期还没答复时 MUST 先中止它。保存失败、没登录或没同意当前协议时 MUST NOT 续期。续期失败 MUST NOT 出现提示。

#### Scenario: 保存成功后续期
- **GIVEN** alice 已登录且同意当前协议
- **WHEN** alice 点「English」，保存接口返回 200
- **THEN** 保存的答复到达后浏览器发出一次 `POST /api/auth/refresh`

#### Scenario: 不续期的情况
- **GIVEN** 分别是：保存接口返回 500、401、403，访客没登录，用户没同意当前协议
- **WHEN** 点「English」
- **THEN** 没有发出 `POST /api/auth/refresh`，页面是英文且没有错误提示

#### Scenario: 连点两次
- **GIVEN** 已登录用户，续期接口 2 秒后答复
- **WHEN** 用户依次点「English」「中文」，两次保存都返回 200
- **THEN** 发出第二次续期时第一次被中止，`cx_access` 里的语言是 `zh`

### Requirement: 晚到的续期不盖过退出
在 curryxu.com 页面上退出登录或注销账号时，页面 MUST 中止保存语言或改昵称之后发出、还没答复的续期，随即发出退出或注销请求，不等它；退出或注销开始后才保存成功的，MUST NOT 再续期。登录和确认协议时等着结果的续期 MUST NOT 被中止。

#### Scenario: 续期还在路上时退出
- **GIVEN** 已登录用户在 /account 点了语言切换，保存已成功，续期在服务端处理完后 1.2 秒才答复，主页 HTML 2 秒后才返回
- **WHEN** 用户在续期发出 0.2 秒后点退出登录
- **THEN** `POST /api/auth/logout` 马上发出，到达主页后浏览器里没有 `cx_access`

#### Scenario: 改昵称后马上注销
- **GIVEN** 已登录用户刚改完昵称，续期还没答复
- **WHEN** 用户确认注销账号
- **THEN** 续期被中止，注销请求马上发出

#### Scenario: 保存成功晚于退出开始
- **GIVEN** 语言保存还没答复
- **WHEN** 用户点退出登录，之后保存返回 200
- **THEN** 没有发出 `POST /api/auth/refresh`

## MODIFIED Requirements

### Requirement: 主页不需要登录
打开主页 MUST NOT 要求登录。除页眉查询登录状态（GET /api/auth/session）、已登录用户点语言切换时的保存和保存成功后的续期外，MUST NOT 向认证接口发出任何请求。界面语言相同时，主页正文和页脚 MUST NOT 因登录状态不同而不同，页眉只有账号入口可以不同。只有访客进入账号相关页面（含点页眉的「登录」），或从博客、我的秘书跳过来时，才出现登录页。

#### Scenario: 认证服务不可用时主页照常
- **GIVEN** 本站 /api 下的全部接口都返回 500
- **WHEN** 访客打开 /
- **THEN** 四部分内容与页眉导航照常显示，账号入口为「登录」，页面上没有认证相关的错误提示，浏览器发往本站 /api 的请求只有一次 GET /api/auth/session

#### Scenario: 已登录时内容相同
- **GIVEN** 用户已登录，界面语言与未登录时相同
- **WHEN** 用户打开 /
- **THEN** 页面主体和页脚文字与未登录时逐字相同，页眉只有账号入口由「登录」变为「账号」，整页没有出现昵称或邮箱
