# Spec Delta

## ADDED Requirements

### Requirement: 载明两步验证的数据
两种语言的隐私政策 MUST 载明两步验证保存的数据、用途、删除时机和备份期限、保护办法、日志内容，且 MUST 与实际处理一致。

#### Scenario: 保存的数据与用途
- **WHEN** 读取中文和英文隐私政策的两步验证段落
- **THEN** 中文含「加密后的验证器密钥」「尚未确认的密钥的失效时间」「开启时间」「30秒时段」「输错验证码或恢复码的次数和开始计数的时间」「10个恢复码的摘要和各自的使用时间」「账号编号、创建和更新时间」「该会话通过两步验证的时间」「登录时核对身份」
- **AND** 英文含 `authenticator secret, encrypted`、`not yet confirmed`、`time you turned it on`、`30-second period`、`when that count started`、`digests of 10 recovery codes and when each was used`、`created and updated`、`time that session passed two-step verification`、`check your identity`

#### Scenario: 删除时机
- **WHEN** 读取保存期限表里两步验证数据一行
- **THEN** 中文含「关闭两步验证、注销账号」「超过24小时」「备份中再保留7天」
- **AND** 英文含 `turn two-step verification off, delete your account`、`more than 24 hours old`、`up to another 7 days`

#### Scenario: 保护办法与日志
- **WHEN** 读取安全措施段落和两步验证段落
- **THEN** 中文含「加密用的密钥不在数据库里」「恢复码只保存摘要」「事件名称和您的账号编号」「邮箱地址的摘要」
- **AND** 英文含 `key that is not in the database`、`only as digests`、`event name and your account number`、`digest of your email address`

#### Scenario: Cookie、锁定计数和接收方
- **WHEN** 读取 `cx_access` 行、账号和登录信息段落、亚马逊云科技行
- **THEN** 中文分别含「两步验证标记」「还包括验证码和恢复码」「两步验证数据」
- **AND** 英文分别含 `two-step verification marker`、`including wrong verification or recovery codes`、`two-step verification data`

## MODIFIED Requirements

### Requirement: 载明博客不收集个人数据
两种语言的隐私政策 MUST 载明博客目前不收集个人数据、增加评论等功能前先更新政策，并 MUST 写明访问日志照常记录。

#### Scenario: 博客说明
- **WHEN** 读取中文和英文隐私政策
- **THEN** 中文含「博客目前不收集个人数据」「先更新本政策」，英文含 `blog currently collects no personal data`、`update this Policy first`

#### Scenario: 不隐瞒访问日志和 Cookie
- **WHEN** 读取博客部分
- **THEN** 写明访问日志仍会记录、已登录时浏览器会把 `cx_access` 发给博客

#### Scenario: 写作后台读取登录标记
- **WHEN** 读取中文和英文隐私政策的博客部分
- **THEN** 中文含「看文章时，博客不读取它」「打开写作后台或在那里操作时，博客会读取它」「是不是博客作者、是否通过了两步验证」「博客不保存它」
- **AND** 英文含 `When you read posts, the blog does not read it`、`writing dashboard`、`whether you are the blog author and whether you passed two-step verification`、`The blog does not store it`
