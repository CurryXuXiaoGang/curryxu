# Verification: fix-smoke-redirect-port

## Implementation Evidence

记录时间：2026-12-24 13:55 +0800；代码树提交：`226b36e`（之后只有本文件与 tasks.md 的勾选）。执行者：协调者派发的单个 worker，未使用子 Agent（design.md D7）。全程没有对 AWS 做任何调用；`actionlint`、`gitleaks` 的镜像来自 Docker 镜像仓库。

### 提交

| 提交 | 内容 |
|---|---|
| `e752a51` | docs(spec): plan fix-smoke-redirect-port |
| `6a03ad1` | docs(spec): approve fix-smoke-redirect-port（G1，owner 2026-12-24 批准） |
| `faaed21` | test(deploy)：用例 42a、42b（红灯，仅测试） |
| `b045fc1` | fix(deploy)：`deploy/smoke.sh` 新增 `_strip_https_default_port` 并用于 `http-redirect` |
| `226b36e` | docs(deploy)：README 冒烟检查表的 `http-redirect` 一行 |

### TDD 过程（Task 1、Task 2）

| 步骤 | 命令 | 结果摘要 |
|---|---|---|
| RED（`faaed21`，`smoke.sh` 未改） | `bash deploy/tests/run.sh` | `失败 发布后自动冒烟检查 / 明文重定向的地址带默认端口 443 时仍通过：assert_exit: 期望退出码 0，实际 1`；`--- 测试结果：通过 62 / 失败 1 ---`，退出码 1。42b 此时已通过（护栏，旧脚本本来就判这 8 个值失败） |
| GREEN（加入 `_strip_https_default_port` 后） | `bash deploy/tests/run.sh` | `--- 测试结果：通过 63 / 失败 0 ---`，退出码 0 |
| 变异 (a)：把函数临时改成去掉任意数字端口 | `bash deploy/tests/run.sh` | `失败 …明文重定向的地址与期望不一致时失败：Location=「https://blog.curryxu.com:8443/login?next=%2Faccount」时 smoke 应以非 0 退出，实际退出码 0`；通过 62 / 失败 1；随后还原 |
| 变异 (b)：把函数临时改成不检查协议 | `bash deploy/tests/run.sh` | `失败 …Location=「http://blog.curryxu.com:443/login?next=%2Faccount」时 smoke 应以非 0 退出，实际退出码 0`；通过 62 / 失败 1；随后还原 |
| 还原核对 | `git diff deploy/smoke.sh` | 只含新增函数与 `elif` 条件一处改动，没有残留的变异 |
| 静态检查 | `shellcheck --shell=bash --severity=warning deploy/smoke.sh` | 无输出，退出码 0 |
| README 同步后（`226b36e`） | `bash deploy/tests/run.sh` | 通过 63 / 失败 0，含用例 49、50、52 |

### 全量与专项检查（最终代码树 `226b36e`）

| 命令 | 结果摘要 |
|---|---|
| `make check` | 退出码 0。契约检查 PASSED；ruff、eslint、prettier、mypy、`tsc --noEmit` 无问题；pytest `77 passed`；vitest `Test Files 55 passed (55)`、`Tests 555 passed (555)`；`pnpm build`、`docker build`（api、web）成功；`deploy-check`：cfn-lint 无输出、`assert_templates.py` 与 `assert_workflow.py` 全部通过、`check-web-image.sh` ①至⑦ 通过、`bash -n` 与 shellcheck 无输出、`deploy/tests/run.sh` 通过 63 / 失败 0、末行 `deploy-check 通过` |
| `docker run --rm -v <worktree>:/repo -w /repo rhysd/actionlint:1.7.12` | 无输出，退出码 0（`make check` 内的 actionlint 因本机未安装而跳过，这里用与 CI 相同版本补跑） |
| `docker run --rm -v <主仓库根>:<同一路径> -w <worktree> zricethezav/gitleaks:v8.30.1 git . --config .gitleaks.toml --redact --no-banner` | `294 commits scanned. … no leaks found`，退出码 0（与 CI 同一调用、同一版本） |
| `openspec validate fix-smoke-redirect-port --strict` | `Change 'fix-smoke-redirect-port' is valid` |
| `.sdd/scripts/check.sh` | `Totals: 5 passed, 0 failed`；归档项 `10 passed, 0 failed`；`✓ 规格校验全部通过` |

