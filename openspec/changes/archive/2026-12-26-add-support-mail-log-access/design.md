# Design

## Context

动机见 proposal.md。`curryxu-com-deploy` 离 6144 字符上限只差一百来个字符。

## Goals / Non-Goals

**Goals:** 日常身份能查收信日志。

**Non-Goals:** 不能取原信、不能改收信栈与告警。

## Decisions

- **D1 单独一份内联策略 `infra/iam/support-mail-log-read.json`** —— 备选：并入 `curryxu-com-deploy`（放不下） —— 来源：人确认（协调者任务指令 2026-12-26）。
- **D2 动作只有 `logs:FilterLogEvents`，资源只有 `/aws/lambda/curryxu-com-mail`** —— 备选：再加 `GetLogEvents` —— 来源：人确认（任务指令）。资源末尾的 `:*` 指日志流，账号段写 `*`（仓库不写账号号码） —— 来源：Agent 自定。
- **D3 内联策略名 `support-mail-log-read`，与文件同名** —— 来源：Agent 自定。
- **D4 每周查的命令用「毫秒起止时间」两个变量，默认最近 7 天** —— 备选：`--start-time` 写死 —— 来源：Agent 自定。
- **D5 「查看没转发成的信」里三条查日志命令都标【curryxu】，取原信仍是【管理员】** —— 备选：只改每周那一条 —— 理由：同一个动作，权限一样能跑 —— 来源：Agent 自定。
- **D7 规格写「经收信功能读不到收件邮箱」，不写「读不到收信栈」** —— 备选：收掉日常身份对收信栈的 `DescribeStacks`/`GetTemplate`（来自仓库外的现有策略，超出本次范围） —— 理由：线上实测可读，但邮箱参数是掩码 —— 来源：Agent 自定 —— 依据：线上只读核对。
- **D6 单个 worker 实施，另派一次独立评审** —— 备选：superpowers:subagent-driven-development —— 来源：人确认（协调者任务指令：自己做，除任务要求外不派子代理） —— 依据：sdd-standard §4。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 基础设施即代码 | 策略入仓库 | 否（添加由 owner 手工做，与现有两份策略一样） |
| arch.md §2 绿灯 = `make check` | 本机跑 `make infra-check` | 是：本机不跑 `make check`。批准：协调者任务指令 2026-12-26 |
| arch.md §2 测试不访问真实 AWS | 测试只读仓库文件与样本数据 | 否 |

## Risks / Trade-offs

- [日志里混进邮箱] → 程序只写编号、判定、原因和错误名，抛错前去掉错误消息；已有测试覆盖。

## Migration Plan

owner 用管理员运行手册里的添加命令；撤销用手册里的删除命令。

## Test Strategy

| 对象 | 测试层 | 证明方式 |
|---|---|---|
| 策略内容 | `infra/tests/test_mail.py` | 整份比对 |
| 日常身份的范围 | 同上 | 把新策略算进现有授权后，桶、栈、告警、函数够不到，日志组只多一个动作 |
| 手册命令 | 同上 | 文件名、策略名、日志组对得上；`--query` 用 jmespath 执行；时间变量用 bash 算 |
| 真实账号 | 只读调用 | validate-policy、simulate-custom-policy、跑一次查询 |

## Open Questions

无。
