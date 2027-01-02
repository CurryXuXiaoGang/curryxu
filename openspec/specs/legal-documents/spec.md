# legal-documents Specification

## Purpose

三个站点和 App 共用一份用户协议与一份隐私政策，任何人不登录就能读到全文和当前版本号，注册与重新确认协议都以这里给出的版本为准。

## Requirements

### Requirement: 获取协议全文
系统 MUST 让任何人（无需认证）通过 `GET /api/legal/terms` 与 `GET /api/legal/privacy` 取得当前版本的协议，响应含 `version`、`html`、`language`。语言按 `Accept-Language` 首项取 `zh` 或 `en`，缺省或其他语言取 `zh`。`version` MUST 等于登录服务当前的版本号。`html` MUST 与仓库中对应语言的协议原文逐字一致，只有原文里标记发布日期的占位换成当前版本号对应的日期。

#### Scenario: 默认返回中文用户协议
- **GIVEN** 请求不带 `Accept-Language`，也没有任何登录信息
- **WHEN** 请求 `GET /api/legal/terms`
- **THEN** 响应 200，`version` 为当前版本号，`language` 为 `zh`，`html` 与换上当前日期的中文用户协议原文逐字一致，不含任何占位

#### Scenario: 英文请求返回英文隐私政策
- **GIVEN** 请求头 `Accept-Language: en-US,en;q=0.9`
- **WHEN** 请求 `GET /api/legal/privacy`
- **THEN** 响应 200，`language` 为 `en`，`html` 与换上当前日期的英文隐私政策原文逐字一致

#### Scenario: 不支持的语言回退中文
- **GIVEN** 请求头 `Accept-Language: fr-FR`
- **WHEN** 请求 `GET /api/legal/terms`
- **THEN** 响应 200，`language` 为 `zh`

### Requirement: 查询协议当前版本
系统 MUST 让任何人（无需认证）通过 `GET /api/legal/version` 取得 `termsVersion` 与 `privacyVersion`。中英文共用同一个版本号，版本号与请求语言无关，且 MUST 等于登录服务当前的版本号。

#### Scenario: 返回当前版本号
- **GIVEN** 请求没有任何登录信息
- **WHEN** 请求 `GET /api/legal/version`
- **THEN** 响应 200，`termsVersion` 与 `privacyVersion` 都是当前版本号，响应体没有其他字段

#### Scenario: 版本号与语言无关且与全文一致
- **GIVEN** 两个请求分别带 `Accept-Language: zh` 与 `en`
- **WHEN** 分别请求版本与两份协议全文
- **THEN** 所有响应里的版本号都是当前版本号，四份正文里写的版本号也是它

### Requirement: 正文版本号一致
用户协议与隐私政策的中文版和英文版（共四份）MUST 在正文里载明同一个版本号和生效日期，版本号是该版正文发布当天的日期，晚于上一版的版本号，等于登录服务当前的版本号，且与全文响应的 `version`、版本查询返回的 `termsVersion`、`privacyVersion` 相同。

#### Scenario: 四份正文与接口版本号相同
- **GIVEN** 服务已启动，发布日期为 D（`YYYY-MM-DD`）
- **WHEN** 读取两种语言的两份协议全文和版本查询结果
- **THEN** 查询结果的两个版本号与每份响应的 `version` 都是 D
- **AND** 中文正文含「版本号：D」和 D 对应的中文生效日期，英文正文含 `Version: D` 和 D 对应的英文生效日期

#### Scenario: 旧版本号不再被接受
- **GIVEN** 访客持有正确的验证码
- **WHEN** 以 `termsVersion` 为 `2026-12-23` 注册
- **THEN** 响应 400，没有账号被创建

### Requirement: 中英文结构一致
每份文件的英文版 MUST 与中文版有相同数量的一级标题、段落、表格行和加粗段，英文版 MUST NOT 含汉字或全角标点。

#### Scenario: 结构数量相同
- **GIVEN** 同一份文件的中英文正文
- **WHEN** 分别统计 `h1`、`p`、`tr`、`strong` 元素个数
- **THEN** 四项个数两两相等

