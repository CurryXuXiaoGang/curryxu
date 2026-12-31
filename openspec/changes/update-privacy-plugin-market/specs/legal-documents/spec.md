# Spec Delta

## ADDED Requirements

### Requirement: 载明有道云笔记的数据
两种语言的隐私政策 MUST 载明连接有道云笔记时保存什么、保存多久、什么内容发给网易和 DeepSeek，以及删除插件和注销不删什么；用户协议 MUST 载明用户同意加密保存所填密钥并按操作发送需要的内容。

#### Scenario: 有道云笔记存什么和存多久
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、保存期限表和安全措施段落
- **THEN** 第 5 点中文含「连得上才加密保存」「同时保存您同意连接的时间」「聊天里的笔记卡片可能带有笔记全文」，英文含 `store it in encrypted form only if the connection works`、`store when you agreed to connect`、`may carry the full text of a note`
- **AND** 密钥行中文含「保存到您断开连接、卸载或删除插件，或注销账号」，英文含 `Kept until you disconnect, uninstall or delete the plugin, or delete your account`
- **AND** 安全措施段落中文含「有道云笔记和外部服务的密钥加密保存」，英文含 `the keys for Youdao Note and external services are stored encrypted`

#### Scenario: 有道云笔记发给谁和删不掉什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、网易行、跨境传输段落和用户协议第六条第（三）款
- **THEN** 第 5 点中文含「前200字」「前4000字」「发送给 DeepSeek 用于回复」「注销账号都不会删除它」，英文含 `first 200 characters`、`first 4,000 characters`、`sent to DeepSeek`、`neither uninstalling the plugin nor deleting your account removes it`
- **AND** 网易行中文含「您的密钥」「搜索的词」「中国境内」，英文含 `Your key`、`search words`、`Mainland China`
- **AND** 跨境传输段落中文含「笔记内容和搜索的词会发送给有道」，英文含 `your notes and search words are sent to Youdao`
- **AND** 协议中文含「连接有道云笔记，或者接入、安装外部服务，即同意」，英文含 `By connecting Youdao Note, or connecting or installing an external service, you consent`
- **AND** 第 5 点中文含「查到的笔记的编号、标题」「要读的那一篇的编号和前4000字」，英文含 `the note numbers, titles`、`the number and the first 4,000 characters`
- **AND** 网易行中文含「运营方为杭州网易竹邮科技有限公司」，英文含 `operated by Hangzhou NetEase Bamboo Mail Technology Co., Ltd.`；协议含「飞书、网易、您接入的外部服务」和 `Feishu, NetEase, external services you connect`；中文四份不含「网易有道」，英文不含 `NetEase Youdao`

### Requirement: 载明外部服务的数据
两种语言的隐私政策 MUST 载明接入外部服务时保存什么、保存多久、什么内容发给该服务和 DeepSeek、什么不发送；用户协议 MUST 载明外部服务由第三方运营、改数据的功能直接执行。

#### Scenario: 外部服务存什么和存多久
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 6 点和保存期限表
- **THEN** 第 6 点中文含「我们保存它的地址、连接方式」「加密保存您填的密钥」「试的内容和结果我们不保存」「卸载时删除密钥和停用记录」，英文含 `We store its address, how to connect to it`、`we store the key you enter in encrypted form`、`we do not store what you try or the result`、`uninstalling it deletes the key and the record of functions switched off`
- **AND** 设置行中文含「保存到您删除该插件或注销账号」「其中停用的功能，卸载时就会删除」并以它结尾，英文含 `Kept until you delete the plugin or delete your account`，并以 `the record of functions switched off is deleted when you uninstall it` 结尾
- **AND** 第一条第（十）项第 7 点中文不含「停用记录」，英文不含 `switched off`
- **AND** 密钥行中文含「对方不再接受它时也会删除」，英文含 `also deleted when the other side no longer accepts it`
- **AND** 第 6 点中文含「卸载时删除密钥和停用记录，其他设置保留到您删除插件」，英文含 `and the other settings are kept until you delete the plugin`

#### Scenario: 外部服务发给谁和不发什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 6 点、外部服务行、DeepSeek 行和跨境传输段落
- **THEN** 第 6 点中文含「发给对方的是您填的密钥」「请只接入您信任的服务」，英文含 `what is sent to the service is the key you entered`、`connect only services you trust`
- **AND** 外部服务行中文含「不发送您的邮箱、昵称、用户编号、任务和聊天记录」「由该服务决定」，英文含 `your email, nickname, user ID, tasks, and chat history are not sent`、`Depends on the service`
- **AND** DeepSeek 行中文含「装有外部服务时，每次聊天附带它的内部编号和名字」，英文含 `while external services are installed, their internal numbers and names with every chat message`
- **AND** 跨境传输段落中文含「在它所在的国家或地区处理」，英文含 `processed in the country or region where it operates`

