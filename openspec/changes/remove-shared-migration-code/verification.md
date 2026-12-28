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