未运行 `make e2e`：任务指令列出的验证项不含它，本 change 不改站点代码。

### Scenario → 测试覆盖

| Scenario | 测试 | 证明 |
|---|---|---|
| 发布后自动冒烟检查 / 明文重定向的地址带默认端口 443 时仍通过 | `deploy/tests/run.sh` 用例 42a | RED（`faaed21`）→ GREEN（`b045fc1`） |
| 发布后自动冒烟检查 / 明文重定向的地址与期望不一致时失败 | 用例 42b（spec 的 5 个 `Location`，外加 3 个护栏：带 `:443` 但路径不同、路径或查询里含 `:443`、`Location` 为空） | 作为护栏先通过；两次变异检查都让它变红 |
| 站点经 HTTPS 在公开域名提供服务 / 明文请求被重定向 | 既有用例 36（不带 `:443`）与 42a（带 `:443`） | 离线证明冒烟检查两种写法都接受；线上实际返回由协调者提供的 run 51489218890 日志说明，本 change 未再核对 |
| 发布后自动冒烟检查 / 全部检查通过、某项检查失败、域名尚未解析时重试 | 既有用例 36、37、38 | 最终树上通过 63 / 失败 0 |

### 基线自检（对照 design.md Baseline Compliance）

| 基线条款 | 自检依据 | 结果 |
|---|---|---|
| arch.md §1 基础设施即代码（脚本放 `deploy/`，幂等） | 改动只在 `deploy/smoke.sh`、`deploy/tests/run.sh`、`deploy/README.md`；`git diff 402327d..226b36e --stat` 不含 `deploy/cfn/` | 满足 |
| arch.md §2 绿灯 = `make check` | 见上表，退出码 0 | 满足 |
| arch.md §2 测试不得访问真实 AWS 与外部服务 | 新用例只用 `deploy/tests/fakes/curl` 的离线响应文件；未调用 AWS | 满足 |
| arch.md §4 注释只写「为什么」 | `_strip_https_default_port` 上方只有一行说明为何放宽 `:443` | 满足 |
| arch.md §5 可追溯 | 测试名以 Requirement「发布后自动冒烟检查」与 Scenario 名开头 | 满足 |
| arch.md §7 全程 HTTPS | `http://…:443` 在 42b 中判失败 | 满足 |
| arch.md §8 可观测性 | 失败信息仍显示原始 `Location`（42b 逐个断言「实际 <值>）」） | 满足 |
| arch.md §9 工具链排除目录 | 未新增目录与工具；报告写在被 git 忽略的 `.superpowers/reports/` | 满足 |
| docs/baseline/design.md、prod.md §8 | 不涉及界面与内容 | 不适用 |

### 未覆盖与已知限制

- 线上共用 ALB 返回的 `Location` 是否带 `:443`，依据协调者提供的 2026-12-24 run 51489218890 日志；本 change 不对 AWS 或线上站点发请求，上线后的证明留给 tasks.md 的 Workflow follow-up（重新发布一次，看冒烟 7/7）。
- design.md D5（同时放宽主规格里「明文请求被重定向」场景的措辞）是 Agent 自定，请 verify 阶段与 owner 复核。

## OpenSpec Verify
<!-- 每次运行 /openspec-verify-change 追加一个小节：时间、commit、是否新上下文、CRITICAL / WARNING / SUGGESTION 逐条与处理结论 -->

## Baseline Compliance
<!-- verify 阶段对照适用基线的核对结果：| 基线条款 | 证据 | 结论 | -->

## Human Acceptance
<!-- 关键功能必填：验收人、时间、步骤、结论 -->
