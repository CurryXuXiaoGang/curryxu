# Spec Delta

## ADDED Requirements

### Requirement: 载明本次更新的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策 V3.4
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.4）的主要变化」「博客将支持切换中英文」「由 curryxu.com、博客和我的秘书共用」「注销后哪些记录还带您的用户编号」
- **AND** 英文含 `Main changes in this update (V3.4)`、`the blog will be available in Chinese and English`、`shared by curryxu.com, the blog, and mysecretary`、`which records still carry your user ID`

#### Scenario: 用户协议 V3.4
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.4）的主要变化」「哪些记录还带用户编号」「博客的语言 Cookie」
- **AND** 英文含 `Main changes in this update (V3.4)`、`which records still carry your user ID`、`the blog's language cookie`

### Requirement: 载明账号语言的保存和共用
两种语言的隐私政策 MUST 载明账号保存用户登录后选过的界面语言和它的更新计数、哪些地方共用它、从何时起共用、设备上记住什么、日志里记什么。

#### Scenario: 账号信息里列出
- **WHEN** 读取中文和英文隐私政策的账号部分
- **THEN** 中文含「您登录后选过的界面语言和它的更新计数」
- **AND** 英文含 `the interface language you chose while logged in and its update counter`

#### Scenario: 共用范围和起始时间
- **WHEN** 读取中文和英文隐私政策的账号部分和秘书设置部分
- **THEN** 中文含「从博客和我的秘书支持共用时起」「与账号是同一个语言」
- **AND** 英文含 `once the blog and mysecretary support sharing it`、`once sharing is supported, the same one as on your account`

#### Scenario: 设备、日志和发给对话服务的内容
- **WHEN** 读取两种语言第一条第（二）项、第（八）项和第二条（一）
- **THEN** 中文含「退出登录后仍保留」「不含昵称和语言的内容」「按您选的语言显示界面和回复您」
- **AND** 英文含 `keep it there after you log out`、`not the nickname or the language itself`、`replying to you in the language you chose`

## REMOVED Requirements

### Requirement: 载明账号里的界面语言

**Reason**: 语言不再只限网页上选的，「主要变化」的断言收进「载明本次更新的主要变化」。

**Migration**: 由「载明账号语言的保存和共用」代替。

## RENAMED Requirements

- FROM: `### Requirement: 载明博客不收集个人数据`
- TO: `### Requirement: 载明博客的数据处理`

## MODIFIED Requirements

### Requirement: 载明接收方与所在地
两种语言的隐私政策 MUST 用表格列出亚马逊云科技、DeepSeek、飞书、Tavily、支付宝、Apple、GitHub、腾讯（QQ 邮箱），每行含处理目的、涉及的数据和所在地；MUST 写明 DeepSeek 在中国境内处理、数据存储在新加坡。

#### Scenario: 接收方表完整
- **WHEN** 读取中文和英文隐私政策的接收方表
- **THEN** 八个接收方各占一行，每行四个单元格都不为空
- **AND** DeepSeek 行的所在地含「中国境内」或 `mainland China`
- **AND** 腾讯行的所在地含「中国境内」或 `mainland China`
- **AND** 英文飞书行含 `Beijing Feishu Technology Co., Ltd.`

#### Scenario: Tavily 的说明完整
- **WHEN** 读取两种语言的隐私政策
- **THEN** 含 `AlphaAI Technologies Inc.`、`https://tavily.com/privacy`、`support@tavily.com`
- **AND** 中文含「可能保存并用于改进其服务」「保存期限以对方隐私政策为准」「隐私咨询请发邮件到」
- **AND** 英文含 `may retain and use them to improve its services`、`governed by Tavily's privacy policy`、`privacy inquiries`

#### Scenario: 发送内容里的界面语言和构建信息
- **WHEN** 读取中文和英文隐私政策第四条的 DeepSeek 行和 GitHub 行
- **THEN** DeepSeek 行中文含「界面语言」，英文含 `interface language`
- **AND** GitHub 行中文含「程序文件的名称和构建编号」，英文含 `names and build identifiers of the program files`

