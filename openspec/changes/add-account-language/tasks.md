# Tasks

开工时先合 `feature/update-header-sign-in`；它合进 `main` 后再合一次 `main`。合并本 change 前要先合进已上线的 PR 27。

## 1. 登录服务保存账号语言

- [x] 1.1 添加迁移与实体字段 `users.language`（Req: 会话状态带账号语言；Verify: 登录服务集成测试跑迁移，非法值写不进）
- [x] 1.2 实现 `POST /api/auth/language`（Req: 网页保存账号语言；Verify: 集成测试覆盖成功、400、401、403、只改本人、日志）
- [x] 1.3 在会话状态里返回 `language`，更新 `docs/contracts/login.md`（Req: 会话状态带账号语言；Verify: 集成测试含注销后重新注册）

## 2. 协议正文

- [ ] 2.1 按 design.md 改四份正文为 V3.3，更新 `infra/README.md` 的版本说明（Req: 载明账号里的界面语言；Verify: `legal-content.test.ts`）

## 3. 网页：系统语言与这次访问的选择

- [ ] 3.1 改语言状态：访问内选择、删旧键 `lang`，更新现有用例（Req: 语言选择、页面语言跟随访客选择、地址可直接打开；Verify: `apps/home` 单元测试与 `home.spec.ts`、`routing.spec.ts`）

## 4. 网页：账号语言

- [ ] 4.1 解析会话里的 `language`，从页眉答复应用，本机记账号语言，退出与注销时清掉（Req: 打开页面时账号语言的取得；Verify: 单元测试含请求次数、缺字段、已填内容保留）
- [ ] 4.2 已登录点击时保存，处理答复前点击与保存失败（Req: 登录后的语言跟着账号走、切换不等待也不报错；Verify: 单元测试覆盖各场景）
- [ ] 4.3 给假认证服务加账号语言，补端到端（Req: 登录后的语言跟着账号走、主页不需要登录；Verify: `make e2e E2E_APP=home`）

- [ ] 4.4 在登录页不重新加载的登录与退出后让页眉重查（Req: 页面内登录状态变化时页眉跟上；Verify: 单元测试）

## 5. 整体检查

- [ ] 5.1 运行全量检查与端到端，记录首屏 JS 前后体积（Req: 语言选择；Verify: GitHub 上 `make check`、`make e2e` 通过，记入 verification.md）

## Workflow follow-up

- 合并前核对 `LEGAL_VERSION` 等于当天，检查通过后合并并 `release-all`（owner 已同意，不再问）。
- 上线后用手机和电脑各看一次换设备场景。
