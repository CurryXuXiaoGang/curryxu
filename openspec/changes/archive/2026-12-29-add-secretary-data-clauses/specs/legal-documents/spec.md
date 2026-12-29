# Spec Delta

## ADDED Requirements

### Requirement: 载明客户端错误信息
两种语言的隐私政策 MUST 载明我的秘书 App 和网页版出错时发送的客户端错误信息：内容与不含的内容、设备上的暂存、限流、用途、公开 Issue、接收方和日志保存期限。两份协议的本次更新主要变化 MUST 提到它。

#### Scenario: 发送的内容和不含的内容
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「没有登录时也一样」「错误类型、出错的代码位置」「程序文件的名称和构建编号」「不含错误提示的原文、您的内容和账号信息」
- **AND** 英文含 `whether or not you are logged in`、`the error type, the location in the code`、`names and build identifiers`、`does not include the text of the error message, your content, or your account information`
- **AND** 中文含「客户端错误信息同样可能被整理成公开 Issue」，英文含 `Client error information may also be turned into public issues`

#### Scenario: 暂存与限流
- **WHEN** 读取两种语言的登录 Cookie 项末段和日志项
- **THEN** 中文含「客户端错误信息（见第（八）项）」「超过7天仍没发出的」「重置密码和发送错误信息还会按 IP 地址限流」
- **AND** 英文含 `keep client error information (see item (8))`、`still unsent after 7 days`、`and sending error information are also rate-limited by IP address`
- **AND** 登录 Cookie 项末段中文含「还可能在您的设备上保存一份原始记录」，英文含 `may also save a raw record on your device`
- **AND** 登录 Cookie 项末段中文含「再删除这份原始记录，它不会发给我们」，英文含 `then deletes the raw record, which is not sent to us`

#### Scenario: 公开和接收方
- **WHEN** 读取用途、跨境传输、接收方表和公开说明
- **THEN** 中文的用途、跨境传输、公开说明和 GitHub 行都含「客户端错误信息」，亚马逊云科技行含「使用记录和客户端错误信息」
- **AND** 英文对应四处含 `client error information`，亚马逊云科技行含 `usage records, and client error information`

#### Scenario: 保存期限和主要变化
- **WHEN** 读取保存期限表的服务日志行和两份协议的本次更新
- **THEN** 服务日志行中文含「含客户端错误信息」「14天」，英文含 `including client error information`、`14 days`
- **AND** 隐私政策中文含「出错时，会把错误信息发给我们」，英文含 `it will send us error information`
- **AND** 用户协议中文含「使用记录和客户端错误信息」，英文含 `usage records, and client error information`

### Requirement: 载明使用记录
两种语言的隐私政策 MUST 载明我的秘书的使用记录：记什么、不含用户所写内容、编号替换后仍能对回账号、默认打开与关闭办法、暂存与保存期限、用途和依据、接收方。两份协议的本次更新主要变化 MUST 提到它。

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
- **WHEN** 读取两种语言的登录 Cookie 项末段和保存期限表
- **THEN** 末段中文含「使用记录（见第（十四）项）」「为使用统计保存您的用户编号」「各项系统权限上一次的结果」
- **AND** 末段英文含 `usage records (see item (14))`、`your user ID is also kept on your device for usage statistics`、`the last result of each system permission request`
- **AND** 使用记录行中文含「超过180天」「注销账号时删除」「备份中再保留7天」「不含任何个人标识」，英文含 `more than 180 days old`、`delete your account`、`another 7 days`、`no personal identifier`
- **AND** 末段中文含「您关闭「使用数据统计」，或者在我的秘书里退出登录、注销账号时，没发出的使用记录，以及为使用统计保存的用户编号和权限结果，都会从设备上删除」
- **AND** 末段英文含 `When you turn off "Usage statistics", or log out or delete your account in mysecretary, the unsent usage records, and the user ID and permission results kept for usage statistics, are deleted from your device`

#### Scenario: 用途、依据、权利和接收方
- **WHEN** 读取用途、法律依据、自助途径、接收方表和本次更新
- **THEN** 中文分别含「分析功能的使用情况来改进产品」「记录我的秘书的使用情况」「可以关闭使用数据统计」「使用记录」「默认打开，可以关闭」
- **AND** 英文分别含 `analyzing how features are used`、`recording how you use mysecretary`、`turn off usage statistics`、`usage records`、`on by default, and you can turn it off`
- **AND** 第一条第（十五）项中文含「功能和用途直接相关」，英文含 `features and purposes above`
