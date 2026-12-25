# Tasks

## 1. 准备

- [ ] 1.1 合入含已归档 `add-login-service` 的 `main`，把两条改动需求与 `openspec/specs/auth-service/spec.md` 逐字比对，有出入先用 `/openspec-update-change` 更新 delta（Req: 网页写请求的来源校验、跨域访问只开放给续期、退出与注销；Verify: `openspec validate add-login-consent-and-deletion --strict` 通过且无归档提示）

## 2. 重新确认协议

- [x] 2.1 实现网页确认接口（Req: 网页确认新版协议；Verify: 集成测试覆盖全部场景与来源 403）
- [x] 2.2 实现访问令牌校验与 App 确认接口（Req: App 确认新版协议；Verify: 单元与集成测试含签名错误、过期、受众不对）

## 3. 注销

- [x] 3.1 建 `account_events` 表的新迁移（Req: 注销通知不丢失；Verify: 迁移集成测试，重复执行不改数据）
- [x] 3.2 实现注销事务与接口（Req: 注销账号、注销需要有效会话、注销后重新注册；Verify: 集成测试含回滚与隔离）
- [ ] 3.3 验证并按需修正续期、登录与注销的并发（Req: 注销与并发操作；Verify: 并发集成测试，交错顺序由数据库锁或拦截点固定，不靠时间错开）
- [x] 3.4 把注销接口加入来源与跨域名单（Req: 网页写请求的来源校验、跨域访问只开放给续期、退出与注销；Verify: 集成测试含预检）

## 4. 注销通知

- [ ] 4.1 实现事件令牌与发送器（Req: 通知令牌与访问令牌互不通用；Verify: 单元测试验签，本机假服务器验证超时与重定向）
- [ ] 4.2 实现扫描、退避、立即触发与送达删行（Req: 注销通知不丢失、通知送达后删除记录；Verify: 可控时钟的集成测试含重启）
- [ ] 4.3 写顶层字段的卡住日志（Req: 通知长期失败可见；Verify: 测试按行解析标准输出，`event` 在顶层且无敏感字段）

## 5. 文档

- [ ] 5.1 在 `apps/auth/README.md` 写通知的重试、卡住日志字段和按 `eventId` 排查的查询；把 `docs/contracts/login.md` §3 `account/delete` 行的「成功时返回」改为「`success`。网页会清掉两个 Cookie」（来源：协调者 2026-12-25）（Req: 通知长期失败可见、注销账号；Verify: 评审 diff，约定只改这一处、arch.md 无改动，GitHub 上的 `make check` 通过）

## Workflow follow-up

- 把约定 §3 这处改动通知 mysecretary 和 blog。
- 与 `add-login-service` 都合并后开部署 change 的实施；切换前与秘书按约定 §14 联调一次注销通知。