#### Scenario: 英文版没有中文字符
- **WHEN** 检查两份英文正文
- **THEN** 其中没有任何汉字、中文标点或全角字符

### Requirement: 正文只用约定的标记
协议正文 MUST 只使用 `html`、`head`、`meta`、`title`、`style`、`body`、`h1`、`p`、`strong`、`table`、`tr`、`th`、`td` 元素，除 `lang` 与 `charset` 外 MUST NOT 带任何属性。

#### Scenario: 元素在清单内
- **WHEN** 解析四份正文
- **THEN** 出现的元素都在上述清单内

#### Scenario: 没有脚本和链接属性
- **WHEN** 解析四份正文
- **THEN** 没有 `script`、`img`、`a`、`iframe` 元素，也没有 `href`、`src` 或以 `on` 开头的属性

### Requirement: 载明运营者与产品名
四份正文 MUST 载明运营者是个人开发者徐小刚（英文 `Xiaogang Xu`）和邮箱 `support@curryxu.com`，MUST 用 curryxu.com、我的秘书、博客（英文 curryxu.com、mysecretary、blog）称呼三个产品。

#### Scenario: 载明主体与产品
- **WHEN** 读取四份正文
- **THEN** 每份都含运营者姓名、`support@curryxu.com` 和三个产品名

#### Scenario: 不出现旧称呼和占位信息
- **WHEN** 读取四份正文
- **THEN** 不含「智能日程助手」「工作室」「统一社会信用代码」`400-000-0000`、`Smart Schedule Assistant`、`Studio`

### Requirement: 载明接收方与所在地
两种语言的隐私政策 MUST 用表格列出亚马逊云科技、DeepSeek、飞书、Tavily、支付宝、Apple、GitHub、腾讯（QQ 邮箱）、网易（有道云笔记）、印象笔记、外部服务，每行含处理目的、涉及的数据和所在地；MUST 写明 DeepSeek 在中国境内处理、数据存储在新加坡。

#### Scenario: 接收方表完整
- **WHEN** 读取中文和英文隐私政策的接收方表
- **THEN** 十一个接收方各占一行，每行四个单元格都不为空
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

### Requirement: 保留支付年龄权利和法律适用
用户协议 MUST 载明两个月内未消耗订单可退款、年满 16 周岁、适用中华人民共和国法律且不剥夺所在地不可放弃的消费者权利、应用商店条款；隐私政策 MUST 列出查询、更正、删除、导出、撤回同意、反对和投诉的权利及 30 天答复。

#### Scenario: 条款存在
- **WHEN** 读取中文和英文两份文件
- **THEN** 协议含「两个月内」`within two months`、「16周岁」`16 years`、「中华人民共和国法律」`laws of the People's Republic of China`、`Apple`
- **AND** 隐私政策含七项权利和「30天内」`within 30 days`

#### Scenario: 未满年龄的处理
- **WHEN** 读取两种语言的协议和隐私政策
- **THEN** 中文协议含「停止向其提供服务并删除其个人信息」，中文隐私政策含「停止提供服务并删除相关数据」
- **AND** 英文协议含 `delete their personal information`，英文隐私政策含 `delete the related data`

#### Scenario: 自助清除习惯文字
- **WHEN** 读取两种语言的隐私政策的权利部分
- **THEN** 中文含「查看并清除助手记住的习惯文字」，英文含 `view and clear the habits the assistant remembers`

#### Scenario: 不含错误的管辖和时限
- **WHEN** 读取四份正文
- **THEN** 不含「被告住所地」「15 个工作日」「十四周岁」`under 14`

### Requirement: 载明不出售和不跟踪
两种语言的隐私政策 MUST 载明不出售个人信息、不含广告和第三方统计 SDK、不做跨应用跟踪。

#### Scenario: 三项声明
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「我们不出售您的个人信息」「不含广告和第三方统计 SDK」「不做跨应用跟踪」
- **AND** 英文含 `We do not sell your personal information`、`no advertising or third-party analytics SDKs`、`does not track you across other apps`

