# Tasks

顺序：先做第 1 到 3 组和 5.1；第 4 组等 `update-home-profile` 合进 `main`、本分支合入新的 `main` 之后做；第 6 组排在最后，owner 看过正文并同意前不做，其他任务不等它。

## 1. 开启、关闭与恢复码

- [x] 1.1 添加迁移（`user_totp`、`totp_recovery_codes`、`auth_sessions.mfa_at`）和 `AUTH_TOTP_KEY` 配置、镜像检查与本机默认值（Req: 验证器密钥加密存放；Verify: 迁移与配置测试，`make auth-image-check`）
- [x] 1.2 实现 TOTP 算法、密钥加解密和恢复码生成（Req: 同一个验证码只能用一次、恢复码；Verify: 单元测试含 RFC 6238 向量与挪用密文）
- [x] 1.3 实现状态、开启、关闭、换恢复码接口及其日志，每天清理超过 24 小时的未确认密钥（Req: 开启两步验证、两步验证管理只给本人的网页会话、关闭两步验证、恢复码、两步验证操作记入日志；Verify: 集成测试含越权与隔离）

## 2. 登录与令牌

- [x] 2.1 登录要求验证码或恢复码，支持 App 拼接写法（Req: 开启后登录需要验证码、旧版 App 把验证码接在密码后面、邮箱密码登录、错误格式与语言；Verify: 集成测试）
- [x] 2.2 实现防重放和两层试错限制（Req: 同一个验证码只能用一次、验证码试错次数限制、连续输错密码后锁定；Verify: 集成测试含并发）
- [x] 2.3 按会话签发 `amr`，会话状态返回 `totpEnabled` 与 `mfa`，覆盖重置与注销（Req: 两步验证状态跟随会话、访问令牌的格式、重置密码与注销不绕过两步验证；Verify: 集成测试）

## 3. 运维

- [x] 3.1 添加清除命令 `totp-reset` 与 `infra/totp-reset.sh`（Req: 运维清除两步验证；Verify: 集成测试与 `make infra-check`）
- [x] 3.2 添加 `infra/secrets.sh totp-key`、任务定义的密钥项和 README 步骤（Req: 验证器密钥加密存放；Verify: `make infra-check`）

## 4. 页面

- [x] 4.1 扩展认证客户端和假认证服务（Req: 登录时输入验证码；Verify: 客户端与假服务测试）
- [x] 4.2 登录页加验证码步骤和 `mfa=1`（Req: 登录时输入验证码、按要求重新做两步验证、已登录时不再要求输密码；Verify: 组件测试与 e2e）
- [ ] 4.3 账号页开启流程与二维码，中英文文案（Req: 账号页开启两步验证；Verify: 组件测试，`pnpm --dir apps/home build` 体积检查）
- [ ] 4.4 账号页关闭与换恢复码（Req: 账号页关闭两步验证与换恢复码；Verify: 组件测试）
- [ ] 4.5 添加端到端与无障碍用例（Req: 两步验证界面的安全与可访问性；Verify: `make e2e E2E_APP=home`）

## 5. 约定

- [x] 5.1 把 design.md 的接口约定并入 `docs/contracts/login.md` 并更新登录服务 README（Req: 访问令牌的格式；Verify: 对照 design.md 逐条核对）

## 6. 协议正文（owner 同意后）

- [x] 6.1 用 `drafts/` 替换四份正文，`LEGAL_VERSION` 改为通知的发布日期，更新版本断言和手册（Req: 载明两步验证的数据、正文版本号一致；Verify: 协议单元与集成测试，逐字节对比 `drafts/`）

## Workflow follow-up

- 把 `.superpowers/reports/add-two-step-verification-privacy-changes.md` 给 owner 看；同意后协调者通知发布日期。
- owner 按 design.md 的 Migration Plan 加密钥、发布、开启并用手机 App 验收。
- 把接口约定发给博客和秘书。
