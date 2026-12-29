# Implementation Plan: remove-old-blog-code

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development.

Spec: openspec/changes/remove-old-blog-code/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 删掉 `apps/web`、`apps/api`、`deploy/`、`deploy.yml` 和只为它们服务的东西，主页、登录服务、基础设施的检查一项不少。

**Architecture:** 先搬走共用检查，再摘接线，然后纯删除，最后改文档。四个代码提交，每个之后 `make check` 通过。

**Tech Stack:** GNU Make 3.81、bash 3.2、GitHub Actions、Python `unittest`、Vitest、Playwright。

## Global Constraints

- 「仓库根目录的 `Makefile` 是唯一入口」「**绿灯 = `make check` 通过。**」（arch.md §2）
- 「测试**不得访问真实的 AWS 资源、外部服务与 AI**」（arch.md §2）
- 「PR 必须通过 `make check`」（arch.md §8）
- 不运行任何 AWS 命令，不发布。推送、开 PR、合并只在被要求时做。
- 不打开、不删除 `deploy/deploy.local.env`、`deploy/auth-service-key.local`；删旧代码只用 `git rm`，不用 `rm -rf`。
- 不改：`.gitignore`、`.gitleaks.toml`、`infra/cfn/`、`infra/smoke.sh`、`docs/contracts/`、`apps/auth`、`apps/home` 的产品代码、归档目录。
- 仓库公开：不写本机路径；owner 的话只引 design.md D6、D8 里已有的记录。
- 提交用 Conventional Commits。提交顺序见 design.md「提交与回退」；`verification.md` 的记录单独用 `docs(spec):`。
- 脚本兼容 bash 3.2。

**本机前提**：`make check` 要 Docker，且 `infra-check` 依赖 `make build` 产出的 `curryxu-auth:local`。本机没有 `actionlint` 时 `infra-check` 会静默跳过它：Task 2 开工前把 v1.7.12 下载到 `.superpowers/bin/actionlint`（已被忽略；按该版本发布页的校验和文件核对）。

## Review Focus

1. **发布工作流在 PR 上跑不了。** 坏了要到 owner 下次发布才知道。靠断言钉住：发布作业与 CI `check` 作业装同样的依赖、预拉同样的镜像，pnpm 版本来源一致，actionlint 通过（Task 2、3）。`make check` 仍排在拿 AWS 凭证之前。
2. **两组测试搬家后悄悄变弱。** pytest 的参数化用例改成 `subTest` 时少一个值、断言少一条都不会红。按 Task 2 的对照清单逐条搬，并做四种故意破坏。
3. **`Makefile` 去掉变量后 `make auth-dev`、`make e2e` 不能用。** 两者没有单元测试覆盖实际运行，Task 3 必须真跑。
4. **必过检查的名字 `check` 变了。** 作业 id 不改、不加 `name:`，有断言（Task 2）。
5. **中间提交变红。** 已知两处：提交 2 时 `apps/web/Dockerfile` 还在，旧断言仍要求 `26-slim`；预拉镜像的单项 `for` 循环过不了 actionlint。两处都在 Task 3 处理。

## Tasks

### Task 1: 记录删除前的对照数据

- OpenSpec tasks: 1.2（1.1 已在规划时完成）
- Proves: design「删完后怎么证明没有变弱」
- Files: 新建 `openspec/changes/remove-old-blog-code/verification.md`
- Interfaces: 「## Implementation Evidence」下的「删除前」小节，Task 6 用它对比。
- RED / GREEN: 无代码。
- Verify: 合入最新 `origin/main` 后 `make build && make check && make e2e` 通过；小节里记录：
  - `make -n check`、`make -n e2e` 的完整输出；
  - `apps/home`、`apps/auth` 的 Vitest 用例数（`make test` 输出）；
  - `pnpm --dir apps/home exec playwright test --list` 的总数；
  - `make infra-check` 里 `unittest` 的 `Ran N tests` 和 `infra/tests/run.sh` 的汇总行。
- Commit: `docs(spec): 记下删旧博客代码前的对照数据`

### Task 2: 共用检查搬到 infra/tests，pnpm 版本改读主页

- OpenSpec tasks: 2.1, 2.2
- Proves: design D1、D2、D12
- Files:
  - 新建 `infra/tests/test_toolchain.py`、`infra/tests/test_gitleaks.py`
  - 删 `apps/api/tests/unit/test_check_toolchain.py`、`test_gitleaks_config.py`
  - 改 `infra/tests/test_workflow.py`、`scripts/check-toolchain.sh`、`.github/workflows/ci.yml`、`.github/workflows/curryxu-com-release.yml`
