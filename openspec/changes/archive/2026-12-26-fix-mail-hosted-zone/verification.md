# Verification: fix-mail-hosted-zone

## Implementation Evidence

时间：2026-12-26 20:45 +0800；代码 commit：64fde7d；执行者：单个 worker（design.md D7）。

### RED（改 `mail.sh` 之前，基于 7ffb927 加新测试）

`uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -B -m unittest discover -s infra/tests -p 'test_query.py'`：6 项，失败 3。

- `test_no_not_directly_before_dotted_path`：报 `mail.sh:104  HostedZones[?Name=='curryxu.com.' && !Config.PrivateZone].Id`
- `test_only_public_zone`：`[] != ['/hostedzone/ZPUB']`
- `test_private_zone_with_same_name_is_ignored`：`[] != ['/hostedzone/ZPUB']`

「只有私有区」和「每条查询能编译」改前就通过：旧查询恒为空，语法也合法。

评审修正的 RED：`test_half_read_word_is_rejected` 两个子用例报 `AssertionError not raised`。

### GREEN

| 命令 | 结果摘要 |
|---|---|
| `test_query.py` | 7 项通过；扫到 50 条查询（原 48 处中 `cleanup-old.sh` 的 `--query "$1"` 换成它的 3 个调用处） |
| `make infra-check` | 退出码 0；Python 138 项（1 项跳过）、node 52 项、脚本测试通过 282 失败 0；actionlint 未安装，跳过 |
| `openspec validate --all --strict` | 11 passed, 0 failed |
| `.sdd/scripts/check.sh` | 19 passed, 0 failed |

没有运行：`make check`（推送后看 GitHub）；`infra/mail.sh`；任何改 AWS 的命令。

## 上线前只读核对

2026-12-26，本机 AWS CLI，只读调用；不含账号与邮箱。

| 项 | 结果 |
|---|---|
| 当前身份 | IAM 用户，不是日常部署身份 |
| 模拟 `mail.sh` 要的 7 个动作 | 全部 allowed |
| 生效的收信规则集 | 没有 |
| 改后的托管区查询 | 恰好一个 `/hostedzone/…`；旧查询返回空 |
| 栈 | `support-mail` 不存在；`mysecretary-base` 有 `SesIdentityArn`、`AlertTopicArn` |
| `validate-template`（`render.py` 生成，33806 字节） | 通过，需 `CAPABILITY_NAMED_IAM` |
| 同名资源 `curryxu-com-mail`（角色、函数、日志组、规则集、配置集） | 都不存在 |
| 另查 | 没有 `support-mail*` 告警；apex 没有 MX；SES 已是生产权限且发信开启 |

没有查：`mail.env` 的内容（按要求不读）。`validate-template` 只查模板语法，不能保证建栈一定成功。

## OpenSpec Verify

时间：2026-12-26 20:45 +0800；commit：64fde7d。没有单独运行 `/openspec-verify-change`。新上下文检查由一次独立评审承担（评审 7ffb927..cd94495，未参与实施）；其后的修正 64fde7d 由实施者自己用测试验证，没有再评审。

| 维度 | 结果 |
|---|---|
| Completeness | 任务 2/2；`skip_specs: true`，需求覆盖不适用 |
| Correctness | 评审确认修复正确；`mail.sh` 查托管区之后没有发现别的问题 |
| Coherence | 遵循 D1 至 D7 |

- CRITICAL：0 条。
- WARNING：1 条。裸单词查询在 `(` 处被截断仍能通过扫描。处理：已修（64fde7d），相邻引号拼接一并拦住。
- SUGGESTION：1 条。查询数下限 48 可改成精确值。处理：不改，「解析数等于 `--query` 出现次数」已防止漏掉新增查询。

## Baseline Compliance

| 基线条款 | 结果 |
|---|---|
| arch.md §1 基础设施即代码 | 符合 |
| arch.md §2 绿灯 = `make check` | 偏离（已批准）：归档前只跑了 `make infra-check`，批准见 design.md |
| arch.md §2 测试不访问真实 AWS | 符合：样本数据与脚本文本 |
| design.md（界面规范） | 不适用：没有界面改动 |

## G2

协调者任务指令（2026-12-26）要求本次归档并本地提交，不推送、不开 PR、不合并。
