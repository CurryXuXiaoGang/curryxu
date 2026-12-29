# Verification

owner 没有看过本 change 的方案和代码；G1 没有经 owner 批准。

## Implementation Evidence

代码与手册的提交：`bfc899f`（2026-12-29）。

| 命令 | 结果 |
|---|---|
| `bash infra/tests/run.sh` | 退出 0；通过 304，失败 0，断言 2164 |
| `uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_*.py'` | 166 个，OK（跳过 1） |
| `node --test infra/tests/*.test.js` | 退出 0 |
| `uvx cfn-lint==1.64.0 infra/cfn/*.yaml` | 退出 0 |
| `shellcheck --shell=bash --severity=warning`（infra 全部脚本与假命令） | 退出 0 |
| `openspec validate --all --strict` | 13 通过，0 失败 |
| `bash infra/shared.sh compare`（只读，默认身份） | 「一致：线上模板与 shared.yaml」（在 `933718b` 上跑，之后 `shared.sh` 和 `shared.yaml` 没改） |

本机没跑：`make check`（交给 GitHub）、actionlint（未安装）。

### `shared.sh` 的保护与测试

变异：在副本里逐个去掉保护，跑 `run.sh shared`（原样 44 个用例全过）。

| 保护 | 用例（`infra/tests/shared_test.sh`） | 去掉后 |
|---|---|---|
| 先列清单 | apply：先建变更集、列清单，输入 yes 后执行同一份 | 失败 1 |
| 拒绝替换 | 替换为 True、Conditional 或没给出时拒绝；只改删除策略但没给出 Replacement 也拒绝 | 失败 2 |
| 拒绝真删 | 不保留实物的删除拒绝 | 失败 2 |
| 拒绝其他动作 | Import、Dynamic 等动作拒绝 | 失败 1 |
| 不合格整份不执行 | 清单里有一项不合格就整份拒绝 | 失败 5 |
| 输入 yes | 输入不是 yes 不执行 | 失败 3 |
| 删除项多问一次 | 删除项要单独确认，两问都是 yes 才执行 | 失败 2 |
| 限时轮询 | 最多等 20 分钟，超时不取消 | 测试挂住，超过 900 秒按失败算（不是断言失败） |
| 临时放开栈策略 | 锁着时先放开、执行后收回 | 失败 8 |
| 收回栈策略 | 执行失败也收回；中断也收回；收回时再按一次 Ctrl-C 也收得回；收不回栈策略时报出来并非零退出 | 失败 8 |
| 物理 ID 核对 | 物理 ID 变了报错 | 失败 1 |
| 删掉没执行的变更集 | 建了变更集但没执行就退出：删掉 | 失败 14 |
| 栈状态检查 | 栈状态不对时停下，什么都不改 | 失败 1 |
| 新参数无默认值 | 新参数没有默认值：指出名字，不建变更集 | 失败 1 |
| 线上参数沿用 | 线上有的参数沿用线上值 | 失败 2 |
| `lock` 读回 | lock 读回没有 Deny 就失败 | 失败 1 |
| `compare` 报不一致 | compare 描述里 ASCII 改一个字报不一致 | 失败 1 |

没有测试盯住的两处（改动前就这样，代码没改）：`trap ... INT` 去掉后测试照过（bash 仍会走 EXIT 陷阱）；`trap ... TERM HUP` 没有用例。

### 与未合并分支试合

`git merge-tree --write-tree`，`add-ai-news-page` 为 `0b436d4`、`add-account-language` 为 `154ec3b`、`origin/main` 为 `8b3dbfc`。

- 本分支分别与两个分支、与 `origin/main`：无冲突。
- 本分支接一个分支后再接另一个（两种顺序）：只有 `infra/README.md` 的冲突，冲突块内容与两个分支直接相合时逐字相同（2 处）。
- 本分支与单个分支合并后的树：Python 测试通过（170 / 166 个，各跳过 1）；`run.sh dns edge shared smoke release_web` 各 105 通过、0 失败。

### 评审

三个 Task 各由独立子代理评审一次，均无 Critical，Important 只有一条（原有缺口：手册没写 us-east-1 证书的前提，已在 Task 3 补上）。评审之后另改了手册三句话（`bfc899f`），未经子代理评审。

### 留下没改

- 旧说法：`infra/smoke.sh:3`、`infra/cfn/edge.yaml` 两处注释或参数说明、`infra/tests/smoke_test.sh` 与 `test_edge.py` 里引用已移除需求名的标题、`infra/README.md`「发布与回滚」里的一处、`apps/auth/README.md` 一处：在别的分支改动的文件或段落里，或只是注释。
- `docs/baseline/prod.md:49`（基线）和 `curryxu-com-deployment` 主规格的 Purpose 仍提「切换」；归档不会改它们。
- `infra/iam/` 里移别名、删分发的权限现在没有脚本用；改策略要 owner 操作。
- 未在 AWS 上核实：`validate-template` 对空串默认值是否返回 `DefaultValue`（不返回时 `apply` 在建变更集前停下）；`dns.sh` 新查询在真实 CLI 下的文本输出。

