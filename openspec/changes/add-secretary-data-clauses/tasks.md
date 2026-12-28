# Tasks

开工条件：已满足。待办 107 事件 e2424，owner 于 2026-12-29 答「可以，检查通过就直接上线」。

## 1. 协议载明客户端错误信息与使用记录

- [ ] 1.1 在 `legal-clauses.test.ts` 加两条需求的中英文断言（Req: 载明客户端错误信息、载明使用记录；Verify: 改正文前运行，新用例失败、旧用例通过）
- [ ] 1.2 用协调者给的改后全文更新四份正文（Req: 载明客户端错误信息、载明使用记录；Verify: `legal-clauses.test.ts`、`legal-content.test.ts` 全过，四份与改后全文逐字相同）
- [ ] 1.3 更新 `infra/README.md` 的 V3.3 说明（Req: 载明使用记录；Verify: 用 grep 确认「协议 V3.3」那一段里有 `add-account-language`、`add-secretary-data-clauses`、`2026-12-29`、`V3.4` 和 `Migration Plan`，命令见 plan.md Task 2）

## 2. 整体检查

- [ ] 2.1 运行本机检查和 GitHub 全量检查（Req: 载明客户端错误信息；Verify: 本机登录服务单元测试、lint、类型检查、格式检查通过；GitHub 上 `check`、`e2e` 作业通过；记入 verification.md）

## Workflow follow-up

- PR 31 合并后本分支合一次 `main`，再归档（排在 `add-account-language` 之后）、合并。
- 合并上线按 owner 对待办 107 的答复办：检查通过就直接上线（事件 e2424）。
- 与 PR 31 一起 `release-all` 一次；发布日不是 `LEGAL_VERSION` 就按 design.md 的 Migration Plan 处理。