- Interfaces:
  - `test_toolchain.py`：`class ToolchainTest`、`class MakefileTest`；常量 `TARGETS = ("check", "test", "typecheck", "lint", "build", "e2e", "auth-dev", "auth-migrate")`。临时目录用 `tempfile.TemporaryDirectory`。
  - `test_workflow.py`：新增模块常量 `CI`（`ROOT` 下的 `.github/workflows/ci.yml`，写法同 `WORKFLOW`）。
- RED:
  - 原样搬两个文件的夹具和断言（`_hermetic_bin`、`/bin/bash` 链接、`SYSTEM_TOOLS`、`_fake_tool`、`_skeleton`），`_skeleton` 改为写 `apps/home/package.json`。方法对照（13 个）：
    - `test_node_too_old`（断言 `Node`、`26`、旧版本号、`.node-version` 都在 stderr）
    - `test_pnpm_major_older`（`pnpm`、`12`、旧版本号、`packageManager`）
    - `test_pnpm_major_newer`（`13.0.0`）
    - `test_both_wrong_reported_together`
    - `test_missing_command`（`subTest`：`node`、`pnpm`；含「未找到」和命令名）
    - `test_ok_is_silent`（`(0, "", "")`）
    - `test_newer_node_ok`（`v28.0.0`）
    - `test_node_requirement_from_node_version_file`（要求 `18`：过一例、拒一例）
    - `test_pnpm_requirement_from_package_manager`（`pnpm@9.1.0`：过一例、拒一例）
    - `test_unreadable_requirement_fails`（空 `.node-version`）
    - `test_targets_check_toolchain_first`（`subTest` 遍历 `TARGETS`）
    - `test_check_runs_toolchain_once`
    - `test_wrong_versions_fail_before_any_tool`（`subTest`：`check`、`typecheck`、`build`、`e2e`；stdout 恰为 `scripts/check-toolchain.sh`）
  - 原 `dev`、`api-client`、`api-contract` 目标和 `migrate` 用例不搬（目标下一步删）；新增 `auth-dev`、`auth-migrate`。
  - `test_gitleaks.py` 2 个：注释不引用行号；每个放行字面量上方紧挨注释（保留 `len(indexes) >= 3`）。
  - `test_workflow.py` 新增 `test_ci_job_names_are_stable`（`ci.yml` 的 `jobs` 恰为 `check`、`e2e`、`security`，作业上没有 `name` 键）和 `test_pnpm_version_comes_from_home`（两个工作流里每个 `pnpm/action-setup` 步骤的 `with.package_json_file == "apps/home/package.json"`，且至少找到 4 个）。
  - 预期失败：两个「要求取自……」用例（脚本还在读 `apps/web/package.json`）和 pnpm 来源断言。其余通过。
- GREEN:
  - `check-toolchain.sh`：`PACKAGE_JSON="apps/home/package.json"`，同步文件头注释；注释和报错里的 `next build` 改为「构建」。
  - 两个工作流的 `package_json_file` 全部改为 `apps/home/package.json`。`deploy.yml` 不动。
- Verify:
  - `make check` 通过；`Ran N tests` 比 Task 1 多 17。
  - 故意破坏，每种都应让 `make infra-check` 的 `unittest` 失败，再还原：从 `Makefile` 的 `build:` 去掉 `_toolchain`；删掉 `.gitleaks.toml` 一条放行字面量上方的注释；在该文件加一行含「第 3 行」的注释；把 `check-toolchain.sh` 里 `-lt` 改成 `-gt`。
- Commit: `test: 工具链与密钥扫描配置的测试搬到 infra/tests，pnpm 版本改读主页`

### Task 3: 从 Makefile、工作流、脚本、compose 和测试里摘掉旧代码

- OpenSpec tasks: 3.1, 3.2, 3.3
- Proves: design D4、D5、D9、D10、D12
- Files:
  - 改 `Makefile`、`scripts/e2e.sh`、`docker-compose.yml`、两个工作流、`infra/tests/test_workflow.py`、`infra/tests/test_toolchain.py`、`apps/home/src/styles/tokens.test.ts`
  - 删 `scripts/{api-client,check-api-contract,check-web-image,deploy-check,dev}.sh`