## OpenSpec Verify

- 时间：2026-12-29；核对的提交：`1f21172`；`origin/main`：`8b3dbfc`（试合无冲突）。
- 新上下文：是。核对者没有参与本 change 的规划和实现。
- owner 没有看过方案和代码。本节不代表 owner 批准。

### 结论

| 维度 | 结果 |
|---|---|
| Completeness | 任务 8/8；ADDED 与 MODIFIED 要求 7 条都有实现；REMOVED 2 条确认已移除 |
| Correctness | 7/7 要求符合；14 个场景里 5 个本次没有验证（见下） |
| Coherence | design D1–D10 与实现一致 |

CRITICAL 0，WARNING 0，SUGGESTION 5。已跑的检查里没有阻止归档的问题。

没有验证的 5 个场景：秘书的部署与共用部分分开（秘书侧清单）、数据库放行规则归属正确、秘书部署自己的部分、旧版本的秘书脚本、秘书域名照常访问。它们要看秘书仓库或线上现状；本 change 只删了这些场景里的 `GIVEN 迁移完成`，`shared.yaml` 没改，`compare` 一致。

### 本次跑过的命令

| 命令 | 结果 |
|---|---|
| `bash infra/tests/run.sh` | 通过 304，失败 0，断言 2164 |
| `uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_*.py'` | 166 个，OK（跳过 1） |
| `uvx cfn-lint==1.64.0 infra/cfn/*.yaml` | 退出 0 |
| `shellcheck --shell=bash --severity=warning`（infra 脚本与假命令） | 退出 0 |
| `openspec validate --all --strict` | 13 通过，0 失败 |
| `bash infra/shared.sh compare`（只读） | 一致：线上模板与 `shared.yaml` |
| `gh pr view 35` | `1f21172` 上 `check`、`e2e`、`security`、`sdd-check` 全部 SUCCESS |

没跑：本机 `make check`（看 CI）、`node --test`（邮件转发代码没改）。

### `shared.sh` 的保护（对照 `origin/main` 的 `apply final`）

| 保护 | 结论 |
|---|---|
| 先列清单 | 没变弱 |
| 拒绝替换 | 没变弱：`True`、`Conditional`、缺省都拒绝 |
| 拒绝不保留实物的删除 | 没变弱：`Delete`、`Snapshot`、缺省都拒绝；其他动作也拒绝 |
| 有删除项多问一次 | 没变弱 |
| 输入 `yes` 才执行 | 没变弱 |
| 执行的就是检查过的那一份 | 没变弱 |
| 限时 | 没变弱：1200 秒，超时不取消 |
| 中断时收回栈策略 | 没变弱 |
| 删掉没执行的变更集 | 没变弱 |
| 资源编号变了报错 | 没变弱 |

中断另用假 `aws` 试过：INT、TERM、HUP 三种信号，分别发给整个进程组和只发给脚本进程，等更新时都收回了栈策略，停在提问处时都删了变更集。

D2 删的两处都删得对：秘书 TargetGroup 检查只防迁移没做完，现在模板里没有它，即使栈里还有，删除不带 `Retain` 也会被清单检查拒绝；空变更集时放开再收回只是迁移验收，删掉后少一次无意义的解锁。

### 参数与 `dns.sh`（自写假 `aws`，真 jmespath 跑脚本里的查询）

- 线上有、模板没有的参数：不传，照常建变更集。
- 模板新增且有默认值（含空串）：不传；没有默认值：退出 1、指出名字、没有建变更集。
- 读线上参数名失败或结果为空：退出 1，没有建变更集。
- `dns.sh`：没有记录时一批 `CREATE` A、AAAA；只缺一条时只建那一条；指向别处、非别名、同类型多条（加权）、单条加权指向别处时都拒绝且不写；查完到写入之间被别人建了，`CREATE` 整批失败、脚本非零退出。没有发现会盖掉已有记录的路径。

协调会话 2026-12-29 在真实账号只读查过两处（来源：协调会话，本核对者没有复做）：空串默认值时 `validate-template` 返回 `DefaultValue`，脚本的表达式得 `True`，没有默认值得 `False`；`dns.sh` 的新查询在真实托管区上 A、AAAA 各返回一行本站分发域名（带末尾的点），查不存在的类型返回空。上面「留下没改」里的两条「未在 AWS 上核实」因此有了结果。

### 引用与手册

跟踪文件里没有对已删脚本、模板、子命令的调用（只有「拒绝旧子命令」和「手册不含旧词」的测试提到它们）；Markdown 链接与锚点 39 处无断链。删掉的查询测试只覆盖已删章节里的命令。首次部署和拆除的步骤用到的脚本与参数都还在。

### D8

接受。`openspec/schemas/team-sdd/schema.yaml:117-121` 要求已有能力的 Purpose 直接改主规格（delta 里的会被忽略，归档技能原样保留 Purpose），没有别的途径；改动只有一句话，单独提交 `8b71607`。它和 CLAUDE.md 硬性规则 5 的字面冲突仍在，见 S5。

### SUGGESTION

