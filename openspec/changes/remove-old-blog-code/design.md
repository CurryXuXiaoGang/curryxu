## Context

动机见 proposal.md。以下事实先在 `66b7211`（Merge pull request #35 from CurryXuXiaoGang/feature/remove-shared-migration-code）上核对，提交历史改写和 PR 27、31、36、34 合并之后，又在 `301bfce`（Merge pull request #34 from CurryXuXiaoGang/feature/add-home-recent-posts）上重新核对过（2026-12-29）。AWS 上的事实由协调者在 2026-12-29 只读重查过：`curryxu-blog-base`、`-app`、`-ci`、`-migrate` 四个栈最近一次更新在 2026-12-27 至 2026-12-29 之间，都由 `blog` 仓库发布；部署角色的信任策略只认 `CurryXuXiaoGang/blog` 的 `production` 环境；`curryxu-blog/auth-service-key` 已在 2026-12-26 标记删除。

**要删的**：`apps/web` 185 个文件、`apps/api` 56 个、`deploy/` 23 个、`deploy.yml` 1 个（GitHub 上已是 `disabled_manually`），共 265 个文件、约 4.2 万行。

**线上博客（只读核对）**：
- `deploy/cfn/` 的 `app`、`base`、`ci` 三个模板在 `blog` 仓库都有且更新（那边另有 `migrate.yaml`）。
- `curryxu-blog-base`、`-app`、`-ci`、`-migrate` 四个栈都在 `blog` 仓库上线之后更新过。
- 部署角色的信任策略只认 `CurryXuXiaoGang/blog` 的 `production` 环境，本仓库的 `deploy.yml` 即使重新启用也拿不到凭证。

**只有本仓库有的**：
| 文件 | 说明 |
|---|---|
| `deploy/secrets.sh`、`deploy/tests/fakes/mktemp` | 只用于上传 `curryxu-blog/auth-service-key`。该密钥 2026-12-26 已在 AWS 标记删除，`blog` 的模板也不再引用。不用搬 |
| `app.yaml`、`base.yaml`、`ci.yaml` 里读这个密钥的参数和权限 | 同上，`blog` 已去掉 |
| `apps/web` 的账号、登录、协议页面及其测试 | `blog` 已删掉，现在由 curryxu.com 提供 |

**清单之外查出的依赖**：
1. `apps/home/src/styles/tokens.test.ts` 读 `apps/web` 的 `tokens.css`（注释写明删 `apps/web` 时一起删）。
2. `apps/api/tests/unit/test_check_toolchain.py` 守着 `scripts/check-toolchain.sh` 和 `Makefile`。
3. `apps/api/tests/unit/test_gitleaks_config.py` 守着 `.gitleaks.toml`。
4. CI 装 Playwright 浏览器用的是 `apps/web` 里的 Playwright。
5. `infra/tests/test_workflow.py` 要求发布作业安装 `apps/web` 依赖。

**重新核对时补上的**（原清单没有列）：
6. `test_workflow.py` 还要求发布作业在 `make check` 之前执行 `uv sync --frozen`。
7. `test_workflow.py` 按 `apps/*/Dockerfile` 要求发布作业预拉基础镜像。提交 2 删掉 `26-slim` 时 `apps/web/Dockerfile` 还在，这个提交会红。
8. 预拉镜像只剩一个标签时，单项 `for` 循环触发 shellcheck SC2043（warning，已实测），CI 的 actionlint 会因此失败。
9. 两个工作流的 `NEXT_TELEMETRY_DISABLED`、`ci.yml` 上传报告里的 `apps/web/playwright-report`。
10. 提到旧代码的注释和报错文字：`Makefile`、`scripts/check-toolchain.sh`（`next build`）、`scripts/auth-dev.sh`、`scripts/infra-check.sh`。
11. `infra/README.md` 写着首页「最近的文章」还没上线；实际 2026-12-29 12:01 已上线（网页版本 `077315ba`，退回版本 `fa0c428a`）。

GitHub 上 `main` 目前查不到分支保护和规则集；作业名 `check` 仍按必过检查对待，不改。

## Goals / Non-Goals

**Goals:** 删掉旧代码后，主页、登录服务、基础设施的每一项现有检查仍在运行。
**Non-Goals:** 不顺手重构留下的脚本；不清理归档的 change。

## Decisions

### 逐项处置

