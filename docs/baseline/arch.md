# 架构基线（arch.md）

> 维护人：curry ｜ 版本：v1.9（2026-12-31，注销通知也发给博客：`add-blog-account-events`。v1.8：2026-12-29，owner 已同意 §7 CORS 的改动：待办 116，e2713）｜ 作用于：design、tasks、plan、apply、verify
>
> 技术栈：React + PostgreSQL + AWS；登录服务用 Node（NestJS）。本文件写**每一份设计都必须满足的技术约束**，不写具体的功能实现。版本号于 2026-12 对照 npm、PyPI、endoflife.date 与 AWS 文档核对。引用时写到章节或条款编号，例如「arch.md §3」。遗留事项见文末。

## 1. 技术栈与版本
这里只写**主版本**；精确版本以各自的锁文件为准（`pnpm-lock.yaml`），升级走 PR。

| 层 | 选型 | 主版本 | 备注 |
|---|---|---|---|
| 前端框架 | React | 19 | |
| curryxu.com（`apps/home`） | Vite + React Router，纯静态 | 8 / 8 | 不做服务端渲染 |
| 运行时 | Node.js LTS | 26 | 2026-10 起的 LTS，EOL 2029-04 |
| 前端包管理 | pnpm | 最新稳定主版本 | |
| 数据库 | PostgreSQL（Amazon RDS，与「我的秘书」共用实例） | 16.16 | 共用实例以省费用；登录服务的集成测试用 `postgres:16.16`。本机 compose 仍是 18（`make auth-dev`） |
| 登录服务（`apps/auth`）语言与框架 | Node.js + TypeScript strict + NestJS | 26 / 6 / 12 | 只用于登录服务 |
| 登录服务数据访问 | TypeORM + pg，显式迁移（`synchronize` 恒为 false） | 1 / 8 | |
| 登录服务包管理与测试 | pnpm（独立的 `package.json` 与锁文件）、Vitest、ESLint + Prettier | 12 / 4 | 不建根级 workspace |

**AWS 服务选型**

| 用途 | 服务 | 说明 |
|---|---|---|
| CDN 与边缘缓存 | CloudFront | 缓存文章页 HTML、公开 GET 接口和媒体；遵循源站的 `Cache-Control`；**带登录态的响应不得被共享缓存**。curryxu.com 的静态页放 S3 + CloudFront。`curryxu.com`（`add-curryxu-com-deployment`）经 CloudFront：静态页来自私有 S3 桶，`/api` 回源到共用 ALB 且**不缓存**。`curryxu.com` 的 `/daily/*` 回源到 aidaily 桶的 `public/*`，只读（`add-ai-news-page`） |
| 域名与证书 | Route 53 + ACM | 域名由维护人提供；当前站点域名 `curryxu.com` |
| 计算 | ECS on Fargate，前置 ALB | 本仓库只部署登录服务 auth（独立的 ARM64 Fargate 任务，起步 1 个任务），与「我的秘书」共用 ALB 与集群（`mysecretary`）。共用 ALB、集群的模板与脚本在本仓库（`infra/cfn/shared.yaml`、`infra/shared.sh`），物理名字与栈名仍是 `mysecretary-*`；443 监听器的默认证书和默认动作（固定 404）不属于任何一个站，「我的秘书」自己的资源在 `mysecretary-site` 栈，由它的仓库管（`refactor-shared-infra-ownership`） |
| 任务队列 | SQS（含死信队列） | 长任务与重计算经队列处理 |
| 数据库 | RDS for PostgreSQL 16.16（与「我的秘书」共用实例） | 登录服务用库 `curryxu`、账号 `curryxu_app`、密钥 `curryxu/db`（`docs/contracts/login.md` §12）；起步单可用区；开启加密、自动备份与时间点恢复。实例的模板与脚本在本仓库（`infra/cfn/shared.yaml`、`infra/shared.sh`），物理名字与栈名仍是 `mysecretary-*`（`refactor-shared-infra-ownership`） |
| 对象存储 | S3 | 媒体与用户导出文件；桶私有，经 CloudFront OAC 或预签名链接访问；IaC 状态另用独立桶 |
| 邮件 | Amazon SES | 使用方：登录服务（账号验证码邮件）。退信与投诉要监控（由部署 change 接入） |
| 镜像仓库 | ECR | |
| 密钥与配置 | Secrets Manager（密钥）+ SSM Parameter Store（非敏感配置） | **当前非敏感配置写在 ECS 任务定义的环境变量里，未使用 SSM（偏离基线，已批准 owner 2026-12-22）** |
| 日志与监控 | CloudWatch Logs / Metrics / Alarms | |
| 基础设施即代码 | CloudFormation + bash 脚本 | Terraform 由 owner 要求改为 CloudFormation（`add-site-deployment`，偏离原定 Terraform，已批准 owner 2026-12-22）；脚本放 `infra/`，幂等（`add-curryxu-com-deployment`，已批准 owner 2026-12-25） |
| CI/CD | GitHub Actions，通过 OIDC 假设 IAM 角色 | 不使用长期访问密钥；发布只能手动触发（`workflow_dispatch`），OIDC 角色限定 `main` 分支（owner 2026-12-25 批准） |
| Region | ap-southeast-1（新加坡） | CloudFront 是全球的，源站放新加坡。各服务（含 RDS 16.16、SQS、SES）在该 Region 的可用性，由基础设施 change 用 AWS CLI 核对，不满足时在它的 design.md 里记录并回到这里改 |

