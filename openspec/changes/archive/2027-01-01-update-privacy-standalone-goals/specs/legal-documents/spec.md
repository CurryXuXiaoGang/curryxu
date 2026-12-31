# Spec Delta

## MODIFIED Requirements

### Requirement: 保留日历语音和反馈的披露
两种语言的隐私政策 MUST 载明日历内容不上传服务器、语音输入的音频由 Amazon Transcribe 转写且不保存录音、意见反馈匿名公开到 GitHub 且不因注销撤回；用户协议 MUST 载明提交反馈即同意匿名公开。

#### Scenario: 隐私政策含三项说明
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「不会把日历内容上传到服务器」「Amazon Transcribe」「不保存录音」「匿名公开到 GitHub」
- **AND** 英文含 `does not upload calendar content`、`Amazon Transcribe`、`do not store recordings`、`anonymously published on GitHub`

#### Scenario: 键盘听写由厂商处理
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「由键盘或系统厂商按其隐私政策处理，不经过我们」，英文含 `keyboard or system vendor` 和 `does not go through us`

#### Scenario: 麦克风权限可关闭
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「随时在系统设置里关闭麦克风权限（网页版是在浏览器设置里），关闭后不影响文字聊天」
- **AND** 英文含 `turn off microphone permission`、`in your browser settings for the web version` 和 `does not affect text chat`
- **AND** 第五条（八）中文含「网页版是在浏览器设置里关闭通知和麦克风权限」，英文含 `notification and microphone permissions in your browser settings`

#### Scenario: 语音输入的方式
- **WHEN** 读取两种语言隐私政策第一条第（九）项、第二条（一）、亚马逊云科技行和用户协议第六条（八）
- **THEN** 第（九）项中文含「您使用语音输入时」「网页版里从点一下开始」，英文含 `when you use voice input`、`from the tap that starts recording`
- **AND** 其余三处中文含「语音输入」，英文含 `voice input`
- **AND** 中文两份不含「使用按住说话」「您按住说话时」「按住说话时的实时音频」，英文两份不含 `press-and-hold`、`press and hold to speak`

#### Scenario: 协议含公开同意
- **WHEN** 读取中文和英文用户协议
- **THEN** 中文含「即视为您同意其内容被匿名公开」，英文含 `consent to its anonymous publication`

#### Scenario: 反馈的入口和内容
- **WHEN** 读取两种语言隐私政策第一条第（七）项、第四条（二）和用户协议第六条（七）
- **THEN** 三处中文都含「App 的「我的」页或网页版的「设置」里提交」，英文都含 `of the app or in Settings in the web version`
- **AND** 第（七）项中文含「从 App 提交的，还有 App 平台和版本号」，英文含 `when you submit from the app, also the app platform and version number`
- **AND** 三处中文都不含「您在「我的」页提交」，英文都不含 `on the "Me" page is`

#### Scenario: 开着读屏功能时的录音
- **WHEN** 读取两种语言隐私政策第一条第（九）项
- **THEN** 中文含「App 支持读屏操作以后」「您用手机的读屏等辅助功能操作麦克风按钮时，从操作一次开始，到再操作一次或录音自动停止为止」
- **AND** 英文含 `once voice input in the app supports screen readers`、`if you use the microphone button with your phone's screen reader or another accessibility feature, from when you activate it until you activate it again or recording stops by itself`

#### Scenario: 发送以后才保存和上滑发送
- **WHEN** 读取两种语言隐私政策第一条第（九）项
- **THEN** 中文含「您发送后才作为聊天内容保存」「App 支持上滑发送以后，您按住说话，上滑再松开，识别完就直接发送」
- **AND** 英文含 `saved as chat content only after you send it`、`once the app supports swiping up to send`、`the text is sent as soon as recognition finishes`
- **AND** 中文四份正文都不含「您点击发送后才作为聊天内容保存」，英文都不含 `only after you tap send`