| 对象 | 处置 | 理由 |
|---|---|---|
| `apps/web`、`apps/api`、`deploy/`、`deploy.yml` | 删 | 由 `blog` 仓库维护和发布 |
| `scripts/{api-client,check-api-contract,check-web-image,deploy-check,dev}.sh` | 删 | 只服务旧代码 |
| `scripts/e2e.sh` | 改 | 只跑 `apps/home`，去掉 compose 与 `E2E_APP` |
| `scripts/check-toolchain.sh` | 改 | pnpm 版本改读 `apps/home/package.json` |
| `scripts/{auth-dev,infra-check}.sh` | 留 | 只改提到旧代码的注释 |
| `scripts/check-auth-image.sh` | 留 | 与博客无关 |
| `Makefile` | 改 | 去掉 `dev`、`migrate`、`api-client`、`api-contract`、`deploy-check`、`web-image-check` 及各目标里的 web、api 行；去掉 `API_PORT`、`WEB_PORT`、`DATABASE_URL`、`NEXT_TELEMETRY_DISABLED` |
| `ci.yml` | 改 | 见下表 |
| `curryxu-com-release.yml` | 改 | 见下表 |
| `docker-compose.yml` | 改 | 只留 `postgres`（`make auth-dev` 要用） |
| `.node-version`、`LICENSE`、`sdd-check.yml` | 留 | 共用 |
| `.gitleaks.toml` | 留，不改 | 放行条目对应历史提交，删了历史扫描会失败 |
| `.gitignore` | 留，不改 | 本机还有未入库的 `deploy/deploy.local.env`、`deploy/auth-service-key.local` 和旧的构建缓存；去掉忽略规则会让它们可能被提交到公开仓库 |
| `test_check_toolchain.py`、`test_gitleaks_config.py` | 搬到 `infra/tests`，改为 `unittest` | 守的是共用文件 |
| `test_compose_consistency.py` | 删 | 对照的是后端测试夹具和 `api`、`migrate` 服务 |
| `tokens.test.ts` 里「与博客一致」一条 | 删 | 对照对象不存在了 |
| `apps/api/tests` 的其他夹具、`deploy/tests` | 删 | 只测旧代码 |
| `infra/smoke.sh` 对 `blog.curryxu.com/healthz` 的检查 | 留 | 两站仍共用负载均衡 |
| `docs/contracts/` 下全部文件、协议原文、其他主规格里的博客内容 | 留 | 博客仍是一个线上站点，账号三站通用，接口约定还在用 |
| `infra/cfn/edge.yaml` 的 `connect-src https://blog.curryxu.com`、`apps/home` 的「最近的文章」 | 留 | 首页读博客的公开接口，不是旧博客代码 |
| `infra/README.md`「最近的文章」一节 | 改 | 「还没上线」过时；退回版本 `fa0c428a` 照旧 |
| `infra/tests/test_workflow.py` | 改 | 见上面第 5 至 8 条 |
| `openspec/config.yaml` 的项目说明 | 改 | 「个人博客」已不对 |

| 工作流步骤 | `check` | `e2e` | `security` | `release` |
|---|---|---|---|---|
| pnpm 版本来源改为 `apps/home/package.json` | 改 | 改 | 改 | 改 |
| 装后端依赖（`apps/api`） | 删 | 删 | 删 | 删 |
| `setup-uv` | 留（基础设施检查要用） | 删 | 删 | 留 |
| 装 `apps/web` 依赖 | 删 | 删 | 删 | 删 |
| 预下载 `node:26-slim`（只有 web 镜像用），循环拆成单条命令 | 删 | — | — | 删 |
| `NEXT_TELEMETRY_DISABLED`（工作流级） | 删 | 删 | 删 | 删 |
| 上传报告里的 `apps/web/playwright-report` | — | 删 | — | — |
| Playwright 浏览器改用 `apps/home` 安装 | — | 改 | — | — |
| `pip-audit`、web 的 `pnpm audit` | — | — | 删 | — |

### 决策

