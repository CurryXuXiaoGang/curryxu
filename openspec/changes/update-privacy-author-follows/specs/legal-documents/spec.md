# Spec Delta

## ADDED Requirements

### Requirement: 载明博客关注作者的数据
两种语言的隐私政策和用户协议 MUST 载明在博客关注作者时保存什么、用来做什么、在网站上只有本人看得到、存到什么时候、怎样取消和删除、访问日志里能看出什么和看不出什么。

#### Scenario: 存什么和用来做什么
- **WHEN** 读取两种语言隐私政策第一条第（十一）项互动段和第二条第（一）项
- **THEN** 互动段中文以「点赞、收藏、关注、评论和举报：」开头并含「关注了哪些作者」，英文以 `Likes, saved posts, follows, comments, and reports:` 开头并含 `which authors you follow`
- **AND** 第二条（一）中文含「列出您关注的作者写的文章」，英文含 `listing posts by the authors you follow`

#### Scenario: 谁看得到
- **WHEN** 读取两种语言隐私政策第四条第（二）项
- **THEN** 中文含「关注了谁，在网站上只有您自己能看到」「作者看不到是谁关注的」「博客后台和管理页面也不显示」「我们不公开关注的人数」
- **AND** 英文含 `whom you follow can be seen on the site only by you`、`authors cannot see who follows them`、`the blog admin pages and the site management page do not show it either`、`we do not publish the number of followers`

#### Scenario: 存到什么时候和注销
- **WHEN** 读取两种语言隐私政策的保存期限表和注销段落
- **THEN** 关注行中文含「您的账号编号、关注了哪位作者和关注的时间」「取消关注、在博客删除自己的数据或注销账号」「作者退出写作或注销账号时，对这位作者的关注也会删除」
- **AND** 英文关注行含 `your account number, which author you follow, and when you followed them`、`until you unfollow them, delete your data on the blog, or delete your account`、`when an author stops writing or deletes their account, follows of that author are deleted as well`
- **AND** 隐私政策注销段含「点赞、收藏、关注、评论和举报，以及别人对您的关注」和 `likes, saved posts, follows, comments, and reports, and other people's follows of you`

#### Scenario: 登录凭证和访问日志
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的博客说明两段和「阅读量」段
- **THEN** 博客说明两段中文含「点赞、收藏、关注、评论、举报和写文章需要登录」「有没有关注这位作者」「打开作者主页时也会问有没有关注」「打开「喜欢」页」，英文含 `liking, saving, following, commenting, reporting, and writing posts require you to log in`、`whether you follow its author`、`an author page also asks whether you follow that author`、`open the "Following" page`
- **AND** 「阅读量」段中文含「哪位作者的主页」「这些请求的网址里不写是哪篇文章、哪位作者」「可能猜得出来」「分别保留30天和14天」，英文含 `which posts and author pages were opened`、`do not name the post or the author`、`may make it possible to guess`、`30 and 14 days respectively`

#### Scenario: 限流、自助途径和协议
- **WHEN** 读取两种语言隐私政策第一条第（八）项、亚马逊云科技行、产品表博客行和用户协议第四条第（一）款、第六条第（一）款、第十条第（二）款
- **THEN** 中文分别含「点赞、收藏、关注、评论」「博客的点赞、收藏、关注」「关注作者（陆续开放）」「关注作者」「收藏、关注、评论和举报」「收藏、关注、评论和举报」
- **AND** 英文对应含 `liking, saving, following`、`likes, saved posts, follows`、`follow authors`、`following authors`、`your likes, saved posts, follows`、`likes, saved posts, follows`
- **AND** 第五条第（八）项含「取消关注」和 `unfollow authors`

### Requirement: 载明作者的总阅读量公开
两种语言的隐私政策 MUST 载明每位作者全部公开文章的总阅读量公开，且不显示是谁看过。

#### Scenario: 公开说明里列出
- **WHEN** 读取两种语言隐私政策第四条第（二）项
- **THEN** 中文含「每位作者全部公开文章的总阅读量也公开」，英文含 `so is each author's total number of views across their public posts`

#### Scenario: 不显示是谁看过
- **WHEN** 读取同一段落
- **THEN** 中文含「但不显示是谁点的赞、谁看过」，英文含 `not who liked or read it`

### Requirement: 载明备份里已删除数据的保留时间
两种语言的隐私政策和用户协议 MUST 载明数据库备份每天一份、保留 7 天、实际清除可能晚几天，已删除的数据可能在备份中再保留约 10 天；MUST NOT 写成最长再保留 7 天。

