# Spec Delta

## MODIFIED Requirements

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.11）的主要变化」，英文含 `Main changes in this update (V3.11)`
- **AND** 中文含「不用邀请，也不用开启两步验证」「经我们审核通过后才公开」「审核时保存什么、谁能看到什么」「评论改成只由我们审核」「读者举报文章的功能暂时不做」「有道云笔记的哪个文件夹」「算在几个目标里」「目标之间也将可以有上下级」
- **AND** 英文含 `without an invitation or two-step verification`、`become public only after we approve them`、`what is stored for review, who can see what`、`Comments will be reviewed only by us`、`The feature for reporting posts is on hold`、`which Youdao Note folder your notes go into`、`count toward several goals`、`a goal will be able to count toward a larger one`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.11）的主要变化」，英文含 `Main changes in this update (V3.11)`
- **AND** 中文含「经我们审核通过后才公开」「审核、下架和停用作者资格的规则」「评论改成只由我们审核和处理」「可以发邮件告诉我们」
- **AND** 英文含 `become public only after we approve them`、`review, takedown, and withdrawing author status`、`reviewed and handled only by us`、`you can email us if an article infringes your rights`

### Requirement: 载明博客的数据处理
两种语言的隐私政策 MUST 载明阅读博客不需要登录和填写内容、哪些操作需要登录、博客何时读取登录标记、语言切换与账号入口和语言 Cookie、访问日志照常记录、搜索的词怎样记录；MUST NOT 再写博客没有评论或不保存读者账号数据。

#### Scenario: 博客说明
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「阅读博客不需要登录」「写文章需要登录」「还没开放的功能不收集对应的信息」，英文含 `you do not need to log in to read the blog`、`require you to log in`、`does not collect the information described for it`
- **AND** 中文不含「博客目前不收集个人数据」，英文不含 `blog currently collects no personal data`

#### Scenario: 不隐瞒访问日志和 Cookie
- **WHEN** 读取博客部分
- **THEN** 写明访问日志仍会记录、已登录时浏览器会把 `cx_access` 发给博客

#### Scenario: 写作后台读取登录标记
- **WHEN** 读取中文和英文隐私政策的博客部分
- **THEN** 中文含「博客的服务器生成文章页面时不读取它」「用来认出您的账号」「打开写作页面或在那里操作时，博客也会读取它」「确认您能不能写作」「博客不保存它」
- **AND** 英文含 `does not read it when producing a post's page`、`to recognize your account`、`When you open the writing pages`、`check whether you can write`、`The blog does not store it`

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

#### Scenario: 搜索的词怎样记录
- **WHEN** 读取中文和英文隐私政策第一条第（十一）项
- **THEN** 中文含「您搜索时输入的词会出现在网址里」「和您的 IP 地址一起记在访问日志里，保留30天」「博客的服务日志和数据库不记录您搜索的词」
- **AND** 英文含 `the words you search for appear in the web address`、`together with your IP address, in the access logs, which are kept for 30 days`、`the blog's service logs and database do not record the words you search for`

#### Scenario: 从搜索结果页登录
- **WHEN** 读取中文和英文隐私政策第一条第（十一）项
- **THEN** 中文含「您在搜索结果页点「登录」时」「只用来在登录后回到搜索结果页」
- **AND** 英文含 `If you select "Sign in" on the search results page`、`only so that you can return to the search results after logging in`

#### Scenario: 外站图片
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的博客说明
- **THEN** 中文含「我们自己写的文章里，可能有放在别的网站上的图片」「用户写的文章里，别的网站的图片只显示成链接」
- **AND** 英文含 `Posts written by us may contain images hosted on other websites`、`images on other websites are shown only as links`

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文四份正文都不含「没有评论，也不要求您填写任何内容」「博客的服务器没有保存读者的账号数据」「以后博客增加评论等功能时，我们会先更新本政策」
- **AND** 英文不含 `there are no comments`、`holds no account data about its readers`、`update this Policy first`

#### Scenario: 邀请写作和举报文章的说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文都不含「受邀」「由我们邀请」「文章发布前不经我们审核」「可以举报文章」「对文章的举报」「我们开始向博客发送注销通知以后」「文章的作者和我们的评论除外」「任务归到哪个目标」
- **AND** 英文都不含 `authors we invite`、`by our invitation`、`report posts`、`reports of posts`、`can report an article`、`not reviewed by us before they are published`、`once we start sending account deletion notices`、`comments by the author of the article and by us`、`which goal a task belongs to`