- **D1 pnpm 版本取自 `apps/home/package.json`** —— 备选：根目录新建 `package.json`；取 `apps/auth` 的 —— 根文件会改变 pnpm 在仓库根的行为，也接近 arch.md §1「不建根级 workspace」要避免的东西；主页是 `make check` 和发布都必装的应用 —— 来源：Agent 自定 —— 依据：arch.md §1。
- **D2 两组共用测试搬到 `infra/tests`** —— 备选：放进 `apps/home` 的 Vitest；直接删 —— `make infra-check` 已经跑 `unittest`，不用加依赖；直接删会少两道检查 —— 来源：Agent 自定 —— 依据：arch.md §5。
- **D3 三份主规格整份移除，不保留任何要求** —— 备选：把 `site-shell` 的部分要求改写进 `home-page` —— `site-shell` 的场景都针对博客首页；curryxu.com 的对应约束已在 `home-page` 和设计基线 §2 至 §7（令牌与对比度另有测试）。`site-deployment`、`site-shell` 在 `blog` 仓库有副本。归档靠 `.openspec.yaml` 的 `retire_capabilities: true` —— 来源：Agent 自定 —— 依据：prod.md §3。
- **D4 删 `make dev`，不改指向主页** —— 备选：让它起 `apps/home` —— `pnpm --dir apps/home dev` 已够用，`make auth-dev` 不变 —— 来源：Agent 自定 —— 依据：arch.md §2。
- **D5 删 `E2E_APP`** —— 备选：保留只接受 `home` —— 只剩一个应用 —— 来源：Agent 自定 —— 依据：arch.md §2。
- **D6 基线里 Python 后端的规定全部删掉** —— 备选（原推荐）：保留并标明当前没有代码，供以后做需要登录的工具时用 —— owner 选择删掉；只删后端专用的，登录服务、数据库、个人数据、安全、部署等现行规定改写后保留；`prod.md` 业务规则不动；接口约定、队列和长任务、四个统一机制、模块化单体这四处和 Python 无关，保留（协调者定：owner 的回答只说 Python 后端，不扩大范围；见 `baseline-edits.md` 文末）—— 来源：人确认（e2430）—— 依据：arch.md §1、§3、§4、§5。
- **D7 `prod.md` 的内容站能力和业务规则保留，只注明在 `blog` 仓库维护** —— 备选：删掉内容站各行 —— 产品仍是三个站 —— 来源：Agent 自定 —— 依据：prod.md §1、§3。
- **D8 先改写提交历史，后删代码** —— 备选：先删后改写 —— owner 已同意今天上线完就改写，不再往后拖；本方案还没提交，换到新历史上只要搬目录；改写时挂着的分支最少 —— 来源：协调者定；owner 已批准本方案（e2430）。
- **D9 预拉镜像的断言改为读 `Makefile` 里实际构建的 Dockerfile** —— 备选：把删 `26-slim` 挪到提交 3 —— 提交 3 保持纯删除；发布要的镜像就是 `make check` 要构建的那些 —— 来源：Agent 自定 —— 依据：arch.md §2。
- **D10 预拉镜像不用循环** —— 备选：保留单项循环并加 shellcheck 忽略注释 —— 两条命令更直白 —— 来源：Agent 自定 —— 依据：arch.md §2。
- **D11 `prod.md` 加的那句话把 `daily-news` 除外** —— 备选：照原句 —— 原句写「内容站各能力在 `blog` 仓库维护、本仓库没有主规格」，今天上线的 `daily-news` 使它不再属实；意思（注明哪些能力不在本仓库）不变 —— 来源：Agent 自定 —— 依据：prod.md §3。
- **D12 加三条守护断言**（两个工作流的作业名与 pnpm 来源、发布与 CI `check` 作业装同样的依赖、`make -n` 和工作流不再提旧代码） —— 备选：只靠人工对比 —— 发布工作流在 PR 上跑不了 —— 来源：Agent 自定 —— 依据：arch.md §5。
- **D13 `x-baseline-rev` 记 `afc7914`** —— 备选：沿用原来指向的那个提交的新号 `21ba48a` —— 生命周期规定记最后改动基线的提交，基线今天改过，改前文字已按现状核对 —— 来源：Agent 自定 —— 依据：sdd-standard。
- **D14 全量检查放在 GitHub 上跑** —— 备选：在本机跑 `make check`、`make e2e` —— 用例数和耗时取自 GitHub Actions 日志，本机只跑单项检查；代价是中间提交的红灯要推送后才看得到 —— 来源：协调者定 —— 依据：arch.md §2。
- **D15 干净克隆由 GitHub 运行代替** —— 备选：照 plan 在本机克隆到临时目录再跑 —— 每个 GitHub 运行都是全新检出 —— 来源：协调者定 —— 依据：arch.md §2。
- **D16 纯删除按 263 个文件验收** —— 备选：照 plan 的 265 —— 两个共用测试文件已在提交 1 搬走 —— 来源：Agent 自定 —— 依据：见上面第 2、3 条依赖与 D2。
- **D17 `baseline-edits.md` 里两处节略的「改前」按一致处理** —— 备选：当作对不上，停下来问 —— Docker 行少引了「（集成测试）」，design.md §2.1 省了文件头那句（改后文字已重述），意思没有差别 —— 来源：Agent 自定 —— 依据：plan Task 5。
- **D18 arch.md §1 表格里「改后」没覆盖到的文字** —— 备选：逐字只留改后引文 —— 计算行的选型列写「ECS on Fargate，前置 ALB」、其余放说明列，并去掉被改后文字取代的旧部署归属；IaC 行保留引文之外的批准记录；密钥与配置行保留加粗和偏离记录；uv 行不写「（不是后端，保留）」，那是给实施者的说明 —— 来源：Agent 自定 —— 依据：arch.md §1。
- **D19 arch.md §2 至 §4 的措辞落点** —— 备选：另行改写 —— 端口段照改后原文，去掉只服务后端的 `DATABASE_URL` 推导说明；「现在没有代码用到」放在统一机制标题下（同接口约定）；§4 移过来的两句写成「所有外部调用（HTTP、AI、邮件）必须设置超时」和「账号密码由登录服务负责，只存 scrypt 摘要」 —— 来源：Agent 自定 —— 依据：arch.md §3、§4。
- **D20 发布段与导航行的收尾文字** —— 备选：照抄原句其余部分 —— arch.md §8 保留 `workflow_dispatch` 及未变的内容，去掉「curryxu.com：」前缀、「构建」和指向已删部署的括号句；design.md 导航行的「两者小屏折叠」改为「小屏折叠」，因为只剩一个站 —— 来源：Agent 自定 —— 依据：arch.md §8、design.md。
- **D21 README、`infra/README.md` 与脚本注释的写法** —— 备选：保留原段落结构 —— README 给各 `make` 目标重写一行说明，去掉「生成的文件」一段，部署只留一行指向 `infra/README.md`；`infra/README.md` 上线顺序改过去时、节标题不变；`infra-check.sh` 只去掉 cfn-lint 与 PyYAML 那句，保留 jmespath 那句 —— 来源：Agent 自定 —— 依据：plan Task 5。
- **D22 保留 `apps/home/src/lib/blog-posts/index.ts` 里指向 `apps/api/openapi.json` 的注释** —— 备选：改掉，使搜索结果与 plan 的清单一致 —— 它指的是 `blog` 仓库，内容属实，且 plan 规定不改产品代码 —— 来源：Agent 自定 —— 依据：plan Global Constraints。
- **D23 `test_toolchain.py` 加 `from __future__ import annotations`** —— 备选：不加 —— 评审提出的小问题，随提交 2 一起改 —— 来源：Agent 自定 —— 依据：arch.md §4。
- **D24 本机验证 `make auth-dev` 用 `POSTGRES_PORT=5433`** —— 备选：停掉占用 5432 的本机数据库 —— 不动别人起的进程；这是基线写明的冲突处理办法 —— 来源：Agent 自定 —— 依据：arch.md §2。
- **D25 验证提出的两条建议补成测试**（compose 镜像写固定版本；两个本机部署配置文件由仓库的 `.gitignore` 挡住），放在 `infra/tests/test_repo_config.py` —— 备选：不补，只记录 —— 删掉的旧测试守着的对象还在仓库里 —— 来源：协调者定 —— 依据：arch.md §5、§7。

