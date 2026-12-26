# Design

## Context

动机见 proposal.md。现有脚本测试的假 `aws` 直接返回写好的结果，不执行 `--query`，所以查询写错也是绿的。

## Goals / Non-Goals

**Goals:** 查询返回公共托管区；查询写错能在离线检查里发现。

**Non-Goals:** 不改部署流程；不校验查询的字段名和真实返回结构是否一致。

## Decisions

- **D1 改成 `!(Config.PrivateZone)`** —— 备选：``Config.PrivateZone==`false` `` —— 理由：改动最小，语义与原意一致 —— 来源：人确认（协调者任务指令 2026-12-26） —— 依据：arch.md §1 基础设施即代码。
- **D2 单独的测试从脚本文本里取查询，用 `jmespath==1.0.1` 执行和编译** —— 备选：让假 `aws` 执行 `--query`（要改全部假响应为 JSON，改动大） —— 理由：改动小，取的是脚本里的原文 —— 来源：人确认（协调者任务指令）；取查询的解析方式为 Agent 自定 —— 依据：arch.md §2 测试不访问真实 AWS。
- **D3 扫描范围是 `infra/**/*.sh`，不含 `infra/tests/`；变量一律换成 `x`** —— 备选：连测试脚本一起扫 —— 理由：测试脚本里的查询只喂给假命令 —— 来源：Agent 自定 —— 依据：任务指令「`infra/` 下所有脚本」。
- **D4 整个查询由参数传入的封装（`cleanup-old.sh` 的 `old_config`）按名字登记，扫它的调用处；没登记的、解析不了的写法直接让测试失败** —— 备选：跳过 —— 理由：跳过等于没检查 —— 来源：Agent 自定 —— 依据：arch.md §2 绿灯要可信。
- **D5 「`!` 后面直接跟带点的路径」用文本规则检查，先去掉字符串字面量** —— 备选：查语法树（括号不进语法树，分不出两种写法） —— 来源：Agent 自定 —— 依据：同上。
- **D6 声明 `skip_specs: true`** —— 备选：给 support-mail 加场景 —— 理由：部署脚本取托管区是实现细节，可观察行为没变 —— 来源：人确认（任务指令允许按仓库办法跳过） —— 依据：sdd-standard §3.2。
- **D7 由单个 worker 实施，另派一次独立评审** —— 备选：superpowers:subagent-driven-development —— 来源：人确认（协调者任务指令 2026-12-26） —— 依据：sdd-standard §4。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 基础设施即代码 | 只改部署脚本与检查脚本 | 否 |
| arch.md §2 绿灯 = `make check` | 本机跑 `make infra-check`、`openspec validate --all --strict`；`make check` 推送后由 GitHub 跑 | 是：归档前本机和 GitHub 都没跑 `make check`。批准：协调者任务指令 2026-12-26 |
| arch.md §2 测试不访问真实 AWS | 测试只用样本数据 | 否 |

## Risks / Trade-offs

- [查询能编译但字段名写错] → 扫描发现不了；本次对托管区查询用样本数据执行，并用只读调用对过线上返回。
- [以后出现解析不了的 `--query` 写法] → 测试失败，不会漏过。

## Migration Plan

无接口、数据变化。重跑 `infra/mail.sh` 即可；回滚即还原该行。

## Test Strategy

| 对象 | 测试层 | 证明方式 |
|---|---|---|
| 托管区查询 | 脚本检查（`infra/tests/test_query.py`） | 三份样本：只有公共区、公共区和同名私有区、只有私有区 |
| 全部 `--query` | 同上 | 能编译；没有 `!` 直接跟带点路径 |

## Open Questions

无。
