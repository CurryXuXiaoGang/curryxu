# 基线与 CLAUDE.md：逐处改前、改后

按 `301bfce`（PR 27、31、36、34 都已合并）上的文字核对过。「…」表示该行其余文字不动。三份基线的版本号各加一档并写实施日期（prod v1.1→v1.2，arch v1.6→v1.7，design v1.3→v1.4）。今天合并新增的句子（arch.md §1 CDN 行的 `/daily/*`、design.md §5 导航的「每日 AI 新闻」、prod.md 的 `daily-news` 行）都保留。

**第 2 个回答带来的改动**（owner 2026-12-29，e2430：Python 后端的规定一起删掉）。下面各条是比他看过的那份多删的内容，arch.md 表里标「答2」。`prod.md` 和 `design.md` 没有因此改动。

1. 页头技术栈里的 Python FastAPI；§1 开头的 `uv.lock`。
2. §1 后端语言、后端框架、数据访问、依赖与环境四行；登录服务行的「其余后端仍按上面的 Python 栈」。
3. §1 计算行的 api 与 worker；任务队列行的「交给 worker」。
4. §2 开头的「后端」。
5. §3 后端段：目录 `core/content/tools`、依赖方向、模块内分层、「API 与 worker」、「任务」机制里的 worker；个人数据规则里讲 `apps/api` 库的一条。
6. §4 Python 整段（仍在用的两条挪到别处，见表）。
7. §5 后端单元、后端集成、任务与集成三行；安全行的 `pip-audit`。
8. §7「后端日后如需识别登录用户」一句。
9. §8 日志里的 worker；健康检查里的「API」（改为登录服务）。
10. 遗留事项「后端识别登录用户」整条。

另有四处和 Python 无关的规定保留，见文末。

## docs/baseline/prod.md（维护人 owner）

| 位置 | 改前 | 改后 |
|---|---|---|
| §1 第一句 | `blog.curryxu.com`（博客，公开阅读） | `blog.curryxu.com`（博客，公开阅读，代码在另一个仓库 `CurryXuXiaoGang/blog`） |
| §3 能力表之前 | 无 | 加一句：「除 `daily-news` 外，内容站各能力在 `blog` 仓库维护，这里只作命名参考，本仓库没有对应主规格。」 |
| §3 `site-deployment` 行 | 整行 | 删 |
| §3 `curryxu-com-deployment` 行 | 手动发布与回滚、切换与回退、密钥更换 | 手动发布与回滚、密钥更换 |
| §3 `account` 行 | 整行 | 删 |

## docs/baseline/arch.md

