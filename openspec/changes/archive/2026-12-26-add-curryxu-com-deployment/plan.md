# Implementation Plan: add-curryxu-com-deployment

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Spec: openspec/changes/archive/2026-12-26-add-curryxu-com-deployment/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 写好 curryxu.com 上线需要的 CloudFormation 模板、发布与切换脚本、工作流和手册，全部离线测过；不动线上。

**Architecture:** 顶层 `infra/`：`cfn/` 五个栈、`lib/common.sh` 公共函数、每个动作一个脚本、`tests/`（Python 模板断言 + bash 假命令测试）。栈之间只用参数传值；CI 部署的 `migrate`、`app` 两栈从 `curryxu-com-base` 的输出取参数。

**Tech Stack:** CloudFormation、bash（兼容 3.2）、AWS CLI v2、Python `unittest` + PyYAML 6.0.5（`uv run --with`）、cfn-lint 1.64.0、GitHub Actions。

## Global Constraints

- arch.md §1：「IaC … CloudFormation + bash 脚本 … 幂等」；Region「ap-southeast-1（新加坡）」。目录用 `infra/`（design D1，已批准的偏离）。
- arch.md §2：「**绿灯 = `make check` 通过。**」「测试**不得访问真实的 AWS 资源、外部服务与 AI**」。
- arch.md §4：「密钥不进代码与镜像」「所有外部调用（HTTP、AI、邮件）**必须设置超时**」「依赖要锁版本；Docker 基础镜像不用 `latest`。注释只写「为什么」」。
- arch.md §5：「**可追溯**：每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。」
- arch.md §7：「IAM 按最小权限；GitHub Actions 用 OIDC，不放长期密钥；S3 桶全部私有。」
- arch.md §9：「tsconfig、测试 runner、lint、构建、格式化都**必须排除**：`.worktrees/`、`.superpowers/`、`.sdd/`、`.claude/`。」
- sdd-standard §4：每个 Task 按 RED → GREEN → 重构推进；证据是命令 + 输出摘要 + commit SHA。
- **实施期间不动线上**：不运行任何对真实 AWS、GitHub 的写命令；`infra/*.sh` 只在假命令下运行。
- `deploy/`、`apps/`、秘书与博客仓库不改。可以照抄 `deploy/lib/common.sh`、`deploy/tests/` 的做法，但复制需要的部分，不引用（design D1）。
- 仓库里不写 AWS 账号号码和任何密钥。
- 栈前缀 `curryxu-com`；固定角色名 `curryxu-com-execution`、`curryxu-com-task`、`curryxu-com-ci`；资源打标签 `Project=curryxu-com`。
- 每次 `aws cloudformation deploy` 显式传模板的全部参数（design D2）。
- 提交用 Conventional Commits，结尾带会话要求的署名行。

## 执行顺序与前提

| Task | 前提 |
|---|---|
| 1–8 | 无，现在就能做 |
| 9 | `add-home-site` 已合并到 `main` 并合入本分支 |
| 10 | `add-login-service` 已合并到 `main` 并合入本分支 |

- Task 1–8 不读另外两边的代码：构建命令、镜像、接口都按它们已批准的 design / plan 和 `docs/contracts/login.md` 写，测试里用假 `pnpm`、`docker`、`curl`。
- Task 8 做完而 9、10 的前提未到时，停下来报告，不写占位实现。
- `add-login-consent-and-deletion` 不挡任何 Task，只是上线的前提。
- 合入 `main` 时 `Makefile`、`arch.md`、`prod.md` 可能冲突，两边内容都保留，解决后重跑 `make check`。

## 共用接口

**`infra/lib/common.sh`**（Task 1 建）：`log <msg>`、`die <msg>`（退出 1）、`require_cmd <name...>`、`stack_status <stack>`（不存在时 `NONE`）、`stack_output <stack> <key>`、`cfn_deploy <stack> <template> [Key=Value...]`；区域固定 `ap-southeast-1`。

**栈输出**（脚本之间只靠这些名字）：