#### Scenario: 协议里的外部服务规则
- **WHEN** 读取两种语言用户协议第三条第（七）款
- **THEN** 中文含「外部服务由第三方运营」「不再向您确认」「「试一次」也会真的改」
- **AND** 英文含 `External services are run by third parties`、`without asking you to confirm`、`"Try it" really makes the change too`
- **AND** 用户协议第三条第（一）款中文含「外部服务每次使用和试用按 AI 的用量扣点」，英文含 `external services charging points by AI usage each time you use or try one`

### Requirement: 载明复盘归类的数据
两种语言的隐私政策 MUST 载明复盘里 AI 归类保存什么、保存多久、发给 DeepSeek 什么和不发什么；用户协议 MUST 载明同意把归类用到的任务和目标数据发给 DeepSeek。

#### Scenario: 归类存什么和存多久
- **WHEN** 读取两种语言隐私政策第一条第（四）项和保存期限表聊天消息一行
- **THEN** 第（四）项中文含「每件事归到哪一类、哪一小类」「按事情名字的摘要保存，不另存名字」「心理状况、家庭情况」，英文含 `the category and subcategory of each`、`stored under a digest of the task name`、`state of mind, family life`
- **AND** 聊天消息行中文含「归类结果」「保存到您注销账号」，英文含 `review advice and categories`、`delete your account`
- **AND** 第（四）项中文含「摘要不能直接读出名字，但简短的名字可能被猜出来」，聊天消息行含「单独删掉一个任务时，它的归类结果不会跟着删」；英文含 `but a short name could be guessed`、`Deleting a single task does not delete its category`

#### Scenario: 归类发给谁和不发什么
- **WHEN** 读取两种语言隐私政策第二条第（一）项和 DeepSeek 行
- **THEN** 第二条（一）中文含「您在复盘里点「AI 归类」时」「不含日期、备注和聊天内容」，英文含 `when you select "AI sort" in the review`、`but no dates, notes, or chat content`
- **AND** DeepSeek 行中文含「给做完的事归类时，只有您正在看的那一期里」，英文含 `for sorting finished tasks, only the names of finished tasks in the period you are viewing`
- **AND** 用户协议第四条第（六）款中文含「心理状况、家庭情况、财务状况」，英文含 `state of mind, family, financial status`

### Requirement: 载明插件市场的数据
两种语言的隐私政策 MUST 载明申请上架时保存什么、各保存多久、下架和注销后留下什么、装别人插件时记录怎样保存和什么发给作者填的地址、反映问题保存什么。

#### Scenario: 上架存什么和存多久
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 7 点和保存期限表
- **THEN** 第 7 点中文含「另外保存一份送审的内容」「不含您填的密钥和您记下的内容」「送审的内容当即删除」「只是从市场撤下」「没有人在用的整条删除」，英文含 `store a separate copy of what you submit`、`not any key you entered or anything you recorded`、`deleted at once`、`only removes it from the market`、`deleted entirely`
- **AND** 送审内容行中文含「撤回或者没通过审核时删除」，上架内容行含「保存到您注销账号」，反映问题行含「保存到我们处理完或您注销账号」
- **AND** 英文对应三行含 `Deleted when you withdraw it or it is rejected`、`Kept until you delete your account`、`Kept until we have handled them or you delete your account`
- **AND** 送审内容行中文含「插件的名字、图标、没通过的原因和您的用户编号保存到您注销账号」，英文含 `The plugin's name and icon, the reason for a rejection, and your user ID are kept until you delete your account`

#### Scenario: 装别人的插件时发给谁
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 7 点和第四条 DeepSeek 行
- **THEN** 第 7 点中文含「作者看不到是谁装的、记了什么」「会发到作者填的那个地址」「作者就能看到这些」「最多200字」，英文含 `the author cannot see who installed it or what was recorded`、`are sent to the address the author entered`、`the author can see them`、`up to 200 characters`
- **AND** DeepSeek 行中文含「自建插件和市场插件的提示词」，英文含 `prompts, material, practice plans, and records of self-built plugins and market plugins`

### Requirement: 载明插件市场里别人能看到什么
两种语言的隐私政策 MUST 载明插件市场里别人能看到上架插件的哪些内容、看不到什么，审核的人能看到什么。

