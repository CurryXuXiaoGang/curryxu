# sign-in-pages Specification

## Purpose

curryxu.com 上供三个站通用的账号页面：登录、注册、找回密码、账号资料与注销、用户协议与隐私政策，以及其他站跳来登录后按来路跳回去的规则。任何人可以打开这些页面，账号资料只给本人看。

## Requirements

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

### Requirement: 邮箱密码登录
系统 MUST 让访客用邮箱和密码登录，邮箱首尾空格不影响登录，密码原样提交并提供「显示密码」开关；登录成功且账号不需要重新确认协议时，MUST 按「登录后的去向」跳转。邮箱格式错误或密码为空时 MUST NOT 发出请求。

#### Scenario: 登录成功
- **GIVEN** alice@example.com 已注册，密码为 abc12345
- **WHEN** 访客在 /login 填写「 alice@example.com 」和该密码，点击「登录」
- **THEN** 浏览器地址变为 https://curryxu.com/，随后打开 /account 显示该账号的昵称

#### Scenario: 输入不合格不发请求
- **GIVEN** 访客位于 /login
- **WHEN** 访客填写邮箱 alice@ 后点击「登录」
- **THEN** 邮箱框下方出现「请输入正确的邮箱地址」，认证服务没有收到请求

### Requirement: 失败提示在操作处可见
认证请求失败时，系统 MUST 在触发它的按钮旁显示原因并滚动到可见处，保留已输入内容，允许重试。原因用认证服务给出的提示（含限流）；连不上、超过 15 秒或服务端错误时显示「服务暂时不可用，请稍后重试」，发验证码返回 503 且带提示时显示该提示。

#### Scenario: 小屏上密码错误
- **GIVEN** 视口为 375 × 480 CSS 像素，认证服务返回「邮箱或密码错误」
- **WHEN** 访客提交登录并等页面滚动停止
- **THEN** 提示与「登录」按钮都在视口内，两者相距不超过 40 CSS 像素，邮箱与密码保留原值

#### Scenario: 服务超时
- **GIVEN** 认证服务 20 秒后才响应
- **WHEN** 访客点击「登录」
- **THEN** 15 至 17 秒之间「登录」按钮旁出现「服务暂时不可用，请稍后重试」，再次点击会再发一次请求

#### Scenario: 按网络地址限流
- **GIVEN** 认证服务返回 429，提示「请求太频繁，请稍后再试」
- **WHEN** 访客提交登录
- **THEN** 「登录」按钮旁出现「请求太频繁，请稍后再试」，邮箱与密码保留原值

### Requirement: 登录后的去向
系统 MUST 在登录、注册成功后跳到 next 参数指定的地址；next 的协议、域名和端口必须与三个站之一的地址完全一致（线上是 https 的 curryxu.com、mysecretary.curryxu.com、blog.curryxu.com），不带用户名，且不指向 curryxu.com 的登录、注册、找回密码页或 /api；其他情况 MUST 忽略并回主页。切换到注册页、找回密码页时 MUST 保留合法的 next。

#### Scenario: 回到我的秘书
- **GIVEN** 访客位于 /login?next=https%3A%2F%2Fmysecretary.curryxu.com%2Ftasks%3Fid%3D7
- **WHEN** 访客登录成功
- **THEN** 浏览器地址变为 https://mysecretary.curryxu.com/tasks?id=7

#### Scenario: 不合法的 next 被忽略
- **GIVEN** next 依次为 https://evil.example/、https://curryxu.com.evil.example/、http://blog.curryxu.com/、https://blog.curryxu.com:8443/、https://a@blog.curryxu.com/、//evil.example、/account、https://curryxu.com/login
- **WHEN** 访客带着每个值登录成功
- **THEN** 每次浏览器地址都是 https://curryxu.com/，「去注册」链接不带 next

#### Scenario: 本机联调时的地址
- **GIVEN** 站点以三个本机地址 http://localhost:5174、http://localhost:5173、http://localhost:3001 构建
- **WHEN** 访客带 next=http://localhost:5173/tasks 和 next=http://localhost:5175/ 各登录一次
- **THEN** 第一次到达 http://localhost:5173/tasks，第二次到达 http://localhost:5174/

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

