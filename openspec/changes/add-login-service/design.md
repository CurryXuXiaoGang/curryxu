# Design

<!-- 这是 change 级的技术设计，不是项目设计基线 docs/baseline/design.md。 -->

## Context

动机与范围见 proposal.md，对外行为见 specs，接口约定见 `docs/contracts/login.md`（下称「约定」）。

- 仓库现有 `apps/web`（Next.js）与 `apps/api`（FastAPI，无业务接口）。本 change 不改它们。
- 「我的秘书」`backend/src/{auth,email,legal,i18n}`（NestJS 12 + TypeORM，`origin/main` `b7684e3`）的验证码、注册、登录、重置、限流、发信、多语言已在线上使用，是移植来源。它的令牌是 HS256、刷新令牌是 JWT、协议存数据库、表结构在测试里自动同步，这四处不照搬。
- 共用设施：RDS PostgreSQL 16.16、ALB、ECS 集群、SES。链路为 CloudFront → ALB → Fargate 任务。
- `make check` 同时被 `ci.yml` 和 `deploy.yml`（博客发布）调用。本 PR 合并前，curryxu 的 deploy 会先停用，博客改由 blog 仓库发布。

### 新增依赖

版本取秘书现用的主版本；体积是 npm 当前最新版的解包大小（2026-12-25 查询），只影响镜像，不影响任何网页首屏。

| 依赖 | 用途 | 许可证 | 解包大小 |
|---|---|---|---|
| `@nestjs/common`、`core`、`platform-express` 12 | 框架 | MIT | 0.6、1.0、0.1 MB |
| `@nestjs/jwt` 12、`schedule` 12、`throttler` 6、`typeorm` 12 | 签发令牌、定时清理、限流、ORM 接入 | MIT | 各 < 0.1 MB |
| `typeorm` 1、`pg` 8 | 数据访问与迁移 | MIT | 21.8、0.1 MB |
| `reflect-metadata`、`rxjs` 7 | 框架要求 | Apache-2.0 | 0.2、4.5 MB |
| `class-validator`、`class-transformer` | 请求体校验 | MIT | 5.3、0.8 MB |
| `@aws-sdk/client-sesv2` 3 | 发信 | Apache-2.0 | 2.1 MB |
| 开发期：`typescript` 6、`vitest` 4、`supertest`、`@testcontainers/postgresql`、`eslint`、`typescript-eslint`、`prettier` | 编译、测试、lint | MIT 或 Apache-2.0 | 不进镜像 |

不引入 `passport`：只有第 2 个 change 的 `legal/agree` 要校验访问令牌，直接用公钥验签。

### 拆分

约定里登录服务的全部内容超过 sdd-standard §2 的上限，拆成两个 change，依次做：

1. **add-login-service（本 change）**：工程、建表、验证码、注册、登录、重置、续期、退出、会话查询、公钥、协议查询、来源校验、限流、文档。
2. **add-login-consent-and-deletion**：`terms/agree`、`legal/agree`、`account/delete`、注销通知。

两个都完成后才能部署。下文 D10 是第 2 个 change 的方案，先写在这里供 G1 一起审。

## Goals / Non-Goals

**Goals:** 按约定实现本 change 的接口；秘书的账号能原样迁入；`make check` 覆盖 `apps/auth`。

**Non-Goals:** 网页、部署与 AWS 变更、搬账号脚本、协议新文案、第 2 个 change 的接口。

## Decisions

G1 之前没有任何一条经 owner 单独确认的，标「Agent 自定」；「人确认」指任务说明或约定里已经定下的。

**D1 用 NestJS 12 + TypeORM，从秘书移植代码和测试** —— 备选：Fastify 加手写 SQL；FastAPI 重写 —— 理由：行为已在线上验证，测试可一起搬 —— 来源：人确认（owner 2026-12-25 定 Node；NestJS 为任务建议，采纳）—— 依据：**偏离基线：arch.md §1 后端语言与框架**（本 change 修订）。

