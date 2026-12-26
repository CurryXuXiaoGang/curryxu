# support-mail Specification

## Purpose

让三个站的用户能通过协议里写明的客服邮箱联系到运营者：来信送到运营者的私人邮箱，可疑邮件与转发失败都不会让信悄悄丢失，也不能被人利用来群发垃圾邮件。

## Requirements

### Requirement: 只收客服地址的来信
系统 MUST 接收并保存发给 `support@curryxu.com` 的邮件，MUST NOT 接收发给本域名其他地址的邮件。

#### Scenario: 客服地址收信
- **WHEN** 任何人向 `support@curryxu.com` 发一封信
- **THEN** 信被保存，并进入转发处理

#### Scenario: 带标签的客服地址
- **WHEN** 任何人向 `support+order@curryxu.com` 这类带 `+标签` 的地址发一封信
- **THEN** 视同发给 `support@curryxu.com`，进入转发处理

#### Scenario: 其他地址不收
- **WHEN** 任何人向 `hello@curryxu.com` 发一封信
- **THEN** 信不被接收，也不被转发

### Requirement: 转发内容与回复对象
转发的信 MUST 由本域名地址发出，显示名带原发件人，回复地址 MUST 是原发件人；正文与附件 MUST 与原信逐字节一致。

#### Scenario: 带附件的信
- **GIVEN** 原发件人 `张三 <zhang@example.com>`，信带一个附件
- **WHEN** 信被转发
- **THEN** 发件人是本域名地址，显示名含「张三」和 `zhang@example.com`，回复地址是 `zhang@example.com`
- **AND** 正文与附件的字节与原信相同

#### Scenario: 原信带自定义回复地址
- **WHEN** 原信带有指向第三方的回复地址
- **THEN** 转发信的回复地址仍是原发件人

### Requirement: 收件人固定
每封转发信 MUST 只发给配置的那一个邮箱，原信里的任何收件人、抄送、密送 MUST NOT 增加收件人。

#### Scenario: 原信有抄送
- **WHEN** 原信抄送了 `other@example.com`
- **THEN** 转发信的实际收件人只有 owner 邮箱
- **AND** 邮件头里的收件地址只有 owner 邮箱，不含原信的收件人和抄送

#### Scenario: 邮件头注入
- **WHEN** 原信的发件人显示名解码后含换行和 `Bcc: victim@example.com`
- **THEN** 转发信没有 `Bcc` 头，实际收件人只有 owner 邮箱

### Requirement: 可疑邮件不转发
垃圾或病毒扫描结果不是通过、或发件域要求拒收且校验失败的邮件，系统 MUST NOT 转发，MUST 保留到期限届满。

#### Scenario: 垃圾或病毒
- **WHEN** 来信的垃圾或病毒扫描结果为未通过
- **THEN** 不发出任何邮件，原信仍在存储里

#### Scenario: 扫描没有结论
- **WHEN** 扫描结果为无法判定或处理失败
- **THEN** 不转发，原信保留，并发出告警

### Requirement: 同一封信只转发一次
同一封收到的信被重复处理时，系统 MUST NOT 再次发出。

#### Scenario: 重复投递
- **GIVEN** 一封信已经转发成功
- **WHEN** 同一封信再次被处理
- **THEN** 不发出任何邮件

#### Scenario: 发送结果不明
- **GIVEN** 发送时超时，不知道是否已发出
- **WHEN** 同一封信被重试
- **THEN** 不再发送，并发出告警，原信仍可取出

### Requirement: 每小时转发上限
任意连续 60 分钟内发出的邮件 MUST NOT 超过 20 封；超出的信 MUST 保留不发，并发出告警。

#### Scenario: 超过上限
- **GIVEN** 过去 60 分钟已发出 20 封
- **WHEN** 第 21 封来信到达
- **THEN** 不发送，原信保留，发出告警

#### Scenario: 窗口过去后恢复
- **GIVEN** 20 封都发生在 60 分钟以前
- **WHEN** 新来信到达
- **THEN** 正常转发

### Requirement: 不形成邮件循环
系统 MUST NOT 转发退信通知、自动回复、来自本转发链路自身地址的信，以及已带本链路转发标记的信。

#### Scenario: 退信与自动回复
- **WHEN** 来信是退信（信封发件人为空或邮件系统地址）或标明是自动回复
- **THEN** 不转发，原信保留

#### Scenario: 转发信又绕回来
- **WHEN** 来信带有本链路的转发标记，或发件人是本链路自己的地址
- **THEN** 不转发

### Requirement: 异常邮件不丢信
无发件人、多个发件人、异常编码的信 MUST 照常处理且原信保留；超过 10 MB 或被发信服务拒收的信，系统 MUST 改发一封说明原信存放位置的短通知。

#### Scenario: 没有或有多个发件人
- **WHEN** 来信没有发件人头，或有多个发件人头
- **THEN** 仍发出一封转发信；没有可用地址时不设回复地址

#### Scenario: 超大邮件
- **WHEN** 来信大于 10 MB
- **THEN** 发出不含附件的短通知，含发件人、主题、大小和原信位置

### Requirement: 失败可知且可找回
转发失败、超限、改发通知、退信、拒发与投诉 MUST 告警到现有运维告警渠道；手册 MUST 说明怎样取出原信。告警与日志 MUST NOT 含邮箱地址、主题或正文。

#### Scenario: 发送失败
- **WHEN** 发送被拒绝或结果不明
- **THEN** 运维告警渠道收到告警，原信仍在存储里

#### Scenario: 日志不含个人信息
- **WHEN** 处理任意来信
- **THEN** 日志里只有信的编号、判定与原因代号

### Requirement: 来信保存期限
保存的原信 MUST 在收到 30 天后自动删除。

#### Scenario: 到期删除
- **WHEN** 原信存满 30 天
- **THEN** 存储按生命周期规则删除它

#### Scenario: 删除部署
- **WHEN** 收信部署被删除
- **THEN** 已存的信仍按同一期限到期删除

### Requirement: 不影响现有发信
启用收信 MUST NOT 修改域名的 DKIM、DMARC、SPF 记录和验证码发信配置。

#### Scenario: 域名记录
- **WHEN** 部署收信
- **THEN** 域名只新增一条邮件交换记录

#### Scenario: 发信权限
- **WHEN** 查看转发程序的权限
- **THEN** 只能以固定发件地址向固定收件人发信

### Requirement: 部署前的保护
部署命令 MUST 在身份不是管理员、或区域里已有别的生效收信规则集时停下且不做任何改动；输出 MUST NOT 含 owner 邮箱。

#### Scenario: 已有别的规则集
- **GIVEN** 区域里另一套收信规则正在生效
- **WHEN** 运行部署命令
- **THEN** 命令报出那套规则的名字并退出，没有任何写操作

#### Scenario: 日常身份
- **WHEN** 用日常部署身份运行部署命令
- **THEN** 命令停下，没有任何写操作

### Requirement: 日常身份只能读处理日志
日常部署身份 MUST 能查询收信处理日志，MUST NOT 能经收信功能（来信存储、转发函数配置、收信栈、处理日志）读到来信原文或收件邮箱。

#### Scenario: 每周查被扣下的信
- **GIVEN** 只读权限已添加
- **WHEN** 用日常身份按时间范围查询处理日志
- **THEN** 得到被扣下的信的编号与原因代号

#### Scenario: 读不到来信和收件邮箱
- **WHEN** 用日常身份读取来信存储或转发函数的配置，或修改收信栈与告警
- **THEN** 请求被拒绝
- **AND** 收信栈信息里的收件邮箱只显示掩码