| 栈 | 输出 |
|---|---|
| `curryxu-com-base` | `RepositoryUri`、`SubnetIds`、`ClusterName`、`DbHost`、`DbSecretArn`、`AuthSecretArn`、`SesIdentityArn`、`TargetGroupArn`、`TaskSecurityGroupId`、`ExecutionRoleArn`、`TaskRoleArn`、`LogGroupName` |
| `curryxu-com-edge` | `DistributionId`、`DistributionDomainName`、`WebBucketName` |
| `curryxu-com-ci` | `RoleArn` |

**`mysecretary-base` 里要读的**（秘书分支 `prepare-db-split` 的 `base.yaml`）：输出 `HttpsListenerArn`、`AlbSecurityGroupId`、`DbSecurityGroupId`、`DbEndpoint`、`CurryxuDbSecretArn`、`SesIdentityArn`、`AlertTopicArn`、`ClusterName`。VPC、子网、ALB DNS 名与全名由监听器 ARN 经 `elbv2 describe-*` 查出。

## Tasks

### Task 1: 基线修订、`infra/` 骨架与门禁

- OpenSpec tasks: 1.1、1.2
- Proves: curryxu-com-deployment / 不影响秘书与博客（`deploy/` 无改动）
- Files:
  - Modify: `docs/baseline/arch.md`、`docs/baseline/prod.md`、`Makefile`
  - Create: `infra/lib/common.sh`、`infra/tests/{run.sh,harness.sh,common_test.sh}`、`infra/tests/fakes/{aws,curl,docker,pnpm,gh,git}`、`infra/tests/cfn.py`、`scripts/infra-check.sh`
- Interfaces:
  - Produces: 上面「共用接口」的 `common.sh`。
  - Produces: `harness.sh`：`begin_case <名称>`、`end_case`、`set_resp <key> <内容> [rc]`、`assert_exit`、`assert_contains`、`assert_output_lacks`、`assert_called`、`assert_not_called`、`assert_line_order <pattern...>`；`run.sh` 依次 source `infra/tests/*_test.sh`。假命令把调用记到 `$FAKE_LOG`，没有对应响应文件时退出 99。
  - Produces: `cfn.py`：`load(name: str) -> dict`（能解析 `!Sub`、`!Ref` 等短标签）。
- RED（`common_test.sh`，预期失败：`common.sh` 不存在）：
  - `stack_output 读到指定键`；`stack_status 栈不存在时为 NONE`。
  - `cfn_deploy 传全部参数`：日志里有 `--parameter-overrides A=1 B=2`、`--no-fail-on-empty-changeset`、`--tags Project=curryxu-com`。
- GREEN:
  - `scripts/infra-check.sh`：`uvx cfn-lint==1.64.0 infra/cfn/*.yaml`（目录里没有模板时跳过）→ `uv run --with pyyaml==6.0.5 python -m unittest discover -s infra/tests -p 'test_*.py'`（没有用例时跳过）→ `bash infra/tests/run.sh` → `bash -n` → shellcheck、actionlint 有则运行（同 `scripts/deploy-check.sh`）。
  - `Makefile` 加 `infra-check`，并接进 `check`（放在 `build` 之后）。
  - `arch.md`：§1 CDN 行写明 curryxu.com 静态页用 CloudFront + S3、`/api` 不缓存，IaC 行加 `infra/`，CI/CD 行与 §8 写明 curryxu.com 为手动 `workflow_dispatch` + 分支限定 OIDC；§2 命令表加 `make infra-check`；§3 目录树加 `infra/`；成本说明加 curryxu.com 单独预算 20 美元。`prod.md` §3 能力地图加一行 `curryxu-com-deployment`。
  - 纯文档部分不做 TDD，用 `git diff docs/` 对照 design.md 的 Baseline Compliance 逐条核对。
- Verify: `make infra-check` 退出 0；`make check` 通过；`git diff --stat main -- deploy/` 为空。
- [ ] 写 `common_test.sh` → 确认失败
- [ ] 实现骨架、假命令、门禁
- [ ] 改基线并核对
- [ ] `make check` 通过后提交 `feat(infra): 目录骨架与离线门禁`

### Task 2: `base` 栈（含告警、预算）与部署脚本

> 2026-12-26 verify 后修改：健康检查改查目标组、不再 `curl`（design D19）；另加两个数据库告警（design D14）。