**D2 工程放 `apps/auth`，独立的 `package.json` 与锁文件；Node 26、pnpm 12.29.0、TypeScript `strict`、Vitest、ESLint + Prettier** —— 备选：照秘书用 Node 24、npm、oxlint、`strict: false`；建根级 pnpm workspace —— 理由：与本仓库基线一致；不建 workspace 就不会动 `apps/web`。移植时补齐类型，不放松检查 —— 来源：Agent 自定 —— 依据：arch.md §1、§4。

**D3 分层 `controllers → services → repositories`；手写 SQL 只出现在 `*.repository.ts`** —— 备选：照秘书在 service 里写 SQL —— 理由：符合 §3。service 可以直接用 ORM 的实体仓库做简单读写 —— 来源：Agent 自定 —— 依据：arch.md §3。

**D4 表结构只由显式迁移建立，`synchronize` 恒为 false；迁移是独立命令 `node dist/migrate.js`** —— 备选：启动时自动迁移 —— 理由：§8 要求迁移先于应用部署；两个任务并存时启动迁移会竞争。测试也跑同一套迁移 —— 来源：人确认（任务建议「只用显式迁移」）；独立命令为 Agent 自定 —— 依据：arch.md §8。

表：`users`（约定 §12 原样）；`auth_verification_codes`（秘书结构加 `updated_at`）；`auth_sessions`（`id`、`user_id` 外键级联删除并建索引、`token_hash char(64)` 唯一、`expires_at`、`created_at`、`updated_at`）；`auth_email_quota`（`id`、`created_at`、`updated_at`，见 D17）。

**D5 刷新令牌是 32 字节随机数（base64url），库里存 SHA-256；续期原地更新 `expires_at`** —— 备选：秘书的 JWT 刷新令牌 —— 理由：约定 §5。重置密码删除该账号全部会话行，代替按时间比较的撤销 —— 来源：人确认（约定）；删行为 Agent 自定 —— 依据：arch.md §7。

**D6 「我的秘书」邮件改署名 curryxu.com；发信失败日志只记错误类型与 SES 请求号** —— 备选：照搬 —— 理由：任务建议，采纳；SES 的错误文字可能带收件地址 —— 来源：人确认（任务建议）—— 依据：prod.md BR-9。

**D7 协议四份 HTML 原样放进 `apps/auth/src/legal/content/`，版本号常量沿用 `2026-12-23`，不建协议表** —— 备选：照秘书存库 —— 理由：约定 §9 要求放代码里；接口按 `Accept-Language` 返回中文或英文，默认中文（约定 §9）。沿用版本号，迁入账号不必重新同意。换共用版文案时必须升版本号 —— 来源：存放方式人确认（约定 §9）；版本号为 Agent 自定。

**D8 访客地址取 `X-Forwarded-For` 右数第二项；绕过 CloudFront 的请求在 ALB 和登录服务两层都拒绝** —— 备选：固定 `trust proxy` 跳数；只靠 ALB 规则（规则一旦配错，右数第二项就是访客自己写的值，而且服务里测不到）；ALB 安全组只放 CloudFront 网段（ALB 与秘书共用，秘书是直连，做不到） ——
做法：CloudFront 给回源请求加固定头 `X-Origin-Verify: <密钥>`（覆盖访客自带的同名头）。ALB 只转发带该头的请求；服务端再用定长比较核对 `AUTH_ORIGIN_SECRETS`（可配多个，便于轮换），不符返回 403，`/healthz`、`/readyz` 除外。通过后链路是 `[访客自带…, 访客地址, CloudFront 节点]`，取倒数第二项，按秘书现用的方法归一化（IPv6 按网段）；项数不足时退回实际连接地址。本机不配密钥，直接用连接地址。不使用 Express 的 `trust proxy`。限流用内存计数：单任务即可，发布时新旧并存的几分钟额度翻倍。秘书的 `x-service-key` 通道不移植，没有使用方了。
来源：取哪一项和拒绝直连为人确认（约定 §11）；服务端也核对密钥为 Agent 自定 —— 依据：arch.md §7。CloudFront 与 ALB 追加该请求头的行为见 AWS 文档 RequestAndResponseBehaviorCustomOrigin。
补充：`AUTH_ORIGIN_SECRETS` 的多个值用英文逗号分隔，每个值去掉首尾空白，忽略空项；生产环境一个有效值都没有时拒绝启动，错误只指出变量名、不含值 —— 来源：协调者 2026-12-25。

