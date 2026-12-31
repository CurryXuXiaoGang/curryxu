# Spec Delta

## ADDED Requirements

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
- **THEN** 中文含「App 支持读屏操作以后」「从您操作一次麦克风按钮开始，到再操作一次或录音自动停止为止」
- **AND** 英文含 `once voice input in the app supports screen readers`、`from when you activate the microphone button until you activate it again or recording stops by itself`

#### Scenario: 发送以后才保存和上滑发送
- **WHEN** 读取两种语言隐私政策第一条第（九）项
- **THEN** 中文含「您发送后才作为聊天内容保存」「App 支持上滑发送以后，您按住说话，上滑再松开，识别完就直接发送」
- **AND** 英文含 `saved as chat content only after you send it`、`once the app supports swiping up to send`、`the text is sent as soon as recognition finishes`
- **AND** 中文四份正文都不含「您点击发送后才作为聊天内容保存」，英文都不含 `only after you tap send`

### Requirement: 载明当前版本的主要变化
两份协议的两种语言 MUST 各有一段本次更新，只说明当前版本相对上一版的主要变化，版本号与正文一致。其他需求 MUST NOT 依赖这一段的字句；每发一版只改这一条需求和这一段。

#### Scenario: 隐私政策的主要变化
- **WHEN** 读取两种语言隐私政策的本次更新
- **THEN** 中文含「本次更新（V3.8）的主要变化」，英文含 `Main changes in this update (V3.8)`
- **AND** 中文含「最近的聊天记录」「联网搜索的结果和扣的点数」「每条消息的时间」「上滑直接发送」「读屏功能」
- **AND** 英文含 `recent chat history`、`web search results and the points charged`、`the time of each message`、`swipe up to send directly`、`screen reader`

#### Scenario: 用户协议的主要变化
- **WHEN** 读取两种语言用户协议的本次更新
- **THEN** 中文含「本次更新（V3.8）的主要变化」，英文含 `Main changes in this update (V3.8)`
- **AND** 中文含「还有哪些内容会发送给 DeepSeek」「语音输入的新操作」「本协议的其他内容没有变化」
- **AND** 英文含 `what else is sent to DeepSeek`、`new ways to use voice input`、`nothing else in these Terms has changed`