### Requirement: 载明博客互动的数据
两种语言的隐私政策 MUST 载明博客的阅读量、点赞、收藏、评论、举报和读者资料收集什么、不记什么、保存多久、用途、存在哪里和怎样自助导出与删除；还没开放的功能 MUST 写明不收集对应的信息。

#### Scenario: 阅读量
- **WHEN** 读取两种语言隐私政策第一条第（十一）项
- **THEN** 「阅读量」段中文含「停留约5秒」「摘要，只放在内存里」「以及第一次和最近一次计数的时间」「不记录谁看了什么」「不使用 Cookie 和浏览器存储」「分别保留30天和14天」
- **AND** 英文含 `stay for about 5 seconds`、`held only in memory`、`plus the times of the first and latest counted views`、`does not record who read what`、`no cookies or browser storage`、`30 and 14 days respectively`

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

### Requirement: 载明博客内容谁能看到
两种语言的隐私政策 MUST 载明博客上哪些内容公开、哪些只有本人或审核的人看得到、举报人是否显示，以及公开内容可能被复制、删除后收不回副本。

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

#### Scenario: 提醒邮件里没有什么
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「提醒邮件，里面不含标题、正文、笔名和您的账号信息」
- **AND** 英文含 `contains no title, text, pen name, or account information`

### Requirement: 载明博客作者的数据
两种语言的隐私政策 MUST 载明谁能在博客写文章，作者资料、文章、草稿、图片、审核记录和停用记录收集什么、哪些公开、保存多久，以及浏览器备份、导出、退出写作、注销和停用后怎样处理。

#### Scenario: 作者段落
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的作者段
- **THEN** 中文含「去掉拍摄地点」「账号编号、邮箱、审核状态和原因不公开」「浏览器里留一份备份」「已注销的作者」「请在注销前先退出写作」
- **AND** 英文含 `where a photo was taken is removed`、`are not made public`、`backed up in your browser`、`Former author`、`stop being an author before you delete your account`

#### Scenario: 谁能写和审核后公开
- **WHEN** 读取两种语言隐私政策的产品表博客行和第一条第（十一）项的作者段
- **THEN** 中文含「登录后就可以在博客写文章；文章、笔名、主页地址和简介经我们审核通过后才公开」「只打开写作页面、还没开始写作的，我们不保存作者资料」「您没有公开的文章时，别人打不开您的作者主页」
- **AND** 产品表博客行含「用户写的文章经我们审核后才公开」
- **AND** 英文含 `once you are logged in you can write on the blog`、`become public only after we approve them`、`we store no author record`、`others cannot open your author page`、`posts by users become public only after we approve them`

#### Scenario: 审核时保存什么
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的作者段
- **THEN** 中文含「审核状态、提交的时间、版本和编号，没通过或下架的，还保存我们写的原因」「修改后也要审核，通过之前别人看到的是原来的内容」
- **AND** 英文含 `its review status and the time, version, and number of the submission`、`until they are approved, others keep seeing what was there before`

#### Scenario: 停用以后和删除后的记录
- **WHEN** 读取两种语言隐私政策
- **THEN** 中文作者段含「我们停用您的作者资格，或者暂停所有人的写作时」「单独留下您的账号编号和停用的时间」
- **AND** 保存期限表中文有作者资料、停用记录、文章和草稿、图片、删除后留下的记录、审核记录六行，图片行含「30天内可以恢复」
- **AND** 停用记录行含「退出写作不会删除它」，审核记录行含「等待审核的，保存到您撤回提交、下线文章或者审核通过；没通过或下架的，保存到您再次提交、放弃修改或者删除草稿，原因只留最近一次；您退出写作或注销账号时，都会删除」，文章和草稿行含「包括等待审核和没通过审核的文章」
- **AND** 英文含 `withdraw your author status or pause writing`、`we separately keep your account number`、`within 30 days`、`stopping being an author does not delete it`、`While waiting for review: kept until you withdraw the submission, unpublish the post, or it is approved; if not approved or taken down: kept until you submit again, discard the changes, or delete the draft, with only the latest reason kept; all are deleted when you stop being an author or delete your account`、`waiting for review or were not approved`

#### Scenario: 下架停用日志、保留文章和停用以后
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的作者段
- **THEN** 中文含「服务日志记下做了什么和内部编号，不记您的账号编号、笔名、文章内容和原因」「您自己在这些文章下写的评论会删除」「您不能再写作和上传，也不能自己下线文章」
- **AND** 英文含 `the service logs record what was done and internal numbers`、`the comments you wrote on those posts are deleted`、`you can no longer write or upload, and you cannot unpublish posts yourself`