### Requirement: 载明两个登录 Cookie
两种语言的隐私政策 MUST 用表格给出 `cx_access` 与 `cx_refresh` 的用途、发给哪些站和保存时长，时长与实际下发的 Cookie 一致。

#### Scenario: Cookie 表完整
- **WHEN** 读取中文和英文隐私政策
- **THEN** `cx_access` 行含三个站的域名和「15分钟」或 `15 minutes`
- **AND** `cx_refresh` 行含「400天」「30天」或 `400 days`、`30 days`

#### Scenario: 时长与实际一致
- **GIVEN** 网页用户登录成功
- **WHEN** 比较响应里两个 Cookie 的 `Max-Age` 与隐私政策
- **THEN** `cx_access` 为 900 秒，`cx_refresh` 为 34560000 秒

#### Scenario: Cookie 里的内容和接收时机
- **WHEN** 读取中文和英文隐私政策的 Cookie 表和表前的说明
- **THEN** `cx_access` 行中文含「您选过的界面语言和它的更新计数」，英文含 `the interface language you chose and its update counter`
- **AND** `cx_refresh` 行中文含「查询是否已登录」「保存界面语言」，英文含 `check whether you are logged in`、`save your interface language`
- **AND** 表前说明中文含「让三个站认出您的账号和您选的语言」，英文含 `recognize your account and the language you chose`

### Requirement: 载明注销与保存期限
两种语言的隐私政策和用户协议 MUST 载明注销后账号立即停用并清除三个站的个人数据、秘书数据在收到通知后清除且通知重试到成功、充值订单和点数保留时带有用户编号、备份最长再留 7 天、用户编号保留到通知送达后立即删除；隐私政策 MUST 载明服务日志 14 天、访问日志 30 天、备份 7 天、验证码超过 24 小时后清理。

#### Scenario: 注销说明
- **WHEN** 读取四份正文
- **THEN** 中文含「立即停用」「三个站的个人数据」「重试到成功」「带有您的用户编号」
- **AND** 英文含 `stops working immediately`、`all three sites`、`retried until it succeeds`、`with your user ID`
- **AND** 中文不含「匿名保留」，英文不含 `kept anonymously`

#### Scenario: 注销通知里的用户编号
- **WHEN** 读取四份正文的注销说明和隐私政策的保存期限表
- **THEN** 中文含「用户编号会保留到通知送达，送达后立即删除」，英文含 `your user ID is kept until that notice is delivered`
- **AND** 保存期限表含「注销通知记录（只含用户编号）」或 `Account deletion notice record (user ID only)`

#### Scenario: 注销后保留的设置
- **WHEN** 读取四份正文的注销说明
- **THEN** 中文含「和您的用户编号一起保留」，英文含 `together with your user ID`
- **AND** 中文不含「不含身份信息的记录」，英文不含 `record that contains no identity information`

#### Scenario: 会话、发信记录、每日卡片和排期记录
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 中文含「失效后在每天一次的清理中删除」「发送验证码邮件的时间记录」「夜间排期运行记录」「每日卡片内容：保存到您卸载或删除插件」
- **AND** 英文含 `removed by a daily cleanup`、`when verification emails were sent`、`nightly scheduling run records`、`daily card content: kept until you uninstall or delete the plugin`

#### Scenario: 保存期限数字
- **WHEN** 读取中文和英文隐私政策
- **THEN** 含「14天」「30天」「7天」「24小时」，英文含 `14 days`、`30 days`、`7 days`、`24 hours`

#### Scenario: 日志和操作记录里的用户编号
- **WHEN** 读取两种语言隐私政策的注销段落和保存期限表服务日志行
- **THEN** 中文含「服务日志里的用户编号随日志保留14天」「操作记录里可能留有的用户编号」「部分记录带您的用户编号」
- **AND** 英文含 `user ID in service logs is kept with the logs for 14 days`、`activity records`、`some entries carry your user ID`