- OpenSpec tasks: 2.1、4.1
- Proves: 接口与页面同源且只经 CDN / 绕过 CDN；不影响秘书与博客 / 首次部署后、优先级已被占用；本机部署身份不能提权 / 带边界的角色写了更大的权限；故障告警发给 owner / 服务没有健康实例、注销通知送不到
- Files:
  - Create: `infra/cfn/base.yaml`、`infra/base.sh`、`infra/iam/{curryxu-com-boundary.json,curryxu-com-deploy.json}`（逐字取 design D16）、`infra/tests/test_base.py`、`infra/tests/base_test.sh`
- Interfaces:
  - Consumes: `common.sh`；密钥 `curryxu-com/auth` 须已存在（Task 3 生成）。
  - Produces: `infra/base.sh`（无参数，可重复运行）；参数 `DomainName`（`curryxu.com`）、`VpcId`、`SubnetIds`、`ListenerArn`、`AlbSecurityGroupId`、`AlbFullName`、`ClusterName`、`DbHost`、`DbSecurityGroupId`、`DbSecretArn`、`AuthSecretArn`、`AuthSecretVersionId`、`SesIdentityArn`、`AlertTopicArn`、`MonthlyBudgetUsd`（默认 20）；输出见「共用接口」。
- RED（预期失败：模板与脚本不存在）：
  - `test_base.py`：两条规则优先级 110 / 111，110 的条件是 Host `curryxu.com` 且 `X-Origin-Verify` 两个值（动态引用 `ORIGIN_SEND`、`ORIGIN_ALT`，带 `AuthSecretVersionId`），111 只有 Host、固定 403；目标组与健康检查 `/healthz`、端口 4000；ALB 证书 `DomainName` 只有 `curryxu.com` 且无 `DomainValidationOptions`；ECR 标签不可变；日志组 `/ecs/curryxu-com/auth` 保留 14 天；数据库入站是独立的 `AWS::EC2::SecurityGroupIngress`；两个角色名固定、带 `PermissionsBoundary`，且每个 `Allow` 的 Action 与 Resource 都落在边界 JSON 内；任务角色只有 `ses:SendEmail` 且 `ses:FromAddress` 为 `no-reply@curryxu.com`；全部模板无 `Fn::ImportValue`。
  - `test_base.py`（告警）：五个告警名、阈值、周期、缺数据处理逐项等于 design D14；指标过滤模式 `{ $.event = "account_event_stuck" }`；告警动作是 `AlertTopicArn`；预算名 `curryxu-com-monthly`、按 `Project=curryxu-com`、上限取参数。
  - `base_test.sh`：`不影响秘书与博客 / 首次部署后`：前后快照只多 2 条规则 1 张证书时成功；默认动作变了或博客规则变了时非零。`不影响秘书与博客 / 优先级已被占用`：110 或 111 被别人占用时非零，且没有 `cloudformation deploy`。`重跑时 110、111 是本站自己的规则仍成功`。`传了模板的每个参数`：解析模板参数名，逐个在调用日志里出现。