#### Scenario: 地区说明不相矛盾
- **WHEN** 读取隐私政策的地区说明
- **THEN** 中文含「不为跨情境广告“共享”您的个人信息」，英文含 `for cross-context advertising`

### Requirement: 载明点数退款和支付渠道
两种语言的用户协议 MUST 载明赠送的点数不可退款且不计入可退款金额、退款到账时间取决于支付渠道、可用支付渠道以 App 或网页版的充值页展示为准；MUST NOT 承诺到账天数。

#### Scenario: 赠送点数和支付渠道
- **WHEN** 读取中文和英文用户协议
- **THEN** 中文含「不可退款，也不计入可退款金额」「可用的支付渠道和价格以 App 或网页版的充值页展示为准」
- **AND** 英文含 `not refundable and do not count toward the refundable amount`、`as shown on the top-up page in the app or the web version`

#### Scenario: 网页版的付款渠道和公示
- **WHEN** 读取两种语言用户协议第五条（一）（二）（三）（五）
- **THEN** 中文第（一）项含「按照 App 或网页版公示的计费口径」，第（二）（五）项含「以 App 或网页版公示为准」，第（三）项含「网页版开通付款后，也使用支付宝」
- **AND** 英文第（一）（二）（五）项含 `published in the app or the web version`，第（三）项含 `also Alipay in the web version once payment is available there`
- **AND** 中文不含「以 App 内公示为准」「App 内充值页」，英文不含 `in-app top-up page`

#### Scenario: 到账时间不承诺天数
- **WHEN** 读取用户协议的退款条款
- **THEN** 中文含「到账时间取决于支付渠道」，英文含 `depends on how quickly the payment channel processes it`
- **AND** 条款里没有「个工作日」「天内到账」、`business days`、`working days`

### Requirement: 载明公开 Issue 里的标识
两种语言的隐私政策 MUST 写明公开的反馈 Issue 和错误 Issue 不含邮箱、昵称和用户编号，且不因注销撤回。

#### Scenario: 保存期限表和接收方表
- **WHEN** 读取中文和英文隐私政策的保存期限表与 GitHub 行
- **THEN** 中文两处都含「用户编号」和「不含」，英文两处都含 `no email, nickname, or user ID`
- **AND** GitHub 行含「反馈编号」或 `feedback number`

#### Scenario: 不含旧的例外说法
- **WHEN** 读取两种语言的隐私政策
- **THEN** 不含「可能带内部用户编号」和 `may carry your internal user ID`

### Requirement: 载明账号通用和登录数据
四份正文 MUST 载明一个账号在三个站通用、登录数据由 curryxu.com 保存；两种语言的隐私政策 MUST 列出登录数据包括邮箱、密码摘要、昵称、协议同意记录和登录会话记录。

#### Scenario: 账号说明
- **WHEN** 读取四份正文
- **THEN** 中文含「三个站通用」和「登录数据由 curryxu.com 保存」
- **AND** 英文含 `works on all three sites` 和 `kept by curryxu.com`

#### Scenario: 不声称收集没有收集的账号信息
- **WHEN** 读取隐私政策的账号部分
- **THEN** 写明不收集年龄、出生日期、证件号码，没有任何一处声称收集它们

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

### Requirement: 载明飞书笔记的数据
两种语言的隐私政策 MUST 载明飞书笔记保存加密的飞书令牌和笔记表位置、把笔记写进用户自己的飞书、聊天里查到的笔记发给 DeepSeek、断开和卸载各删什么、已写进飞书的内容不随注销删除。

#### Scenario: 五项说明齐全
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「加密后的飞书访问令牌和刷新令牌」「您自己飞书」「前200字」「断开飞书连接时」「不会删除它」
- **AND** 英文含 `access token and refresh token in encrypted form`、`your own Feishu`、`first 200 characters`、`When you disconnect Feishu`

#### Scenario: 不声称断开即撤销授权
- **WHEN** 读取隐私政策的飞书部分
- **THEN** 写明断开不会通知飞书撤销授权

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

