# Spec Delta

## ADDED Requirements

### Requirement: 载明复盘建议的数据
两种语言的隐私政策 MUST 载明保存目标结果、没做到的原因和复盘建议，写建议、复盘页聊天和平时聊天各向 DeepSeek 发送什么、不发送什么，以及建议的保存期限；用户协议 MUST 载明同意把写建议用到的任务和目标数据发给 DeepSeek。

#### Scenario: 保存的内容和期限
- **WHEN** 读取两种语言隐私政策第一条第（四）项、保存期限表和亚马逊云科技行
- **THEN** 中文第（四）项含「目标达成了还是没做到，以及您说的没做到的原因；您让助手写的复盘建议」
- **AND** 英文第（四）项含 `whether a goal was achieved or missed, and the reason you gave for missing it; the review advice you ask the assistant to write`
- **AND** 保存期限表聊天消息一行和亚马逊云科技行，中文含「复盘建议」，英文含 `review advice`

#### Scenario: 发送给 DeepSeek 的内容
- **WHEN** 读取两种语言隐私政策第二条（一）、DeepSeek 行和跨境传输段落
- **THEN** 第二条（一）中文含「聊天里查到的和您正在看的页面上的任务和目标」「您在复盘页让助手写建议时」「不含聊天内容、习惯文字、昵称和秘书名字」「还会发送那个月到期的目标」
- **AND** 第二条（一）英文含 `the tasks and goals looked up in chat or shown on the page you are viewing`、`when you ask the assistant to write advice on the review page`、`but not your chat content, habits, nickname, or assistant name`
- **AND** DeepSeek 行中文含「在您要求时写复盘建议」「任务（含目标的结果和没做到的原因）」「写复盘建议时只有」，英文含 `writing review advice when you ask for it`、`including the results of goals and the reasons for missed ones`、`for writing review advice, only`
- **AND** 跨境传输段落中文含「写复盘建议用到的任务和目标数据」，英文含 `the task and goal data used to write review advice`

#### Scenario: 协议里的同意
- **WHEN** 读取两种语言用户协议第六条（二）
- **THEN** 中文含「您让助手写复盘建议时用到的任务和目标数据」
- **AND** 英文含 `the task and goal data used when you ask the assistant to write review advice`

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

### Requirement: 载明插件记录与健康信息
两种语言的隐私政策 MUST 载明自建插件保存插件定义、记录和每日卡片，记录和练习计划可能含热量、睡眠、体重、身体状况等健康信息，哪些内容发给 DeepSeek，卸载与删除的区别；MUST 载明照计划生成的任务在卸载或删除插件后保留。用户协议 MUST 就健康信息取得单独同意。

#### Scenario: 自建插件与健康信息
- **WHEN** 读取中文和英文两份文件
- **THEN** 隐私政策含「热量、睡眠、体重、身体状况」「记下的内容和练习计划由您决定」「最多50条记录」，英文含 `calories, sleep, weight, or physical condition`、`what your practice plans say`、`up to 50 records`
- **AND** 协议含「单独同意」或 `separately consent`

#### Scenario: 聊天和试写时发送的内容
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「开始练习时说的话和本事说明会随每次聊天发送给 DeepSeek」「试写结果我们的服务器不保存」
- **AND** 英文含 `the phrase that starts a practice plan`、`sent to DeepSeek with every chat message`、`the trial result is not stored on our servers`
- **AND** 中文不含「试写结果不保存」，英文不含 `trial result is not saved`

#### Scenario: 卸载后保留的部分
- **WHEN** 读取隐私政策的插件部分
- **THEN** 写明自建插件卸载后定义保留
- **AND** 第 2 点中文含「以及带练习计划的自建插件」「排期信息（例如说好的日子和时间、已经排到哪一天）」「卸载或删除插件后仍然保留」，英文含 `self-built plugins with a practice plan`、`scheduling details (for example, the days and time you agreed on and how far practice has been scheduled)`、`remain after you uninstall or delete the plugin`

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

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.6）的主要变化」，英文含 `Main changes in this update (V3.6)`
- **AND** 复盘建议：中文含「让助手写复盘建议」，英文含 `have the assistant write review advice`
- **AND** 按周练习：中文含「让 AI 起草练习计划」「插件试写的结果」，英文含 `have AI draft a practice plan`、`plugin trial results`
- **AND** 网页版充值：中文含「我的秘书网页版将可以充值」，英文含 `Top-ups will be available in the mysecretary web version`
- **AND** 网页版语音输入和补上网页版：中文含「语音输入、意见反馈、时区」，英文含 `Voice input, feedback, time zone`
- **AND** 设备上的记录：中文含「App 里排好的提醒和一些小记录在您的设备上怎样保存」，英文含 `reminders scheduled in the app, and some small records are kept on your device`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.6）的主要变化」，英文含 `Main changes in this update (V3.6)`
- **AND** 网页版充值：中文含「网页版开通付款后也使用支付宝」，英文含 `will also use Alipay once payment is available there`
- **AND** 复盘建议：中文含「用到的任务和目标数据会发送给 DeepSeek」，英文含 `write review advice is sent to DeepSeek`
- **AND** 按周练习：中文含「AI 起草的练习计划不构成医疗或健康建议」，英文含 `practice plans drafted by AI are not medical or health advice`
- **AND** 网页版语音输入和补上网页版：中文含「网页版的提醒、联网搜索、语音输入和意见反馈」，英文含 `reminders, web search, voice input, and feedback in the web version`