基线与 `CLAUDE.md` 的逐处改前改后见 [baseline-edits.md](baseline-edits.md)。

## 删完后怎么证明没有变弱

都以实施时合入最新 `main` 后的起点为准，删除前后各跑一次：

1. `make -n check`、`make -n e2e` 两份清单对比：消失的行只能是 `apps/web`、`apps/api`、`deploy/` 相关的。
2. 用例数：`apps/home` 单元测试恰好少 1 条（「与博客一致」）；`apps/auth` 单元测试与 `apps/home` 端到端数量不变；`infra` 的 `unittest` 增加搬来的用例，`infra/tests/run.sh` 数量不变。
3. 搬来的工具链测试：故意给旧版 Node 和 pnpm，`make check`、`make e2e` 在第一步失败。
4. 搬来的 gitleaks 测试：临时去掉一条放行条目的注释，测试失败，再还原。
5. PR 上 `ci` 三个作业通过；`security` 仍跑主页与登录服务的 `pnpm audit`、gitleaks、actionlint。
6. 发布：`test_workflow.py` 守住步骤顺序。合并后 owner 下一次照常发布时确认；`make check` 排在拿 AWS 凭证之前，失败不会动线上。

不再跑的：后端与博客的 lint、类型检查、测试、构建、两个镜像、接口契约、`deploy-check`、博客端到端、`pip-audit`、web 的 `pnpm audit`。仓库里此后没有需要 `pip-audit` 的 Python 应用依赖。

