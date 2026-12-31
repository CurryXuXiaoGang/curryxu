# Tasks

## 1. 两个目标的通知

- [x] 1.1 注销事务按目标对照表写两条通知（Req: 注销通知不丢失；Verify: 集成测试 `account-delete`、`account-delete-concurrency`）
- [x] 1.2 按目标选地址和受众，不认识的目标按失败处理（Req: 按目标发送账号事件、通知令牌与访问令牌互不通用；Verify: 单元 `event-token`、集成 `account-events`）
- [x] 1.3 访问令牌拒收 `blog-events` 的断言（Req: 通知令牌与访问令牌互不通用；Verify: 单元 `access-token`、集成 `nickname-sync`）

## 2. 注销确认说明

- [x] 2.1 换中英文 `deleteConfirmBody`（Req: 注销账号需二次确认；Verify: `apps/home` 单元测试、端到端 `account.spec.ts` 含 320 宽不溢出）

## 3. 文档

- [x] 3.1 更新 `docs/contracts/login.md`、`docs/baseline/arch.md`、`infra/README.md`（Req: 按目标发送账号事件；Verify: 人读 diff，地址与受众和对照表一致）

## 4. 线上检查

- [x] 4.1 `infra/smoke.sh` 加博客账号事件接口一项（Req: 线上检查在 GitHub Actions 里运行；Verify: `bash infra/tests/run.sh smoke`，401 通过、404 失败）

## Workflow follow-up

- 博客接收接口已于 2026-12-31 20:37 上线（博客 `5f38ed01`）；博客要是退回到它之前的版本，博客那条通知会一直得 404，满 1 小时报警。合并后 `release-all`。存账号编号的功能要等本改动上线以后才打开。隐私政策里只提秘书的两处已解决：协议 V3.7（`9e654d8`，2026-12-31 13:54 上线）正文和保存期限表都写明了博客的注销通知。
- 主规格 `auth-service`、`sign-in-pages`、`curryxu-com-deployment` 由归档同步。
