# Tasks

方案已于 2026-12-27 获批（事件 e1861）。开工前提与分步见 plan.md。

## 1. 登录服务：昵称与账号页资料
- [x] 1.1 增加昵称修改次数列、令牌声明和会话字段（Req: 访问令牌带昵称修改次数、会话状态带账号页资料；Verify: 真实 PostgreSQL 集成测试含迁移）
- [x] 1.2 增加网页改昵称接口（Req: 网页修改昵称、网页写请求的来源校验；Verify: 集成测试含来源与越权）
- [x] 1.3 增加凭访问令牌改昵称接口（Req: 凭访问令牌修改昵称；Verify: 集成测试含 ifRev、并发、各类无效令牌）
- [x] 1.4 更新接口约定 docs/contracts/login.md（Req: 凭访问令牌修改昵称；Verify: 文档评审，与 design.md 的接口一致）

## 2. 账号页
- [x] 2.1 按方案 B 重排：名片、站点入口、骨架屏、缺数据时隐藏（解析会话时区分字段缺失与 false；Req: 账号页名片、账号页的站点入口、账号页缺少数据时的显示；同时按 D18 把账号页补进 docs/baseline/design.md §4；Verify: 组件测试）
- [ ] 2.2 实现就地改昵称（Req: 账号页修改昵称；Verify: 组件测试含输入法组字、401、500）
- [ ] 2.3 组装登录和安全、协议和数据两块，接入两步验证面板与注销确认（Req: 账号页的登录和安全、账号页的协议状态、账号页与退出；Verify: 组件测试）
- [ ] 2.4 覆盖布局、深色、320px、中英文、键盘与无障碍（Req: 账号页布局与可访问性；Verify: apps/home 端到端加 axe）

## 3. 协议正文
- [x] 3.1 在两步验证的 V3.2 正文上改昵称几处（Req: 载明昵称两处共用；Verify: 正文单元与集成测试）

## 4. 上线手册
- [ ] 4.1 在 infra/README.md 写明与秘书的上线和退回顺序（Req: 账号页缺少数据时的显示；另写 owner 上线验收清单 acceptance.md；Verify: 文档评审，make infra-check）

## Workflow follow-up
- 按 design.md 的顺序上线：秘书、网页、登录服务
- owner 上线当天按 acceptance.md 用 iPhone Safari 和手机 App 验收，含改昵称的两个方向