**D9 签名密钥从环境变量加载（由 Secrets Manager 注入）** ——
- `AUTH_SIGNING_PRIVATE_KEY`：PKCS#8 PEM，RSA 2048，用于签名；
- `AUTH_EXTRA_PUBLIC_KEYS`：零个或多个公钥 PEM，只用于发布和校验；
- `kid` 取公钥的 JWK 指纹（RFC 7638），不手工配置。

更换分三次部署：① 把新公钥加进 `AUTH_EXTRA_PUBLIC_KEYS`，仍用旧私钥签；② 新私钥签名，旧公钥挪到 `EXTRA`；③ 至少 15 分钟 30 秒后删掉旧公钥。先公开后启用，滚动发布期间新旧任务的公钥集合都认得在用的 `kid`。私钥泄露时直接换掉、不保留旧公钥，代价是现有访问令牌立刻失效（刷新令牌不受影响）。
测试在进程内现生成密钥对；本地（`APP_ENV=local`）未配置时启动时生成临时密钥并告警；生产缺失则拒绝启动。仓库里不放任何密钥。
备选：KMS 非对称签名（每次签发调一次 AWS，有费用，本地要假实现）；固定 `kid` —— 来源：Agent 自定 —— 依据：arch.md §7「密钥放 Secrets Manager」。

**D10（第 2 个 change）注销通知用数据库发件箱** —— 备选：SQS 加死信队列（多一个队列和权限，且删库与投递仍不在一个事务里）；请求里同步调用 ——
- 删账号、会话、验证码与插入 `account_events`（`id` 即 `jti`、`user_id`、`type`、`target`、`attempts`、`next_attempt_at`、`delivered_at`）在**同一个事务**里；
- 进程内定时扫描未送达行，`FOR UPDATE SKIP LOCKED` 领取，每次用同一把 RS256 私钥重新签名（头带 `kid`，公钥在同一个 JWKS），通知地址从秘书的地址得出（`AUTH_SECRETARY_ORIGIN` 加 `/api/internal/account-events`，不另设配置项），超时 5 秒；启动时立即扫一次，所以重启后接着试；
- 非 2xx 按 30 秒起翻倍退避，最长 1 小时，**不放弃**；
- 事件超过 1 小时仍未送达时，每次失败写一条 `event=account_event_stuck` 的错误日志；部署 change 配 CloudWatch 指标过滤器与告警，经 SNS 发邮件给 owner。

来源：可靠性要求人确认（约定 §10），做法 Agent 自定 —— 依据：**偏离基线：arch.md §3「任务经 SQS、重试至多 3 次进死信队列」、BR-12 同义条款**，owner 已批准（2026-12-25）。

**D11 来源校验先于限流；是否为 App 只看 `X-Client` 是否等于 `app`** —— 理由：名单外页面的请求若先计数，能耗掉受害者的额度 —— 来源：Agent 自定。限流数字与算法为人确认（约定 §11）。

**D12 错误体统一由一个异常过滤器生成** —— 限流提示「请求太频繁，请稍后再试」带 `retryAfterSeconds`（约定 §11，人确认），英文「Too many requests. Please try again later.」为 Agent 自定。另外新增文案：请求格式错「请求格式不正确」/「Invalid request」；内部错误「服务暂时不可用，请稍后再试」/「Something went wrong. Please try again later.」；另有注册缺协议版本「请先阅读并同意最新版用户协议」/「Please read and agree to the latest Terms of Service.」，来源校验失败「没有权限」/「Not allowed」 —— 来源：Agent 自定。

