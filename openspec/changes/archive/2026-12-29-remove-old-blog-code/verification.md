# Verification: remove-old-blog-code

## Implementation Evidence

### 删除前

记录时间：2026-12-29。删完后按 design.md「删完后怎么证明没有变弱」和这里对比。

**来源**：协调者说明，全量检查放在 GitHub 上跑，不在本机跑，所以本节没有在本机执行 `make build`、`make check`、`make e2e`。用例数和耗时取自 GitHub Actions 运行 52446589182（`main`，提交 `301bfce`，push 触发，结论 success），读取命令是 `gh run view 52446589182 --log` 和 `--json jobs`。记录时 worktree 在 `963c84a`，与 `301bfce` 的差别只有本 change 目录下的规划文件。

#### `make -n check`

本机只做 dry run（`963c84a`）。

```text
scripts/check-toolchain.sh
scripts/check-api-contract.sh
cd apps/api && uv run ruff check .
cd apps/api && uv run ruff format --check .
pnpm --dir apps/web exec eslint .
pnpm --dir apps/web exec prettier --check .
pnpm --dir apps/home exec eslint .
pnpm --dir apps/home exec prettier --check .
pnpm --dir apps/auth lint
cd apps/api && uv run mypy .
pnpm --dir apps/web exec tsc --noEmit
pnpm --dir apps/home exec tsc --noEmit
pnpm --dir apps/auth exec tsc --noEmit
cd apps/api && uv run pytest
pnpm --dir apps/web exec vitest run
pnpm --dir apps/home exec vitest run
pnpm --dir apps/auth exec vitest run
pnpm --dir apps/web build
pnpm --dir apps/home build
pnpm --dir apps/auth build
docker build -t curryxu-api:local apps/api
docker build -t curryxu-web:local apps/web
docker build -t curryxu-auth:local apps/auth
scripts/check-auth-image.sh
scripts/deploy-check.sh
scripts/infra-check.sh
```

#### `make -n e2e`

```text
scripts/check-toolchain.sh
E2E_APP="" E2E_ARGS="" scripts/e2e.sh
```

#### 用例数（取自运行 52446589182 的日志）

| 检查 | 结果 |
|---|---|
| `apps/api` pytest | 77 passed |
| `apps/web` Vitest | 721 passed（59 个文件） |
| `apps/home` Vitest | 1259 passed、1 skipped，共 1260（50 个文件通过、1 个跳过） |
| `apps/auth` Vitest | 912 passed（44 个文件） |
| `infra` 的 `unittest` | `Ran 170 tests`，`OK (skipped=1)` |
| `infra` 的 `node --test` | tests 52，pass 52，fail 0 |
| `infra/tests/run.sh` | `脚本测试：通过 304，失败 0，断言 2166` |
| `make e2e` 旧博客（`apps/web`） | `Running 204 tests`，204 passed |
| `make e2e` 主页（`apps/home`） | `Running 268 tests`，268 passed |

主页 Playwright 总数 268 取自日志，没有在本机跑 `playwright test --list`。

该运行的 `check` 作业里 `infra-check` 打印「actionlint：未安装，跳过」；actionlint 在 `security` 作业里单独安装和运行。

#### 作业耗时（同一运行）

| 作业 | 耗时 |
|---|---|
| `check` | 375 秒 |
| `e2e` | 484 秒 |
| `security` | 26 秒 |

### 删除后

记录时间：2026-12-29。代码状态：`f72067f`（记录时的分支头，也是草稿 PR 37 的头）。

**来源**：协调者定，全量检查在 GitHub 上跑（每次运行都是全新检出），代替 plan 里的本机干净克隆；本节没有在本机执行 `make build`、`make check`、`make e2e`。读取命令是 `gh run view <运行号> --log` 和 `--json headSha,event,status,conclusion,jobs`。

#### 各提交与运行

