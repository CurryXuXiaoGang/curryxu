# Tasks

## 1. 两个目标的通知

- [ ] 1.1 注销事务按目标对照表写两条通知（Req: 注销通知不丢失；Verify: 集成测试 `account-delete`、`account-delete-concurrency`）
- [ ] 1.2 按目标选地址和受众，不认识的目标按失败处理（Req: 按目标发送账号事件、通知令牌与访问令牌互不通用；Verify: 单元 `event-token`、集成 `account-events`）
- [ ] 1.3 访问令牌拒收 `blog-events` 的断言（Req: 通知令牌与访问令牌互不通用；Verify: 单元 `access-token`、集成 `nickname-sync`）

## 2. 注销确认说明

- [ ] 2.1 换中英文 `deleteConfirmBody`（Req: 注销账号需二次确认；Verify: `apps/home` 单元测试、端到端 `account.spec.ts` 含 320 宽不溢出）

## 3. 文档

- [ ] 3.1 更新 `docs/contracts/login.md`、`docs/baseline/arch.md`、`infra/README.md`（Req: 按目标发送账号事件；Verify: 人读 diff，地址与受众和对照表一致）

## Workflow follow-up

- 博客接收接口上线前分支不合并；之后接到最新 `main`、合并、`release-all`。发布前：隐私政策里只提秘书的两处已处理。
- 主规格 `auth-service`、`sign-in-pages` 由归档同步。