**AI 供应商**未定，由第一个使用 AI 的 change 决定，但所有 AI 调用必须经 §3 的统一 AI 网关层。

## 2. 常用命令（「绿灯」以此为准）
仓库根目录的 `Makefile` 是唯一入口，内部分别调用前端和登录服务的工具。**绿灯 = `make check` 通过。**

| 用途 | 命令 | 包含 |
|---|---|---|
| **全量检查（绿灯）** | `make check` | `lint` + `typecheck` + `test` + `build` + `auth-image-check` + `infra-check`（含 CloudFormation 离线检查；不含 e2e）；`lint`、`typecheck`、`test`、`build` 都含 `apps/home` 与 `apps/auth` |
| 全量测试 | `make test` | 前端 Vitest（`apps/home`）+ 登录服务 Vitest（含 testcontainers `postgres:16.16` 集成测试） |
| 类型检查 | `make typecheck` | 前端（`apps/home`）与登录服务 `tsc --noEmit` |
| lint | `make lint` | 前端（`apps/home`）与登录服务的 ESLint 与 Prettier 检查 |
| 构建 | `make build` | 前端生产构建（`pnpm build`；`apps/home` 构建后检查首屏 JS 体积）+ 登录服务编译与镜像构建（`docker build apps/auth`） |
| curryxu.com 基础设施离线检查 | `make infra-check` | `scripts/infra-check.sh`：`cfn-lint`、`infra/tests/` 的模板断言与脚本测试（假 AWS）、`bash -n`；shellcheck 与 actionlint「有则运行、没有就跳过」（`add-curryxu-com-deployment` 新增） |
| 登录服务镜像检查 | `make auth-image-check` | `scripts/check-auth-image.sh`：非 root、带 RDS 根证书与协议原文、不含 `.env`、私钥与源码；须先构建镜像 |
| 端到端 | `make e2e` | `scripts/e2e.sh`：跑 `apps/home`，不起 compose（Playwright 用构建产物起 HTTPS 假站点，端口 3443）；`E2E_ARGS` 可传单个用例路径 |
| 登录服务数据库迁移 | `make auth-migrate` | 编译 `apps/auth` 后执行 `node dist/migrate.js`，连接参数取 `DB_*` |
| 登录服务本地运行 | `make auth-dev` | `scripts/auth-dev.sh`：docker compose 起 PostgreSQL，库 `curryxu_auth` 不存在则创建，迁移后前台启动（端口 4000，假发信）；配置见 `apps/auth/README.md` |

- 测试**不得访问真实的 AWS 资源、外部服务与 AI**：外部服务用假实现，数据库用容器里的真实 PostgreSQL。SQS、S3 的本地兼容实现由首个用到它们的 change 引入。

### 单个测试的运行方式

| 层 | 命令 |
|---|---|
| 前端单元与组件（指定文件） | `pnpm --dir apps/home exec vitest run <文件路径>` |
| 登录服务单元或集成（指定文件，路径相对 `apps/auth`；需要 Docker） | `pnpm --dir apps/auth exec vitest run <文件路径>` |
| 端到端（指定 spec 文件） | `make e2e E2E_ARGS="e2e/<文件>.spec.ts"` |

### 本地环境前置