**D13 站点地址由四项配置决定，不按环境写死** —— `AUTH_SITE_ORIGIN`、`AUTH_SECRETARY_ORIGIN`、`AUTH_BLOG_ORIGIN`、`AUTH_COOKIE_DOMAIN`（本机留空）。`iss`、来源名单、跨域、注销通知地址从前三项得出；`cx_access` 的 `Domain` 取第四项；`Secure` 看自己的地址是否 `https`。`next` 由网页校验，服务端不处理。`APP_ENV` 只决定启动检查的松紧（能否缺密钥、用假发信、用 `http`），不改变接口行为，未设置按 `production` 处理。`make auth-dev` 默认：监听 4000，三个地址为 `http://localhost:5174`、`:5173`、`:3001`。自己的地址是主页的地址而不是 4000 端口，因为主页把 `/api` 转给登录服务；秘书和博客取公钥、续期都经过主页的开发服务器，联调时要先启动主页（约定 §14） —— 来源：四项配置与线上检查为人确认（约定 §14）；变量名与 `APP_ENV` 的用法为 Agent 自定 —— 依据：arch.md §4「配置只来自环境变量」。

**D14 集成测试用 testcontainers 起 `postgres:16.16`；起不来就失败，不跳过** —— 备选：秘书的做法（连不上跳过）；沿用仓库的 18 —— 理由：和生产同版本；跳过会让绿灯失真。本地 `make auth-dev` 复用 compose 里的 PostgreSQL 18 —— 来源：Agent 自定 —— 依据：arch.md §5。

**D15 已封禁账号的状态沿用 `status <> 1` 判断；「需同意协议」按请求类型判断，不给会话记客户端类型** —— 理由：网页令牌在 Cookie 里、App 令牌在请求体里，请求类型已经足够 —— 来源：Agent 自定。

**D16 只在 `ci.yml` 增加安装 `apps/auth` 依赖的步骤，不改 `deploy.yml`** —— 备选：两个工作流都加 —— 理由：本 PR 合并前 curryxu 的 deploy 会先停用，博客改由 blog 仓库发布 —— 来源：人确认（评审意见，2026-12-25）。

**D17 全站发信上限用数据库计数** —— 备选：内存计数（重启清零）；数验证码表（第 2 个 change 注销账号会删验证码行，计数会变小） —— 做法：`auth_email_quota` 只记受理时间，不存邮箱。发信前在一个事务里取事务级建议锁、数过去 24 小时的行、未到 `AUTH_EMAIL_DAILY_LIMIT`（默认 200，须为正整数）才插入一行，所以并发也不会超；发信失败删掉这一行；进程中途退出则多计一次。检查排在查账号之前。未注册邮箱的重置请求不发邮件但同样计数，否则能靠剩余额度的变化猜出邮箱是否注册，代价是实际发出的邮件可能少于上限。过期行随验证码的每日清理删除 —— 来源：上限、默认值、503 与结果一致为人确认（约定 §11）；做法为 Agent 自定 —— 依据：prod.md BR-11。

**D18 写实施计划时补充的做法** —— 均不改变 specs 的行为 —— 来源：Agent 自定 —— 依据：arch.md §2、§5、§7。
- 本机 `make auth-dev` 在 compose 的 PostgreSQL 里另建库 `curryxu_auth`：`apps/api` 的历史迁移也建过 `users` 表，共用库会让两边的迁移互相撞表。
- 同一邮箱同一用途的发码请求在进程内串行，避免并发请求一起通过 60 秒与每小时检查（单任务部署，见 D8）。
- D17 占下的额度行，请求最终没有受理时（409、429、发信失败）都删掉。
- 启动时数据库连不上不退出：后台重试连接，期间 `/healthz` 为 200、`/readyz` 为 503。
- 会话接口的 `user.id` 是字符串（和秘书现在一样，也和 `sub` 一致）。
- 框架自己抛出的其他 4xx（含不存在的接口）保留状态码，提示用「请求格式不正确」。
- 来源校验与回源密钥核对按「默认拒绝」实现：回源密钥只对 `/healthz`、`/readyz` 放行；路径大小写与结尾斜杠不影响判定。
- `ci.yml` 另对 `apps/auth` 跑 `pnpm audit`（arch.md §5、§7）。