### Requirement: 载明客服来信的处理
两种语言的隐私政策 MUST 载明客服来信收集的内容、用途、服务器原信与 QQ 邮箱副本的保存期限、由腾讯在中国境内处理、回信会显示运营者的 QQ 邮箱地址、注销账号不删除来信；MUST NOT 声称电子邮件全程加密传输。用户协议 MUST 载明注销账号不删除来信。

#### Scenario: 收集、转发和保存期限
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「客服来信」「主题、正文和附件」「转发到我们的 QQ 邮箱」「收到后30天自动删除」
- **AND** 英文含 `Support emails`、`subject, message body, and attachments`、`forwarded to our QQ Mail inbox`、`Deleted automatically 30 days after receipt`
- **AND** 保存期限表里 QQ 邮箱副本一行，中文含「处理完您的来信后 1 年内删除（包括已发送和已删除邮件夹）」，英文含 `Deleted within 1 year after we finish handling your email (including the Sent and Deleted folders)`

#### Scenario: 不发转发的信
- **WHEN** 读取隐私政策的客服来信段落
- **THEN** 中文写明扫描未通过的信不转发，过大的信通常只转发一封通知
- **AND** 英文含 `not forwarded` 和 `only a notice`

#### Scenario: 例外、日志和取出的副本如实说明
- **WHEN** 读取隐私政策的客服来信段落
- **THEN** 中文含「能识别出的退信和自动回复」「通常只向 QQ 邮箱发一封」「少数信因为发送失败或超过上限，可能既没有转发也没有通知，原信仍按 30 天保存」「看完即删除取出的副本」「原因代号、错误类型和运行信息，不含邮箱地址、主题和正文」
- **AND** 英文含 `bounces or automatic replies that we can identify`、`usually only a notice`、`because sending fails or a limit is exceeded, an email may be neither forwarded nor announced by a notice; the original is still kept for 30 days`、`delete the retrieved copy after reading it`、`a reason code, error types, and runtime information, not email addresses, subjects, or message bodies`

#### Scenario: 腾讯行和直接发到 QQ 邮箱的后续来信
- **WHEN** 读取中文和英文隐私政策
- **THEN** 腾讯行中文含「发件人名字和邮箱地址、发送时间、主题」，英文含 `The sender name and email address, time sent, subject`
- **AND** 存储地点段落中文含「您直接回到该邮箱的后续来信」，英文含 `any follow-up you send directly to that inbox`
- **AND** 保存期限表 QQ 邮箱副本一行中文含「含您直接回到该邮箱的后续来信」，英文含 `including follow-ups you send directly to that inbox`

#### Scenario: 注销账号与回信
- **WHEN** 读取四份正文
- **THEN** 中文两份含「注销账号不会删除它们」，英文两份含 `not deleted when you delete it`
- **AND** 中文隐私政策含「您会看到那个邮箱地址」，英文含 `you will see that address`

#### Scenario: 邮件加密如实说明
- **WHEN** 读取中文和英文隐私政策的跨境传输段落
- **THEN** 中文含「电子邮件是例外」，英文含 `email is the exception`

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

### Requirement: 载明昵称两处共用
两种语言的隐私政策 MUST 载明账号和我的秘书用同一个昵称、在账号页面、App 和网页版的哪里可以修改、保存昵称修改过的次数且 `cx_access` 里带有它，并 MUST NOT 声称昵称只在注册时填写或两处分开。

#### Scenario: 两处修改
- **WHEN** 读取中文和英文隐私政策的账号部分和秘书设置部分
- **THEN** 中文含「与账号是同一个昵称」「账号页面、App 的“我的”页或网页版的“设置”里修改」「改一处，另一处跟着变」
- **AND** 英文含 `the same one as on your account`、`account page, on the "Me" page of the app, or in Settings in the web version`、`changing it in one place changes the other`

#### Scenario: 修改次数与旧说法
- **WHEN** 读取两种语言的账号部分和 `cx_access` 行
- **THEN** 中文含「修改过的次数」，英文含 `how many times it has been changed`
- **AND** 中文不含「您注册时填写的昵称；」和「它在我的秘书里的显示」，英文不含 `the nickname you enter when you register;`