| 工具 | 要求 | 说明 |
|---|---|---|
| Docker 运行时 | Docker Desktop、OrbStack 或 Colima | `make auth-dev`、`make build`、`make test`、`make check` 需要 |
| Node.js | 26（LTS），见根目录 `.node-version` | 建议用 nvm 或 fnm 管理 |
| pnpm | 12.x，见 `apps/home/package.json` 的 `packageManager` 字段 | `corepack enable && corepack prepare pnpm@12.29.0 --activate` |
| uv | 最新稳定版 | `make infra-check` 用它跑基础设施离线检查 |
| GNU Make | ≥ 3.81（macOS 自带 3.81 即满足） | — |
| Docker SDK（testcontainers） | 忽略 docker CLI context | Colima/OrbStack 等非 Docker Desktop 运行时须显式设置 `DOCKER_HOST`（指向 runtime socket）；Colima 还需 `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`，否则 `make test` 的集成测试无法连到 Docker |
| TLS 检查代理 | 若企业网络做 TLS 检查，需在 Docker VM 里信任企业 CA | 否则 `docker build` 与镜像拉取会以 `x509: certificate signed by unknown authority` 失败 |

默认端口：PostgreSQL 5432，登录服务 4000；冲突时 `POSTGRES_PORT=5433 make auth-dev`。`make e2e` 用 3443。

| 项 | 值 |
|---|---|
| **落地状态** | **已落地**（`chore-bootstrap-site`，2026-12-18）：`make check` 与 `make e2e` 在提交 `9a4f8e2` 上均通过，并在该提交的干净克隆上再次通过；`make dev`、`make migrate`、`make api-client` 也已在最终树上（`d0339f7`，`POSTGRES_PORT=5433`）重跑通过。证据（命令、输出、提交）见 `openspec/changes/archive/2026-12-18-chore-bootstrap-site/verification.md` 的「待补跑执行记录」。`9a4f8e2` 之后只有文档与证据提交，不影响这两条命令。基线维护人（curry）已于 2026-12-18 评审通过本次回填 |

> `chore-bootstrap-site`（工程骨架、测试、本地环境、CI 检查）已实现上述命令。`add-site-deployment`（CloudFormation + bash 部署脚本，2026-12-23）已实现 §1 中的基础设施部分与 §8 的发布流程（站点 `blog.curryxu.com`）。旧博客代码已删除（`remove-old-blog-code`）。

## 3. 分层、目录与依赖规则
**模块化单体**：一个代码库，按模块划分边界；不拆微服务。唯一例外是登录服务 `apps/auth`：账号要被多个站点共用，独立部署。

```
apps/home/     前端：curryxu.com 静态站（Vite + React Router）
apps/auth/     登录服务：NestJS 应用，独立部署
infra/         curryxu.com 的 CloudFormation 模板（cfn/）、脚本、测试（`add-curryxu-com-deployment` 新增）
docker-compose.yml   本地依赖
Makefile             统一入口
scripts/       工具链检查、本地联调与 e2e
```

**登录服务**（`apps/auth/src/`）：按能力分模块（`auth/`、`codes/`、`sessions/`、`tokens/`、`legal/`、`email/`、`account-events/`），HTTP 横切逻辑在 `http/`，实体在 `entities/`，迁移在 `migrations/`。
- 分层 `controllers → services → repositories`；手写 SQL 只出现在 `*.repository.ts`，service 可以直接用 ORM 的实体仓库做简单读写。
- 不与其他应用互相导入；其他服务只通过 `docs/contracts/login.md` 的接口和公钥与它交互。

**统一机制（所有模块必须使用，不得各写各的）**

现在没有代码用到，首个需要它的 change 照此实现。

- **用量（quota）**：有成本的功能都经它检查与扣减；检查和扣减必须是原子的，防止并发时超限（BR-11）。
- **任务**：长任务与重计算经 SQS 处理；**队列只传任务 id，任务状态与进度存数据库**；处理逻辑必须幂等；失败自动重试至多 3 次，之后进死信队列并告警（BR-12）。
- **集成适配层**：每个外部系统一个适配器，统一超时、重试与失败表现；凭据存 Secrets Manager（BR-10）。
- **AI 网关层**：所有 AI 调用经它，统一超时、用量记录与失败处理；供应商在它后面可替换。