**D19 过期数据每天清理** —— 每天 3 点删掉创建超过 24 小时的验证码记录和发信时间记录，以及 `expires_at` 早于当前时间的会话行；隐私政策要写明这些数据保存多久，所以列为 `auth-service` 的需求 —— 来源：协调者 2026-12-25。

### 需要部署 change 提供的东西

1. RDS：库 `curryxu`、账号 `curryxu_app`（**库的所有者须设成 `curryxu_app`**，约定 §12）、密钥 `curryxu/db`；安全组放行任务到 RDS。
2. 环境变量：`APP_ENV=production`、`PORT`、`AUTH_SITE_ORIGIN=https://curryxu.com`、`AUTH_SECRETARY_ORIGIN=https://mysecretary.curryxu.com`、`AUTH_BLOG_ORIGIN=https://blog.curryxu.com`、`AUTH_COOKIE_DOMAIN=curryxu.com`、`DB_HOST`、`DB_PORT`、`DB_NAME`、`DB_USER`、`DB_PASSWORD`、`EMAIL_PROVIDER=ses`、`SES_REGION`、`SES_FROM_ADDRESS`、`AUTH_EMAIL_DAILY_LIMIT`（可不设，默认 200）；密钥注入 `AUTH_SIGNING_PRIVATE_KEY`、`AUTH_EXTRA_PUBLIC_KEYS`、`AUTH_CODE_HMAC_SECRET`（至少 32 字符）、`AUTH_ORIGIN_SECRETS`。RDS 根证书已打进镜像。
3. ECS：ARM64 Fargate，期望 1 个任务；健康检查 `/healthz`；任务安全组只放行 ALB；发布前跑一次 `node dist/migrate.js`。
4. CloudFront：`/api/*` 经 HTTPS 回源共用 ALB，**不缓存**，转发全部请求头（含 `Host` 和 `Authorization`）、Cookie 和查询参数，允许全部方法；回源时带保密请求头 `X-Origin-Verify`；HSTS。
5. ALB：只把 Host 为 `curryxu.com` **且带正确保密头**的请求转给登录服务；Host 为 `curryxu.com` 但不带的返回 403（另设一条固定响应规则），**不能落到默认规则**，默认规则指向秘书。`X-Forwarded-For` 保持默认的追加模式。
6. 证书：ALB 需要 ap-southeast-1 的 `curryxu.com` 证书；现有的那张在 us-east-1，只能给 CloudFront 用。
7. IAM：任务角色只给 `ses:SendEmail`（限发件身份）；SES 发件身份覆盖 `SES_FROM_ADDRESS`。
8. 日志组与保留期；告警（健康检查、5xx、`account_event_stuck`）；费用标签与预算。
9. ECR 仓库与发布流程。

### 约定逐节覆盖

需求名不带前缀的在本 change 的 `auth-service`；「协议」指 `legal-documents`；【2】指第 2 个 change 计划新增的需求。