| 提交 | 内容 | 运行 | 结果 | `check` | `e2e` | `security` |
|---|---|---|---|---|---|---|
| `301bfce`（删除前基线，`main`） | — | 52446589182 | success | 375 秒 | 484 秒 | 26 秒 |
| `f348d1d`（只有文档） | 删除前记录 | 52450479117 | success | 266 秒 | 490 秒 | 26 秒 |
| `e13501a` | 测试搬到 `infra/tests`，pnpm 版本改读主页 | 52453600591 | success | 257 秒 | 538 秒 | 27 秒 |
| `9aca1b0` | 摘掉接线 | 52457857653 | success | 217 秒 | 384 秒 | 20 秒 |
| `38d5db1` | 纯删除 | 52460184523 | success | 166 秒 | 378 秒 | 18 秒 |
| `f72067f` | 基线与说明 | 52465714695 | success | 221 秒 | 388 秒 | 22 秒 |

每个运行的 `check`、`e2e`、`security` 三个作业都是 success。`f72067f` 上另有 `sdd-check` 运行 52465714676，success。

#### 删除前后对比

| 检查 | 删除前（`301bfce`） | `e13501a` | `9aca1b0` | `38d5db1` | `f72067f` | 与预期 |
|---|---|---|---|---|---|---|
| `apps/api` pytest | 77 passed | 49 passed | 不再运行 | 不再运行 | 不再运行 | 一致 |
| `apps/web` Vitest | 721 passed | 721 passed | 不再运行 | 不再运行 | 不再运行 | 一致 |
| `apps/home` Vitest（passed + skipped） | 1259 + 1 | 1259 + 1 | 1258 + 1 | 1258 + 1 | 1258 + 1 | 一致，少 1 条 |
| `apps/auth` Vitest | 912 | 912 | 912 | 912 | 912 | 一致 |
| `unittest`（均 `OK (skipped=1)`） | 170 | 187 | 190 | 190 | 190 | 一致，多 20 |
| `node --test`（pass / fail） | 52 / 0 | 52 / 0 | 52 / 0 | 52 / 0 | 52 / 0 | 一致 |
| `infra/tests/run.sh`（通过 / 失败 / 断言） | 304 / 0 / 2166 | 304 / 0 / 2166 | 304 / 0 / 2166 | 304 / 0 / 2166 | 304 / 0 / 2166 | 一致 |
| 主页端到端 | 268 passed | 268 passed | 268 passed | 268 passed | 268 passed | 一致 |
| 旧博客端到端 | 204 passed | 204 passed | 不再运行 | 不再运行 | 不再运行 | 一致 |

与预期值没有不一致。主页单元测试里跳过的 1 条在 `src/features/daily-news/samples.test.tsx`，删除前后都跳过。测试文件数不变：50 个通过、1 个跳过（`apps/home`），44 个通过（`apps/auth`）。

耗时（删除前 `301bfce` 对 `f72067f`）：`check` 375 → 221 秒，`e2e` 484 → 388 秒，`security` 26 → 22 秒。最长的作业仍是 `e2e`，少 96 秒。以上是单次运行的数值，运行之间有波动（`38d5db1` 的 `check` 是 166 秒）。

#### `security` 与 `check` 作业日志（运行 52465714695）

`security` 作业里实际运行了：

- `pnpm --dir apps/home audit --audit-level=high`：`No known vulnerabilities found`。
- `pnpm --dir apps/auth audit --audit-level=high`：`No known vulnerabilities found`。
- `./gitleaks git . --config .gitleaks.toml --redact --no-banner`（v8.30.1）：`930 commits scanned`，`no leaks found`。
- `./actionlint`（v1.7.12，下载后校验和 `OK`）：步骤通过，无输出。

`check` 作业里 actionlint **没有运行**：`infra-check` 打印「actionlint：未安装，跳过」。删除前的运行也是如此，不是本 change 引入的。shellcheck 在 `check` 作业里运行了。整份日志里搜不到 `apps/web`、`apps/api`、`pip-audit`。

#### `make -n`（`f72067f`，本机 dry run）

`make -n check`：

