# Tasks

实施前先合一次 `main`（应已含 PR 37）。本机只跑定向测试，全量检查和整套端到端在 GitHub 上跑。

## 1. 登录服务：账号语言可以被博客和秘书使用

- [x] 1.1 添加 `users.language_rev`、已有语言的账号补 1，保存语言时加 1（Req: 账号语言的更新计数；Verify: 迁移与接口集成测试）
- [x] 1.2 合并来源与跨域名单为一张表，放行博客保存语言（Req: 网页保存账号语言、网页写请求的来源校验、跨域访问只开放给列明的接口；Verify: 单元逐行核对，集成核对状态码与响应头）
- [x] 1.3 实现 `GET /api/auth/signed-in`（Req: 查询是否已登录和账号语言、登录状态查询不留下作用；Verify: 集成测试覆盖各场景）
- [x] 1.4 实现 `POST /api/auth/language/sync`（Req: 凭访问令牌保存账号语言；Verify: 集成测试覆盖检查顺序与条件写）
- [x] 1.5 让访问令牌带 `language` 与 `language_rev`（Req: 访问令牌带账号语言；Verify: 单元与集成测试解开令牌）

## 2. 主页：保存后续期

- [ ] 2.1 保存语言、改昵称成功后由接口客户端续期，只留最后一次（Req: 保存语言后换新访问令牌、主页不需要登录；Verify: `apps/home` 单元测试覆盖成功、失败、未登录、连点）
- [ ] 2.2 退出和注销中止那个续期，之后不再续期（Req: 晚到的续期不盖过退出；Verify: 单元测试看 `signal` 与请求顺序）
- [ ] 2.3 补端到端：点语言后续期，续期在路上时退出（Req: 保存语言后换新访问令牌、晚到的续期不盖过退出；Verify: `language.spec.ts`）

## 3. 隐私政策 V3.4

- [ ] 3.1 按 design.md 定稿改四份正文，`LEGAL_VERSION` 写发布日，更新条款测试（Req: 载明本次更新的主要变化、载明账号语言的保存和共用、载明博客的数据处理、载明两个登录 Cookie、载明注销与保存期限、载明使用记录、载明客户端错误信息、载明接收方与所在地；Verify: `legal-content.test.ts`、`legal-clauses.test.ts`）

## 4. 约定与运维说明

- [ ] 4.1 把 `docs/contracts/login.md` 升到第 7 版（Req: 访问令牌带账号语言、凭访问令牌保存账号语言；Verify: 对照 design.md D1 至 D7 逐条核对）
- [ ] 4.2 在 `infra/README.md` 写 V3.4 的发布与退回（Req: 账号语言的更新计数；Verify: 对照 design.md Migration Plan；`infra/smoke.sh` 无改动）
- [ ] 4.3 合 `main` 后按 design.md「基线改动」改 `docs/baseline/prod.md` 和 `docs/baseline/arch.md`（Req: 跨域访问只开放给列明的接口；Verify: 三处逐字对照，版本行注明 owner 已同意）

## 5. 整体检查

- [ ] 5.1 运行全量检查与端到端，记录首屏 JS 前后体积（Req: 主页不需要登录；Verify: GitHub 上 `make check`、`make e2e` 通过，记入 verification.md）

## Workflow follow-up

- owner 已同意规划和条款原句（待办 116，e2713，2026-12-29）；写完经没参与的会话核对、检查都通过后直接合并并上线。
- 发布当天核对 `LEGAL_VERSION`，记下退回版本，`release-all`。
- 协调者按 design.md Migration Plan 第 4 步做线上核对。
