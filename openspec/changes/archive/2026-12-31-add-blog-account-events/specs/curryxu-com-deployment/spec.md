# Spec Delta

## MODIFIED Requirements

### Requirement: 线上检查在 GitHub Actions 里运行
线上检查 MUST 能在 GitHub Actions 里不带 AWS 凭证手动运行，并可指定目标地址；本站与博客的任一项不符 MUST 以失败结束并指出项目与实际值。博客的项 MUST 含健康检查，以及不带令牌 POST 账号事件接口 `/api/v1/internal/account-events` 得 401。秘书的健康检查不符 MUST 只提示、不算失败。检查 MUST NOT 依赖秘书的域名解析。

#### Scenario: 全部通过
- **WHEN** 对健康的线上环境运行
- **THEN** 逐项输出通过并以成功结束

#### Scenario: 响应头缺失
- **GIVEN** 页面响应缺少 `Content-Security-Policy`
- **WHEN** 运行线上检查
- **THEN** 以失败结束，输出指出缺的是哪个头

#### Scenario: 秘书已停
- **GIVEN** `mysecretary.curryxu.com` 无法解析，其余一切正常
- **WHEN** 运行线上检查
- **THEN** 输出一行含实际值的提示，并以成功结束

#### Scenario: 博客没有账号事件接口
- **GIVEN** 博客的账号事件接口返回 404
- **WHEN** 运行线上检查
- **THEN** 以失败结束，输出指出该地址与实际状态码
