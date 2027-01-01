# Spec Delta

## ADDED Requirements

### Requirement: 会话查询标出站点所有者
`GET /api/auth/session` 已登录且账号就是部署时指定的站点所有者时 MUST 另返回 `owner: true`。其他任何情况 MUST NOT 出现 `owner` 字段，回复与没有这项功能时逐字相同。这个字段 MUST NOT 用于后台接口的准入判断。

#### Scenario: 所有者
- **GIVEN** 部署时指定了所有者
- **WHEN** 所有者查询会话状态（过没过两步验证、是否需要同意协议都一样）
- **THEN** 回复里 `owner` 为 `true`

#### Scenario: 别人与没有配置
- **GIVEN** 普通用户、没登录的人；或部署时没有指定所有者
- **WHEN** 查询会话状态
- **THEN** 回复里没有 `owner` 这个字段