### Requirement: 载明使用记录
两种语言的隐私政策 MUST 载明我的秘书的使用记录：记什么、不含用户所写内容、编号替换后仍能对回账号、默认打开与关闭办法、暂存与保存期限、用途和依据、接收方。

#### Scenario: 记什么和怎么关
- **WHEN** 读取中文和英文隐私政策第一条第（十四）项的开头段、五条和结尾段
- **THEN** 开头段中文含「开关时起」「这次使用的会话编号和先后顺序」「使用记录里没有您写的任何内容」，英文含 `once mysecretary offers the "Usage statistics" switch`、`an identifier and sequence number for that session of use`、`contain nothing you have written`
- **AND** 「打开和浏览」条中文含「会在您登录后记到您的账号里」，英文含 `added to your account's records after you log in`
- **AND** 「聊天」条中文含「消息长短属于哪一档」，英文含 `which length range the message falls in`
- **AND** 「任务和日历」条中文含「勾选完成时比计划早或晚几天」「任务是年、季、月、周还是日的」，英文含 `how many days early or late you marked it complete`、`whether a task is for a year, quarter, month, week, or day`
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

### Requirement: 载明复盘建议的数据
两种语言的隐私政策 MUST 载明保存目标要不要拆成任务、任务归到哪个目标、目标结果、没做到的原因和复盘建议，写建议、复盘页聊天和平时聊天各向 DeepSeek 发送什么（按周、月、季或年复盘时是正在看的那一期）、不发送什么，以及建议的保存期限；用户协议 MUST 载明同意把写建议用到的任务和目标数据发给 DeepSeek。

#### Scenario: 保存的内容和期限
- **WHEN** 读取两种语言隐私政策第一条第（四）项、保存期限表和亚马逊云科技行
- **THEN** 中文第（四）项含「目标要不要拆成任务，任务归到哪个目标；目标达成了还是没做到，以及您说的或填写的没做到的原因；您让助手写的复盘建议」
- **AND** 英文第（四）项含 `whether a goal is to be split into tasks, and which goal a task belongs to; whether a goal was achieved or missed, and the reason you gave for missing it; the review advice you ask the assistant to write`
- **AND** 保存期限表聊天消息一行和亚马逊云科技行，中文含「复盘建议」，英文含 `review advice`

#### Scenario: 发送给 DeepSeek 的内容
- **WHEN** 读取两种语言隐私政策第二条（一）、DeepSeek 行和跨境传输段落
- **THEN** 第二条（一）中文含「聊天里查到的和您正在看的页面上的任务和目标」「您在复盘页让助手写建议时」「不含聊天内容、习惯文字、昵称和秘书名字」「包括目标要不要拆成任务、任务归到哪个目标、目标的结果和没做到的原因」「您正在看的那一期（一周、一个月、一个季度或一年）和前一期的安排数和勾选完成数」「您正在看的那一期延期最多的任务的标题和次数」「那一期到期的目标和结果」「还会发送您正在看的那一期到期的目标」
- **AND** 第二条（一）英文含 `the tasks and goals looked up in chat or shown on the page you are viewing`、`when you ask the assistant to write advice on the review page`、`but not your chat content, habits, nickname, or assistant name`、`including whether a goal is to be split into tasks, which goal a task belongs to, the results of goals, and the reasons for missed ones`、`in the period you are viewing (a week, month, quarter, or year) and in the period before it`、`the most postponed tasks in the period you are viewing`、`the goals due in that period and their results`、`when you chat on the review page, the goals due in the period you are viewing`
- **AND** DeepSeek 行中文含「在您要求时写复盘建议」「任务（含目标要不要拆成任务、任务归到哪个目标、目标的结果和没做到的原因）」「写复盘建议时只有您正在看的那一期（一周、一个月、一个季度或一年）和前一期」「另外附带您正在看的那一期到期的目标」，英文含 `writing review advice when you ask for it`、`tasks (including whether a goal is to be split into tasks, which goal a task belongs to, the results of goals, and the reasons for missed ones)`、`for writing review advice, only`、`in the period you are viewing (a week, month, quarter, or year) and in the period before it`、`also the goals due in the period you are viewing`
- **AND** 跨境传输段落中文含「写复盘建议用到的任务和目标数据」，英文含 `the task and goal data used to write review advice`