| 位置 | 改前 | 改后 |
|---|---|---|
| 页头（答2） | 技术栈：React + Python FastAPI + PostgreSQL + AWS；登录服务用 Node（NestJS） | 技术栈：React + PostgreSQL + AWS；登录服务用 Node（NestJS） |
| §1 开头（答2） | 锁文件为准（`pnpm-lock.yaml`、`uv.lock`） | 锁文件为准（`pnpm-lock.yaml`） |
| §1 前端应用框架行 | Next.js … 适用于 `apps/web`（博客） | 删整行 |
| §1 后端语言、后端框架、数据访问、依赖与环境（答2） | 四行 | 删 |
| §1 数据库行 | 本机 compose 仍是 18（`make dev`、`make auth-dev`） | …（`make auth-dev`） |
| §1 登录服务语言与框架行（答2） | 只用于登录服务；其余后端仍按上面的 Python 栈 | 只用于登录服务 |
| §1 CDN 行 | …**当前（`add-site-deployment`）暂不前置 CloudFront，直连共用 ALB，…首个有可缓存内容的 change 引入**。 | 删去这段（它说的是博客），其余保留 |
| §1 域名行 | 当前站点域名 `blog.curryxu.com` | 当前站点域名 `curryxu.com` |
| §1 计算行（答2） | web、api、worker 三个服务，前置 ALB；api 与 worker 用同一份代码…另有登录服务 auth（…） | ECS on Fargate，前置 ALB；本仓库只部署登录服务 auth（独立的 ARM64 Fargate 任务，起步 1 个任务），与「我的秘书」共用 ALB 与集群（`mysecretary`）。其余关于共用模板、监听器的文字不动 |
| §1 任务队列行（答2） | 长任务与重计算经队列交给 worker | 长任务与重计算经队列处理 |
| §1 邮件行 | 博客后端不发邮件。 | 删这一句 |
| §1 密钥与配置行 | **当前（`add-site-deployment`）非敏感配置写在 ECS 任务定义…** | 当前非敏感配置写在 ECS 任务定义的环境变量里（偏离记录保留） |
| §1 基础设施即代码行 | 脚本放 `deploy/`，幂等。`curryxu.com` 的模板与脚本放 `infra/` | 脚本放 `infra/`，幂等（Terraform 改 CloudFormation 的批准记录保留） |
| §1 CI/CD 行 | 发布须 `production` Environment 手动批准。`curryxu.com` 改为只能手动触发…偏离本条 | 发布只能手动触发（`workflow_dispatch`），OIDC 角色限定 `main` 分支（owner 2026-12-25 批准） |
| §2 开头（答2） | 内部分别调用前端、后端和登录服务的工具 | 内部分别调用前端和登录服务的工具 |
| §2 全量检查行 | `api-contract` + … + `deploy-check` + `infra-check`（含接口契约一致性检查与…） | `lint` + `typecheck` + `test` + `build` + `auth-image-check` + `infra-check`（含 CloudFormation 离线检查；不含 e2e） |
| §2 全量测试、类型检查、lint、构建行 | 后端 …、`apps/web` … | 只写 `apps/home` 与 `apps/auth`；构建行去掉后端镜像和站点镜像 |
| §2 `make deploy-check` 行 | 整行 | 删 |
| §2 端到端行 | 依次跑 `apps/web` 与 `apps/home`，`E2E_APP=…`；…独立 compose 项目… | `scripts/e2e.sh`：跑 `apps/home`，不起 compose（Playwright 用构建产物起 HTTPS 假站点，端口 3443）；`E2E_ARGS` 可传单个用例路径 |
| §2 本地运行、数据库迁移、接口客户端、接口契约四行 | 整行 | 删 |
| §2「接口契约一致性检查」要点 | 整条 | 删 |
| §2 单个测试表 | 后端行；`apps/web` 的单测与端到端写法 | 删后端行和 web 写法；端到端只留 `make e2e E2E_ARGS="e2e/<文件>.spec.ts"` |
| §2 前置表 Docker 行 | `make dev`、`make e2e`、`make build`（后端镜像）、`make test` 均需要 | `make auth-dev`、`make build`、`make test`、`make check` 需要 |
| §2 前置表 pnpm 行 | 见 `apps/web/package.json` | 见 `apps/home/package.json` |
| §2 前置表 uv 行 | Python 3.14 由 uv 按 `apps/api/.python-version` 自动安装 | `make infra-check` 用它跑基础设施离线检查（不是后端，保留） |
| §2 默认端口段 | PostgreSQL 5432，API 8000，前端 3000，登录服务 4000；…`make dev`；e2e 端口 5532、8100、3100 | PostgreSQL 5432，登录服务 4000；冲突时 `POSTGRES_PORT=5433 make auth-dev`。`make e2e` 用 3443 |
| §2 落地状态后的引用段 | `add-site-deployment`…（站点 `blog.curryxu.com`；api 与 worker 待首个需要它们的 change） | 落地状态保留（历史记录）；引用段删「api 与 worker 待…」，末尾加「旧博客代码已删除（`remove-old-blog-code`）」 |
| §3 目录树 | `apps/web/`、`apps/api/`（含子项）、`deploy/`；`scripts/` 契约检查、dev 与 e2e | 删这几行；`scripts/` 写「工具链检查、本地联调与 e2e」 |
| §3 开头 | **模块化单体**：一个代码库、一份后端代码…唯一例外是登录服务 | **模块化单体**：一个代码库，按模块划分边界；不拆微服务。唯一例外是登录服务…（原则保留，见文末第 4 处） |
| §3 后端段：目录块、依赖方向、模块内分层、API 与 worker（答2） | 整段 | 删 |
| §3 登录服务 | 不与 `apps/api`、`apps/web` 互相导入 | 不与其他应用互相导入 |
| §3「`core` 里的统一机制」（答2，只改字样） | `core` 里的统一机制（所有模块必须使用，不得各写各的）；任务经 SQS 交给 worker | 现在没有代码用到，首个需要它的 change 照此实现。统一机制（所有模块必须使用，不得各写各的）；任务经 SQS 处理。四条机制原文保留（见文末第 3 处） |
| §3 个人数据规则（答2） | 博客后端（`apps/api`）的库没有 users 表，user_id 指…不建外键 | 删这一条。`user_id`、登记制和登录服务各条不动 |
| §3 前端（`apps/web/src/`）段三条 | 整段 | 删 |
| §3 接口约定 | **接口约定** | 标题下加「现在没有代码用到，首个需要它的 change 照此实现。」条文原文保留，登录服务例外那条不动（见文末第 1 处） |
| §3 数据库约定迁移条 | 迁移用 Alembic（登录服务用 TypeORM 迁移） | 迁移用 TypeORM 迁移 |
| §4 Python（答2） | 整段 | 删。仍在用的两条挪走：「所有外部调用（HTTP、AI、邮件）必须设置超时」挪到「通用」；「账号密码由登录服务负责，只存 scrypt 摘要」挪到「登录服务」。密钥不进代码与镜像、参数化查询在 §7 已有；日志脱敏在「登录服务」已有 |
| §5 后端单元、后端集成、任务与集成三行（答2） | 三行 | 删。下面「不 mock 数据库」「权限与隔离必测」两条保留 |
| §5 端到端、可访问性行 | `apps/web/e2e/` | `apps/home/e2e/` |
| §5 产物检查行 | RSS、sitemap 的有效性；草稿不泄漏…；接口契约一致 | 删整行 |
| §5 安全行（答2） | pip-audit、`pnpm audit`、gitleaks | `pnpm audit`、gitleaks |
| §6 首屏 JS 行 | 文章页与 curryxu.com 页面 | curryxu.com 页面 |
| §7 账号条（末句答2） | 博客后端不存账号与密码…以下是站点现状…后端日后如需识别登录用户…并回填本节 | 只留第一句，并去掉「博客后端不存账号与密码、不发验证邮件、不签发令牌」；其余到段末全删 |
| §8 发布 | 博客已迁到仓库…`deploy.yml` 已在 GitHub 上停用… | PR 必须通过 `make check`。合并后不自动发布，只由 owner 手动触发（其余同现文）。删去 `add-site-deployment` 尾句 |
| §8 回滚 | `deploy/rollback.sh <标签>`，…重新部署 app 栈 | 用发布工作流的 `rollback-auth`、`rollback-web`；数据库按「扩展 / 收缩」设计 |
| §8 日志（答2） | 应用与 worker 输出… | 应用输出… |
| §8 健康检查（答2） | API 提供 `/healthz` 与 `/readyz` | 登录服务提供 `/healthz`（存活）与 `/readyz`（含数据库连通） |
| 已确认的默认值 | 原文 | 历史记录不改写，末尾加「博客相关的默认值现由 `blog` 仓库维护；Python 后端的规定已按 owner 决定删除（e2430）」 |
| 遗留事项「后端识别登录用户」（答2） | 整条 | 删 |
| 遗留事项「账号注销与数据导出的对接」 | 博客开始保存个人数据时接入该通知… | 本仓库的功能开始保存个人数据时接入该通知… |

