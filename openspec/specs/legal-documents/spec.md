# legal-documents Specification

## Purpose

三个站点和 App 共用一份用户协议与一份隐私政策，任何人不登录就能读到全文和当前版本号，注册与重新确认协议都以这里给出的版本为准。

## Requirements

### Requirement: 获取协议全文
系统 MUST 让任何人（无需认证）通过 `GET /api/legal/terms` 与 `GET /api/legal/privacy` 取得当前版本的协议，响应含 `version`、`html`、`language`。语言按 `Accept-Language` 首项取 `zh` 或 `en`，缺省或其他语言取 `zh`。`html` MUST 与仓库中对应语言的协议原文逐字一致。

#### Scenario: 默认返回中文用户协议
- **GIVEN** 请求不带 `Accept-Language`，也没有任何登录信息
- **WHEN** 请求 `GET /api/legal/terms`
- **THEN** 响应 200，`version` 为 `2026-12-23`，`language` 为 `zh`，`html` 与中文用户协议原文逐字一致

#### Scenario: 英文请求返回英文隐私政策
- **GIVEN** 请求头 `Accept-Language: en-US,en;q=0.9`
- **WHEN** 请求 `GET /api/legal/privacy`
- **THEN** 响应 200，`language` 为 `en`，`html` 与英文隐私政策原文逐字一致

#### Scenario: 不支持的语言回退中文
- **GIVEN** 请求头 `Accept-Language: fr-FR`
- **WHEN** 请求 `GET /api/legal/terms`
- **THEN** 响应 200，`language` 为 `zh`

### Requirement: 查询协议当前版本
系统 MUST 让任何人（无需认证）通过 `GET /api/legal/version` 取得 `termsVersion` 与 `privacyVersion`。中英文共用同一个版本号，版本号与请求语言无关。

#### Scenario: 返回当前版本号
- **GIVEN** 请求没有任何登录信息
- **WHEN** 请求 `GET /api/legal/version`
- **THEN** 响应 200，体为 `{"termsVersion":"2026-12-23","privacyVersion":"2026-12-23"}`

#### Scenario: 版本号与语言无关且与全文一致
- **GIVEN** 两个请求分别带 `Accept-Language: zh` 与 `en`
- **WHEN** 分别请求版本与两份协议全文
- **THEN** 所有响应里的版本号都是 `2026-12-23`