### Requirement: 登录不来回跳
自动跳转（未经用户点击）MUST 在每次打开页面时至多一次；续期失败时 MUST NOT 跳转。同一标签页 30 秒内再次要自动跳到同一去向时，MUST 停下来显示「已登录」和链接「继续前往」，由用户决定。

#### Scenario: 对方反复跳回登录页
- **GIVEN** 用户已登录，对方站打开后立即又跳回 /login 并带相同的 next
- **WHEN** 用户打开一次 /login
- **THEN** 自动跳转只发生一次，第二次停在登录页，显示「已登录」和「继续前往」

#### Scenario: 续期被拒绝
- **GIVEN** 登录状态接口返回已登录，续期接口返回 401，再次查询返回未登录
- **WHEN** 访客打开 /login?next=https%3A%2F%2Fblog.curryxu.com%2F
- **THEN** 显示登录表单，浏览器没有跳转

### Requirement: 重新确认新版协议
账号需要重新确认协议时（登录返回要求确认，或打开登录页时状态如此），系统 MUST 显示协议确认，含两份协议的链接、按钮「同意并继续」和「退出登录」、指向账号页的链接；同意成功后 MUST 续期并跳到去向，未同意前 MUST NOT 跳转。

#### Scenario: 同意后回到来路
- **GIVEN** 用户需要确认版本 2026-12-25，位于 /login?next=https%3A%2F%2Fmysecretary.curryxu.com%2F
- **WHEN** 用户点击「同意并继续」
- **THEN** 认证服务收到同意版本 2026-12-25 的请求和一次续期请求，浏览器地址变为 https://mysecretary.curryxu.com/

#### Scenario: 确认期间版本又更新
- **GIVEN** 确认页打开后协议版本由 2026-12-25 变为 2026-12-26
- **WHEN** 用户点击「同意并继续」
- **THEN** 页面提示「协议已更新，请阅读后再确认」，没有跳转；再次点击提交的版本是 2026-12-26

### Requirement: 邮箱验证码注册
系统 MUST 让访客提交邮箱、6 位验证码、昵称和密码注册并处于登录状态，随请求提交访客打开注册页时的协议版本；昵称 1 至 20 个字符（按码点计）且不含换行，密码 8 至 64 位含字母与数字。按邮箱、验证码、昵称、密码顺序提示第一个问题，有问题时 MUST NOT 发出请求。

#### Scenario: 注册成功
- **GIVEN** 访客已勾选协议，alice@example.com 收到验证码 123456，协议版本为 2026-12-25
- **WHEN** 访客填写昵称「 小艾 」和密码 abc12345，点击「注册并登录」
- **THEN** 认证服务收到昵称「小艾」、协议版本 2026-12-25，浏览器地址变为去向

#### Scenario: 昵称与密码都不合格
- **GIVEN** 访客已勾选协议，邮箱与验证码合格
- **WHEN** 访客昵称留空、密码填 abc 后提交
- **THEN** 只在昵称框下出现「请输入昵称」，焦点在昵称框，认证服务没有收到请求

#### Scenario: 协议版本已过期
- **GIVEN** 页面打开后协议版本更新了
- **WHEN** 访客提交注册并被认证服务拒绝
- **THEN** 勾选框变为未勾选，按钮旁提示「协议已更新，请阅读后再确认」，其他输入保留

### Requirement: 发送邮箱验证码
系统 MUST 在注册页与找回密码页按认证服务给出的秒数倒计时并阻止重复发送；要求等待超过 60 秒时只显示提示、不倒计时。注册页邮箱已注册时 MUST 显示原因和「去登录」链接；找回密码页对已注册与未注册邮箱 MUST 显示相同结果。

#### Scenario: 发送成功后倒计时
- **GIVEN** 认证服务返回冷却 60 秒
- **WHEN** 访客在 /forgot-password 填写邮箱并点击「获取验证码」
- **THEN** 按钮下方出现「如果该邮箱已注册，验证码已发送，请查收邮件（可能在垃圾邮件里）」，按钮显示「60 秒后重发」且点击不再发请求

