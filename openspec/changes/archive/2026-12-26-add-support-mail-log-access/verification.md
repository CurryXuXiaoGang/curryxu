# Verification: add-support-mail-log-access

## Implementation Evidence

时间：2026-12-26（+0800）；代码 commit：cb2ba87；执行者：单个 worker（design.md D6）。

### RED（加策略和改手册之前）

`test_mail.py`：33 项，失败 3、错误 6。错误都是 `infra/iam/support-mail-log-read.json` 不存在；失败是手册里没有添加命令、查日志命令仍标【管理员】、没有起止时间参数。

### GREEN

| 命令 | 结果摘要 |
|---|---|
| `lockf -k -t 3600 /tmp/curryxu-full-check.lock make infra-check` | `infra-check 通过`；Python 145 项（1 项跳过）、node 52 项、脚本测试通过 282 失败 0；actionlint 未安装，跳过 |
| `openspec validate --all --strict` | 11 passed, 0 failed |
| `.sdd/scripts/check.sh` | 20 passed, 0 failed |

没有运行：`make check`（任务要求本机不跑）；任何改 AWS 的命令（权限没有添加）。

## 真实账号只读核对

2026-12-26，管理员侧身份（不是日常部署身份），只读调用；不含账号号码与邮箱。

| 项 | 结果 |
|---|---|
| `accessanalyzer validate-policy` | 0 条发现 |
| `simulate-custom-policy`（只有新策略）：`FilterLogEvents` 收信日志组 | allowed |
| 同上：`curryxu-com-mail-other`、`/aws/lambda/other`、`/ecs/curryxu-com/auth` | implicitDeny |
| 同上：收信日志组的 `GetLogEvents`；收信桶 `GetObject`、`ListBucket` | implicitDeny |
| 用户 `curryxu` 现状 | 现在读不了收信日志（implicitDeny）；没有权限边界；内联策略只有一个拒绝类的，名称不冲突 |
| `simulate-principal-policy`（现有权限加新策略）：`FilterLogEvents` 收信日志组 | allowed |
| 同上：函数 `GetFunction`、`GetFunctionConfiguration`；栈 `UpdateStack`、`CreateChangeSet`；告警 `PutMetricAlarm`、`DeleteAlarms`；来信 `GetObject` | implicitDeny |
| 同上：收信栈 `DescribeStacks`、`GetTemplate` | allowed（现有权限，非本次引入）；栈里 `ForwardTo` 显示为掩码 |
| 每周查的命令（手册原样，`days` 取 7 和 14） | 退出码 0，输出为空：没有被扣下的信 |
| 同一时间段不带过滤 | 只有一封信的 `received`、`forwarded`；没有 `@`，没有主题、正文字段 |

模拟没有计入资源策略与组织策略。用日常身份实际调用要等 owner 添加权限之后。

另一处现状（不在本次范围）：日常身份的现有权限允许 `budgets:ViewBudget` 和 `cloudtrail:LookupEvents`（模拟结果）。预算通知的订阅邮箱可以经前者读到；没有读取、也没有比对它是不是收件邮箱。

## OpenSpec Verify

时间：2026-12-26；commit：cb2ba87。没有单独运行 `/openspec-verify-change`。新上下文检查由一次独立评审承担（评审 `main..cb2ba87`，未参与实施）。

| 维度 | 结果 |
|---|---|
| Completeness | 任务 2/2；需求 1 条，两个场景：第一个由手册对账测试与线上查询覆盖（日常身份实际调用待加权限后），第二个由范围测试与模拟覆盖 |
| Correctness | 评审未发现问题 |
| Coherence | 遵循 D1 至 D7 |

- CRITICAL：0 条。
- WARNING：0 条。
- SUGGESTION：2 条。账号段写 `*`：仓库惯例，不改。查询命令未翻页：不改，AWS CLI 默认自动翻页。

## Baseline Compliance

| 基线条款 | 结果 |
|---|---|
| arch.md §1 基础设施即代码 | 符合 |
| arch.md §2 绿灯 = `make check` | 偏离（已批准）：归档前只跑了 `make infra-check`，批准见 design.md |
| arch.md §2 测试不访问真实 AWS | 符合 |
| design.md（界面规范） | 不适用：没有界面改动 |

## G2

协调者任务指令（2026-12-26）要求归档并本地提交，不推送、不开 PR、不合并。