#### Scenario: 别人能看到的内容
- **WHEN** 读取两种语言隐私政策第四条第（二）项里讲插件市场的段落
- **THEN** 中文含「名字、图标、简介和您填的作者名」「例句和什么时候用」「记录项目」「它的域名、功能的名字和说明」「能看到送审的全部内容，包括提示词和外部服务的完整地址」
- **AND** 英文含 `the name, icon, short description, and author name`、`its example sentences and when it is used`、`record fields`、`its domain name and the names and descriptions of its functions`、`including prompts and the full address of an external service`

#### Scenario: 别人看不到的内容
- **WHEN** 读取同一段落
- **THEN** 中文含「页面上不显示您写给 AI 的提示词」「看不到您的邮箱、昵称、密钥和您自己的记录」「发给那个服务的密钥和内容除外」「页面上不显示是谁写的」
- **AND** 英文含 `The pages do not show the prompts you wrote for AI`、`neither authors nor others get your email, nickname, key, or your own records from us`、`the exception is the key and content sent to an external service you install`、`the page does not show who wrote them`

### Requirement: 载明插件市场的规则和插件权利
两种语言的用户协议 MUST 载明插件市场插件的审核与停用、上架插件的要求和申诉、上架插件的权利归属、授权范围和注销后的处理。

#### Scenario: 上架要求和审核
- **WHEN** 读取两种语言用户协议第三条第（八）款和第七条第（五）款
- **THEN** 中文含「审核只看内容是否合适」「不含广告、违法内容、他人的个人信息」「作者名不能冒充他人或官方」「发邮件到 support@curryxu.com 申诉」
- **AND** 英文含 `The review only looks at whether the content is appropriate`、`no advertising, unlawful content, other people's personal information`、`must not impersonate anyone`、`appeal by emailing support@curryxu.com`

#### Scenario: 权利归属和注销以后
- **WHEN** 读取两种语言用户协议第八条第（五）款
- **THEN** 中文含「权利归您」「写给使用者看的内容（不含提示词）」「除此之外我们不使用它，也不转让给别人」「我们删除您写的提示词和说明」
- **AND** 英文含 `You keep the rights in plugins you list`、`(but not the prompts)`、`we will not use them for anything else or transfer them to anyone else`、`we delete the prompts and descriptions you wrote`

## MODIFIED Requirements

### Requirement: 载明接收方与所在地
两种语言的隐私政策 MUST 用表格列出亚马逊云科技、DeepSeek、飞书、Tavily、支付宝、Apple、GitHub、腾讯（QQ 邮箱）、网易（有道云笔记）、外部服务，每行含处理目的、涉及的数据和所在地；MUST 写明 DeepSeek 在中国境内处理、数据存储在新加坡。

#### Scenario: 接收方表完整
- **WHEN** 读取中文和英文隐私政策的接收方表
- **THEN** 十个接收方各占一行，每行四个单元格都不为空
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

### Requirement: 载明客户端错误信息
两种语言的隐私政策 MUST 载明我的秘书 App 和网页版出错时发送的客户端错误信息：内容与不含的内容、设备上的暂存、限流、用途、公开 Issue、接收方和日志保存期限。

#### Scenario: 发送的内容和不含的内容
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「没有登录时也一样」「错误类型、出错的代码位置」「程序文件的名称和构建编号」「不含错误提示的原文、您的内容和账号信息」
- **AND** 英文含 `whether or not you are logged in`、`the error type, the location in the code`、`names and build identifiers`、`does not include the text of the error message, your content, or your account information`
- **AND** 中文含「客户端错误信息同样可能被整理成公开 Issue」，英文含 `Client error information may also be turned into public issues`

