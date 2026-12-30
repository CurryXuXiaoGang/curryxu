# Spec Delta

## ADDED Requirements

### Requirement: 载明访问日志记录网址
两种语言的隐私政策 MUST 载明访问日志记录请求时间和网址，并 MUST NOT 写成只记录路径。

#### Scenario: 日志项写网址
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「请求时间和网址」「访问日志保留30天」
- **AND** 英文含 `request time and web address`、`access logs for 30 days`

#### Scenario: 不再写路径
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文不含「请求时间和路径」
- **AND** 英文不含 `request time and path`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.5）的主要变化」「博客将提供搜索功能」「记在访问日志里，保留30天」「记录的是网址，不只是路径」
- **AND** 英文含 `Main changes in this update (V3.5)`、`the blog will have a search feature`、`recorded in the access logs, which are kept for 30 days`、`record the web address, not only the path`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.5）的主要变化」「博客搜索的词怎样记录」「本协议的其他内容没有变化」
- **AND** 英文含 `Main changes in this update (V3.5)`、`how the words you search for on the blog are recorded`、`nothing else in these Terms has changed`

## MODIFIED Requirements

### Requirement: 载明博客的数据处理
两种语言的隐私政策 MUST 载明阅读博客不需要登录、没有评论、不要求填写内容，博客上线语言切换和账号入口后会保存语言、查询登录状态、使用语言 Cookie，增加评论等功能前先更新政策，并 MUST 写明访问日志照常记录；博客提供搜索后搜索的词怎样记录也 MUST 载明。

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

#### Scenario: 搜索的词怎样记录
- **WHEN** 读取中文和英文隐私政策第一条第（十一）项
- **THEN** 中文含「您搜索时输入的词会出现在网址里」「和您的 IP 地址一起记在访问日志里，保留30天」「博客的服务日志和数据库不记录您搜索的词」
- **AND** 英文含 `the words you search for appear in the web address`、`together with your IP address, in the access logs, which are kept for 30 days`、`the blog's service logs and database do not record the words you search for`

#### Scenario: 从搜索结果页登录
- **WHEN** 读取中文和英文隐私政策第一条第（十一）项
- **THEN** 中文含「您在搜索结果页点「登录」时」「只用来在登录后回到搜索结果页」
- **AND** 英文含 `If you select "Sign in" on the search results page`、`only so that you can return to the search results after logging in`

## REMOVED Requirements

### Requirement: 载明本次更新的主要变化
**Reason**: 两个场景名带版本号 V3.4，MODIFIED 不允许丢掉旧场景名。
**Migration**: 由「载明当前版本的主要变化」接替，场景名不带版本号。