```text
scripts/check-toolchain.sh
pnpm --dir apps/home exec eslint .
pnpm --dir apps/home exec prettier --check .
pnpm --dir apps/auth lint
pnpm --dir apps/home exec tsc --noEmit
pnpm --dir apps/auth exec tsc --noEmit
pnpm --dir apps/home exec vitest run
pnpm --dir apps/auth exec vitest run
pnpm --dir apps/home build
pnpm --dir apps/auth build
docker build -t curryxu-auth:local apps/auth
scripts/check-auth-image.sh
scripts/infra-check.sh
```

`make -n e2e`：

```text
scripts/check-toolchain.sh
E2E_ARGS="" scripts/e2e.sh
```

与「删除前」相比，消失的只有 `apps/web`、`apps/api`、接口契约、`deploy-check` 和两个旧镜像的行；`e2e` 那行只少了 `E2E_APP=""`。

#### 删除规模

`git show --shortstat 38d5db1`：263 files changed, 41935 deletions(-)，没有新增或修改。按目录：`apps/web` 185、`apps/api` 54、`deploy/` 23、`deploy.yml` 1。design.md 与 plan 写的 265 是规划时的数（`apps/api` 56）；其中两个共用测试文件已在 `e13501a` 搬到 `infra/tests`，所以这次删 263。

#### 搬来的测试：故意破坏（Task 2，在 `e13501a` 的内容上，本机 `make infra-check`，当时共 187 条）

| 破坏 | 结果 |
|---|---|
| `Makefile` 的 `build:` 去掉 `_toolchain` | 失败 2 条 |
| 删掉 `.gitleaks.toml` 一条放行字面量上方的注释 | 失败 1 条（`test_every_allowlisted_literal_has_a_comment_above`） |
| 在 `.gitleaks.toml` 加一行含行号的注释 | 失败 1 条（`test_comments_do_not_cite_line_numbers`） |
| `scripts/check-toolchain.sh` 里 `-lt` 改成 `-gt` | 失败 8 条 |

每种破坏后都已还原。先写测试时的红灯：`unittest` 失败 3 条（两个版本来源用例和 pnpm 来源断言），改脚本与工作流后全部通过。

#### 摘接线的本机证据（Task 3，`9aca1b0`）

- 红灯：`test_workflow`、`test_toolchain` 共 31 条，实现前失败 8 条，实现后全部通过。
- `make -n check`、`make -n e2e` 与删除前对比：结果同上。
- `make e2e E2E_ARGS="e2e/home.spec.ts"`：49 passed，只跑该文件；运行期间没有创建 compose 容器。
- `make auth-dev`（`POSTGRES_PORT=5433`，因为 5432 已被本机数据库占用）：`/healthz` 返回 200；之后只停了自己起的进程和容器。
- 遗留：这次运行创建的本机 Docker 卷 `curryxu_pgdata` 和网络 `curryxu_default` 没有删（删卷被自动权限拦下，没有绕过）。记录时用 `docker volume ls`、`docker network ls` 查，两者仍在；本次没有删任何东西。

#### 引用搜索（Task 4、5；在 `f72067f` 上重跑，结果相同）

`git grep -nE 'apps/(web|api)|(^|[^A-Za-z0-9_/-])deploy/|deploy-check|make (dev|migrate|api-client)' -- . ':!openspec/changes'` 只剩：

| 位置 | 为什么保留 |
|---|---|
| `.gitignore` 10、11 行 | design：保留忽略规则，避免本机未入库文件被提交 |
| `.gitleaks.toml` 16、19、42、47、51 行 | design：放行条目对应历史提交 |
| `infra/README.md` 333 行 | 指的是秘书仓库的 `deploy/db-split.sh` |
| `infra/tests/test_toolchain.py`、`test_workflow.py` | 作为禁止出现的字样 |
| `docs/baseline/arch.md`「落地状态」 | 历史记录 |
| `apps/home/src/lib/blog-posts/index.ts` 1 行 | 指 `blog` 仓库的接口定义，内容属实；产品代码不改 |

`grep -nE 'Python|FastAPI|apps/api|worker|pytest' docs/baseline/arch.md` 只剩「已确认的默认值」一处历史记录。