### Requirement: 载明设置两步验证时的输错次数
两种语言的隐私政策 MUST 载明设置或使用两步验证时输错验证码、恢复码也计入连续输错次数，MUST NOT 声称只有已开启两步验证的账号才计入。

#### Scenario: 设置或使用两步验证
- **WHEN** 读取中文和英文隐私政策的账号部分
- **THEN** 中文含「设置或使用两步验证时」，英文含 `when you set up or use two-step verification`
- **AND** 中文不含「开启两步验证的账号还包括」，英文不含 `if two-step verification is on`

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

### Requirement: 载明访问日志记录网址
两种语言的隐私政策 MUST 载明访问日志记录请求时间和网址，并 MUST NOT 写成只记录路径；网页版充值时支付宝返回和查询订单的网址带什么、同样记入访问日志、登录失效时带到登录页，也 MUST 载明。

#### Scenario: 日志项写网址
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「请求时间和网址」「访问日志保留30天」
- **AND** 英文含 `request time and web address`、`access logs for 30 days`

#### Scenario: 不再写路径
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文不含「请求时间和路径」
- **AND** 英文不含 `request time and path`

#### Scenario: 支付返回的网址
- **WHEN** 读取中文和英文隐私政策第一条第（八）项
- **THEN** 中文含「支付订单号、交易号、支付金额和支付宝的签名」「这些网址同样记在访问日志里」「只用来在登录后回到充值页」
- **AND** 英文含 `the payment order number, transaction number, payment amount, Alipay's signature`、`recorded in the access logs as well`、`only so that you can return to the top-up page after logging in`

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

### Requirement: 载明网页版充值的数据
两种语言的隐私政策 MUST 载明网页版充值时浏览器标签页里临时保存什么和何时删除、订单记录下单平台、支付宝付款结果里的付款人信息只核对不保存、交给支付宝什么和不交什么，并 MUST 在接收方表里写明网页版开通付款后也使用支付宝。

#### Scenario: 标签页里的临时记录
- **WHEN** 读取两种语言隐私政策第一条第（二）项
- **THEN** 中文含「这一笔的支付订单号、有没有从支付宝返回，和您的用户编号」「没有结果的，关闭这个标签页后删除」
- **AND** 英文含 `the payment order number, whether you have come back from Alipay, and your user ID in the current browser tab`、`if there is no result, they are deleted when you close the tab`

#### Scenario: 订单信息和交给支付宝的内容
- **WHEN** 读取两种语言隐私政策第一条第（五）项
- **THEN** 中文含「记录是在 App 还是网页版下的单」「打码后的支付宝账号、支付宝用户编号」「不保存」「不含您的用户编号、昵称和邮箱」
- **AND** 英文含 `whether the order was placed in the app or the web version`、`masked Alipay account, Alipay user ID`、`do not store them`、`it does not include your user ID, nickname, or email address`

#### Scenario: 支付宝和 Apple 行
- **WHEN** 读取两种语言隐私政策的接收方表
- **THEN** 支付宝行中文含「网页版开通付款后也包括网页版」，英文含 `and the web version once payment is available there`
- **AND** 支付宝行中文含「固定的商品名称、付款期限、完成付款需要的技术信息」「退款请求号和固定的退款原因」「支付宝还会从您的浏览器得到 IP 地址、浏览器信息」
- **AND** 支付宝行英文含 `a fixed product name, the payment deadline, and the technical details needed for the payment`、`the refund request number and a fixed refund reason`、`Alipay also gets your IP address, browser information`
- **AND** Apple 行中文含「目前 iOS App 内未开放充值」，英文含 `not currently available in the iOS app`
- **AND** 中文不含「目前 iOS 未开放充值」，英文不含 `not currently available on iOS`

### Requirement: 载明练习计划的数据
两种语言的隐私政策 MUST 载明起草练习计划时发送什么、服务器何时保存计划、问计划和照计划排练习时发给 DeepSeek 的内容，以及网页版没保存的插件内容在浏览器里的暂存与删除；用户协议 MUST 载明 AI 起草的练习计划不构成医疗或健康建议。

