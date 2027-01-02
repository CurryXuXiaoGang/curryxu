# sign-in-pages Specification

## Purpose

curryxu.com 上供三个站通用的账号页面：登录、注册、找回密码、账号资料与注销、用户协议与隐私政策，以及其他站跳来登录后按来路跳回去的规则。任何人可以打开这些页面，账号资料只给本人看。

## Requirements

### Requirement: 页面语言跟随访客选择
登录、注册、找回密码、账号、协议页面 MUST 按 home-page 的「语言选择」与账号语言各条决定语言。页面文字、认证服务返回的提示、协议正文和验证码邮件 MUST 是同一种语言。本能力各场景中的中文文字指中文界面。

#### Scenario: 英文浏览器
- **GIVEN** 浏览器首选语言为 en-US，没有账号语言和这次访问的选择
- **WHEN** 访客打开 /login
- **THEN** 页面与认证服务返回的提示都是英文

#### Scenario: 其他中文变体
- **GIVEN** 浏览器首选语言为 zh-TW，没有账号语言和这次访问的选择
- **WHEN** 访客打开 /login
- **THEN** 页面是中文

#### Scenario: 选择优先于浏览器
- **GIVEN** 浏览器首选语言为 en-US，访客这次访问里选过中文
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
/account MUST 只给登录用户（含需要重新确认协议的）展示账号内容，含指向 /forgot-password 的链接「修改密码」、「退出登录」和「注销账号」；未登录 MUST 跳到登录页且不显示任何账号信息。退出成功后 MUST 回主页；退出失败时 MUST 在按钮旁提示「退出失败，请稍后重试」。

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
点击「注销账号」MUST 先显示确认说明：账号三站通用；立即停用；三站个人数据都会清除，含我的秘书的聊天记录、任务和日历，以及博客的点赞、收藏、评论和关注；博客作者的文章和图片也全部删除，想保留要先在博客退出写作；上架到「我的秘书」插件市场的插件也停用，已经装了的人不能再使用；不可逆；充值订单和点数流水匿名保留。「取消」与「确认注销」分开，点确认前 MUST NOT 发出请求，连点只发一次。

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

#### Scenario: 说明写到博客的内容
- **WHEN** 用户分别以中文和英文打开确认说明
- **THEN** 中文含「以及您在博客的点赞、收藏、评论和关注」和「想保留文章，请先在博客退出写作」，英文含 `your likes, saved posts, comments and follows on the blog` 和 `stop being an author on the blog first`

#### Scenario: 说明写到上架的插件
- **WHEN** 用户分别以中文和英文打开确认说明
- **THEN** 中文在「想保留文章，请先在博客退出写作。」和「此操作不可逆。」之间是「您上架到「我的秘书」插件市场的插件也会停用，已经装了的人不能再使用。」
- **AND** 英文在 `stop being an author on the blog first.` 和 `This cannot be undone.` 之间是 `Plugins you listed in the mysecretary plugin market stop working too, and people who installed them can no longer use them.`

#### Scenario: 手机宽度不溢出
- **GIVEN** 视口宽 320 像素
- **WHEN** 中文或英文打开确认说明
- **THEN** 页面和确认说明都没有横向溢出，「确认注销」和「取消」滚动后可完整看到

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
认证服务要求验证码时，登录页 MUST 保留邮箱和密码，显示「验证码」输入框（说明可填恢复码）并聚焦，用户提交后带上它重新登录；验证码错误时在按钮旁提示原因，可重试。只在验证码这一步，「改用恢复码」按钮下方 MUST 显示「验证器和恢复码都没有了？请发邮件到 support@curryxu.com。」（英文 `Lost both your authenticator and recovery codes? Email support@curryxu.com.`），邮箱是可用键盘到达的 `mailto:` 链接；账号页关闭两步验证的步骤 MUST NOT 出现这句。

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

#### Scenario: 验证码这一步的求助说明
- **GIVEN** alice 已开启两步验证，位于 /login
- **WHEN** 提交邮箱密码，验证码框出现
- **THEN** 切换按钮下方出现求助说明和指向 `mailto:support@curryxu.com` 的链接，出现验证码框之前没有
- **AND** 320px 宽、浅色与深色、中文与英文下没有横向滚动条

#### Scenario: 账号页关闭步骤不显示
- **WHEN** 在账号页进入「关闭两步验证」
- **THEN** 页面上没有求助说明和该邮箱链接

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

### Requirement: 账号页名片
账号页 MUST 在名片里显示头像、昵称、邮箱和「注册于 YYYY-MM-DD」（按 Asia/Shanghai）。头像 MUST 是昵称的第一个可见字符（表情组合算一个，拉丁字母大写），没有昵称时取邮箱首字母并显示「还没有昵称」。MUST NOT 提供头像上传。

#### Scenario: 中文昵称
- **GIVEN** 昵称「小明」，注册时间 2026-12-25T17:00:00Z
- **WHEN** 打开 /account
- **THEN** 头像为「小」，显示「注册于 2026-12-26」

#### Scenario: 表情开头
- **GIVEN** 昵称以一个由多个码点组成的家庭表情开头
- **WHEN** 打开 /account
- **THEN** 头像是完整的这一个表情

#### Scenario: 没有昵称
- **GIVEN** 账号 alice@example.com 没有昵称
- **WHEN** 打开 /account
- **THEN** 头像为「A」，显示「还没有昵称」和按钮「设置昵称」，邮箱只出现一次

### Requirement: 账号页修改昵称
名片里 MUST 能就地修改昵称：预填当前值，按 1 到 20 个字符、不含换行校验，不合格不发请求；有「保存」「取消」。保存成功后名片立即更新并提示「昵称已保存」；失败时 MUST 在按钮旁说明原因、保留输入、可重试。