- GREEN: 快照与比对照 `deploy/infra.sh`；健康检查 `https://mysecretary.curryxu.com/health`、`https://blog.curryxu.com/healthz` 部署后都要 200（`curl --max-time 10`）。
- Verify: `make infra-check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现模板、策略文件、脚本
- [ ] `make check` 通过后提交 `feat(infra): base 栈、告警与预算`

### Task 3: 密钥生成与分步更换

- OpenSpec tasks: 2.3
- Proves: 密钥可更换且不外泄 / 首次生成、更换回源密钥
- Files:
  - Create: `infra/secrets.sh`、`infra/tests/secrets_test.sh`
- Interfaces:
  - Consumes: `common.sh`；`infra/base.sh`。更换回源密钥第 ② 步调用 `infra/edge.sh`（Task 4），测试里用 `EDGE_SH` 环境变量指向假脚本。
  - Produces: `infra/secrets.sh init | origin 1|2|3 | signing 1|2|3 | signing-leaked | code-hmac`。JSON 键：`AUTH_SIGNING_PRIVATE_KEY`、`AUTH_EXTRA_PUBLIC_KEYS`、`AUTH_CODE_HMAC_SECRET`、`AUTH_ORIGIN_SECRETS`、`ORIGIN_SEND`、`ORIGIN_ALT`。
- RED:
  - `密钥可更换且不外泄 / 首次生成`：连跑两次 `init`，`create-secret` 只调一次，第二次无 `put-secret-value`；两次的标准输出、错误输出、`$FAKE_LOG` 都不含生成的值与 `PRIVATE KEY`（值经 `file://` 传入）。
  - `上传失败时不留临时文件`：`put-secret-value` 返回 1，`$TMPDIR` 为空，脚本非零。
  - `密钥可更换且不外泄 / 更换回源密钥`：① 后 `ORIGIN_ALT` 为新值、接受列表含新旧，顺序 `put-secret-value` → 重启服务 → `base.sh`；② 后 `SEND`、`ALT` 对调，调 `edge.sh` 并等 `distribution-deployed`；③ 后三处只剩新值。
  - `签名密钥三步`：① 新公钥进 `EXTRA`；② 私钥换新、旧公钥留在 `EXTRA`；③ 距 ② 不足 930 秒时拒绝（时间记在密钥版本的 `CreatedDate`），够了才删旧公钥。`signing-leaked` 直接换且 `EXTRA` 为空。
  - `步骤顺序不对时拒绝且不写`：未做 ① 就做 ②、重复做 ①。
