# Spec Delta

## MODIFIED Requirements

### Requirement: 不影响秘书与博客
本站的部署、发布、回滚和切换 MUST NOT 改变共用监听器的默认动作和其他站点的规则，期间 `blog.curryxu.com/healthz` 与（秘书在运行时）`mysecretary.curryxu.com/health` MUST 保持 200。默认动作只能由共用基础设施的部署改变。

#### Scenario: 首次部署后
- **GIVEN** 部署前记录了监听器的默认动作、规则与证书
- **WHEN** 部署完成
- **THEN** 只多出本站的 2 条规则和 1 张证书，原有项不变，两个健康检查均为 200

#### Scenario: 优先级已被占用
- **GIVEN** 本站要用的规则优先级已被别的规则占用
- **WHEN** 运行基础设施部署
- **THEN** 部署以非零状态停止，监听器没有任何变化

### Requirement: 线上检查在 GitHub Actions 里运行
线上检查 MUST 能在 GitHub Actions 里不带 AWS 凭证手动运行，并可指定目标地址；本站与博客的任一项不符 MUST 以失败结束并指出项目与实际值。秘书的健康检查不符 MUST 只提示、不算失败。检查 MUST NOT 依赖秘书的域名解析。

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