## docs/baseline/design.md

| 位置 | 改前 | 改后 |
|---|---|---|
| §1 之前 | 无 | 加一句：「博客的界面在 `blog` 仓库维护；下文文章类组件条款供参照。」 |
| §2.1 唯一真源 | `apps/web/src/styles/tokens.css`（…）。`apps/home/src/styles/tokens.css` 同为真源，与博客那份保持一致。 | `apps/home/src/styles/tokens.css`。文件头保留 open-design 来源与 Apache-2.0 归属，注明色值取自 `app_theme.dart` |
| §5 顶部导航行 | 博客：站名、首页、标签…账号入口。curryxu.com：… | 只留 curryxu.com 部分 |
| §5 页脚行 | 博客：版权、订阅链接、回到顶部。curryxu.com：… | 只留 curryxu.com 部分 |
| 遗留事项「令牌文件」 | `apps/web/…` 由 `update-site-visual-style` 重写…两个契约测试守住它 | 路径改为 `apps/home/src/styles/`，两个测试同名 |

## CLAUDE.md

| 位置 | 改前 | 改后 |
|---|---|---|
| 第 3 行 | curry 的个人博客。 | curry 的个人网站 `curryxu.com`：主页与登录服务。 |
| 硬性规则 5 | openspec/specs/ 只能经 /openspec-archive-change 更新，禁止手改。归档必须用技能，不用 `openspec archive` CLI。 | openspec/specs/ 只能经 /openspec-archive-change 更新，禁止手改；例外：已有能力的 Purpose 可以直接改主规格（归档会忽略 delta 里的 Purpose，见 openspec/schemas/team-sdd/schema.yaml 的 specs 指引）。归档必须用技能，不用 `openspec archive` CLI。 |

## 另外两处（不是基线）

| 文件 | 改前 | 改后 |
|---|---|---|
| `openspec/config.yaml` context | 项目：curryxu —— curry 的个人博客 | 项目：curryxu —— curry 的个人网站（主页与账号登录） |
| `README.md` | 博客的本地开发、命令、部署 | 主页与登录服务的说明（`make check`、`make e2e`、`make auth-dev`，发布见 `infra/README.md`）；SDD 标记段不动 |

## 保留的四处

来源：协调者定。依据：owner 的回答（e2430）只说「Python 后端的规定」，这四处和 Python 无关，不替他扩大范围。原文保留，只去掉「后端」「worker」「core」这类指向旧代码的字样（见上表）。

1. **接口约定**（§3）：`/api/v1` 路径分层、RFC 9457 错误格式、分页参数、缓存头、长任务返回 202、「OpenAPI 是契约」；连带 §6「公开读接口 p95」、§10「接口契约」。
2. **队列和长任务**：§1 任务队列行、§6「长任务提交响应」「任务失败处理」、§8 队列积压告警、§10「任务与队列」（BR-12）。
3. **四个统一机制**（§3：用量、任务、集成适配层、AI 网关层），以及 §1「所有 AI 调用必须经 §3 的统一 AI 网关层」（BR-10 至 BR-12）。
4. **模块化单体**：按模块划分边界，不拆微服务。
