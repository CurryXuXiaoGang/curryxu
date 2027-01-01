# Spec Delta

## ADDED Requirements

### Requirement: 载明管理页面能看到什么
两种语言的隐私政策 MUST 载明只有运营者能打开、要通过两步验证的管理页面能看到什么、看不到什么、使用记录看得到最近多少天、关闭使用数据统计后显示什么，以及它和博客后台是两回事；开放之前 MUST 写明是开放后才有。

#### Scenario: 谁能打开和用来做什么
- **WHEN** 读取两种语言隐私政策第二条以「管理页面：」开头的段落、使用目的段落和法律依据段落
- **THEN** 该段中文含「开放后，我们将用一个只有我们能打开、要通过两步验证的页面」，英文含 `once it opens, we will use a page that only we can open, after two-step verification`
- **AND** 使用目的中文含「在管理页面上查看等待我们处理的事、用户和使用概况」，英文含 `viewing what is waiting for us to handle and an overview of users and usage`
- **AND** 法律依据中文含「在管理页面上了解有多少用户和他们怎么使用本服务」，英文含 `understanding on the site management page how many users there are and how they use the Service`

#### Scenario: 页面上能看到什么
- **WHEN** 读取两种语言隐私政策第二条的管理页面段落
- **THEN** 中文含「等待审核的文章、笔名和简介」「等待审核和被反映问题的插件」「等待处理的评论条数」「注册人数」「部分遮住的邮箱（@ 前面最多显示前一半，@ 后面完整显示）」「取最近一次登录或续期的时间，没有会话记录时查不到」「最近30天用了几天」「装了哪些内置插件和另外几个插件」「最近7天的每一步操作」「公开文章数和发布时间」「点赞和收藏的次数」「活跃人数、留存」「博客每天的阅读总数」「累计读得最多的公开文章」
- **AND** 英文含 `posts, pen names, and bios waiting for review`、`plugins waiting for review or with reported problems`、`the number of comments waiting for us`、`the number of registered users`、`at most the first half of the part before @ is shown`、`the latest time you logged in or a session was renewed, and not available when there is no session record`、`over the last 30 days, the number of days used`、`which built-in plugins are installed and how many other plugins`、`each action of the last 7 days`、`the number of public posts and when they were published`、`the numbers of likes and saves`、`the number of active users, retention`、`total views for each day`、`the public posts with the most views in total`

#### Scenario: 页面上看不到什么
- **WHEN** 读取两种语言隐私政策第二条的管理页面段落
- **THEN** 中文含「看不到：聊天内容、任务名字、笔记和插件里记的内容」「自建插件和市场插件的名字（送审或被反映问题、需要我们处理的除外）」「您读了哪篇文章、点赞和收藏了哪一篇」「完整的邮箱和密码」
- **AND** 英文含 `does not show: chat content, task names, notes, or what is recorded in plugins`、`the names of self-built plugins and market plugins (except ones submitted for review or reported, which we need to handle)`、`which posts you read, or which ones you liked or saved`、`your full email address or password`

## MODIFIED Requirements

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.12）的主要变化」，英文含 `Main changes in this update (V3.12)`
- **AND** 中文含「只有我们能打开、要通过两步验证的管理页面」「同一个账号在三个站的部分情况放在一起看」「看得到什么、看不到什么」「全站每天的阅读总数」
- **AND** 英文含 `a site management page that only we can open, after two-step verification`、`some information about one account on all three sites can be seen together`、`what can and cannot be seen there`、`a total number of views for the whole site for each day`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.12）的主要变化」，英文含 `Main changes in this update (V3.12)`
- **AND** 中文含「我们将在一个管理页面上看到什么」「博客将记全站每天的阅读总数」「本协议的其他内容没有变化」
- **AND** 英文含 `what we will see on a site management page`、`a total number of views for the whole site for each day`、`nothing else in these Terms has changed`

### Requirement: 载明博客互动的数据
两种语言的隐私政策 MUST 载明博客的阅读量、点赞、收藏、评论、举报和读者资料收集什么、不记什么、保存多久、用途、存在哪里和怎样自助导出与删除；还没开放的功能 MUST 写明不收集对应的信息。

#### Scenario: 阅读量
- **WHEN** 读取两种语言隐私政策第一条第（十一）项
- **THEN** 「阅读量」段中文含「停留约5秒」「摘要，只放在内存里」「以及第一次和最近一次计数的时间」「不记录谁看了什么」「不使用 Cookie 和浏览器存储」「分别保留30天和14天」
- **AND** 英文含 `stay for about 5 seconds`、`held only in memory`、`plus the times of the first and latest counted views`、`does not record who read what`、`no cookies or browser storage`、`30 and 14 days respectively`

#### Scenario: 全站每天的阅读总数
- **WHEN** 读取两种语言隐私政策第一条第（十一）项「阅读量」段和保存期限表
- **THEN** 「阅读量」段中文含「开放后还将记全站每天的阅读总数，只有日期和次数，不含任何人的信息」，英文含 `once this opens, it will also keep a total number of views for the whole site for each day, which is only a date and a count with no information about anyone`
- **AND** 保存期限表「博客全站每天的阅读总数」行中文含「开放后记录」「长期保留」「不含任何人的信息」，英文含 `recorded once this opens`、`Kept long-term`、`containing no information about anyone`

