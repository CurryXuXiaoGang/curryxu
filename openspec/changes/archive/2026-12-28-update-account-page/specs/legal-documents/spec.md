# Spec Delta

## ADDED Requirements

### Requirement: 载明昵称两处共用
两种语言的隐私政策 MUST 载明账号和我的秘书用同一个昵称、在哪两处可以修改、保存昵称修改过的次数且 `cx_access` 里带有它，并 MUST NOT 声称昵称只在注册时填写或两处分开。

#### Scenario: 两处修改
- **WHEN** 读取中文和英文隐私政策的账号部分和秘书设置部分
- **THEN** 中文含「与账号是同一个昵称」「账号页面」「改一处，另一处跟着变」
- **AND** 英文含 `the same one as on your account`、`account page`、`changing it in one place changes the other`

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
