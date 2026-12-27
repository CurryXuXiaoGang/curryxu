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
