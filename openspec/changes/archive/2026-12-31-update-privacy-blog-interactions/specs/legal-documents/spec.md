# Spec Delta

## ADDED Requirements

### Requirement: 载明博客互动的数据
两种语言的隐私政策 MUST 载明博客的阅读量、点赞、收藏、评论、举报和读者资料收集什么、不记什么、保存多久、用途、存在哪里和怎样自助导出与删除；还没开放的功能 MUST 写明不收集对应的信息。

#### Scenario: 阅读量
- **WHEN** 读取两种语言隐私政策第一条第（十一）项
- **THEN** 「阅读量」段中文含「停留约5秒」「摘要，只放在内存里」「不记录谁看了什么」「不使用 Cookie 和浏览器存储」「分别保留30天和14天」
- **AND** 英文含 `stay for about 5 seconds`、`held only in memory`、`does not record who read what`、`no cookies or browser storage`、`30 and 14 days respectively`

#### Scenario: 读者数据和评论草稿
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的互动段
- **THEN** 中文含「账号编号、昵称和昵称修改过的次数」「评论发出后不能修改」「博客不保存您的邮箱」「当前标签页里」
- **AND** 英文含 `your account number, your nickname, and how many times it has been changed`、`Comments cannot be edited once posted`、`The blog does not store your email`、`current browser tab`

#### Scenario: 保存期限
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 中文有读者资料、点赞和收藏、评论、评论举报、阅读量、注销标记六行，评论行含「评论已删除」，注销标记行含「至少1天」
- **AND** 英文对应六行含 `Comment deleted`、`at least 1 day`

#### Scenario: 用途、接收方和自助途径
- **WHEN** 读取两种语言隐私政策
- **THEN** 中文产品表博客行含「陆续开放」，限流、用途、法律依据、存储地点和亚马逊云科技行都写到博客，第五条（八）含「blog.curryxu.com/me」和「对文章的举报按第三条的期限删除」
- **AND** 英文对应含 `being opened gradually`、`by your account number`、`reviewing comments and handling reports`、`blog databases`、`blog.curryxu.com/me`
- **AND** 中文第一条第（十五）项含「您在博客写的评论、文章和上传的图片除外」，英文含 `the comments and posts you write`

### Requirement: 载明博客内容谁能看到
两种语言的隐私政策 MUST 载明博客上哪些内容公开、哪些只有本人或审核的人看得到、举报人是否显示，以及公开内容可能被复制、删除后收不回副本。

#### Scenario: 评论和数量公开
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「评论正文、昵称、评论时间」「阅读量也公开」「下次在博客点赞、收藏、评论或举报时更新」「收不回这些副本」
- **AND** 英文含 `the text of your comments, your nickname, when you commented`、`the next time you like, save, comment, or report`、`cannot recall those copies`

#### Scenario: 不公开的部分
- **WHEN** 读取两种语言隐私政策第四条（二）
- **THEN** 中文含「只有您自己和审核的人能看到」「看不到您的邮箱，也看不到是谁举报的」「提醒邮件，里面不含举报的内容和您的账号信息」
- **AND** 英文含 `only by you and the reviewers`、`not your email or who made a report`、`neither the report nor your account information`

### Requirement: 载明博客作者的数据
两种语言的隐私政策 MUST 载明博客作者的资料、邀请、文章、草稿、图片和举报下架记录收集什么、哪些公开、保存多久，以及浏览器备份、导出、退出写作、注销和停用后怎样处理。

#### Scenario: 作者段落
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的作者段
- **THEN** 中文含「两步验证」「去掉拍摄地点」「账号编号和邮箱不公开」「浏览器里留一份备份」「已注销的作者」「请在注销前先退出写作」
- **AND** 英文含 `two-step verification`、`where a photo was taken is removed`、`not made public`、`backed up in your browser`、`Former author`、`stop being an author before you delete your account`