- **S1 归档后仍提「切换」的两处**。重现：`grep -n 切换 openspec/specs/curryxu-com-deployment/spec.md docs/baseline/prod.md`。主规格 Purpose（第 5 行）和能力地图（`prod.md:49`「切换与回退」）对应的要求本次已移除，归档不会改它们。处理：Purpose 按 D8 的方式改；`prod.md` 另走 PR。
- **S2 旧说法**。重现：`git grep -nE '切换前|切换后|秘书的 .mysecretary-base|秘书的 RDS' -- infra`。`infra/README.md:120`、`:386`、`:881`，`infra/smoke.sh:3`，`infra/cfn/edge.yaml:17`；`infra/tests/smoke_test.sh:201` 和 `test_edge.py:183` 的标题引用已移除的需求名「切换可验证可回退」。
- **S3 重建时旧根记录的删除时机**。重现：照「拆除顺序」第 3 步保留根记录，再照「上线」重来：手册到「第三次授权」才说删旧记录，而「第二次授权」的 `edge.sh --attach-domain true` 在它之前。记录若指向另一个仍存在的分发，CloudFront 可能拒绝加别名；指向已删分发时会怎样没有核实。处理：在第二次授权前加一句先删旧记录。
- **S4 中断路径测试不全**。重现：`infra/tests/shared_test.sh` 里没有 TERM、HUP 用例，停在提问处按 Ctrl-C 也没有用例。行为本次用假 `aws` 验证正常，改动前就没有这些用例。
- **S5 规则冲突留着**。重现：对照 CLAUDE.md 硬性规则 5 与 `schema.yaml:117-121`。处理：在 CLAUDE.md 写明「已有能力的 Purpose 可直接改主规格」，由 owner 决定。

## Baseline Compliance

核对者：同上，2026-12-29，`1f21172`。

| 条款 | 结果 | 依据 |
|---|---|---|
| arch.md §2 绿灯 `make check` | 通过（CI） | PR 35 的 `check` 在 `1f21172` 上 SUCCESS |
| arch.md §2 测试不访问真实 AWS | 通过 | 脚本测试用 `infra/tests/fakes/` |
| arch.md §4 外部调用必须设超时 | 通过 | 新增调用都经 `aws_cli`；状态轮询单独设了超时 |
| arch.md §4 注释只写为什么、依赖锁版本 | 通过 | 阅读改动；没有新依赖 |
| design.md（界面基线） | 不适用 | 没有界面改动 |

### 处理结论（2026-12-29，归档前）

以下改动由上面做核对的会话自己改，所以对这几处它不再是「没参与」的一方。另派一个没看过核对过程的子代理只读看了这次改动（手册、`smoke.sh`、测试标题、design D8、Purpose 对照脚本与工作流），没有发现问题。上面的结论针对 `1f21172`，未因此重做。

| 项 | 处理 |
|---|---|
| S1 | `curryxu-com-deployment` 主规格 Purpose 去掉「切换」，按 D8 直接改，已写进 design D8。`docs/baseline/prod.md:49` 没改：基线要 owner 批准，记为遗留 |
| S2 | 改了 `infra/README.md` 三处、`infra/smoke.sh` 头部用法、`smoke_test.sh` 一个标题。改前对照 `origin/feature/add-ai-news-page`（`0b436d4`）、`add-account-language`（`154ec3b`）、`add-home-recent-posts`（`c780c58`）：这几段三个分支都没动过。`infra/cfn/edge.yaml`、`infra/tests/test_edge.py` 这三个分支在改，没碰，记为遗留 |
| S3 | 手册「第二次授权」开头加了一句：重建时旧根记录先由管理员删掉再挂域名；CloudFront 会不会拒绝，没有核实 |
| S4 | 不做：改动前就没有这些用例，行为已用假 `aws` 试过 |
| S5 | 没改，记为遗留 |

遗留，由协调会话问 owner：`prod.md:49` 的「切换与回退」；是否在 CLAUDE.md 写明已有能力的 Purpose 可直接改主规格（S5）。另有 `infra/cfn/edge.yaml:17` 和 `infra/tests/test_edge.py:183` 的旧说法，等那三个分支合并后再改。

改完后：`bash infra/tests/run.sh` 退出 0（通过 304，失败 0，断言 2164）；Python 测试 166 个 OK（跳过 1）；`openspec validate --all --strict` 13 通过、0 失败；改过的两个脚本 `shellcheck` 退出 0。

## 归档

- 2026-12-29 归档前合入 `origin/main`（`8b3dbfc`，PR 33 的主页自媒体修复；与本 change 改的文件没有重叠，无冲突）。合并提交 `c29496c`。
- 合入后本机重跑：`bash infra/tests/run.sh` 退出 0（通过 304，失败 0，断言 2164）；Python 测试 166 个 OK（跳过 1）。本机没跑 `make check`，合入后的全量检查要看推送后的 CI。没有重做 OpenSpec Verify。
- owner 没有看过方案和代码。合并由协调会话执行。
- 另一处遗留：`curryxu-com-deployment` 的「不影响秘书与博客」要求正文仍写「回滚和切换」，本次 delta 没有改它。
