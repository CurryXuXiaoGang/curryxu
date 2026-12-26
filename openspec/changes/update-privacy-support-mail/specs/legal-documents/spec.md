# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: 载明接收方与所在地
两种语言的隐私政策 MUST 用表格列出亚马逊云科技、DeepSeek、飞书、Tavily、支付宝、Apple、GitHub、腾讯（QQ 邮箱），每行含处理目的、涉及的数据和所在地；MUST 写明 DeepSeek 在中国境内处理、数据存储在新加坡。

#### Scenario: 接收方表完整
- **WHEN** 读取中文和英文隐私政策的接收方表
- **THEN** 八个接收方各占一行，每行四个单元格都不为空
- **AND** DeepSeek 行的所在地含「中国境内」或 `mainland China`
- **AND** 腾讯行的所在地含「中国境内」或 `mainland China`
- **AND** 英文飞书行含 `Beijing Feishu Technology Co., Ltd.`

#### Scenario: Tavily 的说明完整
- **WHEN** 读取两种语言的隐私政策
- **THEN** 含 `AlphaAI Technologies Inc.`、`https://tavily.com/privacy`、`support@tavily.com`
- **AND** 中文含「可能保存并用于改进其服务」「保存期限以对方隐私政策为准」「隐私咨询请发邮件到」
- **AND** 英文含 `may retain and use them to improve its services`、`governed by Tavily's privacy policy`、`privacy inquiries`
