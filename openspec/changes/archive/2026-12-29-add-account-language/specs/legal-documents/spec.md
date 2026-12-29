# Spec Delta

## ADDED Requirements

### Requirement: 载明账号里的界面语言
两种语言的隐私政策 MUST 在账号和登录信息里载明保存用户登录后在网页上选过的界面语言，并在本次更新的主要变化里说明换设备也用它。

#### Scenario: 账号信息里列出
- **WHEN** 读取中文和英文隐私政策的账号部分
- **THEN** 中文含「您登录后在网页上选过的界面语言」
- **AND** 英文含 `the interface language you chose on the web pages while logged in`

#### Scenario: 主要变化里说明
- **WHEN** 读取两种语言的「本政策的更新」一节
- **THEN** 中文含「换设备也用它」，英文含 `used on your other devices`