#### Scenario: 起草和使用计划
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 4 点和 DeepSeek 行
- **THEN** 第 4 点中文含「让 AI 起草练习计划时」「我们的服务器不保存这段话」「起草的计划在您保存插件以后才存到服务器」「照计划排练习时，计划内容会发送给 DeepSeek」
- **AND** 第 4 点英文含 `When you have AI draft a practice plan`、`is not stored on our servers`、`only after you save the plugin`、`the plan is sent to DeepSeek`
- **AND** DeepSeek 行中文含「在您要求时起草练习计划」「起草计划时写的话」「开始练习时说的话」，英文含 `drafting practice plans when you ask for it`、`write to have a plan drafted`、`the phrases that start practice plans`

#### Scenario: 浏览器里暂存的草稿
- **WHEN** 读取两种语言隐私政策第一条第（二）项
- **THEN** 中文含「包括试写时填的内容和写出来的结果、起草练习计划时写的话和起草好的计划」「都没有的，关闭这个标签页后删除」
- **AND** 英文含 `including what you entered for a trial and its result, what you wrote to have a practice plan drafted, and the drafted plan`、`otherwise it is deleted when you close the tab`

#### Scenario: 协议的健康提示
- **WHEN** 读取两种语言用户协议第四条（六）
- **THEN** 中文含「提示词和练习计划」「AI 起草的练习计划，仅供个人参考，不构成医疗或健康建议」
- **AND** 英文含 `prompts, and practice plans yourself`、`practice plans drafted by AI are for personal reference only and are not medical or health advice`

### Requirement: 载明网页版的功能和设置位置
两份协议的两种语言提到到期提醒、联网搜索、时区同步和查看习惯文字时 MUST 同时写明网页版的情况，MUST NOT 写成只有 App。

#### Scenario: 提醒和联网搜索
- **WHEN** 读取两种语言用户协议第四条（一）和（三）
- **THEN** 中文含「网页版在电脑上打开网页期间，由浏览器弹出通知」「App 版本或网页版为准」「搜索时 App 或网页版里显示的点数」
- **AND** 英文含 `in the web version, browser notifications on a computer while the page is open`、`the app version or web version you use`、`in the app or the web version at the time of the search`
- **AND** 中文不含「Android 上为本地通知」，英文不含 `local notifications on Android`

#### Scenario: 时区和习惯文字
- **WHEN** 读取两种语言隐私政策第一条第（三）项和第五条（八）
- **THEN** 中文含「时区由 App 或网页版自动同步」「网页版的「设置」里查看并清除助手记住的习惯文字」
- **AND** 英文含 `synced automatically by the app or the web version`、`in Settings in the web version`
- **AND** 中文不含「时区由 App 自动同步」，英文不含 `synced automatically by the app.`

### Requirement: 载明设备上的记录
两种语言的隐私政策 MUST 载明我的秘书 App 和网页版为显示和提醒在设备上留下的小记录、其中有的带用户编号、退出登录和注销账号后仍保留到什么时候；MUST 载明 App 开着提醒时交给手机系统的内容、何时清除、什么情况下可能继续弹出。

#### Scenario: 记了什么
- **WHEN** 读取两种语言隐私政策第一条第（二）项
- **THEN** 中文含「今天是否问候过您、每日卡片是否显示过、您在 App 里选择的头像、提醒和朗读的开关、网页版已经弹过的提醒」「有的带有您的用户编号」
- **AND** 英文含 `whether you have been greeted today, whether the daily cards have been shown, the avatars you chose in the app, the switches for reminders and reading aloud, and which reminders have already appeared in the web version`、`some of these include your user ID`

#### Scenario: 退出和注销以后
- **WHEN** 读取两种语言隐私政策第一条第（二）项
- **THEN** 中文含「退出登录、注销账号后仍保留，直到您清除网站数据或卸载 App（手机系统自带的备份里可能还有一份）」
- **AND** 英文含 `They remain after you log out or delete your account, until you clear the site data or uninstall the app (your phone system's own backup may also hold a copy)`