#### Scenario: 备份行和注销段落
- **WHEN** 读取两种语言保存期限表的数据库备份行和两份文件的注销段落
- **THEN** 备份行中文含「每天一份，保留7天」「实际清除可能晚几天」「可能在备份中再保留约10天」，英文含 `One a day, kept for 7 days`、`a few days late`、`about another 10 days`
- **AND** 两处注销段落中文含「备份可能再」「约10天」，英文含 `about another 10 days`

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文不含「最长可能在备份中再保留7天」「备份最长再留7天」「备份最长再保留7天」
- **AND** 英文不含 `for up to another 7 days`

## MODIFIED Requirements

### Requirement: 载明注销与保存期限
两种语言的隐私政策和用户协议 MUST 载明注销后账号立即停用并清除三个站的个人数据、秘书数据在收到通知后清除且通知重试到成功、充值订单和点数保留时带有用户编号、已删除的数据可能在备份中再保留约 10 天、用户编号保留到各接收方的通知都送达、每一条送达后立即删除；隐私政策 MUST 载明服务日志 14 天、访问日志 30 天、备份保留 7 天、验证码超过 24 小时后清理。

#### Scenario: 注销说明
- **WHEN** 读取四份正文
- **THEN** 中文含「立即停用」「三个站的个人数据」「重试到成功」「带有您的用户编号」
- **AND** 英文含 `stops working immediately`、`all three sites`、`retried until it succeeds`、`with your user ID`
- **AND** 中文不含「匿名保留」，英文不含 `kept anonymously`

#### Scenario: 注销通知里的用户编号
- **WHEN** 读取四份正文的注销说明和隐私政策的保存期限表
- **THEN** 中文含「用户编号会保留到通知都送达，每一条送达后立即删除」「为通知我的秘书和博客清除数据」，英文含 `your user ID is kept until every notice is delivered`、`so that mysecretary and the blog can be told to clear their data`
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
- **AND** 数据库备份行中文以「每天一份，保留7天」开头，英文以 `One a day, kept for 7 days` 开头

#### Scenario: 日志和操作记录里的用户编号
- **WHEN** 读取两种语言隐私政策的注销段落和保存期限表服务日志行
- **THEN** 中文含「服务日志里的用户编号随日志保留14天」「操作记录里可能留有的用户编号」「部分记录带您的用户编号」
- **AND** 英文含 `user ID in service logs is kept with the logs for 14 days`、`activity records`、`some entries carry your user ID`

#### Scenario: 博客的数据和作者图片
- **WHEN** 读取两种语言的注销段落和保存期限表
- **THEN** 中文含「评论已删除」「博客作者的图片文件在删除约30天后清除」，隐私政策注销段含「第一条第（二）项和第（十一）项」，数据库备份行含「您自己删除的」
- **AND** 英文含 `Comment deleted`、`image files of blog authors are removed about 30 days after deletion`、`Sections 1(2) and 1(11)`、`data you delete yourself`

### Requirement: 载明两步验证的数据
两种语言的隐私政策 MUST 载明两步验证保存的数据、用途、删除时机和备份期限、保护办法、日志内容，且 MUST 与实际处理一致。

#### Scenario: 保存的数据与用途
- **WHEN** 读取中文和英文隐私政策的两步验证段落
- **THEN** 中文含「加密后的验证器密钥」「尚未确认的密钥的失效时间」「开启时间」「30秒时段」「输错验证码或恢复码的次数和开始计数的时间」「10个恢复码的摘要和各自的使用时间」「账号编号、创建和更新时间」「该会话通过两步验证的时间」「登录时核对身份」
- **AND** 英文含 `authenticator secret, encrypted`、`not yet confirmed`、`time you turned it on`、`30-second period`、`when that count started`、`digests of 10 recovery codes and when each was used`、`created and updated`、`time that session passed two-step verification`、`check your identity`

#### Scenario: 删除时机
- **WHEN** 读取保存期限表里两步验证数据一行
- **THEN** 中文含「关闭两步验证、注销账号」「超过24小时」「备份中再保留约10天」
- **AND** 英文含 `turn two-step verification off, delete your account`、`more than 24 hours old`、`about another 10 days`

#### Scenario: 保护办法与日志
- **WHEN** 读取安全措施段落和两步验证段落
- **THEN** 中文含「加密用的密钥不在数据库里」「恢复码只保存摘要」「事件名称和您的账号编号」「邮箱地址的摘要」
- **AND** 英文含 `key that is not in the database`、`only as digests`、`event name and your account number`、`digest of your email address`