#### Scenario: 暂存与限流
- **WHEN** 读取两种语言的登录 Cookie 项里以「退出登录时」开头的段落（英文以 `Both cookies are cleared` 开头）和日志项
- **THEN** 中文含「客户端错误信息（见第（八）项）」「超过7天仍没发出的」「重置密码、给插件填密钥、添加外部服务和发送错误信息还会按 IP 地址限流」
- **AND** 英文含 `keep client error information (see item (8))`、`still unsent after 7 days`、`resetting passwords, entering a key for a plugin, adding an external service, and sending error information are also rate-limited by IP address`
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
- **AND** 「任务和日历」条中文含「勾选完成时比计划早或晚几天」「任务是年、季、月、周还是日的」，英文含 `how many days early or late you marked it complete`、`whether a task is for a year, quarter, month, week, or day`
- **AND** 「插件」条中文含「自建插件、您接入的外部服务和从市场装的插件，都不记名称和您记下的内容」，英文含 `external services you connected, and plugins installed from the market` 和 `we do not record the plugin's name or what you recorded in it`
- **AND** 「充值、点数和反馈」条中文含「下单、付款和退款的套餐和金额」，英文含 `the package and amount of each order, payment, and refund`
- **AND** 结尾段中文含「仍能对回您的账号」「这个开关默认打开」「关闭后停止记录并删除已有的使用记录」「不受这个开关控制」，英文含 `we can still link it back to your account`、`The switch is on by default`、`existing usage records are deleted`、`is not controlled by this switch`
- **AND** 「插件」条中文含「用外部服务时，还记这次是查东西还是改东西」，英文含 `when an external service is used, we also record whether it was to look something up or to change something`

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
- **AND** DeepSeek 行中文含「在您要求时写复盘建议」「任务（含目标要不要拆成任务、任务归到哪个目标、目标的结果和没做到的原因）」「写复盘建议时只有您正在看的那一期（一周、一个月、一个季度或一年）和前一期」「另外附带您正在看的那一期到期的目标」，英文含 `writing review advice and sorting finished tasks into categories when you ask for it`、`tasks (including whether a goal is to be split into tasks, which goal a task belongs to, the results of goals, and the reasons for missed ones)`、`for writing review advice, only`、`in the period you are viewing (a week, month, quarter, or year) and in the period before it`、`also the goals due in the period you are viewing`
- **AND** 跨境传输段落中文含「写复盘建议用到的任务和目标数据」，英文含 `the task and goal data used to write review advice`

#### Scenario: 协议里的同意
- **WHEN** 读取两种语言用户协议第六条（二）
- **THEN** 中文含「您让助手写复盘建议或给做完的事归类时用到的任务和目标数据」
- **AND** 英文含 `the task and goal data used when you ask the assistant to write review advice or sort finished tasks`

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文都不含「那个月」「前一个月」
- **AND** 英文都不含 `that month`、`the month before`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.10）的主要变化」，英文含 `Main changes in this update (V3.10)`
- **AND** 中文含「连接有道云笔记」「接入您自己填的外部服务」「在复盘里让 AI 给做完的事归类」「开放插件市场」「别人能看到什么」
- **AND** 英文含 `connect Youdao Note`、`connect external services you enter yourself`、`have AI sort finished tasks into categories`、`a plugin market will open`、`what others can see`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.10）的主要变化」，英文含 `Main changes in this update (V3.10)`
- **AND** 中文含「「有道云笔记」、接入外部服务和插件市场的规则」「上架插件的要求、审核和下架」「插件的权利归谁」
- **AND** 英文含 `Youdao Note, connecting external services, and the plugin market`、`the requirements for listing a plugin, review and takedown`、`who holds the rights in a plugin`

### Requirement: 载明插件记录与健康信息
两种语言的隐私政策 MUST 载明自建插件保存插件定义、记录和每日卡片，记录和练习计划可能含热量、睡眠、体重、身体状况等健康信息，哪些内容发给 DeepSeek，卸载与删除的区别；MUST 载明照计划生成的任务在卸载或删除插件后保留。用户协议 MUST 就健康信息取得单独同意。

#### Scenario: 自建插件与健康信息
- **WHEN** 读取中文和英文两份文件
- **THEN** 隐私政策含「热量、睡眠、体重、身体状况」「记下的内容和练习计划由您决定」「最多50条记录」，英文含 `calories, sleep, weight, or physical condition`、`what your practice plans say`、`up to 50 records`
- **AND** 协议含「单独同意」或 `separately consent`

#### Scenario: 聊天和试写时发送的内容
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「插件的内部编号、名称」「开始练习时说的话和本事说明会随每次聊天发送给 DeepSeek」「试写结果我们的服务器不保存」
- **AND** 英文含 `its internal number, name`、`the phrase that starts a practice plan`、`sent to DeepSeek with every chat message`、`the trial result is not stored on our servers`
- **AND** DeepSeek 行中文含「插件的内部编号」，英文含 `their internal numbers`
- **AND** 中文不含「试写结果不保存」，英文不含 `trial result is not saved`

#### Scenario: 卸载后保留的部分
- **WHEN** 读取隐私政策的插件部分
- **THEN** 写明自建插件卸载后定义保留
- **AND** 第 2 点中文含「以及带练习计划的自建插件和市场插件」「排期信息（例如说好的日子和时间、已经排到哪一天）」「卸载或删除插件后仍然保留」，英文含 `self-built plugins and market plugins with a practice plan`、`scheduling details (for example, the days and time you agreed on and how far practice has been scheduled)`、`remain after you uninstall or delete the plugin`