#### Scenario: App 里排好的提醒
- **WHEN** 读取两种语言隐私政策第一条第（二）项
- **THEN** 中文含「任务标题、插件名称和提醒文字会交给您的手机系统」「您在 App 里退出登录、注销账号时清除」「已经排好的提醒可能还会留在手机上并继续弹出」
- **AND** 英文含 `task titles, plugin names, and reminder text are handed to your phone system`、`cleared when you log out or delete your account in the app`、`reminders already scheduled may stay on your phone and keep appearing`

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

### Requirement: 载明聊天时发给 DeepSeek 的内容
两种语言的隐私政策 MUST 在第二条第（一）项和第四条 DeepSeek 行载明聊天内容包括最近的聊天记录及其中注明的信息，以及联网搜索的结果和扣的点数会发给 DeepSeek 用于回复。

#### Scenario: 最近的聊天记录
- **WHEN** 读取两种语言隐私政策第二条第（一）项和第四条 DeepSeek 行
- **THEN** 两处中文都含「包括最近的聊天记录」「不是当天发的消息会注明发送日期」「那一轮新建、修改、删除了几条任务，以及后来有没有撤销」
- **AND** 两处英文都含 `including recent chat history`、`messages from earlier days are marked with the date they were sent`、`how many tasks were created, changed, or deleted in that turn and whether this was later undone`

#### Scenario: 联网搜索的结果和点数
- **WHEN** 读取两种语言隐私政策第二条第（一）项和第四条 DeepSeek 行
- **THEN** 第二条（一）中文含「搜索结果和扣的点数（或者点数不够）会发送给 DeepSeek 用于回复」，英文含 `the search results and the points charged (or the fact that you have too few points) are sent to DeepSeek so it can reply`
- **AND** DeepSeek 行中文含「联网搜索的结果和扣的点数（或者点数不够）」，英文含 `web search results and the points charged (or the fact that you have too few points)`

### Requirement: 载明消息时间和输入方式
两种语言的隐私政策 MUST 在第一条第（四）项载明保存每条消息的时间，以及用户的消息是打字还是语音输入的。

#### Scenario: 中文版
- **WHEN** 读取中文隐私政策第一条第（四）项
- **THEN** 含「每条消息的时间，以及您的消息是打字还是语音输入的」

#### Scenario: 英文版
- **WHEN** 读取英文隐私政策第一条第（四）项
- **THEN** 含 `the time of each message, and whether you typed or spoke it`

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
- **AND** 协议中文含「连接有道云笔记、印象笔记，或者接入、安装外部服务，即同意」，英文含 `By connecting Youdao Note or Yinxiang Biji, or connecting or installing an external service, you consent`
- **AND** 第 5 点中文含「查到的笔记的编号、标题」「要读的那一篇的编号和前4000字」，英文含 `the note numbers, titles`、`the number and the first 4,000 characters`
- **AND** 网易行中文含「运营方为杭州网易竹邮科技有限公司」，英文含 `operated by Hangzhou NetEase Bamboo Mail Technology Co., Ltd.`；协议含「飞书、网易、印象笔记、您接入的外部服务」和 `Feishu, NetEase, Yinxiang Biji, external services you connect`；中文四份不含「网易有道」，英文不含 `NetEase Youdao`

#### Scenario: 选文件夹
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 5 点、保存期限表和网易行
- **THEN** 第 5 点中文含「您可以选笔记记到哪个文件夹」「只保存您选的那个文件夹的编号和名字」「我们会把这一篇挪到您选的文件夹」，英文含 `you can choose which folder your notes go into`、`store only the number and name of the folder you chose`、`we move that note into the folder you chose`
- **AND** 文件夹行中文含「保存到您选回默认、断开连接、卸载插件或注销账号」，英文含 `Kept until you switch back to the default`
- **AND** 网易行中文含「列出文件夹」「您选的文件夹的编号」，英文含 `listing folders`、`the number of the folder you chose`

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