| 约定 | 覆盖 |
|---|---|
| §1 分工 | 访问令牌的格式、公开签名公钥、账号表接收迁入的账号；网页归 add-home-site |
| §2 两种客户端 | 两种客户端的令牌传递 |
| §3 接口 | 发码：发送邮箱验证码；register：邮箱验证码注册；login：邮箱密码登录；reset：用验证码重置密码；refresh：会话续期；logout：退出登录；session：查询当前会话状态；jwks：公开签名公钥；legal GET：协议·获取协议全文、查询协议当前版本；terms/agree、legal/agree、account/delete：【2】网页确认新版协议、App 确认新版协议、注销账号 |
| §4 访问令牌 | 访问令牌的格式、公开签名公钥、启动时校验密钥与配置；校验方规则归秘书与博客；「不能用来注销」→【2】注销账号 |
| §5 会话 | 会话续期、退出登录、用验证码重置密码；已注销 →【2】注销账号 |
| §6 Cookie | 网页会话 Cookie 的属性 |
| §7 来源与跨域 | 网页写请求的来源校验、跨域访问只开放给续期与退出（`account/delete` 的两项 →【2】） |
| §8 登录跳转 | 查询当前会话状态、会话续期；跳转与 `next` 校验归 add-home-site |
| §9 协议 | 协议·两条、邮箱验证码注册、注册输入校验、邮箱密码登录；重新确认 →【2】 |
| §10 注销 | 【2】注销账号、注销通知不丢失、通知令牌与访问令牌互不通用、通知长期失败可见 |
| §11 错误与限制 | 错误格式与语言、验证码的有效期与发送次数限制、全站发信总量上限、连续输错密码后锁定、按访客地址限流、按 CloudFront 记录的地址识别访客、拒绝绕过 CloudFront 的请求、注册输入校验、响应不缓存；CloudFront 转发归部署 change |
| §12 数据库 | 账号表接收迁入的账号 |
| §13 上线顺序 | 无运行时行为；部署 change 执行 |
| §14 本机联调 | 启动时校验密钥与配置、网页会话 Cookie 的属性、网页写请求的来源校验、访问令牌的格式；秘书、博客、主页的配置归各自项目 |

约定之外的工程需求：邮件发送失败可立即重试、日志不含敏感信息、健康检查。

### arch.md 的修订（本 change 内改，owner 已于 2026-12-25 批准）

只改后端、数据库、账号条款：§1 增加登录服务的技术栈行，数据库改为共用实例 PostgreSQL 16.16，AWS 表的计算、邮件、数据库行；§2 命令表纳入 `apps/auth`，新增 `make auth-migrate`、`make auth-dev`；§3 写明登录服务是独立部署的例外、目录与分层、`/api` 路径与 `{statusCode,message}` 错误格式、用户编号可出现在令牌与会话接口、`users` 与验证码表不适用 `user_id` 登记制；§4 密码与日志、Node 配置校验；§5 测试位置；§7 账号与 CORS；遗留事项里两条账号项。前端条款、`prod.md`、`design.md` 归 add-home-site。

## Baseline Compliance