**个人数据的强制规则**（BR-7 到 BR-9）
- 保存个人数据的表必须有 `user_id` 并建索引；读写它的 repository 方法**必须接收并校验 `user_id`**，禁止裸查询。
- **登记制**：新增个人数据表的 change，必须把该表登记进「数据导出」与「账号注销」流程，并带测试。
- 登录服务的库里，`users` 表以 `id` 作为账号本身；验证码表按邮箱（账号可能还不存在）；发信额度表不含个人数据。这三张表不适用上面的 `user_id` 规则和登记制。
- 登录服务的 `auth_sessions` 有三个操作不带 `user_id`，已批准（owner 2026-12-25），只限这三个：按令牌摘要查找、按令牌摘要删除（这时还不知道是谁，令牌是随机生成的，本身就是凭证）；清理过期会话（要跨所有用户）。这张表的其他操作仍必须接收并校验 `user_id`。
- 登录服务的 `user_totp` 有一个操作不带 `user_id`，已批准（owner 2026-12-27），只限这一个：每天删除超过 24 小时的未确认密钥（要跨所有用户）。这张表的其他操作仍必须接收并校验 `user_id`。

**curryxu.com 前端**（`apps/home/src/`）：按 `app / features / components / lib / styles` 组织；接口调用经手写的 `lib/auth-api/`（契约见 `docs/contracts/login.md`）；静态站没有服务端页面检查，权限由接口服务端执行，页面在确认登录状态前不渲染账号内容。

**接口约定**

现在没有代码用到，首个需要它的 change 照此实现。

- 公开读接口在 `/api/v1/`；需要登录的接口同在 `/api/v1/` 并强制鉴权；工具接口在 `/api/v1/tools/<tool>/`；仅作者角色可用的接口在 `/api/v1/admin/`。
- 错误响应统一用 RFC 9457 `application/problem+json`。
- 列表接口分页：`page` 与 `page_size`（默认 10，最大 50）。
- 公开 GET 要返回合理的 `Cache-Control` 与 `ETag`；**带登录态的响应必须标记为不可被共享缓存**。
- 登录服务例外：路径是 `/api/auth/*`、`/api/legal/*`（不带 `v1`），错误体是 `{statusCode, message}`（429 另带 `retryAfterSeconds`），以 `docs/contracts/login.md` 为准。
- 长任务接口：创建时返回 202 与任务 id，另提供查询进度的接口。
- OpenAPI 是契约：破坏性变更必须在 change 的 design.md 里写明迁移方式。

**数据库约定**
- 表与列用 `snake_case`，时间一律 `timestamptz`（UTC），每张表有 `created_at` 与 `updated_at`。
- 外键要有显式索引。对外只暴露 slug 或不可猜测的标识，不暴露自增 id。例外：账号编号是自增值（保留「我的秘书」的老编号），可出现在访问令牌的 `sub` 和会话接口里。
- 迁移用 TypeORM 迁移，**已应用的迁移文件不得修改**。
- 迁移必须向前兼容，分两次发布：先「扩展」（加列、加表，旧代码仍可运行），再「收缩」（删旧列）。破坏性迁移要在 design.md 里获得批准，并注明回滚方式。

## 4. 编码规范
**登录服务（Node / TypeScript）**
- TypeScript `strict`，ESLint + Prettier 管 lint 与格式化。
- 配置只来自环境变量，启动时集中校验，不合格拒绝启动且日志只指出变量名；`APP_ENV` 不是 `local` 一律按生产处理。
- 业务错误经统一的异常过滤器转成约定的错误体；发信和数据库调用必须设置超时。
- 账号密码由登录服务负责，只存 scrypt 摘要。
- 日志为结构化 JSON，不记录密码、验证码、令牌、邮箱、密钥和完整请求体。例外：本机的假发信会打印邮箱与验证码，生产拒绝启用。

**TypeScript / React**
- `strict` 打开；禁止 `any`（确需时用 `unknown` 加收窄，或写明理由）。
- 函数组件加 Hooks；服务端能做的事不放到客户端。
- ESLint 带 `jsx-a11y`、`react-hooks`，Prettier 管格式。
- 禁止：组件内散落 `fetch`、在渲染路径里改全局状态、未经消毒的 `dangerouslySetInnerHTML`。

**通用**
- 依赖要锁版本；Docker 基础镜像不用 `latest`。
- 所有外部调用（HTTP、AI、邮件）**必须设置超时**。
- 注释只写「为什么」，不解释「是什么」。
- 命名与提交约定见 CLAUDE.md 与 sdd-standard。