- GREEN: 值用 `openssl genpkey`（RSA 2048）与 `openssl rand -hex 32`；临时目录 `umask 077`，`trap` 删除。接受列表英文逗号分隔。新公钥在 `signing 1` 与 `2` 之间存密钥 JSON 的 `AUTH_NEXT_PRIVATE_KEY` 键（本机不留私钥）。服务不存在时跳过重启。
- Verify: `make infra-check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现脚本
- [ ] `make check` 通过后提交 `feat(infra): 密钥生成与分步更换`

### Task 4: `edge` 栈与部署脚本（静态函数除外）

- OpenSpec tasks: 2.2
- Proves: 静态页面经 HTTPS 提供 / TLS 版本、直接读桶；接口与页面同源且只经 CDN / 经 CDN 访问接口
- Files:
  - Create: `infra/cfn/edge.yaml`、`infra/edge.sh`、`infra/tests/test_edge.py`、`infra/tests/edge_test.sh`
- Interfaces:
  - Consumes: `common.sh`、`curryxu-com-base` 的 `AuthSecretArn`。
  - Produces: `infra/edge.sh [--attach-domain true|false]`，不带参数时沿用线上栈的值，栈不存在时 `false`；参数 `AlbDnsName`、`AuthSecretArn`、`AuthSecretVersionId`、`CertificateArn`、`AttachDomain`；输出见「共用接口」。
- RED:
  - `test_edge.py`：桶 `curryxu-com-web-<账号>-<区域>`、公共访问全拦、桶策略只许本分发经 OAC 读 `site/*`；默认行为源路径 `/site`、重定向到 HTTPS；无 `CustomErrorResponses`；`MinimumProtocolVersion` 为 `TLSv1.2_2021`；API 源站 `https-only`、`OriginSSLProtocols: [TLSv1.2]`、自定义头 `X-Origin-Verify` 取 `ORIGIN_SEND` 动态引用；`/api/*` 用托管策略 CachingDisabled、AllViewer、七种方法、只含 HSTS 的响应头策略；`/api` 函数 runtime `cloudfront-js-2.0`，代码含 `hostHeader: 'curryxu.com'` 且不匹配 `headers(\.host|\['host'\])\s*=`；默认行为的响应头策略五项等于 design D7 引用的值（`add-home-site` design「给部署 change 的约束」第 4 条）；`AttachDomain=false` 时无 `Aliases`。
  - `edge_test.sh`：`传了模板的每个参数`；`--attach-domain` 缺省沿用现值；us-east-1 证书按域名 `curryxu.com` 查到恰好一张，否则非零。
- GREEN: `/api` 函数用 design D5 的代码。默认行为此时不挂函数（Task 9 加）。
- Verify: `make infra-check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现模板与脚本
- [ ] `make check` 通过后提交 `feat(infra): edge 栈`

### Task 5: 登录服务与静态页的发布、回滚

- OpenSpec tasks: 3.1、3.2
- Proves: 登录服务发布失败保留旧版本 / 迁移失败、新版本起不来；静态发布不使旧页面失效 / 发布前打开的页面、发布后打开；可回滚到以前的版本 / 回滚静态页、版本不存在
- Files:
  - Create: `infra/cfn/{migrate.yaml,app.yaml}`、`infra/{release-auth.sh,rollback-auth.sh,release-web.sh,rollback-web.sh}`、`infra/tests/{test_app.py,release_auth_test.sh,release_web_test.sh}`
- Interfaces:
  - Consumes: `base` 与 `edge` 的输出。
  - Produces: 四个脚本都收一个参数 `<8 位提交号>`。
- RED:
  - `test_app.py`：任务 0.25 vCPU / 512 MB / ARM64、`DesiredCount` 1、公网 IP、`100/200`、断路器开且回滚、端口 4000；容器健康检查请求 `http://127.0.0.1:4000/healthz`（`node -e`，带超时）；环境变量恰为 `add-login-service` design「需要部署 change 提供的东西」第 2 条（`APP_ENV=production`、`PORT=4000`、`EMAIL_PROVIDER=ses`、`SES_REGION=ap-southeast-1`、`SES_FROM_ADDRESS=no-reply@curryxu.com` 等）；`DB_NAME=curryxu`、`DB_PORT=5432`；`DB_USER`、`DB_PASSWORD` 从 `curryxu/db`、四个 `AUTH_*` 从 `curryxu-com/auth` 注入；迁移任务命令 `["node","dist/migrate.js"]`；两个模板不含 `AWS::IAM::*`、`AWS::ElasticLoadBalancingV2::*`、`AWS::Logs::*`。
  - `release_auth_test.sh`：正常顺序 `docker build`（`--platform linux/arm64`、`apps/auth`）→ push → 部署 `migrate` → `run-task` → 等停止 → 部署 `app` → 等稳定 → 确认主部署是本次任务定义且 `COMPLETED`。标签已在 ECR 时不 build。design D9 的步骤 1–3 各造一次失败：非零且后续调用不出现；`迁移失败`（退出码非 0 或没有退出码）时无 `app` 部署。`新版本起不来`：主部署是旧任务定义时脚本非零。栈为 `ROLLBACK_COMPLETE` 时先删后建。`rollback-auth`：标签不在 ECR 时非零且无部署；存在时只部署 `app`，无 `run-task`。`传了模板的每个参数`。
  - `release_web_test.sh`：上传顺序 `assets/` → 其他非入口文件 → `releases/<版本>/` → `site/index.html` → 失效 `/*`；`assets` 带 `public, max-age=31536000, immutable`，其余 `no-cache`；日志里没有 `--delete`、`s3 rm`；上传入口之前任一步失败则入口未传；构建结果缺 `index.html` 或 `assets/` 时上传任何文件之前就失败；`rollback-web` 版本不存在时非零且无写调用，存在时复制回 `site/`（缓存头同上）再失效。
- GREEN: 构建命令 `pnpm --dir apps/home install --frozen-lockfile && pnpm --dir apps/home build`，先 `unset` 所有 `VITE_*_ORIGIN`。`releases/<版本>/` 存除 `assets/` 外的全部产物。脚本末尾不做线上检查（由工作流接 `smoke.sh`，失败时手动回滚）。
- Verify: `make infra-check` 通过。
- [ ] 登录服务：失败测试 → 实现 → 通过后提交 `feat(infra): 登录服务发布与回滚`
- [ ] 静态页：失败测试 → 实现 → `make check` 通过后提交 `feat(infra): 静态页发布与回滚`

### Task 6: `ci` 栈、发布工作流与线上检查

- OpenSpec tasks: 3.3、4.2
- Proves: 只有 owner 手动从 main 能发布 / 合并不发布、其他分支或提交号不符；本机部署身份不能提权；线上检查在 GitHub Actions 里运行 / 全部通过、响应头缺失；静态页面经 HTTPS 提供 / 打开页面、明文与不存在的地址；接口与页面同源且只经 CDN / 伪造来源地址、绕过 CDN；切换可验证可回退 / 切换前预检
- Files:
  - Create: `infra/cfn/ci.yaml`、`infra/ci.sh`、`infra/check-version.sh`、`infra/smoke.sh`、`.github/workflows/curryxu-com-release.yml`、`infra/tests/{test_ci.py,test_workflow.py,ci_test.sh,smoke_test.sh}`
- Interfaces:
  - Consumes: Task 5 的四个脚本；`edge` 的输出。
  - Produces: `infra/smoke.sh [BASE_URL]`（默认 `https://curryxu.com`；其他地址即预检模式）；`infra/check-version.sh <输入版本>`；工作流输入 `action`（`release-all`、`release-auth`、`release-web`、`rollback-auth`、`rollback-web`、`smoke`）、`version`、`url`。
- RED:
  - `test_workflow.py`：`合并不发布`：`on` 只有 `workflow_dispatch`；作业没有 `environment`；只有发布与回滚作业有 `id-token: write`；`smoke` 作业不取 AWS 凭证；发布作业先跑 `make check`；第三方 action 固定到提交号；`release-all` 先登录服务后静态页。
  - `test_ci.py`：信任策略 `sub` 用 `StringEquals`，只有 `repo:CurryXuXiaoGang@<owner ID>/curryxu@<仓库 ID>:ref:refs/heads/main`，`aud` 为 `sts.amazonaws.com`；角色名固定、带边界、权限在边界内；无 IAM 写、`secretsmanager:GetSecretValue`、ELB 写、`s3:DeleteObject`。
  - `ci_test.sh`：`其他分支或提交号不符`：`check-version.sh` 在非 `main` 或版本不是 `HEAD` 前 8 位时非零；`ci.sh` 用假 `gh` 取两个数字 ID 并传全部参数。
  - `smoke_test.sh`：`全部通过`逐项输出「通过」且退出 0；`响应头缺失`输出指出 `Content-Security-Policy`；301 目标带 `:443` 算通过；直连得 200、第 11 次得 401、`x-cache` 为命中各判失败并打印实际值；预检模式不发直连与 `http://curryxu.com` 请求；`BASE_URL` 带结尾斜杠结果相同。
- GREEN:
  - 检查项逐项照 design Test Strategy「`smoke` 项」：`/`、`/login` 200 带五个安全头；`/no-such-page` 404 带同样的头；`http://curryxu.com/login` 301；`/` 引用的 `/assets/*` 带 `immutable`，入口为 `no-cache`；`/api/auth/jwks.json` 200 含 `kid`；`/api/legal/version` 200；`/api/auth/session` 含 `"status":"anonymous"`；随机不存在账号带 `Origin: https://curryxu.com` 登录得 401；`/api/auth/refresh` 不带 `Origin` 得 403；直连 `--connect-to curryxu.com:443:mysecretary.curryxu.com:443` 不带与带错密钥都得 403 且无公钥；连发登录到第 11 次（含前面那次，各带不同的伪造 `X-Forwarded-For`）得 429；秘书 `/health`、博客 `/healthz` 200。每个 `curl` 带 `--max-time 15`。
  - 发布作业跑在 `ubuntu-24.04-arm`，工具安装步骤照 `ci.yml`（`apps/web`、`apps/auth`、`apps/home`、`apps/api`）；secrets `AWS_ROLE_ARN`、`EXPECTED_ACCOUNT_ID`，账号不符即停；`concurrency` 组 `curryxu-com-release`。
- Verify: `make infra-check` 通过；actionlint 通过（本机没有就按 `ci.yml` 的版本 v1.7.12 与校验值装到 `.superpowers/bin/actionlint`，不提交）。
- [ ] 失败测试 → 确认失败
- [ ] 实现 `ci` 栈、工作流、线上检查
- [ ] `make check` 通过后提交 `feat(infra): 手动发布工作流与线上检查`

### Task 7: 切换、回退、DNS 与旧资源删除

> 2026-12-26 verify 后修改：记录导入（`dns.sh import`、`dns-import.json`、`ManageDnsRecords`、两条记录资源）已删除，见 design D12；下文相关内容作废。

- OpenSpec tasks: 5.1、5.2
- Proves: 切换可验证可回退 / 切回；删除旧资源前检查 / DNS 还指向旧分发、条件满足
- Files:
  - Create: `infra/{cutover.sh,dns.sh,cleanup-old.sh}`、`infra/cfn/dns-import.json`（导入变更集的资源清单）、`infra/tests/{cutover_test.sh,cleanup_test.sh}`
  - Modify: `infra/cfn/edge.yaml`（根域名 A、AAAA 两条记录，`DeletionPolicy: Retain`，条件参数 `ManageDnsRecords`）、`infra/edge.sh`、`infra/tests/test_edge.py`
- Interfaces:
  - Consumes: `infra/edge.sh --attach-domain`；`edge` 的 `DistributionId`。
  - Produces: `infra/cutover.sh new|old`；`infra/dns.sh point-new|import`；`infra/cleanup-old.sh [--delete]`。旧分发 ID `EDBL6ZL4AAU2D`、旧 OAC `E2QFRK1Y1B6801`、旧域名 `d1swogufpdr3am.cloudfront.net` 写成脚本顶部常量。
- RED:
  - `cutover_test.sh`：`new`：先存旧分发配置到本机 → `update-domain-association --domain curryxu.com` → `edge.sh --attach-domain true`。`切换可验证可回退 / 切回`：`old` 把目标换回旧 ID、栈传 `false`、对旧分发无 `update-distribution`；根域名已指新分发时先改回 DNS 再移别名。`associate-alias 备用路径`：`update-domain-association` 报旧分发未停用时，先 `UPSERT` TXT `_.curryxu.com` 为目标分发域名，再 `associate-alias`；其他错误直接非零。别名已在目标上时说明并退出 0。CLI 不认识 `update-domain-association` 时在任何写调用之前失败。
  - `dns.sh`：`point-new` 仅在别名已在新分发时 `UPSERT` A、AAAA；`import` 仅在两条记录已指新分发时建 `IMPORT` 变更集。
  - `cleanup_test.sh`：`DNS 还指向旧分发`：非零并指出是哪条记录，带 `--delete` 也无任何删除调用；旧分发仍挂别名时同样拒绝；`条件满足`：列出旧分发、OAC、桶与近 7 天请求数，清单不含证书和验证记录，无 `--delete` 时无写调用；`--delete` 顺序：停用 → 等部署 → 删分发 → 删 OAC → 清空桶 → 删桶；日志里无 `acm`、无 `route53 change`。
- GREEN: `--delete` 执行前要求终端输入 `curryxu.com` 确认，并打印需 owner 确认的两项（秘书与 App 无 `/download` 链接、APK 能从 GitHub Releases 拿到）。`edge.sh` 在栈已管记录时沿用 `ManageDnsRecords`。
- Verify: `make infra-check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 实现三个脚本与模板改动
- [ ] `make check` 通过后提交 `feat(infra): 域名切换、回退与旧资源删除`

### Task 8: 手册

- OpenSpec tasks: 5.3
- Proves: 切换可验证可回退；本机部署身份不能提权 / 不带边界建角色、带边界的角色写了更大的权限
- Files:
  - Create: `infra/README.md`、`infra/tests/test_readme.py`
- Interfaces:
  - Consumes: Task 2–7 的脚本名与子命令、`infra/iam/*.json`。
  - Produces: 手册；小节标题 `## 权限`、`## 上线`、`## 发布与回滚`、`## 更换密钥`、`## 踩坑检查`、`## 费用`、`## 拆除顺序`。
- RED（`test_readme.py`，预期失败：手册不存在）：
  - 手册里两段 JSON 与 `infra/iam/` 两个文件解析后相等；各自去空白后不超过 6144 字符。
  - `不带边界建角色`：部署策略里 `iam:CreateRole` 等五个动作只限三个角色名且带 `iam:PermissionsBoundary` 条件，并显式拒绝换、去边界和改两个策略。
  - `带边界的角色写了更大的权限`：边界不含任何 `iam:` 写动作（只允许 `iam:PassRole`）。
  - 手册里出现的每个 `infra/*.sh` 存在且可执行。
- GREEN: 内容取 design D16 控制台步骤、「上线当天清单」（含四次授权，每次列出动作）、D17 表里「手册」各行、D9/D8 回滚、D11 更换步骤、「每月新增费用」、Migration Plan 拆除顺序；写明 Agent 触发工作流前必须问 owner。预期输出从假命令跑脚本的真实输出里摘。另用一次性命令比对 `infra/iam/` 与 design D16 两段 JSON 相等，结果记进 `verification.md`。
- Verify: `make check` 通过。
- [ ] 失败测试 → 确认失败
- [ ] 写手册
- [ ] 通过后提交 `docs(infra): 上线与运维手册`

### Task 9: 静态页路径函数（等 `add-home-site` 合并）

- OpenSpec tasks: 2.4
- Proves: 静态页面经 HTTPS 提供 / 打开页面、不存在的地址
- Files:
  - Modify: `infra/cfn/edge.yaml`、`infra/tests/test_edge.py`
- Interfaces:
  - Consumes: `apps/home/edge/viewer-request.js`（`function handler(event)`）、`apps/home/edge/headers.json`。
- 开始前：合入最新 `main`，确认两个文件存在；不存在就停下来报告。
- RED: `静态页面经 HTTPS 提供 / 内联函数与源文件逐字一致`；`响应头策略与 headers.json 逐项一致`。预期失败：模板里还没有静态函数。
- GREEN: 源文件原样内联为 runtime `cloudfront-js-2.0` 函数，只挂默认行为的 viewer-request。
- Verify: `make check` 通过；`pnpm --dir apps/home build` 成功且 `apps/home/dist/` 有 `index.html` 与 `assets/`。
- [ ] 失败测试 → 确认失败 → 改模板
- [ ] `make check` 通过后提交 `feat(infra): 静态页路径改写函数`

### Task 10: 登录服务镜像的主机名覆盖检查（等 `add-login-service` 合并）

- OpenSpec tasks: 3.4
- Proves: 登录服务发布失败保留旧版本（首发不因健康检查起不来）
- Files:
  - Create: `infra/tests/check-auth-listen.sh`
  - Modify: `scripts/infra-check.sh`、`infra/README.md`（踩坑表该行标为自动）
- Interfaces:
  - Consumes: `make build` 产出的 `curryxu-auth:local`；`infra/cfn/app.yaml` 的容器健康检查命令。
  - Produces: `infra/tests/check-auth-listen.sh [IMAGE] [-- CMD...]`，健康返回 0。
- 开始前：合入最新 `main`，`make build` 成功。
- RED: 脚本写好后先跑反例：`check-auth-listen.sh curryxu-auth:local -- node -e "require('http').createServer((q,r)=>r.end()).listen(4000, require('os').hostname())"` 必须退出 1（只听容器主机名地址）。
- GREEN: `docker run --hostname ip-10-0-0-1.internal`，环境给 `APP_ENV=local`、`PORT=4000`、三个站地址、`EMAIL_PROVIDER=mock`（数据库不可达时服务照常启动）；30 秒内用 `docker exec` 执行从 `app.yaml` 读出的健康检查命令；退出时删容器。
- Verify: `make infra-check` 中该项通过；反例退出 1；`make check` 通过。
- [ ] 脚本 → 反例确认失败 → 正例通过
- [ ] `make check` 通过后提交 `test(infra): 登录服务镜像主机名覆盖检查`

## Review Focus

- 基础设施脚本第二次运行时，110、111 和证书已是本站自己的：应成功且无变化，不能当成被占用（Task 2）。
- owner 隔几天接着更换密钥，重复做了某步或跳步：应拒绝且不写密钥（Task 3）。
- 静态构建产物不完整（缺 `index.html` 或 `assets/`）：上传前就失败，线上不变（Task 5）。
- 切换命令跑了两次，或别名已经在目标分发上：说明现状并成功退出（Task 7）。
- 手动运行线上检查时地址带结尾斜杠：结果与不带一致（Task 6）。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2 | 1 |
| 2.1、4.1 | 2 |
| 2.3 | 3 |
| 2.2 | 4 |
| 3.1、3.2 | 5 |
| 3.3、4.2 | 6 |
| 5.1、5.2 | 7 |
| 5.3 | 8 |
| 2.4 | 9 |
| 3.4 | 10 |