#### Scenario: Cookie、锁定计数和接收方
- **WHEN** 读取 `cx_access` 行、账号和登录信息段落、亚马逊云科技行
- **THEN** 中文分别含「两步验证标记」「还包括验证码和恢复码」「两步验证数据」
- **AND** 英文分别含 `two-step verification marker`、`including wrong verification or recovery codes`、`two-step verification data`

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
- **AND** 使用记录行中文含「超过180天」「注销账号时删除」「备份中再保留约10天」「不含任何个人标识」，英文含 `more than 180 days old`、`delete your account`、`about another 10 days`、`no personal identifier`
- **AND** 该段中文含「会立即从您当时使用的设备上删除」「发现统计已关闭或那台设备上的登录已失效时才删除」「手机系统自带的备份里可能还有一份」
- **AND** 该段英文含 `deleted immediately from the device you are using`、`finds that the statistics are off or that your login on that device is no longer valid`、`own backup may also hold a copy`

#### Scenario: 用途、依据、权利和接收方
- **WHEN** 读取用途、法律依据、自助途径和接收方表
- **THEN** 中文分别含「分析功能的使用情况来改进产品」「记录我的秘书的使用情况」「可以关闭使用数据统计」「使用记录」
- **AND** 英文分别含 `analyzing how features are used`、`recording how you use mysecretary`、`turn off usage statistics`、`usage records`
- **AND** 第一条第（十五）项中文含「功能和用途直接相关」，英文含 `features and purposes above`

### Requirement: 载明博客互动的数据
两种语言的隐私政策 MUST 载明博客的阅读量、点赞、收藏、关注、评论、举报和读者资料收集什么、不记什么、保存多久、用途、存在哪里和怎样自助导出与删除；还没开放的功能 MUST 写明不收集对应的信息。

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
- **THEN** 中文产品表博客行含「陆续开放」，限流、用途、法律依据、存储地点和亚马逊云科技行都写到博客（含「审核在博客提交的文章」），第五条（八）含「blog.curryxu.com/me」「导出或删除您的点赞、收藏、关注、评论和举报」
- **AND** 英文对应含 `being opened gradually`、`by your account number`、`reviewing comments and handling reports`、`reviewing posts submitted on the blog`、`export or delete your likes, saved posts, follows, comments, and reports`、`blog databases`、`blog.curryxu.com/me`
- **AND** 中文第一条第（十五）项含「您在博客写的评论、文章、简介和上传的图片除外」，英文含 `the comments, posts, and bio you write`

### Requirement: 载明博客内容谁能看到
两种语言的隐私政策 MUST 载明博客上哪些内容公开、哪些只有本人或审核的人看得到、举报人是否显示，以及公开内容可能被复制、删除后收不回副本；MUST 写明博客后台和管理页面是两回事。

#### Scenario: 评论和数量公开
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「评论正文、昵称、评论时间」「阅读量也公开」「下次在博客点赞、收藏、关注、评论或举报时更新」「收不回这些副本」
- **AND** 英文含 `the text of your comments, your nickname, when you commented`、`the next time you like, save, follow, comment, or report`、`cannot recall those copies`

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
- **THEN** 中文含「看不到：聊天内容、任务名字、笔记和插件里记的内容」「自建插件和市场插件的名字（送审或被反映问题、需要我们处理的除外）」「您读了哪篇文章、点赞和收藏了哪一篇、关注了谁」「完整的邮箱和密码」
- **AND** 英文含 `does not show: chat content, task names, notes, or what is recorded in plugins`、`the names of self-built plugins and market plugins (except ones submitted for review or reported, which we need to handle)`、`which posts you read, which ones you liked or saved, or whom you follow`、`your full email address or password`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.14）的主要变化」，英文含 `Main changes in this update (V3.14)`
- **AND** 中文含「博客将能关注作者」「保存您关注了谁和时间」「这个功能开放之前，不收集这些信息」「总阅读量也公开」「数据库备份中再保留约10天」
- **AND** 英文含 `able to follow authors on the blog`、`store whom you follow and when`、`Until this feature opens, none of this information is collected`、`total number of views across their public posts is public`、`database backups for about another 10 days`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.14）的主要变化」，英文含 `Main changes in this update (V3.14)`
- **AND** 中文含「博客将能关注作者」「备份中再保留约10天」
- **AND** 英文含 `able to follow authors on the blog`、`backups for about another 10 days`
