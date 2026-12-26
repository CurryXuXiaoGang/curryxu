## ADDED Requirements

### Requirement: 日常身份只能读处理日志
日常部署身份 MUST 能查询收信处理日志，MUST NOT 能读取来信原文或收件邮箱。

#### Scenario: 每周查被扣下的信
- **GIVEN** 只读权限已添加
- **WHEN** 用日常身份按时间范围查询处理日志
- **THEN** 得到被扣下的信的编号与原因代号

#### Scenario: 读不到来信和收件邮箱
- **WHEN** 用日常身份读取来信存储、转发函数的配置或收信栈
- **THEN** 请求被拒绝