#### Scenario: 注册页邮箱已注册
- **GIVEN** 认证服务对该邮箱返回 409「该邮箱已注册」
- **WHEN** 访客勾选协议后点击「获取验证码」
- **THEN** 邮箱框下方出现「该邮箱已注册」和保留 next 的「去登录」链接，按钮不进入倒计时

#### Scenario: 全站发信达到上限
- **GIVEN** 认证服务对发验证码返回 503，提示「邮件发送失败，请稍后重试」
- **WHEN** 访客点击「获取验证码」
- **THEN** 按钮旁出现「邮件发送失败，请稍后重试」，按钮不进入倒计时

### Requirement: 验证码前后的空白被去掉
系统 MUST 在校验和提交验证码前去掉首尾空白（含全角空格），去掉后须为 6 位数字；中间的空白 MUST 判为不合格。

#### Scenario: 从邮件复制带空格
- **GIVEN** 访客位于 /forgot-password
- **WHEN** 访客填写验证码「　123456 」并提交合格的表单
- **THEN** 认证服务收到的验证码是 123456

#### Scenario: 中间有空格
- **GIVEN** 访客位于 /forgot-password
- **WHEN** 访客填写验证码「123 456」并提交
- **THEN** 验证码框下方出现「请输入邮箱收到的 6 位验证码」，认证服务没有收到请求

### Requirement: 注册须同意协议
访客勾选协议前，系统 MUST NOT 请求验证码或提交注册；两个按钮保持可点，点击后 MUST 在该按钮附近提示「请先勾选同意《用户协议》和《隐私政策》」，勾选框进入错误态、滚到可见处并获得焦点，勾选后消失。协议链接 MUST 在新标签页打开。

#### Scenario: 未勾选时获取验证码
- **GIVEN** 视口为 375 × 480 CSS 像素，协议未勾选
- **WHEN** 访客点击「获取验证码」
- **THEN** 提示出现在该按钮下方 40 CSS 像素内，提示与勾选框都在视口内，认证服务没有收到请求

#### Scenario: 打开协议不丢输入
- **GIVEN** 访客在 /register 已填写邮箱与昵称
- **WHEN** 访客点击《用户协议》
- **THEN** 新标签页打开 /legal/terms，原页面的输入保留

### Requirement: 用验证码重置密码
系统 MUST 让访客用邮箱、验证码和符合规则的新密码重置密码，不自动登录；成功后 MUST 回到 /login 显示「密码已重置，请用新密码登录」并保留合法的 next。

#### Scenario: 重置成功
- **GIVEN** 访客位于 /forgot-password?next=https%3A%2F%2Fblog.curryxu.com%2F
- **WHEN** 访客提交合格的表单且认证服务接受
- **THEN** 浏览器到达带 reset=1 与同一 next 的 /login，只显示重置成功提示和登录表单

#### Scenario: 验证码错误
- **GIVEN** 认证服务返回「验证码错误或已过期」
- **WHEN** 访客点击「重置密码」
- **THEN** 按钮正上方出现该提示，三个输入框保留内容

### Requirement: 账号页与退出
/account MUST 只给登录用户（含需要重新确认协议的）展示昵称（没有昵称时展示邮箱）、指向 /forgot-password 的链接「修改密码」、「退出登录」和「注销账号」；未登录 MUST 跳到登录页且不显示任何账号信息。退出成功后 MUST 回主页；退出失败时 MUST 在按钮旁提示「退出失败，请稍后重试」。

#### Scenario: 未登录访问账号页
- **GIVEN** 访客没有任何会话
- **WHEN** 访客打开 /account
- **THEN** 到达 /login?next=https%3A%2F%2Fcurryxu.com%2Faccount，页面中没有邮箱、昵称和「注销账号」

#### Scenario: 从账号页修改密码
- **GIVEN** 用户已登录，位于 /account
- **WHEN** 用户点击「修改密码」
- **THEN** 到达 /forgot-password 并显示重置密码表单

