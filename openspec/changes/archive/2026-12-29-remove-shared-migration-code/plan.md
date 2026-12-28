# Implementation Plan: remove-shared-migration-code

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development.

Spec: openspec/changes/archive/2026-12-29-remove-shared-migration-code/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

## Global Constraints

- 不运行任何会改 AWS 的命令；测试只用假 `aws`。
- 机器很忙：只跑 `bash infra/tests/run.sh [名]`、`uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_*.py'`、`uvx cfn-lint==1.64.0 infra/cfn/*.yaml`、`shellcheck --shell=bash --severity=warning`。不跑 `make check`。
- `apps/web`、`apps/api`、`deploy/`、`openspec/changes/archive/` 不改。`infra/cfn/edge.yaml`、`infra/smoke.sh` 不改。
- `infra/README.md` 里「发布与回滚」到「两步验证」结束（到 `## 共用栈` 之前）一行都不改：别的分支在改。
- 提交用 Conventional Commits，结尾带 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`；作者邮箱用现在配置的。不推送。
- 仓库公开：文档里不写 owner 看过或批准过本方案。
- 脚本兼容 bash 3.2。

## Review Focus

- 变更清单里 `Modify` 的 `Replacement` 是 `-`、`Conditional`：要拒绝（Task 1 用例）。
- 模板参数默认值是空串：算有默认值（Task 1 用例）。
- 读不到线上参数名：停，不建变更集（Task 1 用例）。
- 根域名有非别名的 A 记录：不能当成「没有记录」覆盖（Task 2 用例）。
- A 没有记录、AAAA 已指本站：补齐两条（Task 2 用例）。

## Tasks

### Task 1: shared.sh 日常化与迁移模板

- OpenSpec tasks: 1.1, 1.2, 1.3
- Proves: shared-infrastructure / 共用资源防误改、共用部署可以增加参数
- Files: `infra/shared.sh`；`infra/tests/shared_test.sh`；`infra/tests/test_shared.py`；删 `infra/cfn/shared-{u0,u1,u2,u3,u3r,u4i}.yaml`；`infra/tests/test_query.py`（查询数量下限）
- Interfaces: `shared.sh apply|compare|lock`（无第二个参数；其他写法打印含「用法」的错误且不调用 AWS）。变更集名 `shared-<秒>`。
- RED: 先改 `shared_test.sh`：保留日常用例（改用 `apply`），删迁移用例。保护逐条要有用例：列清单后才问；`Modify` 的 `True`/`Conditional`/`-` 拒绝；`Remove` 的 `Delete`/`Snapshot`/`-` 拒绝；`Import`/`Dynamic`/`SyncWithActual` 拒绝；非 `yes` 不执行；保留删除项问两次；1200 秒限时、超时不取消；锁着时放开后收回（成功、失败、回滚、超时、Ctrl-C 一次与两次、收不回时非零并提示 `shared.sh lock`）；物理 ID 变了报错；`compare`；`lock` 读回无 `Deny` 失败；旧子命令 `rollback u1`、`apply u2`、`apply final`、`compare u0` 打印用法。参数用例：线上有的传 `UsePreviousValue=true`；新参数有默认值（含空串）不出现在 `--parameters`；无默认值时退出 1、指出名字、不建变更集；线上参数读取失败时不建变更集。预期对旧脚本失败于用法错误。
- GREEN: 参数查询两条：
  `validate-template --query 'Parameters[].[ParameterKey, contains(keys(@), `DefaultValue`)]'`（text 输出每行 `键<TAB>True|False`）；
  `describe-stacks --query 'Stacks[0].Parameters[].ParameterKey'`。
  `check_changes <rows>`：`Add` 放行；`Modify` 须 `Replacement=False`；`Remove` 须 `PolicyAction=Retain`；其余拒绝。删 `apply-final` 的 TargetGroup 检查和空变更集时的放开收回（design D2）。`compare` 只对 `shared.yaml`。文件头用法注释同步。
  `test_shared.py`：删阶段比对用例和随 `shared.sh` 一起消失的查询用例；加 `test_resources_are_retained`：除 `NeutralCertificate`、`NeutralDnsRecord`、`Budget` 外每个资源的 `DeletionPolicy` 与 `UpdateReplacePolicy` 都是 `Retain`；加参数查询用真 jmespath 跑样例的用例（含空串默认值得 `True`）。
- Verify: `bash infra/tests/run.sh shared` 全过；Python 测试全过；`cfn-lint` 无输出；`shellcheck` 无输出。

### Task 2: 旧网站脚本

- OpenSpec tasks: 2.1, 2.2, 2.3
- Proves: curryxu-com-deployment / 根域名记录只在安全时写入
- Files: 删 `infra/cutover.sh`、`infra/cleanup-old.sh`、`infra/tests/cutover_test.sh`、`infra/tests/cleanup_test.sh`；改 `infra/dns.sh`、`infra/lib/cf.sh`、`infra/edge.sh`（报错里提到旧分发的那句改成「要摘掉域名请先在控制台从分发上去掉备用域名，再按 false 部署」）；新建 `infra/tests/dns_test.sh`；`infra/tests/edge_test.sh`（若需要）；`infra/tests/test_query.py`（`WRAPPERS` 机制随 `cleanup-old.sh` 删掉，下限按实际数量改）；`infra/tests/test_readme.py`（脚本名单去掉 `cutover`、`cleanup-old`）；`infra/README.md`
- Interfaces: `dns.sh point-new`（用法不变）。`lib/cf.sh` 保留 `DOMAIN ZONE_ID EDGE_STACK CLOUDFRONT_ZONE_ID dist_aliases has_domain read_new_distribution edge_param root_target change_records point_roots`。`root_target A|AAAA`：没有该记录打印空；别名记录打印目标域名（去末尾点）；非别名记录打印 `-`。
- RED: `dns_test.sh`：原 point-new 守卫用例（别名不在分发上、未 `Deployed`、`AttachDomain` 非 true、读不到记录、参数写错）从 `cutover_test.sh` 搬来；新增：两条都没有 → 一批 UPSERT A 与 AAAA；只缺 A → 写两条；都已指本站 → 不写；任一指向别的 cloudfront.net、别的别名、非别名记录 → 退出 1、指出记录类型和值、不写。
- GREEN: `point_new` 对每条记录：空 → 需要写；等于 `NEW_DOMAIN` → 不动；其他（含 `-`）→ die。
- README：「上线」「前提」里删 `cutover.sh` 的 CLI 版本一条；「四次授权」改「三次授权」；「首次发布 url」一句去掉「还是旧站」的说法；「第二次授权」整节改为 `infra/edge.sh --attach-domain true`（删回退和切换脚本报错表，保留 smoke 与手机验收）；「第三次授权」去掉回退到旧分发，写明记录已指别处时脚本拒绝、管理员先删再跑；删「第四次授权」整节；「拆除顺序」第 3 步移别名改为控制台摘备用域名。`apps/auth/README.md` 里指向 `#第四次授权…` 的链接删掉（那段顺序它自己已经写全）。
- Verify: `bash infra/tests/run.sh` 全过；Python 测试全过（「切换共用栈」节还在，其测试照过）；`shellcheck` 无输出。