Task 4 在删除提交前的本机检查（全部退出码 0）：`make infra-check`（含 actionlint；`unittest` 190、`node` 52/52、脚本测试 304）、`.sdd/scripts/check.sh` 35 passed、主页与登录服务的 lint、`tsc`、Vitest（1258 + 1 跳过、912）。tasks 4.1 要求的 `make check`、`make e2e` 以运行 52460184523 为证据。

#### Scenario 覆盖

本 change 只移除要求，没有新增或修改的场景，所以没有「Scenario → 测试」对应表。移除的主规格：

| 能力 | 要求 | 场景 |
|---|---|---|
| `account` | 38 | 173 |
| `site-deployment` | 9 | 26 |
| `site-shell` | 8 | 26 |

三份主规格此时仍在 `openspec/specs/`，归档时整份移除。

#### 基线自检（对照 design.md 的 Baseline Compliance）

| 基线条款 | 核对方法与结果 | 结论 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 运行 52465714695 的 `check` 作业执行 `make check` 通过；§2 表格已改为主页与登录服务 | 符合 |
| arch.md §1 不建根级 workspace | 仓库根目录没有 `package.json`、`pnpm-workspace.yaml` | 符合 |
| arch.md §3 分层与目录 | §3 目录树列 `apps/home`、`apps/auth`、`infra/`、`scripts/` 等，`apps/` 下实际只有 `home`、`auth` | 符合 |
| arch.md §1、§4、§5（删 Python 后端的规定） | 上面第二条搜索只剩历史记录 | 符合 |
| arch.md §5 测试分层、§7 依赖与密钥扫描 | 上面的用例数与 `security` 日志 | 符合 |
| arch.md §8 发布与回滚 | `test_workflow.py` 随 `unittest` 通过；发布工作流里 `make check` 仍排在取 AWS 凭证之前；发布工作流未实跑 | 静态部分符合，实跑未做 |
| design.md §2.1 令牌真源 | §2.1 指向 `apps/home/src/styles/tokens.css`；`tokens.test.ts` 随 Vitest 通过 | 符合 |
| prod.md §8 AC-1 至 AC-6 | 只移除要求 | 不适用 |

`.sdd/scripts/check.sh`：35 passed, 0 failed。

#### 最终评审的遗留事项（全分支评审，未修）

- 发布工作流不再在 `apps/api` 里跑 `uv sync`，以前这一步会在发布 runner 上下载 Python 3.14；现在那里的 `make infra-check` 用 runner 的系统 Python（发布 runner `ubuntu-24.04-arm` 显示 3.12.3；PR CI 在 `ubuntu-26.04` 上，是 3.14.4），所以 PR 查不出这处差别。评审者在本机 macOS 上用 3.12 跑过 infra 的 `unittest`（190 条，`OK`，跳过 1 条），cfn-lint 1.64.0 退出码 0；没有在 arm runner 上验证。以后测试若用了 3.13 及以上的语法，会在发布时、取 AWS 凭证之前失败。可选的后续：固定 Python 版本（超出已批准的 plan，未做）。
- 没有测试断言 `security` 作业仍在跑两个 `pnpm audit`、gitleaks 和 actionlint（这个缺口以前就有；现在几项都在）。
- `docker-compose.yml` 不再被任何自动检查覆盖；`make auth-dev` 在 `9aca1b0` 上手工跑过。
- 上面 `f72067f` 上的 `make -n` 对比和引用搜索，Task 6 评审者独立重跑过，结果相同（Task 6 实施者的报告里没有这两项）。

#### 发布工作流

`curryxu-com-release.yml` 没有实跑（它只能手动触发，并会动线上）。留到 owner 下一次照常发布时确认。

#### 与 plan 的差别

- 本机不跑 `make check`、整套 `make e2e`，干净克隆也由 GitHub 运行代替（协调者定）。中间提交的绿灯因此是推送后才确认的；上面四个代码提交的运行都通过。
- 纯删除是 263 个文件，不是 265（见「删除规模」）。
- Task 3 预期 4 条工作流断言先失败，实际有 2 条当时已经成立（放宽后的安装清单、发布与 CI 装同样依赖的守护断言）；另用去掉发布作业里安装步骤的办法确认这两条会失败。
- 引用搜索比 plan 允许的清单多保留 `apps/home/src/lib/blog-posts/index.ts` 一行。
- `infra/tests/test_toolchain.py` 多加了 `from __future__ import annotations`。
- `docs/baseline/arch.md` 里还有几处旧说法没改（不在 `baseline-edits.md` 范围内）：版本核对说明里的 `PyPI`、CDN 行的「文章页 HTML」、§9 产物清单里的 `.venv/`、`.next/`。