#### Scenario: 主页地址和删除后的记录
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 作者资料行中文含「公开过的主页地址会和退出写作或注销的月份一起单独长期保留，只用来防止别人冒用，不再对应您的账号」，英文含 `a page address that has been public is kept on its own long-term, together with the month`
- **AND** 删除后留下的记录行中文含「状态」「文件格式」「只标明内容已删除」，英文含 `status`、`file format`、`only show that the content was deleted`

### Requirement: 载明评论规则和作者守则
两种语言的用户协议 MUST 载明博客和作者的定义、评论规则、作者守则、下架与停用、对博客违规账号可采取的措施，以及博客内容不代表运营者和侵权反映渠道。

#### Scenario: 评论规则和违规措施
- **WHEN** 读取两种语言用户协议
- **THEN** 第七条（三）中文含「经审核通过后才公开」「含网址的评论也一样（我们自己的评论除外）」「我们可以隐藏或删除违反本协议的评论」「自动隐藏」，英文含 `only after approval`、`containing a web address`、`(except our own comments)`、`We may hide or delete comments`、`hidden automatically`
- **AND** 第十条（三）中文含「禁止在博客评论、下架文章、停用作者资格」，英文含 `bar you from commenting on the blog`
- **AND** 第九条（五）中文含「不代表我们」，英文含 `do not represent ours`

#### Scenario: 作者守则
- **WHEN** 读取两种语言用户协议
- **THEN** 第七条（四）中文含「原创的或您有权使用」「经我们审核通过后才公开」「修改已公开的内容也要审核」「恢复之前您不能写作，退出后也不能重新开始」「我们会限制可以开始写作的账号数量」「support@curryxu.com」，英文含 `your own or that you have the right to use them`、`become public only after we approve them`、`changes to what is already public are reviewed as well`、`start again after you stop being an author`、`We limit how many accounts can start writing`
- **AND** 第一条（三）中文含「用户写的文章经我们审核后才公开」，第四条（一）含「这些功能陆续开放」「您写的文章经我们审核后才公开」，第六条（一）含「您在博客的点赞」，英文含 `articles written by users become public only after we approve them`、`opened gradually`、`your likes, saved posts`

### Requirement: 载明作者文章的权利
两种语言的用户协议 MUST 载明作者文章和图片的著作权归作者、授权给运营者的用途范围、停止展示的时点、退出写作和注销时的处理，以及读者评论的展示授权。

#### Scenario: 授权范围
- **WHEN** 读取两种语言用户协议第八条
- **THEN** 第八条（四）中文含「著作权归作者」「免费地审核它们」「除此之外我们不使用它们，也不转让给别人」「站点地图」，英文含 `belongs to the author`、`to review them`、`we will not use them for anything else or transfer them to anyone else`、`sitemap`
- **AND** 第八条（二）中文含「您删除后，我们停止展示」，英文含 `once you delete them, we stop showing them`

#### Scenario: 退出和注销
- **WHEN** 读取两种语言用户协议第八条（四）
- **THEN** 中文含「下线或删除后，我们停止展示」「上述授权继续有效」「没有先退出写作就注销账号的，我们删除全部文章和图片」
- **AND** 英文含 `we stop showing it`、`this authorization continues`、`we delete all your articles and images`

### Requirement: 载明注销与保存期限
两种语言的隐私政策和用户协议 MUST 载明注销后账号立即停用并清除三个站的个人数据、秘书数据在收到通知后清除且通知重试到成功、充值订单和点数保留时带有用户编号、备份最长再留 7 天、用户编号保留到各接收方的通知都送达、每一条送达后立即删除；隐私政策 MUST 载明服务日志 14 天、访问日志 30 天、备份 7 天、验证码超过 24 小时后清理。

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

#### Scenario: 日志和操作记录里的用户编号
- **WHEN** 读取两种语言隐私政策的注销段落和保存期限表服务日志行
- **THEN** 中文含「服务日志里的用户编号随日志保留14天」「操作记录里可能留有的用户编号」「部分记录带您的用户编号」
- **AND** 英文含 `user ID in service logs is kept with the logs for 14 days`、`activity records`、`some entries carry your user ID`

#### Scenario: 博客的数据和作者图片
- **WHEN** 读取两种语言的注销段落和保存期限表
- **THEN** 中文含「评论已删除」「博客作者的图片文件在删除约30天后清除」，隐私政策注销段含「第一条第（二）项和第（十一）项」，数据库备份行含「您自己删除的」
- **AND** 英文含 `Comment deleted`、`image files of blog authors are removed about 30 days after deletion`、`Sections 1(2) and 1(11)`、`data you delete yourself`

