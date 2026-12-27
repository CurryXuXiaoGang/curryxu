# curryxu-com-deployment Specification

## Purpose

让 curryxu.com 的主页、账号页面和登录接口在线上可用，并让站点所有者能安全地发布、回滚、切换和发现故障，同时不影响共用基础设施上的其他站点。

## Requirements

### Requirement: 静态页面经 HTTPS 提供
`https://curryxu.com` MUST 提供主页与账号页面，带 `add-home-site` 规定的安全响应头；明文请求 MUST 被重定向到 HTTPS；不存在的地址 MUST 返回状态码 404；存储静态文件的桶 MUST NOT 可匿名读取。浏览器到 CDN MUST 只接受 TLS 1.2 及以上，CDN 到登录接口源站 MUST 只用 TLS 1.2。

#### Scenario: 打开页面
- **WHEN** 请求 `https://curryxu.com/` 与 `https://curryxu.com/login`
- **THEN** 状态码均为 200，响应带 `Content-Security-Policy`、`Strict-Transport-Security`、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`

#### Scenario: TLS 版本
- **WHEN** 查看线上分发的配置
- **THEN** 最低协议版本为 `TLSv1.2_2021`，登录接口源站只列 `TLSv1.2` 且只走 HTTPS

#### Scenario: 明文、不存在的地址与直接读桶
- **WHEN** 分别请求 `http://curryxu.com/login`、`https://curryxu.com/no-such-page`、桶对象的 S3 地址
- **THEN** 依次得到 301 到 `https://curryxu.com/login`（`:443` 写不写都算）、带同样安全响应头的 404、403

### Requirement: 接口与页面同源且只经 CDN
`https://curryxu.com/api/*` MUST 由登录服务应答且 MUST NOT 被缓存。直接访问负载均衡、Host 为 `curryxu.com` 但没有正确回源密钥的请求 MUST 返回 403，MUST NOT 转给登录服务或「我的秘书」。

#### Scenario: 经 CDN 访问接口
- **WHEN** 请求 `https://curryxu.com/api/auth/jwks.json`
- **THEN** 状态码 200，响应体含带 `kid` 的公钥，`x-cache` 不是命中缓存

#### Scenario: 绕过 CDN
- **WHEN** 直连负载均衡，以 Host `curryxu.com` 分别不带和带错误的 `X-Origin-Verify` 请求 `/api/auth/jwks.json`
- **THEN** 两次都返回 403，响应体不含公钥

#### Scenario: 伪造来源地址
- **WHEN** 同一来源一分钟内经 CDN 发 11 次登录请求，每次带不同的伪造 `X-Forwarded-For`
- **THEN** 第 11 次返回 429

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

### Requirement: 只有 owner 手动从 main 能发布
发布与回滚 MUST 只在人手动触发且指明提交或版本时执行，推送和合并 MUST NOT 触发发布；AWS MUST 拒绝 `main` 以外的分支取得发布凭证。该保证 MUST 不依赖只有公开仓库或付费套餐才有的平台功能。

#### Scenario: 合并不发布
- **WHEN** 一个改了 `apps/home` 的 PR 合并到 `main`
- **THEN** 线上页面不变

#### Scenario: 其他分支或提交号不符
- **WHEN** 从功能分支手动触发发布，或在 `main` 上填写与当前提交不符的提交号
- **THEN** 流程失败，线上版本不变

### Requirement: 登录服务发布失败保留旧版本
发布登录服务 MUST 依次完成推送镜像、数据库迁移、更新服务、线上检查，任一步失败 MUST 停止后续步骤并以失败结束；迁移失败或新版本健康检查不过时，旧版本 MUST 继续服务。

#### Scenario: 迁移失败
- **WHEN** 迁移任务以非零状态退出
- **THEN** 服务仍运行原版本，发布以失败结束

#### Scenario: 新版本起不来
- **WHEN** 新版本启动即退出
- **THEN** 自动回到原版本，发布以失败结束，期间 `/api/auth/jwks.json` 没有非 200 响应

### Requirement: 静态发布不使旧页面失效
发布静态页 MUST 先传带哈希的资源、最后替换页面入口并使缓存失效，MUST NOT 删除以前版本的资源。带哈希的资源 MUST 返回长期缓存头，页面入口 MUST 要求每次回源确认。

#### Scenario: 发布前打开的页面
- **GIVEN** 浏览器持有上一版本的页面入口
- **WHEN** 新版本发布后它请求上一版本引用的脚本与样式
- **THEN** 全部返回 200