## OpenSpec Verify

- 时间：2026-12-29 15:10（CST）
- commit：`32cb11a`（对照起点 `301bfce`）
- 上下文：**新上下文，没有参与实现**
- 方式：`/openspec-verify-change remove-old-blog-code`；逐行读 diff 与两个工作流，另做下面的归档演练和 arm64 容器运行。没有改任何代码。

### 报告

| Dimension | Status |
|---|---|
| Completeness | 11/11 tasks；55 条移除项（`account` 38、`site-deployment` 9、`site-shell` 8）已核对；ADDED / MODIFIED 为 0 |
| Correctness | Not applicable（no ADDED or MODIFIED requirements） |
| Coherence | 实现与 design.md 的 Decisions 一致 |

- CRITICAL：0 条。
- WARNING：0 条。
- SUGGESTION：2 条，见下。

三份规格里的行为原来由 `apps/web`、`apps/api`、`deploy/` 实现，这些已不在本仓库。`apps/home` 与 `apps/auth` 里相似的登录、外观行为由 `sign-in-pages`、`auth-service`、`home-page` 等主规格和设计基线管，不算「移除项仍在实现」。`account` 按它自己的 Purpose 是博客站点的规格；没有拿它的 173 个场景和这些主规格逐条比对。

#### SUGGESTION 逐条

| # | 内容 | 位置与重现 | 影响 | 处理结论 |
|---|---|---|---|---|
| S1 | `docker-compose.yml` 的 postgres 镜像「不用 `latest`」原有测试，删后没有替代 | `301bfce:apps/api/tests/unit/test_compose_consistency.py`；现在 `infra/tests` 里没有读 compose 的用例 | 现值 `postgres:18.7`，符合；以后改成 `latest` 不会有检查拦住 | 已补（见「验证后补的两条测试」） |
| S2 | 「`.gitignore` 挡住两个本机部署配置文件」原有测试，删后没有替代 | `301bfce:deploy/tests/run.sh` 用例 25 | 规则本身没变，`git check-ignore -v` 对两个文件名都命中；以后删掉规则不会有测试拦住 | 已补（见「验证后补的两条测试」） |

### 重点一：被删的非博客检查与现在的替代

| 原检查 | 现在由什么代替 |
|---|---|
| `test_check_toolchain.py`：脚本的版本判断（Node、pnpm 过旧或过新、缺命令、来源文件读不出等） | `infra/tests/test_toolchain.py`，逐条都在 |
| 同上：用 Node / pnpm 的 `make` 目标先做检查、`check` 只查一次、版本不对先失败 | 同一文件；去掉已删的 `dev`、`api-client`、`api-contract`，加了 `auth-dev`、`auth-migrate` |
| 同上：`make migrate` 不做 Node 检查 | 不需要，目标已删 |
| `test_gitleaks_config.py`（2 条） | `infra/tests/test_gitleaks.py`，2 条 |
| `test_compose_consistency.py`：postgres 镜像与后端夹具一致且不用 `latest` | 夹具已删；`latest` 一项验证后补在 `infra/tests/test_repo_config.py`（S1） |
| 同上：compose 不含邮件服务、`api` / `migrate` 的 `APP_ENV`、compose 与 `dev.sh` 不含 `MAIL_BACKEND` | 无；所对照的服务和脚本已删 |
| `apps/home` 与 `apps/web` 的 `tokens.css` 一致 | 无；对照对象已删 |
| `deploy/tests/run.sh` 用例 25（忽略规则） | 验证后补在 `infra/tests/test_repo_config.py`（S2） |
| `deploy-check.sh` 顺带跑的 actionlint（查全部工作流） | `infra-check.sh` 有则运行；`ci.yml` 的 `security` 作业下载运行 |
| `deploy-check.sh` 的 cfn-lint、`bash -n`、shellcheck、模板断言 | 只查 `deploy/`，对象已删；`infra/` 由 `infra-check.sh` 查 |
| CI 的 `pip-audit`、web 的 `pnpm audit` | 对象已删；`apps/home`、`apps/auth` 的 `pnpm audit` 和 gitleaks 不变 |