## 能省多少时间

取自最近几次运行日志的时间戳，「省」是要删掉的步骤实际占用的时间，是估计值，不含依赖安装。

| 运行 | 步骤 | 现在 | 省 |
|---|---|---|---|
| ci 52379527305 | `make check` | 234 秒 | 103 秒 |
| ci 52372177646 | `make check` | 307 秒 | 135 秒 |
| ci 52331620710 | `make check` | 306 秒 | 115 秒 |
| ci 52370517218 | `make check` | 339 秒 | 125 秒 |
| release 52248151835 | `make check` | 312 秒 | 115 秒 |
| release 52217796702 | `make check` | 446 秒 | 153 秒 |
| ci 52379527305 | `make e2e` | 362 秒 | 136 秒 |
| ci 52372177646 | `make e2e` | 321 秒 | 118 秒 |
| ci 52331620710 | `make e2e` | 335 秒 | 117 秒 |

另外每个作业装 web 依赖约 3 到 6 秒，`security` 整个作业现在 24 到 38 秒、约省 5 到 8 秒。三个 CI 作业并行，最长的通常是 `e2e`，所以每个 PR 大约少等 2 分钟；发布作业（约 7 到 9 分钟）少 2 到 2.5 分钟。

## 先后

来源：协调者定。PR 27、31、36（隐私条款）、34 已合并并上线，提交历史已在 2026-12-29 12:10 改写。剩下的是实施、合并、归档。线上回退用的版本号仍是改写前的号（登录服务 `fa0c428a`，网页 `077315ba`），照旧号填。

## 提交与回退

每个提交后 `make check` 都应通过：

1. `test:` 两组测试搬到 `infra/tests`；pnpm 版本来源改到 `apps/home`（脚本与两个工作流）。
2. `chore:` 从 `Makefile`、工作流、脚本、compose、测试里摘掉旧代码。
3. `chore:` 纯删除四处旧代码。
4. `docs:` 基线、`CLAUDE.md`、`README.md`、`openspec/config.yaml`、注释。

归档另一个 `chore(spec):` 提交，`verification.md` 的记录用 `docs(spec):` 单独提交。用合并提交合入 PR。整体回退：`git revert -m 1 <合并提交>`。只想要回代码：撤销提交 3；要重新接回检查，再撤销提交 2。回退不涉及线上：本 change 不改任何运行中的东西，`blog` 仓库照常发布。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check` | 仍是唯一入口，内容缩小，条款随之改 | 改基线，owner 已批准（e2430） |
| arch.md §1 不建根级 workspace | D1 | 否 |
| arch.md §3 分层与目录 | 目录树改为现状 | 改基线，owner 已批准（e2430） |
| arch.md §1 技术栈、§4 编码规范、§5 后端测试层 | D6：删掉 Python 后端的规定 | 改基线，owner 已批准（e2430） |
| arch.md §5 测试分层、§7 依赖与密钥扫描 | 留下的应用检查不减 | 否 |
| arch.md §8 发布与回滚 | `curryxu.com` 流程不变；博客的发布描述移出 | 改基线，owner 已批准（e2430） |
| design.md §2.1 令牌真源 | 改为 `apps/home/src/styles/tokens.css`（文件头归属保留） | 改基线，owner 已批准（e2430） |
| prod.md §8 AC-1 至 AC-6 | 只移除要求，不新增行为，不适用 | 否 |

## Risks / Trade-offs

- [还有没查到的引用] → 删除前后对比 `make -n`；删除后全仓库搜 `apps/web`、`apps/api`、`deploy/`，只允许归档目录和历史放行条目里出现。
- [`blog` 仓库以后出问题，想从这里重新发布] → 本仓库已无法发布博客（角色不认它），删掉不改变这一点；代码在 git 历史里。
- [主页和博客的外观以后可能走样] → 分属两个仓库，本来就无法用一条本仓库的测试长期保证。

## Migration Plan

无数据与线上资源迁移。部署与回退见上。合并后 owner 可做的清理（不在本 change 内）：删 GitHub 的 `production` 环境及其两个 secret（仓库级同名 secret 是 `curryxu.com` 在用的，不能删）；删本机主检出目录里 `apps/web`、`apps/api`、`deploy/` 的未入库残留。

## Test Strategy

三份规格的场景全部移除，没有新场景。验证靠上面「怎么证明没有变弱」：`infra` 的 `unittest`（搬来的测试与工作流断言）、`apps/home` 与 `apps/auth` 现有的 Vitest 与 Playwright、CI。

## Open Questions

无。