### Task 3: 手册与规格收尾

- OpenSpec tasks: 3.1, 3.2
- Proves: shared-infrastructure / 共用资源由本仓库统一管理
- Files: `infra/README.md`、`infra/tests/test_readme.py`、`infra/base.sh`（注释）、`openspec/specs/site-deployment/spec.md`（只改 Purpose）
- RED: `test_readme.py` 加 `test_shared_section_is_daily`：「## 共用栈」节含 `apply`、`compare`、`lock`，全文不含 `切换共用栈`、`rollback u`、`shared-u`、`apply final`。预期失败。
- GREEN: 删「切换共用栈（步 4–11）」整节（含「演练记录」）；「共用栈」删「切换完成之前……」段和 `shared-u*` 段，表只留三行，超时说明改为 20 分钟，并写明新增参数的处理；「紧急止损」「拆除顺序」里「切换步 7」「切换完成之前/之后」改日常说法；`base.sh` 注释同样。删 `test_readme.py` 里只服务于被删内容的用例（`CutoverEnvTest`、只匹配已删代码块的查询用例）。Purpose 改为：「让站点以 https://blog.curryxu.com 稳定对外提供服务：访客只能经 HTTPS 访问，作者发布时新版本通过健康检查才接收流量、失败时保持旧版、需要时回滚，并且服务密钥不进入仓库、镜像与日志。」Purpose 单独一个提交 `docs(spec): …`。
- Verify: Python 测试与 `bash infra/tests/run.sh` 全过；`.sdd/bin/openspec validate --all --strict` 通过。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1–1.3 | 1 |
| 2.1–2.3 | 2 |
| 3.1–3.2 | 3 |
