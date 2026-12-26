# Proposal

## Why

被扣下的信不告警，只写日志，日志留 14 天。日常身份读不了这份日志，每周检查做不起来。

## What Changes

- 给日常身份一份只读内联策略：只能查收信处理日志。由 owner 用管理员添加。
- 手册写明添加、撤销和每周查的命令。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `support-mail`：增加日常身份的读取范围。

## Impact

用户可见行为：无。数据兼容：无。性能：无。安全/隐私：日常身份多一项读日志权限，日志不含邮箱、主题、正文。无障碍：无。可观测性：每周检查可用日常身份做。构建/部署：owner 加一次内联策略。

## Non-goals

不给取原信的权限；不加告警；不改收信栈。
