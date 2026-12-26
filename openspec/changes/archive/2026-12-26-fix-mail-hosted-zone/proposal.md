# Proposal

## Why

owner 用管理员身份运行 `infra/mail.sh`，停在「curryxu.com 的公共托管区应当恰好一个」，建栈之前就退出，线上没有改动。查询写成了 `!Config.PrivateZone`：JMESPath 里 `!` 比 `.` 绑得紧，解析成 `(!Config).PrivateZone`，结果永远为空。这是归档后发现的问题。本次只让部署脚本做到原来说好的事，行为和规格不变，所以声明 `skip_specs: true`。

## What Changes

- `infra/mail.sh` 的托管区查询改成 `!(Config.PrivateZone)`
- 新增 `infra/tests/test_query.py`：用真的 jmespath 执行这条查询，并检查 `infra/` 脚本里全部 `--query`
- `make infra-check` 加依赖 `jmespath==1.0.1`

## Capabilities

### New Capabilities

### Modified Capabilities

## Impact

- 用户可见行为：`infra/mail.sh` 能走过查托管区这一步
- 依赖：测试依赖 `jmespath==1.0.1`，只在检查时用
- 构建、部署与运维：`make infra-check` 多一组测试
- 安全与隐私、数据兼容、性能、可访问性、可观测性、迁移、接口契约、权限、成本、任务与队列：无

## Non-goals

- 不改收信栈模板、转发程序和其他脚本的行为
- 不让假 `aws` 执行 `--query`