#### Scenario: 发布后打开
- **WHEN** 发布完成后请求 `https://curryxu.com/`
- **THEN** 返回新版本的页面入口，`Cache-Control` 为 `no-cache`

### Requirement: 可回滚到以前的版本
登录服务和静态页 MUST 各自能回滚到以前发布过的版本，不重新构建；目标版本不存在时 MUST 失败且不改线上。

#### Scenario: 回滚静态页
- **WHEN** 指定上一次发布的版本回滚静态页
- **THEN** `https://curryxu.com/` 返回上一版本的页面入口且它引用的资源为 200

#### Scenario: 版本不存在
- **WHEN** 指定一个没有发布过的版本回滚
- **THEN** 流程失败，线上版本不变

### Requirement: 密钥可更换且不外泄
签名私钥、验证码密钥和回源密钥 MUST 由脚本生成并只存放在密钥服务与需要它的运行配置里，MUST NOT 出现在仓库、镜像、构建日志和脚本输出中。更换回源密钥和签名密钥 MUST 分步进行，期间正常请求不失败。

#### Scenario: 首次生成
- **WHEN** 运行密钥脚本两次
- **THEN** 第一次创建，第二次保持原值，两次输出都不含任何密钥内容

#### Scenario: 更换回源密钥
- **GIVEN** 登录服务与负载均衡已同时接受新旧密钥
- **WHEN** 把 CDN 发送的密钥换成新值
- **THEN** 切换期间接口请求没有 403

### Requirement: 本机部署身份不能提权
为部署本站新增的本机权限 MUST NOT 让该身份获得超出本站角色权限边界的能力：它只能创建和修改带该边界的本站角色，MUST NOT 能修改边界策略、更换或去掉角色的边界。

#### Scenario: 不带边界建角色
- **GIVEN** 本机身份只增加了本站的部署策略
- **WHEN** 它创建一个不带边界的本站角色，或给本站角色换边界
- **THEN** AWS 返回 `AccessDenied`

#### Scenario: 带边界的角色写了更大的权限
- **GIVEN** 本站角色带权限边界
- **WHEN** 它给该角色写入允许所有动作的策略
- **THEN** 该角色仍不能执行边界之外的动作，例如创建 IAM 用户

### Requirement: 切换可验证可回退
把 `curryxu.com` 指向新站之前 MUST 能在新分发的默认域名上检查页面与接口；切换 MUST 不停用旧分发，且在删除旧资源前 MUST 能用一条命令切回旧站。

#### Scenario: 切换前预检
- **GIVEN** `curryxu.com` 仍指向旧站
- **WHEN** 对新分发默认域名运行线上检查
- **THEN** 页面与接口检查通过，`https://curryxu.com` 仍是旧站

#### Scenario: 切回
- **WHEN** 切换后执行回退命令
- **THEN** `https://curryxu.com` 重新返回旧站，不需要改动旧分发的内容

### Requirement: 删除旧资源前检查
删除旧站资源的操作 MUST 在 DNS 仍指向旧分发、或旧分发仍挂着 `curryxu.com` 时拒绝执行，MUST NOT 删除现用证书及其验证记录。

#### Scenario: DNS 还指向旧分发
- **GIVEN** 根域名记录仍指向旧分发
- **WHEN** 运行删除前检查
- **THEN** 检查失败并指出该记录

#### Scenario: 条件满足
- **GIVEN** 记录和别名都已在新分发上
- **WHEN** 运行删除前检查
- **THEN** 检查通过，列出将删除的旧资源，清单不含证书和验证记录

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

### Requirement: 故障告警发给 owner
系统 MUST 在登录服务没有健康实例、接口 5xx 增多、注销通知长期送不到、发信退信率达到 5%、投诉率达到 0.1%，或共用数据库的剩余存储、连接数越过告警线时发邮件给 owner。

#### Scenario: 服务没有健康实例
- **WHEN** 健康实例数连续 5 分钟为 0
- **THEN** 告警进入报警状态并发邮件

#### Scenario: 注销通知送不到
- **WHEN** 登录服务日志出现 `event=account_event_stuck`
- **THEN** 1 小时内对应告警进入报警状态

#### Scenario: 共用数据库快满
- **WHEN** 共用数据库的剩余存储连续 15 分钟不高于 4 GiB，或连接数连续 15 分钟不低于 60
- **THEN** 对应告警进入报警状态并发邮件