### Requirement: 载明复盘建议的数据
两种语言的隐私政策 MUST 载明保存目标要不要拆成任务、目标算在哪个更大的目标里、任务归到哪些目标和后来从哪些目标里去掉了、目标结果、没做到的原因和复盘建议，写建议、复盘页聊天和平时聊天各向 DeepSeek 发送什么（按周、月、季或年复盘时是正在看的那一期）、不发送什么，以及建议的保存期限；用户协议 MUST 载明同意把写建议用到的任务和目标数据发给 DeepSeek。

#### Scenario: 保存的内容和期限
- **WHEN** 读取两种语言隐私政策第一条第（四）项、保存期限表和亚马逊云科技行
- **THEN** 中文第（四）项含「目标要不要拆成任务，目标算在哪个更大的目标里；任务归到哪些目标，以及后来从哪些目标里去掉了；目标达成了还是没做到，以及您说的或填写的没做到的原因；您让助手写的复盘建议」
- **AND** 英文第（四）项含 `whether a goal is to be split into tasks, and which larger goal it counts toward; which goals a task belongs to, and which goals it was later removed from; whether a goal was achieved or missed, and the reason you gave for missing it; the review advice you ask the assistant to write`
- **AND** 保存期限表聊天消息一行和亚马逊云科技行，中文含「复盘建议」，英文含 `review advice`

#### Scenario: 发送给 DeepSeek 的内容
- **WHEN** 读取两种语言隐私政策第二条（一）、DeepSeek 行和跨境传输段落
- **THEN** 第二条（一）中文含「聊天里查到的和您正在看的页面上的任务和目标」「您在复盘页让助手写建议时」「不含聊天内容、习惯文字、昵称和秘书名字」「包括目标要不要拆成任务、目标算在哪个更大的目标里、任务归到哪些目标、目标的结果和没做到的原因」「您正在看的那一期（一周、一个月、一个季度或一年）和前一期的安排数和勾选完成数」「您正在看的那一期延期最多的任务的标题和次数」「那一期到期的目标和结果」「还会发送您正在看的那一期到期的目标」
- **AND** 第二条（一）英文含 `the tasks and goals looked up in chat or shown on the page you are viewing`、`when you ask the assistant to write advice on the review page`、`but not your chat content, habits, nickname, or assistant name`、`including whether a goal is to be split into tasks, which larger goal it counts toward, which goals a task belongs to, the results of goals, and the reasons for missed ones`、`in the period you are viewing (a week, month, quarter, or year) and in the period before it`、`the most postponed tasks in the period you are viewing`、`the goals due in that period and their results`、`when you chat on the review page, the goals due in the period you are viewing`
- **AND** DeepSeek 行中文含「在您要求时写复盘建议」「任务（含目标要不要拆成任务、目标算在哪个更大的目标里、任务归到哪些目标、目标的结果和没做到的原因）」「写复盘建议时只有您正在看的那一期（一周、一个月、一个季度或一年）和前一期」「另外附带您正在看的那一期到期的目标」，英文含 `writing review advice and sorting finished tasks into categories when you ask for it`、`tasks (including whether a goal is to be split into tasks, which larger goal it counts toward, which goals a task belongs to, the results of goals, and the reasons for missed ones)`、`for writing review advice, only`、`in the period you are viewing (a week, month, quarter, or year) and in the period before it`、`also the goals due in the period you are viewing`
- **AND** 跨境传输段落中文含「写复盘建议用到的任务和目标数据」，英文含 `the task and goal data used to write review advice`

#### Scenario: 协议里的同意
- **WHEN** 读取两种语言用户协议第六条（二）
- **THEN** 中文含「您让助手写复盘建议或给做完的事归类时用到的任务和目标数据」
- **AND** 英文含 `the task and goal data used when you ask the assistant to write review advice or sort finished tasks`

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文都不含「那个月」「前一个月」
- **AND** 英文都不含 `that month`、`the month before`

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

#### Scenario: 选文件夹
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、保存期限表和网易行
- **THEN** 第 5 点中文含「您可以选笔记记到哪个文件夹」「只保存您选的那个文件夹的编号和名字」「我们会把这一篇挪到您选的文件夹」，英文含 `you can choose which folder your notes go into`、`store only the number and name of the folder you chose`、`we move that note into the folder you chose`
- **AND** 文件夹行中文含「保存到您选回默认、断开连接、卸载插件或注销账号」，英文含 `Kept until you switch back to the default`
- **AND** 网易行中文含「列出文件夹」「您选的文件夹的编号」，英文含 `listing folders`、`the number of the folder you chose`