## 5. 测试分层
| 层 | 范围 | 工具 | 位置 | 触发 |
|---|---|---|---|---|
| 登录服务单元 | service 与纯函数 | Vitest | `apps/auth/test/unit/` | `make test` |
| 登录服务集成 | 接口、repository、迁移，连**真实 PostgreSQL 16.16**（容器，起不来即失败，不跳过）；发信用假实现 | Vitest + testcontainers + supertest | `apps/auth/test/integration/` | `make test` |
| 前端单元与组件 | 纯函数、组件的渲染与交互 | Vitest + Testing Library | 与源码同目录，`*.test.ts(x)` | `make test` |
| 端到端 | 浏览器里走完整的访客、注册用户与作者流程 | Playwright | `apps/home/e2e/` | `make e2e` |
| 可访问性 | 关键页面无 serious / critical 问题 | axe（经 Playwright） | `apps/home/e2e/` | `make e2e` |
| 性能 | Lighthouse 与体积预算 | Lighthouse CI | CI | 发布前 |
| 安全 | 依赖漏洞、密钥泄漏 | `pnpm audit`、gitleaks | CI | 每个 PR |

- **可追溯**：每个 Scenario 至少由一个自动化测试证明，测试名包含 Requirement 或 Scenario 的名称。
- **不 mock 数据库**：涉及数据读写的测试必须连真实 PostgreSQL，避免 mock 与生产行为分叉。
- **权限与隔离必测**：prod.md §8 的 AC-1、AC-2 对应的 Scenario，必须有「用户 A 读不到用户 B 的数据」这类测试。
- 测试数据由测试自己创建并清理，不依赖共享的固定数据。

## 6. 非功能需求（NFR）
标注【建议值】的是草拟的目标，没有外部依据，需要在实际运行后校准。

| 指标 | 目标 | 度量 |
|---|---|---|
| 容量假设 | 百级注册用户，并发低于 50；超出时在 design.md 里重新评估 | 设计前提，不是验收项 |
| 移动端 Lighthouse 性能分 | ≥ 90【建议值】 | Lighthouse CI |
| LCP / CLS / INP | ≤ 2.5 s / ≤ 0.1 / ≤ 200 ms | 实验室数据；上线后看真实用户数据 |
| curryxu.com 页面的首屏 JS（gzip，含框架） | ≤ 150 KB【建议值】 | 构建产物检查 |
| 公开读接口 p95（回源） | ≤ 300 ms【建议值】 | CloudWatch |
| 长任务提交响应 | 3 秒内返回任务 id 与初始状态【建议值】 | 接口测试 |
| 任务失败处理 | 自动重试至多 3 次，之后进死信队列并告警 | 队列监控 |
| 可用性 | 99.5%【建议值，个人站点不承诺 SLA】 | 外部探活 |
| 数据恢复 | RPO ≤ 5 分钟；RTO ≤ 4 小时【建议值】 | RDS 时间点恢复，每季度演练一次 |
| 备份保留 | 自动备份 ≥ 7 天 | RDS 配置 |
| 月度 AWS 成本 | 上限未定，见遗留事项 | AWS Budgets |

## 7. 安全与隐私
- **账号**：账号体系（邮箱加密码、邮箱验证码、登录失败锁定、发信与接口限流、协议文档与同意记录）由本仓库的登录服务（`apps/auth`，接口见 `docs/contracts/login.md`）提供，只有它能签发令牌。
- **角色与权限**：visitor、user、author 三种角色，**权限只在服务端校验**。作者账号权限最高，**必须启用二次验证（TOTP）**。
- **数据隔离**：BR-7 在代码里的落点见 §3「个人数据的强制规则」。
- **个人数据**：RDS 与 S3 开启静态加密；全程 HTTPS，开启 HSTS；备份受同样的访问控制。数据导出与账号注销的实现见 §3 的登记制（BR-8）。
- **输入**：用户与工具产生的内容展示前必须经白名单消毒（BR-5）；上传文件校验类型与大小，文件名随机化；SQL 只用参数化查询。
- **密钥与权限**：密钥放 Secrets Manager，不进仓库与镜像；IAM 按最小权限；GitHub Actions 用 OIDC，不放长期密钥；S3 桶全部私有。
- **依赖**：新增依赖要说明用途、许可证与体积；每个 PR 跑依赖漏洞与密钥泄漏扫描。
- **隐私**：只收集必要的个人信息（BR-9）；不引入第三方统计或追踪脚本，确需时先写明用途与隐私影响。合规要求见遗留事项。
- **CORS**：只允许本站域名。登录服务另对约定 §7 列出的接口和站点开放，返回具体来源，不用 `*`。