- Interfaces:
  - `Makefile`：`check: _toolchain lint typecheck test build auth-image-check infra-check`。目标只剩 `_toolchain check test typecheck lint build auth-dev auth-migrate e2e auth-image-check infra-check`（`.PHONY` 同步）。变量只剩 `APP_ENV`、`POSTGRES_PORT` 及其 `export`。`e2e` 的命令行是 `E2E_ARGS="$(E2E_ARGS)" scripts/e2e.sh`。
  - `test`、`typecheck`、`lint`、`build` 里只留 `apps/home`、`apps/auth` 的行。
- RED:
  - `MakefileTest.test_old_code_is_not_run`：`make -n` 的 `check`、`test`、`typecheck`、`lint`、`build`、`e2e` 输出里都没有 `apps/web`、`apps/api`、`check-api-contract`、`deploy-check`、`E2E_APP`。
  - `test_workflow.py`：
    - `test_release_checks_before_touching_aws` 的安装清单改为 `("auth", "home")`，删 `uv sync --frozen` 那条断言；顺序断言不动。
    - 新增 `test_release_installs_what_ci_check_installs`：发布作业与 CI `check` 作业里含 `install --frozen-lockfile` 的 `run` 集合相等，两者都有 `astral-sh/setup-uv` 步骤。
    - 新增 `test_workflows_do_not_reference_old_code`：两个工作流原文不含 `apps/web`、`apps/api`、`NEXT_TELEMETRY_DISABLED`。
    - `test_base_images_pulled_from_docker_hub_under_ecr_public_names` 改写：从 `Makefile` 的 `docker build … apps/<名>` 行取 Dockerfile（D9），标签集合 = 它们的 `FROM` 标签 ∪ `{"26-bookworm-slim"}`。对发布作业和 CI `check` 作业各断言：脚本里 `docker pull --quiet node:(\S+)` 取到的集合等于它；每个标签有 `docker tag node:标签 public.ecr.aws/docker/library/node:标签`；脚本里没有 `for `。
  - 预期失败：以上四条工作流断言和 `test_old_code_is_not_run`。
- GREEN:
  - 预拉镜像步骤（两个工作流）就是这两条，不用循环（D10）：
    `docker pull --quiet node:26-bookworm-slim`、`docker tag node:26-bookworm-slim public.ecr.aws/docker/library/node:26-bookworm-slim`。
  - 工作流按 design 的步骤表改。`e2e` 作业装浏览器：`pnpm --dir apps/home exec playwright install --with-deps chromium webkit`；上传路径只剩 `apps/home/playwright-report`。`check` 和 `release` 保留 `setup-uv`，`e2e`、`security` 删。
  - `e2e.sh`：删 `E2E_APP` 分支、compose 变量、`_teardown`、`_start_stack` 和 EXIT trap；**保留** `_kill_step`、`_run`、`set -m`、INT/TERM trap（Ctrl-C 时让 Playwright 收掉子进程）。只对 `apps/home` 依次 build、`playwright install chromium webkit`、`playwright test ${E2E_ARGS:-}`。
  - `docker-compose.yml`：`name: curryxu`、`postgres` 服务、`volumes` 原样，删 `migrate`、`api`。
  - `tokens.test.ts`：删末尾注释和 `describe('外观与小屏可访问', …)` 整块（`join`、`readFileSync` 别处还在用，导入不动）。
  - `Makefile` 注释去掉 `dev.sh`、`next build`、`migrate`、`api-contract`、`deploy/`、compose 栈和 `E2E_APP` 的说法。
- Verify:
  - `make check` 通过（含 actionlint）；`shellcheck scripts/*.sh` 无 warning。
  - `make -n check`、`make -n e2e` 与 Task 1 对比：少的只有 `apps/web`、`apps/api`、契约、`deploy-check`、两个旧镜像的行；`e2e` 那行只是少了 `E2E_APP=""`。
  - `make e2e` 通过，且过程中没有起任何 compose 容器；`apps/home` 单元测试恰好少 1 条。
  - `make e2e E2E_ARGS="e2e/home.spec.ts"` 只跑该文件。
  - `make auth-dev`：先看 `docker compose ls`。已经有别处在用的 `curryxu` postgres 时不要换 `POSTGRES_PORT`（会重建别人正在用的容器）；4000 被占就用 `PORT=4001`。后台启动，`curl -f http://localhost:4000/healthz` 返回 200，然后只停自己起的进程。
- Commit: `chore: 从 Makefile、工作流、脚本和 compose 里摘掉旧博客代码`

### Task 4: 纯删除