owner 于 2026-12-25 批准了本设计列出的每一处偏离基线（下表与 Decisions，含 D10）。

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch §1 Python/FastAPI、SQLAlchemy/Alembic | NestJS、TypeORM、TypeORM 迁移 | 偏离：owner 定 Node（D1），修订基线 |
| arch §1 PostgreSQL 18 | 16.16 共用实例 | 偏离：owner 定（省钱） |
| arch §1 SES 暂无使用方 | 登录服务启用 | 修订该行；退信与投诉监控由部署 change 接 |
| arch §2 绿灯 = `make check` | 纳入 `apps/auth` 的 lint、类型、测试、构建 | 否 |
| arch §3 模块化单体、不拆微服务 | 单独的 Fargate 任务 | 偏离：owner 定（解耦） |
| arch §3 分层 | D3 | 否 |
| arch §3 个人数据表须有 `user_id` | `auth_sessions` 有；`users` 以 `id` 为账号本身；验证码表按邮箱（账号可能还不存在）；`auth_email_quota` 不含个人数据 | 偏离：后两张表（D4），修订基线写明 |
| arch §3 `/api/v1/`、problem+json | `/api/auth`、`/api/legal`，`{statusCode,message}` | 偏离：约定 §3、§11 |
| arch §3 不暴露自增 id | `sub` 与 `user.id` 是自增编号 | 偏离：约定 §4、§12（保留秘书老编号） |
| arch §3 `snake_case`、`timestamptz`、`created_at`/`updated_at`、外键索引、迁移兼容 | D4；全是新表 | 否 |
| arch §4 不存密码 | 只存 scrypt 摘要 | 偏离：登录服务就是账号的所在地，修订基线 |
| arch §4 结构化日志与脱敏、外部调用设超时 | specs「日志不含敏感信息」；发信超时 10 秒 | 本地假发信会打印验证码与邮箱（生产拒绝启用） |
| arch §5 测试分层、真实 PostgreSQL | `apps/auth/test/{unit,integration}`（D14） | 否 |
| arch §6 容量并发低于 50 | 单任务、内存限流 | 否 |
| arch §7 账号由秘书提供 | 改由登录服务提供 | 偏离：owner 定，修订基线 |
| arch §7 作者须启用 TOTP | 约定没有，本 change 不做（目前无作者后台） | 偏离：已批准（owner 2026-12-25），等有了作者后台再做 |
| arch §7 CORS 只允许本站 | 只放行配置的三个站地址（D13） | 否 |
| arch §8 `/healthz`、`/readyz`、迁移先于部署 | specs「健康检查」、D4 | 否 |
| arch §9、§10 | `apps/auth` 的 tsconfig、lint、测试排除清单照 §9；影响清单见 proposal | 否 |
| prod §1 不做多语言 | 接口提示与协议有中英文 | 偏离：约定 §11 要求与秘书 App 一致 |
| prod §3 新能力登记进能力地图 | 本 change 不改 `prod.md`（该文件由 add-home-site 修改） | 偏离：须请 add-home-site 一并登记 `auth-service`、`legal-documents`，它目前的计划里还没有。已批准（owner 2026-12-25） |
| prod BR-5 消毒 | 协议 HTML 是仓库内的固定文本，非用户内容 | 否 |
| prod BR-7、BR-9 | 会话接口只返回本人资料；只收邮箱与昵称 | 否 |
| prod BR-8、AC-5 导出与删除 | 删除在第 2 个 change；约定没有导出接口 | 偏离：沿用 owner 此前「导出先不做」的决定（add-account-deletion，2026-12-22），已批准：数据导出先不做（owner 2026-12-25） |
| prod BR-11、AC-4 有成本功能须有上限 | 按邮箱、按地址限制，加全站每 24 小时上限（D17） | 否（已满足）；默认 200 封已批准（owner 2026-12-25） |
| prod AC-1、AC-6 | 不展示内容，无页面 | 不适用 |
| prod AC-2 | 需要登录的只有会话查询（未登录得 `anonymous`）；他人数据无法按编号访问 | 否 |
| prod AC-3 | specs「邮件发送失败可立即重试」 | 否 |

## Risks / Trade-offs

- [第 2 个 change 之前，旧版协议账号的网页登录停在 `terms_required`] → 两个 change 都完成才部署；迁入账号版本号一致。
- [协议原文仍写「我的秘书」] → 任务要求原样放入；上线前换共用版并升版本号。
- [有人故意用完当天 200 封，别人 24 小时内收不到验证码] → 按地址和邮箱的限制抬高成本；上限可配置。
- [deploy 停用期结束后若重新启用 curryxu 的 `deploy.yml`，它的 `make check` 会因缺 `apps/auth` 依赖而失败] → 重新启用前先补安装步骤。
- [内存限流在重启后清零] → 验证码次数与锁定计数在数据库里，不受影响。
- [移植代码在 `strict` 下需要改类型] → 行为由移植来的测试守住。

## Migration Plan

全是新接口和新表，没有已部署的版本。回滚即不部署；迁移只建表。

## Test Strategy

- **单元**（`apps/auth/test/unit/`）：密码规则与哈希、语言与文案、访客地址解析、Cookie 属性、JWK 与 `kid`、配置校验、来源名单与四项地址配置、发信器、日志脱敏。
- **集成**（`apps/auth/test/integration/`，testcontainers `postgres:16.16`，supertest 走完整 HTTP，时钟可控，发信用假实现）：`specs/` 里每个 Scenario 至少一个，测试名含 Requirement 与 Scenario 名。
- **产物**：`make build` 构建镜像；一个脚本检查镜像里有协议文件和 RDS 根证书、没有 `.env`、私钥与源码。
- 没有界面，不加 e2e。移植来源的测试逐文件搬到对应层，改掉依赖自动同步建表和跳过的部分。

## Open Questions

无。原先需要 owner 确认的项已于 2026-12-25 全部批准。
