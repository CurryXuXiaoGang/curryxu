# Tasks

## 1. 托管区查询

- [ ] 1.1 加用真 jmespath 执行查询的测试并接进 `make infra-check`，先确认失败（Req: support-mail 部署，规格不变；Verify: `test_query.py` 报 `mail.sh:104`）
- [ ] 1.2 修改 `infra/mail.sh` 的查询（Req: 同上；Verify: `make infra-check` 通过）

## Workflow follow-up

- owner 用管理员身份重跑 `infra/mail.sh`。