#### Scenario: 读者数据和评论草稿
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的互动段
- **THEN** 中文含「账号编号、昵称和昵称修改过的次数」「您举报了哪条评论」「评论发出后不能修改」「博客不保存您的邮箱」「当前标签页里」
- **AND** 英文含 `your account number, your nickname, and how many times it has been changed`、`which comments you reported`、`Comments cannot be edited once posted`、`The blog does not store your email`、`current browser tab`

#### Scenario: 保存期限
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 中文有读者资料、点赞和收藏、评论、评论举报、阅读量、注销标记六行，评论行含「评论已删除」，阅读量行含「以及第一次和最近一次计数的时间」，注销标记行含「只含账号编号和收到通知的时间」「至少1天」
- **AND** 英文对应六行含 `Comment deleted`、`plus the times of the first and latest counted views`、`only the account number and the time the notice was received`、`at least 1 day`
- **AND** 中文四份正文都不含「只含账号编号）」，英文都不含 `(account number only)`

#### Scenario: 用途、接收方和自助途径
- **WHEN** 读取两种语言隐私政策
- **THEN** 中文产品表博客行含「陆续开放」，限流、用途、法律依据、存储地点和亚马逊云科技行都写到博客（含「审核在博客提交的文章」），第五条（八）含「blog.curryxu.com/me」「导出或删除您的点赞、收藏、评论和举报」
- **AND** 英文对应含 `being opened gradually`、`by your account number`、`reviewing comments and handling reports`、`reviewing posts submitted on the blog`、`export or delete your likes, saved posts, comments, and reports`、`blog databases`、`blog.curryxu.com/me`
- **AND** 中文第一条第（十五）项含「您在博客写的评论、文章、简介和上传的图片除外」，英文含 `the comments, posts, and bio you write`

### Requirement: 载明使用记录
两种语言的隐私政策 MUST 载明我的秘书的使用记录：记什么、不含用户所写内容、编号替换后仍能对回账号、默认打开与关闭办法、在管理页面上看得到最近多少天、关闭后管理页面显示什么、暂存与保存期限、用途和依据、接收方。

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

#### Scenario: 用运维命令查和在管理页面上看
- **WHEN** 读取两种语言第一条第（十四）项的结尾段
- **THEN** 中文含「我们用运维命令查看单个账号的使用记录时」「开放后，我们也将在第二条第（三）项所说的管理页面上查看使用记录」「全部用户的使用情况最多看最近90天」「最近30天的汇总和最近7天的每一步操作」
- **AND** 英文含 `use operations commands to look up the usage records of one account`、`view usage records on the site management page described in Section 2(3)`、`at most the last 90 days`、`a summary of the last 30 days and each action of the last 7 days`

#### Scenario: 关掉使用数据统计后管理页面显示什么
- **WHEN** 读取两种语言第一条第（十四）项的结尾段
- **THEN** 中文含「管理页面上您在我的秘书里的使用情况（包括装了哪些插件）只显示「已关闭」」
- **AND** 英文含 `how you use mysecretary (including which plugins you installed) is shown only as "turned off"`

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

### Requirement: 载明博客内容谁能看到
两种语言的隐私政策 MUST 载明博客上哪些内容公开、哪些只有本人或审核的人看得到、举报人是否显示，以及公开内容可能被复制、删除后收不回副本；MUST 写明博客后台和管理页面是两回事。

#### Scenario: 评论和数量公开
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「评论正文、昵称、评论时间」「阅读量也公开」「下次在博客点赞、收藏、评论或举报时更新」「收不回这些副本」
- **AND** 英文含 `the text of your comments, your nickname, when you commented`、`the next time you like, save, comment, or report`、`cannot recall those copies`

#### Scenario: 不公开的部分
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「只有您自己和审核的人能看到」「看不到您的邮箱，也看不到是谁举报的」「审核评论的人只有我们」
- **AND** 英文含 `only by you and the reviewers`、`not your email or who made a report`、`Comments are reviewed only by us`

#### Scenario: 用户文章的审核和后台能看到什么
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「审核的人只有我们」「公开之前，只有您自己和我们能看到您提交的内容和里面的图片」「您的笔名、主页地址和开始写作的日期（您开始写作以后就能看到）、提交的时间、您公开过的文章（包括已经下线的），以及您有没有被停用和停用的时间」「后台不显示您的邮箱和账号编号，也不显示您没提交的草稿、修改和图片」「没通过或下架的原因，只有您自己和我们能看到」
- **AND** 英文含 `are reviewed only by us`、`only you and we can see what you submitted and the images in it`、`your pen name, page address, and the date you started writing (from the time you start writing)`、`The admin pages do not show your email or account number`、`Only you and we can see why something was not approved or was taken down`

#### Scenario: 博客后台和管理页面是两回事
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「博客后台和第二条第（三）项所说的管理页面是两回事，管理页面会显示部分遮住的邮箱」
- **AND** 英文含 `admin pages are separate from the site management page described in Section 2(3), which does show your partly hidden email address`

#### Scenario: 提醒邮件里没有什么
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「提醒邮件，里面不含标题、正文、笔名和您的账号信息」
- **AND** 英文含 `contains no title, text, pen name, or account information`