`.gitignore`、`.gitleaks.toml`、`.node-version`、`sdd-check.yml`、`apps/auth`、`infra/cfn`、`infra/lib`、`scripts/check-auth-image.sh` 与 `301bfce` 没有差别。

### 重点二：搬家的两组测试

逐条对照，没有变弱。gitleaks 那组的解析、正则、断言下限（至少 3 个字面量）和原来相同。工具链那组的假命令隔离、固定用 `/bin/bash`、各条断言的预期字样相同；参数化改成 `subTest`；临时仓库的版本来源随脚本改为 `apps/home/package.json`；另加一条「`make -n` 不再出现旧代码」。

### 重点三：两个工作流

- 作业 id 仍是 `check`、`e2e`、`security`，都没有 `name`。
- 发布作业顺序不变：确认版本号、装依赖、预拉镜像、`make check`、取 AWS 凭证、确认账号、发布、线上检查。`rollback` 与 `smoke` 作业没有改动。
- 发布前少掉的只有 `apps/api`、`apps/web` 的依赖安装和只有 web 镜像用的 `node:26-slim`；留下的应用检查一步不少。
- 发布工作流没有实跑。

### 重点四：arm64 Ubuntu 24.04 上的 `cfn-lint` 与 `unittest`

环境：本机 `ubuntu:24.04` arm64 容器（`aarch64`，Ubuntu 24.04.5 LTS），仓库只读挂载，`--rm`，运行后容器不在。系统 `python3` 3.12.3；uv 0.14.0（工作流没有固定版本，运行 52465714695 与 52248151835 解析到的都是 0.14.0）；Node v26.15.1（发布作业由 `setup-node` 装 Node 26）。

| 命令 | 结果 |
|---|---|
| `uvx cfn-lint==1.64.0 infra/cfn/*.yaml` | 退出码 0 |
| `uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_*.py'`（解释器 3.12.3） | `Ran 190 tests`，`OK (skipped=1)`，即通过 189、跳过 1 |

第一次运行时容器里没装 Node，2 条用例以 `FileNotFoundError: 'node'` 出错；装上后全部通过。`jmespath` 在 3.12 上打印一条 `PendingDeprecationWarning`，不影响结果。这是容器里的结果，不是 GitHub 的 `ubuntu-24.04-arm` runner。

### 重点五：文档

对照 `baseline-edits.md` 逐处看了三份基线和 `CLAUDE.md` 的 diff，没有超出表里意思的改动；措辞落点上的出入已记在 design.md D18 至 D20。「保留的四处」都在：接口约定（含 §6 公开读接口 p95、§10 接口契约）、队列和长任务（§1、§6、§8、§10）、四个统一机制与 §1 的 AI 网关一句、模块化单体。

### 重点六：归档能不能走通

- `.openspec.yaml` 有 `retire_capabilities: true`。
- 三份主规格都只有标题、`## Purpose`、`## Requirements`；delta 的 REMOVED 名字与主规格要求逐一相同（38、9、8）。这符合归档技能（经 `openspec-sync-specs`）整份移除的条件：移除后不剩要求、没有其他章节。
- 演练：把 `32cb11a` 导出到临时目录（副本，仓库本身没有归档），在副本里跑 `openspec archive remove-old-blog-code -y`（CLI 2.3.0）：三份主规格都显示 `Retiring …: all requirements removed`；之后副本里 `.sdd/scripts/check.sh` 36 passed、0 failed。副本已删。演练用的是 CLI，真正归档仍须用技能。
- 主规格、契约、代码里没有别处引用这三份规格文件。

### GitHub 检查（`32cb11a`）