### Requirement: 载明博客的数据处理
两种语言的隐私政策 MUST 载明阅读博客不需要登录、没有评论、不要求填写内容，博客上线语言切换和账号入口后会保存语言、查询登录状态、使用语言 Cookie，增加评论等功能前先更新政策，并 MUST 写明访问日志照常记录。

#### Scenario: 博客说明
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「阅读博客不需要登录」「先更新本政策」，英文含 `you do not need to log in to read the blog`、`update this Policy first`
- **AND** 中文不含「博客目前不收集个人数据」，英文不含 `blog currently collects no personal data`

#### Scenario: 不隐瞒访问日志和 Cookie
- **WHEN** 读取博客部分
- **THEN** 写明访问日志仍会记录、已登录时浏览器会把 `cx_access` 发给博客

#### Scenario: 写作后台读取登录标记
- **WHEN** 读取中文和英文隐私政策的博客部分
- **THEN** 中文含「看文章时，博客不读取它」「打开写作后台或在那里操作时，博客会读取它」「是不是博客作者、是否通过了两步验证」「博客不保存它」
- **AND** 英文含 `When you read posts, the blog does not read it`、`writing dashboard`、`whether you are the blog author and whether you passed two-step verification`、`The blog does not store it`

#### Scenario: 询问登录状态和语言
- **WHEN** 读取中文和英文隐私政策的博客部分
- **THEN** 中文含「您是否已登录、账号里选的是哪种语言」「博客的页面不保存答复里的「是否已登录」，也不把它发给博客的服务器」
- **AND** 英文含 `whether you are logged in and which language your account has chosen`、`The blog's pages do not store the part of the answer that says whether you are logged in, and do not send it to the blog's server`

#### Scenario: Cookie 里的标记
- **WHEN** 读取两种语言第一条第（二）项和第（十一）项
- **THEN** 中文含「没有标记的，是您在博客点选的语言」「从标记能看出您登录过账号」
- **AND** 英文含 `without a marker, it is the language you picked on the blog`、`a marker shows that you have logged in to an account`

#### Scenario: 语言 Cookie
- **WHEN** 读取两种语言第一条第（二）项
- **THEN** 中文含 `blog_lang`、「不用于登录」「只发给 blog.curryxu.com」「网页脚本可以读写」「关掉浏览器时它会被删除」
- **AND** 英文含 `blog_lang`、`not for logging in`、`sent only to blog.curryxu.com`、`read and written by page scripts`、`deleted when you close your browser`

### Requirement: 载明客户端错误信息
两种语言的隐私政策 MUST 载明我的秘书 App 和网页版出错时发送的客户端错误信息：内容与不含的内容、设备上的暂存、限流、用途、公开 Issue、接收方和日志保存期限。

#### Scenario: 发送的内容和不含的内容
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「没有登录时也一样」「错误类型、出错的代码位置」「程序文件的名称和构建编号」「不含错误提示的原文、您的内容和账号信息」
- **AND** 英文含 `whether or not you are logged in`、`the error type, the location in the code`、`names and build identifiers`、`does not include the text of the error message, your content, or your account information`
- **AND** 中文含「客户端错误信息同样可能被整理成公开 Issue」，英文含 `Client error information may also be turned into public issues`

#### Scenario: 暂存与限流
- **WHEN** 读取两种语言的登录 Cookie 项里以「退出登录时」开头的段落（英文以 `Both cookies are cleared` 开头）和日志项
- **THEN** 中文含「客户端错误信息（见第（八）项）」「超过7天仍没发出的」「重置密码和发送错误信息还会按 IP 地址限流」
- **AND** 英文含 `keep client error information (see item (8))`、`still unsent after 7 days`、`and sending error information are also rate-limited by IP address`
- **AND** 该段中文含「还可能在您的设备上保存一份原始记录」，英文含 `may also save a raw record on your device`
- **AND** 该段中文含「再删除这份原始记录，它不会发给我们」，英文含 `then deletes the raw record, which is not sent to us`

