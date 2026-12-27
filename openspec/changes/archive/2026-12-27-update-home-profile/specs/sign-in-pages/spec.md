## RENAMED Requirements

- FROM: ### Requirement: 页面语言跟随浏览器
- TO: ### Requirement: 页面语言跟随访客选择

## MODIFIED Requirements

### Requirement: 页面语言跟随访客选择
登录、注册、找回密码、账号、协议页面 MUST 用访客在页眉选过的语言；没选过时，浏览器首选语言以 zh 开头或取不到时用中文，否则英文。页面文字、认证服务返回的提示、协议正文和验证码邮件 MUST 是同一种语言。本能力各场景中的中文文字指中文界面。

#### Scenario: 英文浏览器
- **GIVEN** 浏览器首选语言为 en-US，从未选过
- **WHEN** 访客打开 /login
- **THEN** 页面与认证服务返回的提示都是英文

#### Scenario: 其他中文变体
- **GIVEN** 浏览器首选语言为 zh-TW，从未选过
- **WHEN** 访客打开 /login
- **THEN** 页面是中文

#### Scenario: 选择优先于浏览器
- **GIVEN** 浏览器首选语言为 en-US，访客选过中文
- **WHEN** 访客在 /login 输错密码
- **THEN** 页面与提示都是中文

#### Scenario: 填到一半切换
- **GIVEN** 访客在 /register 已填邮箱和昵称，页面上有一条认证服务返回的提示
- **WHEN** 访客切换语言
- **THEN** 已填内容保留，旧语言的提示消失

#### Scenario: 协议页面切换
- **GIVEN** 访客在 /legal/terms 看中文协议
- **WHEN** 访客切换到英文
- **THEN** 标题与正文都换成英文