#### Scenario: 协议里的同意
- **WHEN** 读取两种语言用户协议第六条（二）
- **THEN** 中文含「您让助手写复盘建议时用到的任务和目标数据」
- **AND** 英文含 `the task and goal data used when you ask the assistant to write review advice`

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文都不含「那个月」「前一个月」
- **AND** 英文都不含 `that month`、`the month before`

### Requirement: 载明博客互动的数据
两种语言的隐私政策 MUST 载明博客的阅读量、点赞、收藏、评论、举报和读者资料收集什么、不记什么、保存多久、用途、存在哪里和怎样自助导出与删除；还没开放的功能 MUST 写明不收集对应的信息。

#### Scenario: 阅读量
- **WHEN** 读取两种语言隐私政策第一条第（十一）项
- **THEN** 「阅读量」段中文含「停留约5秒」「摘要，只放在内存里」「以及第一次和最近一次计数的时间」「不记录谁看了什么」「不使用 Cookie 和浏览器存储」「分别保留30天和14天」
- **AND** 英文含 `stay for about 5 seconds`、`held only in memory`、`plus the times of the first and latest counted views`、`does not record who read what`、`no cookies or browser storage`、`30 and 14 days respectively`

#### Scenario: 读者数据和评论草稿
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的互动段
- **THEN** 中文含「账号编号、昵称和昵称修改过的次数」「评论发出后不能修改」「博客不保存您的邮箱」「当前标签页里」
- **AND** 英文含 `your account number, your nickname, and how many times it has been changed`、`Comments cannot be edited once posted`、`The blog does not store your email`、`current browser tab`

#### Scenario: 保存期限
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 中文有读者资料、点赞和收藏、评论、评论举报、阅读量、注销标记六行，评论行含「评论已删除」，阅读量行含「以及第一次和最近一次计数的时间」，注销标记行含「只含账号编号和收到通知的时间」「至少1天」
- **AND** 英文对应六行含 `Comment deleted`、`plus the times of the first and latest counted views`、`only the account number and the time the notice was received`、`at least 1 day`
- **AND** 中文四份正文都不含「只含账号编号）」，英文都不含 `(account number only)`

#### Scenario: 用途、接收方和自助途径
- **WHEN** 读取两种语言隐私政策
- **THEN** 中文产品表博客行含「陆续开放」，限流、用途、法律依据、存储地点和亚马逊云科技行都写到博客，第五条（八）含「blog.curryxu.com/me」和「对文章的举报按第三条的期限删除」
- **AND** 英文对应含 `being opened gradually`、`by your account number`、`reviewing comments and handling reports`、`blog databases`、`blog.curryxu.com/me`
- **AND** 中文第一条第（十五）项含「您在博客写的评论、文章和上传的图片除外」，英文含 `the comments and posts you write`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.9）的主要变化」，英文含 `Main changes in this update (V3.9)`
- **AND** 中文含「只定目标、不拆成任务」「按周、月、季、年复盘」「您正在看的那一期」「读屏等辅助功能」「博客的注销标记和阅读量，补上了同时保存的时间」
- **AND** 英文含 `set goals without splitting them into tasks`、`review by week, month, quarter, or year`、`about the period you are viewing`、`a screen reader or another accessibility feature`、`the times stored with account deletion markers and view counts`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.9）的主要变化」，英文含 `Main changes in this update (V3.9)`
- **AND** 中文含「新的目标和复盘功能保存什么、把哪些内容发送给 DeepSeek」「本协议的其他内容没有变化」
- **AND** 英文含 `what the new goal and review features in mysecretary store and what they send to DeepSeek`、`nothing else in these Terms has changed`