#### Scenario: 公开和接收方
- **WHEN** 读取用途、跨境传输、接收方表和公开说明
- **THEN** 中文的用途、跨境传输、公开说明和 GitHub 行都含「客户端错误信息」，亚马逊云科技行含「使用记录和客户端错误信息」
- **AND** 英文对应四处含 `client error information`，亚马逊云科技行含 `usage records, and client error information`

#### Scenario: 保存期限和主要变化
- **WHEN** 读取保存期限表的服务日志行
- **THEN** 服务日志行中文含「含客户端错误信息」「14天」，英文含 `including client error information`、`14 days`

### Requirement: 载明使用记录
两种语言的隐私政策 MUST 载明我的秘书的使用记录：记什么、不含用户所写内容、编号替换后仍能对回账号、默认打开与关闭办法、暂存与保存期限、用途和依据、接收方。

#### Scenario: 记什么和怎么关
- **WHEN** 读取中文和英文隐私政策第一条第（十四）项的开头段、五条和结尾段
- **THEN** 开头段中文含「开关时起」「这次使用的会话编号和先后顺序」「使用记录里没有您写的任何内容」，英文含 `once mysecretary offers the "Usage statistics" switch`、`an identifier and sequence number for that session of use`、`contain nothing you have written`
- **AND** 「打开和浏览」条中文含「会在您登录后记到您的账号里」，英文含 `added to your account's records after you log in`
- **AND** 「聊天」条中文含「消息长短属于哪一档」，英文含 `which length range the message falls in`
- **AND** 「任务和日历」条中文含「勾选完成时比计划早或晚几天」，英文含 `how many days early or late you marked it complete`
- **AND** 「插件」条中文含「自建插件不记名称和您记下的内容」，英文含 `we do not record the plugin's name or what you recorded in it`
- **AND** 「充值、点数和反馈」条中文含「下单、付款和退款的套餐和金额」，英文含 `the package and amount of each order, payment, and refund`
- **AND** 结尾段中文含「仍能对回您的账号」「这个开关默认打开」「关闭后停止记录并删除已有的使用记录」「不受这个开关控制」，英文含 `we can still link it back to your account`、`The switch is on by default`、`existing usage records are deleted`、`is not controlled by this switch`

#### Scenario: 查询单个账号留下的记录
- **WHEN** 读取两种语言第一条第（十四）项的结尾段
- **THEN** 中文含「在服务日志里保留14天」「可能留有您的用户编号」
- **AND** 英文含 `stay in our service logs for 14 days`、`may retain your user ID`

#### Scenario: 暂存和保存期限
- **WHEN** 读取两种语言的登录 Cookie 项里以「退出登录时」开头的段落（英文以 `Both cookies are cleared` 开头）和保存期限表
- **THEN** 该段中文含「使用记录（见第（十四）项）」「为使用统计保存您的用户编号」「各项系统权限上一次的结果」
- **AND** 该段英文含 `usage records (see item (14))`、`your user ID is also kept on your device for usage statistics`、`the last result of each system permission request`
- **AND** 使用记录行中文含「超过180天」「注销账号时删除」「备份中再保留7天」「不含任何个人标识」，英文含 `more than 180 days old`、`delete your account`、`another 7 days`、`no personal identifier`
- **AND** 该段中文含「会立即从您当时使用的设备上删除」「发现统计已关闭或那台设备上的登录已失效时才删除」「手机系统自带的备份里可能还有一份」
- **AND** 该段英文含 `deleted immediately from the device you are using`、`finds that the statistics are off or that your login on that device is no longer valid`、`own backup may also hold a copy`

#### Scenario: 用途、依据、权利和接收方
- **WHEN** 读取用途、法律依据、自助途径和接收方表
- **THEN** 中文分别含「分析功能的使用情况来改进产品」「记录我的秘书的使用情况」「可以关闭使用数据统计」「使用记录」
- **AND** 英文分别含 `analyzing how features are used`、`recording how you use mysecretary`、`turn off usage statistics`、`usage records`
- **AND** 第一条第（十五）项中文含「功能和用途直接相关」，英文含 `features and purposes above`