- OpenSpec tasks: 4.1
- Proves: account、site-deployment、site-shell 的 REMOVED 要求
- Files: `git rm -r apps/web apps/api deploy .github/workflows/deploy.yml`
- Interfaces: 无。
- RED / GREEN: 无新代码。
- Verify:
  - `git show --diff-filter=AMR --name-only --format= HEAD` 为空；删除 265 个文件（实施时数目有变就列出原因）。
  - `make check`、`make e2e` 通过。
  - 工作区里旧目录可能还有未入库的缓存和本机配置：留着不动。
- Commit: `chore: 删除旧博客代码`

### Task 5: 文档与注释

- OpenSpec tasks: 5.1, 5.2
- Proves: design D6、D7、D11
- Files: `docs/baseline/{prod,arch,design}.md`、`CLAUDE.md`、`README.md`、`openspec/config.yaml`、`infra/README.md`、`scripts/auth-dev.sh`、`scripts/infra-check.sh`
- Interfaces: 无。
- RED: 先跑下面两条搜索，记下命中，作为待改清单。
  - `git grep -nE 'apps/(web|api)|(^|[^A-Za-z0-9_/-])deploy/|deploy-check|make (dev|migrate|api-client)' -- . ':!openspec/changes'`
  - `grep -nE 'Python|FastAPI|apps/api|worker|pytest' docs/baseline/arch.md`
- GREEN:
  - 三份基线和 `CLAUDE.md` 逐行照 `baseline-edits.md`；版本号与日期按它开头写的改。「改前」对不上时停下来问，不自己改意思。
  - `README.md`：SDD 标记段不动。首行「curry 的个人网站 `curryxu.com`：主页与登录服务。」；本地开发写 `pnpm --dir apps/home install`、`pnpm --dir apps/auth install`、`make check`、`make e2e`、`make auth-dev`、`POSTGRES_PORT=5433 make auth-dev`；pnpm 版本来源写 `apps/home/package.json`；发布指向 `infra/README.md`。
  - `openspec/config.yaml`：只改 `context` 的项目一行为「项目：curryxu —— curry 的个人网站（主页与账号登录）」。
  - `infra/README.md`「首页「最近的文章」」一节：第一段改为「2026-12-29 12:01 已上线（网页版本 `077315ba`）」，上线顺序改为过去时保留；退回版本仍写 `fa0c428a`，排查说明不动。
  - 注释：`auth-dev.sh` 单独建库的理由改为「本机的 `curryxu` 库里可能还有旧博客建过的 `users` 表，共用会撞表」；`infra-check.sh` 去掉与 `deploy-check.sh` 版本一致的说法。
- Verify:
  - 第一条搜索只剩：`.gitignore`、`.gitleaks.toml`、`infra/README.md` 里秘书仓库的 `deploy/db-split.sh`、`infra/tests/` 里作为禁止字样出现的字符串、`docs/baseline/arch.md`「落地状态」里的历史记录。
  - 第二条只剩「落地状态」「已确认的默认值」这类历史记录。
  - `baseline-edits.md`「保留的四处」仍在。
  - `make check`、`.sdd/scripts/check.sh` 通过。
- Commit: `docs: 基线和说明改为只讲主页与登录服务`

### Task 6: 整体核对

- OpenSpec tasks: 6.1
- Proves: design「删完后怎么证明没有变弱」
- Files: `verification.md`
- Interfaces: Task 1 的「删除前」小节。
- RED / GREEN: 无代码。
- Verify:
  - 把本分支克隆到一个新的临时目录，装 `apps/home`、`apps/auth` 依赖后 `make build && make check && make e2e` 通过。
  - 与 Task 1 对比：`apps/home` 单元测试少 1；`apps/auth` 单元测试、`apps/home` 端到端、`infra/tests/run.sh` 数量不变；`unittest` 多 20。
  - 开 PR 之后（被要求时）：`check`、`e2e`、`security` 三个作业通过，记录耗时；`security` 日志里有两个 `pnpm audit`、gitleaks、actionlint。还没开 PR 时写「未做」。
  - 发布工作流未实跑，写明留到 owner 下次发布确认。
- Commit: `docs(spec): 记下删旧博客代码的实现证据`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 规划时已完成（design.md「重新核对时补上的」） |
| 1.2 | Task 1 |
| 2.1, 2.2 | Task 2 |
| 3.1, 3.2, 3.3 | Task 3 |
| 4.1 | Task 4 |
| 5.1, 5.2 | Task 5 |
| 6.1 | Task 6 |