#### Scenario: 保存成功
- **GIVEN** 正在编辑昵称
- **WHEN** 改为「阿明」并保存
- **THEN** 名片和头像变为「阿明」「阿」，页面请求一次续期，焦点回到「修改昵称」

#### Scenario: 不合格或取消
- **GIVEN** 正在编辑昵称
- **WHEN** 清空后保存，再按 Esc
- **THEN** 先在输入框旁显示「请输入昵称」且没有请求；后退出编辑，原昵称不变

#### Scenario: 保存失败
- **GIVEN** 改昵称接口返回 500
- **WHEN** 点击「保存」
- **THEN** 出现「保存失败，请稍后重试」，输入框保留新内容，名片仍是旧昵称

#### Scenario: 会话已失效
- **GIVEN** 改昵称接口返回 401
- **WHEN** 点击「保存」
- **THEN** 跳到登录页，next 为账号页

### Requirement: 账号页的站点入口
账号页 MUST 提供「我的秘书」和「博客」两个整块可点的入口，各带一句说明，在当前标签页打开对应站点。

#### Scenario: 去两个站
- **GIVEN** 用户位于 /account
- **WHEN** 分别点击两个入口
- **THEN** 分别到达 https://mysecretary.curryxu.com/ 和 https://blog.curryxu.com/

#### Scenario: 只用键盘
- **WHEN** 用 Tab 走到入口后按回车
- **THEN** 入口有 2px 实线焦点环，回车到达对应站点

### Requirement: 账号页的登录和安全
「登录和安全」MUST 显示「上次修改：YYYY-MM-DD」（从未改过显示「注册后还没改过」）、「修改密码」链接和两步验证面板。账号页其他部分不得改变两步验证的既定行为。

#### Scenario: 改过与没改过
- **GIVEN** 两个账号，一个改过密码，一个没有
- **WHEN** 分别打开 /account
- **THEN** 分别显示改密日期和「注册后还没改过」

#### Scenario: 恢复码未确认时
- **GIVEN** 两步验证正在显示恢复码且未确认保存
- **WHEN** 查看页面其他操作
- **THEN** 「退出登录」「注销账号」「修改密码」不可用
- **AND** 「我的秘书」「博客」「用户协议」「隐私政策」「去确认」保留 `href`、标为 `aria-disabled`、看上去不可点，点击和回车都不跳转
- **AND** 改昵称的入口和已展开的「保存」不可用，「取消」可用
- **AND** 恢复码步骤提示「点「我已保存」之后才能用这一页的其他功能」
- **AND** 页眉页脚链接不受影响

#### Scenario: 确认保存后恢复
- **GIVEN** 恢复码未确认时上述操作停用
- **WHEN** 用户点「我已保存」
- **THEN** 上述链接和操作全部恢复可用

### Requirement: 账号页的协议状态
「协议和数据」MUST 显示已同意的协议版本和同意日期，并提供「用户协议」「隐私政策」两个链接。账号未同意当前版本时，页面顶部 MUST 提示并提供「去确认」，此时 MUST NOT 提供改昵称。

#### Scenario: 已同意当前版本
- **WHEN** 打开 /account
- **THEN** 显示「已同意 <版本> 版」和同意日期；两个链接分别到 /legal/terms 与 /legal/privacy

#### Scenario: 需要重新确认
- **GIVEN** 会话状态为 `terms_required`
- **WHEN** 打开 /account
- **THEN** 顶部出现「协议有更新」和「去确认」（到 /login，确认后回账号页），改昵称按钮不出现，注销和退出可用

### Requirement: 账号页缺少数据时的显示
认证服务没有返回某项账号资料时，账号页 MUST 不显示依赖它的内容和操作，其余部分照常可用。

#### Scenario: 旧版认证服务
- **GIVEN** 会话接口只返回编号、邮箱、昵称
- **WHEN** 打开 /account
- **THEN** 没有注册日期、改密日期、协议版本文字、改昵称和两步验证；名片、两个站、修改密码、协议链接、退出和注销可用，没有报错

#### Scenario: 读取超过 1 秒
- **GIVEN** 会话接口 3 秒后返回
- **WHEN** 打开 /account
- **THEN** 1 秒后出现骨架屏和读屏可读的「正在检查登录状态」，返回前没有任何账号资料

### Requirement: 账号页布局与可访问性
账号页在宽度 ≥ 768px 时 MUST 左侧名片、右侧内容，以下单列。新增内容 MUST 有中英文，浅色与深色下文字对比度 ≥ 4.5:1，320px 宽无横向滚动条，保存结果与错误能被读屏读到。

#### Scenario: 电脑与手机
- **WHEN** 分别以 1280px 和 390px 宽打开 /account
- **THEN** 前者名片在左、内容在右；后者自上而下单列

#### Scenario: 小屏与无障碍
- **GIVEN** 320px 宽、浅色与深色、中文与英文、邮箱长 60 个字符
- **WHEN** 对默认、编辑昵称、两步验证已开启、注销确认四种状态做自动化无障碍检查
- **THEN** 0 项 serious 或 critical，没有横向滚动条

### Requirement: 恢复码步骤说明关闭时还要用一个
账号页显示恢复码的步骤 MUST 在「每个只能用一次」之后说明「用它登录会用掉一个，关闭两步验证还要再用一个。」，英文界面意思相同。

#### Scenario: 看到说明
- **GIVEN** 刚开启两步验证或刚换了一组恢复码
- **WHEN** 恢复码显示出来
- **THEN** 提示里有「每个只能用一次。用它登录会用掉一个，关闭两步验证还要再用一个。」