#### Scenario: 停用以后和删除后的记录
- **WHEN** 读取两种语言隐私政策
- **THEN** 中文作者段含「停用您的作者资格后」「退出写作并选择删除」
- **AND** 保存期限表中文有作者资料、邀请链接、文章和草稿、图片、删除后留下的记录、文章举报、下架记录七行，图片行含「30天内可以恢复」，文章举报行含「180天」
- **AND** 英文含 `withdraw your author status`、`within 30 days`、`180 days`

#### Scenario: 下架停用日志、保留文章和停用以后
- **WHEN** 读取两种语言隐私政策第一条第（十一）项的作者段
- **THEN** 中文含「服务日志只记内部编号和做了什么，不记您的账号编号和文章内容」「您自己在这些文章下写的评论会删除」「不能再写作、上传和审核评论」
- **AND** 英文含 `the service logs record only an internal number and what was done`、`the comments you wrote on those posts are deleted`、`you can no longer write, upload, or review comments`

#### Scenario: 主页地址和删除后的记录
- **WHEN** 读取两种语言隐私政策的保存期限表
- **THEN** 作者资料行中文含「主页地址会单独长期保留，只用来防止别人冒用，不再对应您的账号」，英文含 `the page address is kept on its own long-term`
- **AND** 删除后留下的记录行中文含「状态」「文件格式」「只标明内容已删除」，英文含 `status`、`file format`、`only show that the content was deleted`

### Requirement: 载明评论规则和作者守则
两种语言的用户协议 MUST 载明博客和作者的定义、评论规则、作者守则、下架与停用、对博客违规账号可采取的措施，以及博客内容不代表运营者和侵权反映渠道。

#### Scenario: 评论规则和违规措施
- **WHEN** 读取两种语言用户协议
- **THEN** 第七条（三）中文含「经审核通过后才公开」「含网址的评论也一样」「自动隐藏」，英文含 `only after approval`、`containing a web address`、`hidden automatically`
- **AND** 第十条（三）中文含「禁止在博客评论、下架文章、停用作者资格」，英文含 `bar you from commenting on the blog`
- **AND** 第九条（五）中文含「不代表我们」，英文含 `do not represent ours`

#### Scenario: 作者守则
- **WHEN** 读取两种语言用户协议
- **THEN** 第七条（四）中文含「原创的或您有权使用」「文章发布前不经我们审核」「不能重新发布」「support@curryxu.com」，英文含 `your own or that you have the right to use them`、`not reviewed by us before they are published`、`cannot publish it again`
- **AND** 第一条（三）中文含「受邀的作者」，第四条（一）含「这些功能陆续开放」，第六条（一）含「您在博客的点赞」，英文含 `authors we invite`、`opened gradually`、`your likes, saved posts`

### Requirement: 载明作者文章的权利
两种语言的用户协议 MUST 载明作者文章和图片的著作权归作者、授权给运营者的用途范围、停止展示的时点、退出写作和注销时的处理，以及读者评论的展示授权。

#### Scenario: 授权范围
- **WHEN** 读取两种语言用户协议第八条
- **THEN** 第八条（四）中文含「著作权归作者」「除此之外我们不使用它们，也不转让给别人」「站点地图」，英文含 `belongs to the author`、`we will not use them for anything else or transfer them to anyone else`、`sitemap`
- **AND** 第八条（二）中文含「您删除后，我们停止展示」，英文含 `once you delete them, we stop showing them`

#### Scenario: 退出和注销
- **WHEN** 读取两种语言用户协议第八条（四）
- **THEN** 中文含「下线或删除后，我们停止展示」「上述授权继续有效」「没有先退出写作就注销账号的，我们删除全部文章和图片」
- **AND** 英文含 `we stop showing it`、`this authorization continues`、`we delete all your articles and images`