## 8. 可观测性与运维
- **环境**：本地（docker compose）和生产两套；暂不建 staging，控制成本。
- **发布**：PR 必须通过 `make check`。合并后不自动发布，只由 owner 手动触发 `workflow_dispatch`，凭分支限定（`main`）的 OIDC 角色发布，不经 `production` Environment（`add-curryxu-com-deployment`，已批准 owner 2026-12-25）。数据库迁移作为独立步骤先于应用部署，且遵守 §3 的兼容规则。
- **回滚**：用发布工作流的 `rollback-auth`、`rollback-web`；数据库按「扩展 / 收缩」设计，不依赖回滚迁移。
- **日志**：应用输出结构化 JSON 到 CloudWatch Logs，设置保留期。
- **告警**：健康检查失败、5xx 比例、数据库存储与连接数、**队列积压与死信队列非空**、**SES 退信与投诉率（启用 SES 后）**、AWS Budgets 超预算。
- **成本与用量可见**：每个工具的用量与调用成本可统计，用于核对 BR-11 的上限是否合理。
- **健康检查**：登录服务提供 `/healthz`（存活）与 `/readyz`（含数据库连通）。

## 9. 工具链排除项
tsconfig、测试 runner、lint、构建、格式化都**必须排除**：`.worktrees/`、`.superpowers/`、`.sdd/`、`.claude/`。

建议同时排除：
- `.agents/`：OpenSpec 生成的技能，被格式化工具改写后，`openspec update` 会报告变更。
- 产物与缓存：`node_modules/`、`.venv/`、`.next/`、`dist/`、`build/`、`coverage/`。

## 10. 影响清单追加项
proposal 的 Impact 在 sdd-standard §3.1 与 prod.md §7 的清单之外，还要逐项回答：
- **数据库迁移与回滚**：是否改表结构；迁移是否向前兼容；回滚方式。
- **接口契约**：OpenAPI 是否有变化；是否有破坏性变更。
- **基础设施与权限**：CloudFormation 变更集与 cfn-lint 结果；IAM 权限是否变化。
- **AWS 成本**：月度成本的变化估算。
- **任务与队列**：是否新增任务类型；失败、重试、死信的处理。
- **依赖与供应链**：新增依赖的用途、许可证与体积。

## 已确认的默认值
以下条款由维护人 curry 于 2026-12-11 确认采用默认值：Next.js、ECS Fargate（web、api、worker）加 ALB、SQS、本地加生产两个环境、§1 的工具链与版本、模块化单体、账号体系（邮箱加密码并验证邮箱；2026-12-19 起由「我的秘书」账号服务提供，2026-12-25 owner 确认改由本仓库的登录服务提供，见 §7）、容量假设（百级注册用户，并发低于 50）、维护人（curry）。Region 为新加坡，由维护人确认。IaC 由 owner 2026-12-22 确认改为 CloudFormation（`add-site-deployment`，偏离原定 Terraform）。站点域名 `blog.curryxu.com`（owner 2026-12-22 确认）。月度成本上限 20 美元，只统计博客，按标签 `Project=curryxu-blog`（owner 2026-12-22 确认）。`curryxu.com` 单独建预算，上限 20 美元，按标签 `Project=curryxu-com`（`add-curryxu-com-deployment`，owner 2026-12-25 确认）。共用栈 `mysecretary-base` 的模板与脚本归本仓库、名字不改（`refactor-shared-infra-ownership`，owner 2026-12-26 批准）。博客相关的默认值现由 `blog` 仓库维护；Python 后端的规定已按 owner 决定删除（e2430）。

## 遗留事项（不影响本文件使用）
- **AI 供应商**：未定，由第一个使用 AI 的 change 决定（Amazon Bedrock 或第三方 API），并需同时考虑 prod.md 的合规遗留事项。
- **微信视频号发布能力**：能否由程序发布，需要先核实官方是否开放（BR-10）。核实前，不得为它开 change。
- **合规**：见 prod.md 的遗留事项。
- **账号注销与数据导出的对接**：BR-8 要求注销后 30 天内删除个人数据。注销通知发给秘书和博客，地址、受众和格式见 `docs/contracts/login.md` §10；本仓库的功能开始保存个人数据时接入该通知，本站如何导出与删除由那个 change 决定。
- **作者角色与 TOTP**：§7 的作者账号由谁认证、TOTP 由谁提供，由首个需要作者后台的 change 决定。