#### Scenario: 退出登录
- **GIVEN** 用户已登录，位于 /account
- **WHEN** 用户点击「退出登录」
- **THEN** 到达主页；再打开 /account 会跳到登录页

#### Scenario: 状态查询失败
- **GIVEN** 登录状态接口返回 500
- **WHEN** 用户打开 /account
- **THEN** 页面显示「服务暂时不可用，请稍后重试」和「重试」，地址仍为 /account

### Requirement: 注销账号需二次确认
点击「注销账号」MUST 先显示确认说明：账号三站通用；立即停用；三站个人数据都会清除，含我的秘书的聊天记录、任务和日历；不可逆；充值订单和点数流水匿名保留。「取消」与「确认注销」分开，点确认前 MUST NOT 发出请求，连点只发一次。

#### Scenario: 确认后注销
- **GIVEN** 用户已打开确认说明
- **WHEN** 用户点击「确认注销」且认证服务返回成功
- **THEN** 到达主页并出现「账号已注销。」，浏览器没有会话 Cookie

#### Scenario: 取消
- **GIVEN** 用户已打开确认说明
- **WHEN** 用户点击「取消」
- **THEN** 说明消失，焦点回到「注销账号」，认证服务没有收到注销请求

#### Scenario: 注销失败
- **GIVEN** 认证服务对注销请求返回 500
- **WHEN** 用户点击「确认注销」
- **THEN** 确认说明内出现「注销失败，请稍后重试」，仍为登录状态，可再次点击

### Requirement: 协议页面安全展示
/legal/terms 与 /legal/privacy MUST 向任何人展示认证服务返回的版本号与正文；正文只保留标题、段落、列表、强调、换行、表格和 http、https、mailto 链接，脚本、样式、事件属性及其他内容 MUST 被移除。正文开头和页面标题相同的那个标题 MUST NOT 重复显示（来源：协调者 2026-12-25）。加载失败时 MUST 显示「协议内容暂时无法加载，请稍后重试」和「重试」。

#### Scenario: 正文含恶意内容
- **GIVEN** 正文含 script 标签、带 onerror 的图片、href 为 javascript: 的链接和一段文字
- **WHEN** 访客打开 /legal/terms
- **THEN** 没有脚本执行，页面中没有图片和 javascript: 链接，文字正常显示

#### Scenario: 加载失败后重试
- **GIVEN** 协议接口第一次返回 500，之后正常
- **WHEN** 访客打开 /legal/privacy 并点击「重试」
- **THEN** 先显示无法加载提示，重试后显示版本号与正文

### Requirement: 凭据不外泄
系统 MUST NOT 让密码、验证码、访问令牌、刷新令牌出现在地址、页面脚本可读的存储或浏览器控制台中。

#### Scenario: 登录后的浏览器存储
- **GIVEN** 用户刚登录成功
- **WHEN** 读取 document.cookie、localStorage、sessionStorage
- **THEN** 其中不含任何令牌和密码

#### Scenario: 完整流程的地址与控制台
- **GIVEN** 访客依次完成注册、退出、重置密码、登录
- **WHEN** 检查经过的全部地址与控制台输出
- **THEN** 其中不含密码、验证码和令牌

### Requirement: 账号页面的外观与可访问性
本能力的页面 MUST 按系统外观偏好显示浅色或深色；文字对比度 MUST ≥ 4.5:1，320px 宽视口下 MUST NOT 出现横向滚动条，全部操作 MUST 能只用键盘完成，错误提示 MUST 能被读屏读到。

#### Scenario: 两种外观与小屏
- **GIVEN** 视口宽 320px，系统外观分别为浅色与深色，协议正文含一张宽表格
- **WHEN** 打开每个账号页面及其错误状态、确认说明并运行自动化无障碍检查
- **THEN** 0 项 serious 或 critical 违规，页面没有横向滚动条，表格在自己的容器内滚动

#### Scenario: 只用键盘登录和注销
- **GIVEN** 只使用键盘
- **WHEN** 访客完成登录，再在账号页打开确认说明并确认注销
- **THEN** 每个聚焦的控件有 2px 实线焦点环，确认说明打开时焦点位于其标题，两步都成功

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