运行 52468311385，第一次即 success：`check` 162 秒、`e2e` 379 秒、`security` 21 秒。日志：`apps/home` Vitest 1258 过、1 跳过，`apps/auth` 912，`unittest` 190，`node --test` 52，脚本测试 304，主页端到端 268。条数与 `f72067f` 相同。

### 结论

All checks passed：没有 CRITICAL 和 WARNING，2 条 SUGGESTION。可以归档。

### 验证后补的两条测试

这两条在上面的验证之后补，只加测试（`infra/tests/test_repo_config.py`），由协调者复核。写的人就是做验证的会话，这部分不算新上下文核对。

- S1：`docker-compose.yml` 里每个 `image:` 带以数字开头的标签或 sha256 摘要。
- S2：`git check-ignore -v --no-index` 对 `deploy/deploy.local.env`、`deploy/auth-service-key.local` 命中仓库根的 `.gitignore`，且不是取反规则。只问规则，文件不存在也能测；没有打开、新建或删除这两个文件。

先逐种弄坏，本机 `make infra-check` 均失败（退出码 2），之后还原：

| 弄坏 | 失败 |
|---|---|
| compose 镜像改成 `postgres:latest` | `test_images_pin_a_version`：`Regex didn't match … 'postgres:latest'`，192 条里失败 1 |
| compose 镜像改成不带标签的 `postgres` | 同一条：`… 'postgres'`，失败 1 |
| `.gitignore` 删掉两行部署忽略规则 | `test_local_deploy_files_are_ignored_by_the_repo`：两个路径都「没有被忽略」，失败 2 |
| 同上，另用临时的全局忽略文件写同样两条 | 同一条：命中来源是那个临时文件而不是 `.gitignore`，失败 2 |

还原后 `make infra-check` 通过（退出码 0）：`unittest` `Ran 192 tests`，`OK (skipped=1)`；`node --test` 52 过、0 败；脚本测试通过 304、失败 0。

## Baseline Compliance

| 条款 | 证据 | 结论 |
|---|---|---|
| arch.md §1 技术栈与版本、不建根级 workspace | 仓库根没有 `package.json`、`pnpm-workspace.yaml`；本 change 不加依赖 | 符合 |
| arch.md §2 绿灯 = `make check`、单一入口 | 运行 52468311385 的 `check` 通过；`test_toolchain.py` 守着各目标先做工具链检查 | 符合 |
| arch.md §3 目录与依赖规则 | `apps/` 下只有 `home`、`auth`，与 §3 目录树一致；`apps/auth` 无改动 | 符合 |
| arch.md §4 编码规范 | 产品代码只删 `tokens.test.ts` 一条用例，lint 与 `tsc` 随 `check` 通过；`apps/auth/Dockerfile` 与 compose 的镜像都不是 `latest`；提交信息是 Conventional Commits | 符合 |
| arch.md §5 测试分层 | `apps/home`、`apps/auth` 的单测与主页端到端条数见上；后端测试层按 owner 决定删除（e2430） | 符合 |
| arch.md §6 非功能指标 | 不改应用行为；`apps/home` 构建仍检查首屏 JS 体积（`make build`） | 符合 |
| arch.md §7 安全与密钥 | `.gitleaks.toml`、`.gitignore` 无改动；`security` 作业通过；发布仍走 OIDC | 符合（忽略规则的测试验证后已补） |
| arch.md §8 发布与回滚 | 见「重点三」；`test_release_checks_before_touching_aws` 守着顺序 | 静态符合；发布工作流未实跑 |
| arch.md §9 工具链排除项 | 留下的应用配置无改动 | 符合 |
| design.md §2.1 令牌真源 | `apps/home/src/styles/tokens.css` 无改动，§2.1 指向它 | 符合 |
| design.md 其余界面条款（§2 至 §7） | 本 change 不改界面 | 不适用 |
| prod.md §3 能力地图 | `account`、`site-deployment` 行已删；`site-shell` 按「内容站能力在 `blog` 仓库」保留 | 符合 |
| prod.md §8 AC-1 至 AC-6 | 只移除要求，不新增行为 | 不适用 |