### Requirement: 载明印象笔记插件
两种语言的隐私政策 MUST 载明印象笔记插件（国内版）的运营方、连接后保存什么和何时删除、什么发给印象笔记和 DeepSeek、什么不发送、在哪里处理、不做什么；用户协议 MUST 载明用户同意加密保存所填令牌并按操作发送需要的内容，且使用它须遵守它的服务条款。

#### Scenario: 运营方和发给它什么
- **WHEN** 读取两种语言隐私政策第四条的印象笔记行
- **THEN** 中文含「运营方为北京印象笔记科技有限公司」「app.yinxiang.com」「您的令牌」「笔记（标题和内容）」「搜索的词」「要读的笔记的编号」「您选的笔记本的编号」「从哪一天算起」「不含您在本服务的用户编号、昵称和邮箱」「中国境内」
- **AND** 英文含 `operated by Beijing Yinxiang Biji Technology Co., Ltd.`、`app.yinxiang.com`、`Your token`、`title and content`、`search words`、`the number of the note to read`、`the number of the notebook you chose`、`the date to start from`、`not your user number, nickname, or email`、`Mainland China`

#### Scenario: 发给 DeepSeek 什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点和第四条 DeepSeek 行
- **THEN** 第 8 点中文含「查到的笔记的编号、标题、每条内容的前200字和时间（最多10条）」「要读的那一篇的编号、标题和前4000字」「发送给 DeepSeek 用于回复」
- **AND** 英文含 `the note numbers, titles, the first 200 characters of each note, and the times (at most 10 notes)`、`the number, title, and first 4,000 characters`、`sent to DeepSeek`
- **AND** DeepSeek 行中文含「聊天里查到的飞书笔记、有道云笔记和印象笔记」，英文含 `Feishu, Youdao, and Yinxiang Biji notes looked up in chat`

#### Scenario: 令牌怎样保存、何时删除和撤销
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点、保存期限表和安全措施段落
- **THEN** 第 8 点中文含「连得上才加密保存」「同时保存您同意连接的时间」「断开连接、卸载插件或注销账号时，我们删除保存的令牌和您选的笔记本」「不会通知印象笔记作废令牌」「会一次撤销您以前生成的全部令牌」
- **AND** 英文含 `store it in encrypted form only if the connection works`、`store when you agreed to connect`、`we delete the stored token and the notebook you chose`、`do not tell Yinxiang Biji to cancel the token`、`revokes all the tokens you generated before`
- **AND** 令牌行中文含「印象笔记的令牌」「对方不再接受它时也会删除」，英文含 `your Yinxiang Biji token`、`no longer accepts it`
- **AND** 安全措施段落中文含「印象笔记令牌」，英文含 `Yinxiang Biji tokens`

#### Scenario: 不做什么和删不掉什么
- **WHEN** 读取两种语言隐私政策第一条第（十）项第 8 点
- **THEN** 中文含「只支持国内版」「我们不修改、不移动、不删除您的印象笔记」「不读取笔记里的图片和附件」「卸载插件或注销账号都不会删除它」
- **AND** 英文含 `the China edition of Evernote only`、`We do not change, move, or delete your Yinxiang Biji notes`、`do not read images or attachments`、`neither uninstalling the plugin nor deleting your account removes it`

#### Scenario: 在哪里处理和协议里的同意
- **WHEN** 读取两种语言隐私政策的跨境传输段落和用户协议第四条第（五）款、第六条第（三）款
- **THEN** 跨境传输段落中文含「发送给印象笔记，在中国境内处理」，英文含 `sent to Yinxiang Biji and processed in mainland China`
- **AND** 第四条（五）中文含「「有道云笔记」和「印象笔记」也一样」「须遵守它们的服务条款」，英文含 `The same applies to Youdao Note and Yinxiang Biji`、`subject to their terms of service`
- **AND** 第六条（三）中文含「连接有道云笔记、印象笔记」「加密保存您填的密钥或令牌」，英文含 `By connecting Youdao Note or Yinxiang Biji`、`the key or token you enter in encrypted form`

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