## MODIFIED Requirements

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
- **THEN** 中文含「博客的服务器生成文章页面时不读取它」「用来认出您的账号」「打开写作后台或在那里操作时，博客也会读取它」「是不是博客作者、是否通过了两步验证」「博客不保存它」
- **AND** 英文含 `does not read it when producing a post's page`、`to recognize your account`、`writing dashboard`、`whether you are a blog author and whether you passed two-step verification`、`The blog does not store it`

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

#### Scenario: 旧说法不再出现
- **WHEN** 读取四份正文
- **THEN** 中文四份正文都不含「没有评论，也不要求您填写任何内容」「博客的服务器没有保存读者的账号数据」「以后博客增加评论等功能时，我们会先更新本政策」
- **AND** 英文不含 `there are no comments`、`holds no account data about its readers`、`update this Policy first`

### Requirement: 载明注销与保存期限
两种语言的隐私政策和用户协议 MUST 载明注销后账号立即停用并清除三个站的个人数据、秘书数据在收到通知后清除且通知重试到成功、充值订单和点数保留时带有用户编号、备份最长再留 7 天、用户编号保留到各接收方的通知都送达、每一条送达后立即删除；隐私政策 MUST 载明服务日志 14 天、访问日志 30 天、备份 7 天、验证码超过 24 小时后清理。

#### Scenario: 注销说明
- **WHEN** 读取四份正文
- **THEN** 中文含「立即停用」「三个站的个人数据」「重试到成功」「带有您的用户编号」
- **AND** 英文含 `stops working immediately`、`all three sites`、`retried until it succeeds`、`with your user ID`
- **AND** 中文不含「匿名保留」，英文不含 `kept anonymously`

#### Scenario: 注销通知里的用户编号
- **WHEN** 读取四份正文的注销说明和隐私政策的保存期限表
- **THEN** 中文含「用户编号会保留到通知都送达，每一条送达后立即删除」「我们开始向博客发送注销通知以后」，英文含 `your user ID is kept until every notice is delivered`、`once we start sending account deletion notices to the blog`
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
- **AND** 第 2 点中文含「以及带练习计划的自建插件」「排期信息（例如说好的日子和时间、已经排到哪一天）」「卸载或删除插件后仍然保留」，英文含 `self-built plugins with a practice plan`、`scheduling details (for example, the days and time you agreed on and how far practice has been scheduled)`、`remain after you uninstall or delete the plugin`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.7）的主要变化」，英文含 `Main changes in this update (V3.7)`
- **AND** 中文含「博客将陆续可以点赞、收藏、评论和举报」「受邀的作者可以写文章」「注销账号时，博客也会收到通知」「插件的内部编号」
- **AND** 英文含 `on the blog you will gradually be able to like, save, comment on, and report posts`、`authors we invite will be able to write posts`、`the blog is also notified`、`internal number`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.7）的主要变化」，英文含 `Main changes in this update (V3.7)`
- **AND** 中文含「评论规则、作者守则、文章和评论的权利归谁」「《隐私政策》也有相应更新」
- **AND** 英文含 `the rules for comments and for authors`、`The Privacy Policy has been updated accordingly`

### Requirement: 不声称没有的功能
四份正文 MUST NOT 声称系统具备：选择年龄档位、未成年人使用时长提醒或连续使用限制、对 AI 内容做标识、对输入输出做内容审查、开具电子发票，也 MUST NOT 声称日志记录助手回复的文字。

#### Scenario: 中文版不含
- **WHEN** 读取两份中文正文
- **THEN** 不含「年龄档位」「使用时长提醒」「连续使用限制」「内容审查」「电子发票」

#### Scenario: 英文版不含
- **WHEN** 读取两份英文正文
- **THEN** 不含 `age bracket`、`usage time reminders`、`invoice`、`content moderation`

#### Scenario: 不含回复片段日志
- **WHEN** 读取两种语言的隐私政策
- **THEN** 不含「最多40个字」「回复片段」，英文不含 `first 40 characters`、`part of a reply`
