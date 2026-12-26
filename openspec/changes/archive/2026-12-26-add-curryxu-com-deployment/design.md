# Design

<!-- 这是 change 级的技术设计，不是项目设计基线 docs/baseline/design.md。 -->

## Context

动机见 proposal.md。上游：`add-login-service` 的 design「需要部署 change 提供的东西」、`add-home-site` 的 design「给部署 change 的约束」、登录接口约定（下称「约定」）。三者合并前本 change 不能实施完（需要 `apps/auth`、`apps/home`）。两个上游 change 现已合并并归档，它们的 design 在 `openspec/changes/archive/2026-12-25-add-login-service/`、`openspec/changes/archive/2026-12-25-add-home-site/`。

2026-12-25 只读查询到的现状（区域 ap-southeast-1）：

- 共用 ALB `mysecretary-alb`：443 默认动作转给秘书，唯一一条规则是优先级 100 的 `blog.curryxu.com`，监听器上 2 张证书；`X-Forwarded-For` 为追加模式；访问日志开启。
- RDS `mysecretary-db` 16.16；ECS 集群 `mysecretary` 上有秘书与博客两个服务；账号里已有 GitHub OIDC 提供商；成本分配标签 `Project` 已激活。
- SES 已有生产权限；`curryxu.com` 发信身份和 DKIM 记录由 `mysecretary-base` 管。
- 旧站：分发 `EDBL6ZL4AAU2D`（`d1swogufpdr3am.cloudfront.net`，别名 `curryxu.com`）、OAC、桶 `curryxu-com-site-*`、us-east-1 证书（仅被该分发使用，DNS 验证，有效到 2027-06，可自动续期），都不在任何栈里。根域名 A、AAAA 别名指向该分发。
- 本机用户 `curryxu` 没有 CloudFront 权限，读不了旧桶；已挂 8 个托管策略（默认上限 10）。
- 建 `curryxu` 库和账号的脚本在秘书仓库分支 `prepare-db-split`（`db-split.sh`，`3d066e1`），还没合进 `main`。

## Goals / Non-Goals

**Goals:** 按 specs 上线；切换前能完整预检、切换后能一条命令回退；上线不靠 owner 本机访问站点。

**Non-Goals:** 接管 ALB、集群、数据库（另一个 change）；搬账号；改博客的 `deploy/` 与三个栈；自动扩缩；staging；CloudFront 访问日志；WAF。

## Decisions

来源分四种：「owner 定」只指任务说明「owner 定过的」一节列出的；「约定」指登录接口约定；「协调者要求，owner 已批准 2026-12-25」指协调者提出、owner 在 G1 批准的要求；其余标「Agent 自定」。

**D1 文件放新的顶层目录 `infra/`（`cfn/`、脚本、`tests/`、`README.md`），`make check` 增加 `infra-check`** —— 备选：放 `deploy/` 子目录 —— 理由：`deploy/` 是博客的部署目录（博客已改由 blog 仓库发布，curryxu 旧的 deploy 工作流已停用），且其检查按通配符扫整个目录 —— Agent 自定 —— **偏离基线：arch.md §1、§3（脚本放 `deploy/`）**。可以参考 `deploy/lib/common.sh` 的做法，但复制需要的函数，不引用它。

**D2 五个栈，前缀 `curryxu-com`，只用栈参数传值，不用 `Fn::ImportValue`** —— 理由：共用资源以后换归属时只改参数；自己的栈之间同样传参，规则只有一条 —— 参数传共用值为协调者要求，owner 已批准 2026-12-25，划分为 Agent 自定 —— arch.md §1。

| 栈 | 谁部署 | 内容 |
|---|---|---|
| `curryxu-com-base` | owner 本机 | ECR、任务安全组、数据库安全组的一条入站规则、ALB 证书与监听器证书、目标组、两条监听器规则、执行角色与任务角色（固定名 `curryxu-com-execution`、`curryxu-com-task`，带权限边界）、日志组、指标过滤器、告警、预算 |
| `curryxu-com-edge` | owner 本机 | 静态桶、桶策略、OAC、CloudFront Function、响应头策略、分发 |
| `curryxu-com-ci` | owner 本机 | GitHub OIDC 角色（固定名 `curryxu-com-ci`，带权限边界） |
| `curryxu-com-migrate` | CI | 迁移任务定义 |
| `curryxu-com-app` | CI | 登录服务任务定义与 ECS 服务 |

迁移单独一个栈，是为了在不动线上服务的前提下先注册新镜像的任务定义并运行它。CI 部署的两个栈不含任何 IAM、ALB、日志组资源。

共用值（脚本从 `mysecretary-base` 的输出与资源只读查出后传入）：VPC、子网、监听器 ARN、ALB DNS 名、全名与安全组、集群名、数据库地址与安全组、SES 身份 ARN、告警主题 ARN、托管区 ID。另有 `curryxu/db` 密钥 ARN、us-east-1 证书 ARN、OIDC 提供商 ARN。CI 角色读不到秘书的栈，所以 `migrate`、`app` 两栈要用的值由 `base` 栈的输出转给发布脚本（写计划时补，Agent 自定）。每次部署显式传全部参数（`aws cloudformation deploy` 会沿用旧值，博客踩过）。

**D3 切换方式：新建分发，预检后把别名移过去** —— 备选：(a) 把旧分发、旧桶导入 CloudFormation 后原地改：不能在切换前预检，回退要靠照抄旧配置的模板；(b) 先从旧分发摘别名再加到新分发：中间有几分钟不可用 —— 理由：`update-domain-association` 支持同账号根域名移动，旧分发不停用、不改 DNS，移回去也是一条命令（AWS 文档 alternate-domain-names-move-options「Migrate a live domain without downtime」）—— Agent 自定。

预期中断：无。生效需要几分钟，期间不同边缘节点可能分别返回旧站或新站，新分发缓存从空开始。回退：同一命令把目标换回旧分发 ID；若 DNS 已改指新分发，先改回。

开发者指南说同账号移动不用停用旧分发，CLI 参考（`update-domain-association`）说必须先停用，两处不一致。因旧分发没停用而被拒绝时，改用 `cloudfront associate-alias`：支持同账号、源分发不用停用，但要先加 TXT 记录 `_.curryxu.com`，值为目标分发的 `*.cloudfront.net` 域名（回退时改成旧分发的域名再执行一次）。两种办法都不停用旧分发。切换和回退脚本各用一条命令覆盖两种办法 —— 备用办法为协调者要求，owner 已批准 2026-12-25。

**D4 ALB 证书在 `curryxu-com-base` 里新申请（只含 `curryxu.com`）；CloudFront 沿用现有 us-east-1 证书，ARN 传参** —— 备选：在 us-east-1 另建栈申请新证书 —— 理由：同账号同域名的验证 CNAME 各区域通用，已存在，新证书无需写 DNS；现有证书可自动续期，少一个跨区域栈 —— Agent 自定 —— **偏离「基础设施用 CloudFormation」**：这张证书仍是手工资源。

**D5 回源：源站地址用 ALB 的 DNS 名，发给源站的 Host 固定为 `curryxu.com`** —— `/api/*` 用托管策略 CachingDisabled 与 AllViewer（转发全部请求头、Cookie、查询串），允许全部方法，挂 HSTS 响应头策略；另挂一个 viewer-request 函数（JavaScript runtime 2.0）：

```js
import cf from 'cloudfront';
function handler(event) {
  cf.updateRequestOrigin({ hostHeader: 'curryxu.com' });
  return event.request;
}
```

函数不能给 `headers.host` 赋值：viewer-request 里 `Host` 只读，改了 CloudFront 返回 502（AWS 文档 edge-function-restrictions-all）。按 helper-functions-origin-modification：不写 `sni` 时用 `hostHeader` 的值，不写 `customHeaders` 时保留源站上配的 `X-Origin-Verify`，其余沿用源站配置。模板断言函数里没有对 `headers.host` 的赋值。备选：新增 `origin.curryxu.com` 记录并改写 ALB 规则的 Host 条件 —— 理由：固定 Host 让默认域名上的预检走和线上一样的路径。预检不通过时改用备选并回到本设计修订 —— 做法为协调者要求，owner 已批准 2026-12-25，其余 Agent 自定 —— 约定 §11。

TLS：分发 `MinimumProtocolVersion` 为 `TLSv1.2_2021`；登录服务源站 `OriginProtocolPolicy: https-only`、`OriginSSLProtocols: [TLSv1.2]`。模板断言两项。共用隐私政策写「TLS 1.2 及以上」—— 协调者要求，owner 已批准 2026-12-25。

**D6 两条监听器规则** ——

| 优先级 | 条件 | 动作 |
|---|---|---|
| 110 | Host = `curryxu.com` 且 `X-Origin-Verify` ∈ {当前值, 备用值} | 转给登录服务目标组 |
| 111 | Host = `curryxu.com` | 固定 403 |

博客用 100。部署前查 110、111 未被占用，部署前后比对监听器快照（默认动作不变、只多 2 条规则 1 张证书），照博客 `infra.sh` 的做法。登录服务自己再核对一次回源密钥（它的 D8）—— 规则要求为协调者要求，owner 已批准 2026-12-25，优先级为 Agent 自定。

**D7 静态页：一个私有桶（`curryxu-com-web-<账号 ID>-<区域>`），`site/` 给 CloudFront（源路径），`releases/<提交号>/` 存每次的入口文件且 CDN 读不到** —— 默认行为挂 `apps/home/edge/viewer-request.js` 与按 `headers.json` 写的响应头策略，不配自定义错误页。函数代码内联进模板，测试断言与源文件逐字一致，响应头同样比对 —— 备选：部署时渲染模板 —— 理由：`cfn-lint` 能直接检查，home 改路由时测试会提醒 —— Agent 自定。函数直接生成的 404 是否带响应头策略的头，预检时确认；不带就在函数里设置（改 `apps/home/edge/`，先找 home 的维护人）。

**D8 旧资源永远不自动删除** —— 备选：按时间的生命周期规则（会删掉长期没变、仍在用的文件）；按清单清理（要写清理逻辑）—— 理由：每次发布只多几百 KB，1000 次约 1 GB、0.025 美元/月 —— Agent 自定。

静态发布顺序：`pnpm --dir apps/home build`（不设 `VITE_*_ORIGIN`）→ 上传 `assets/`（`public, max-age=31536000, immutable`，不带 `--delete`）→ 上传其余非入口文件（`no-cache`）→ 存 `releases/<提交号>/` → 最后传 `index.html`（`no-cache`）→ 失效 `/*`。任一步失败即停；`index.html` 传之前失败，线上不变。回滚：把 `releases/<版本>/` 复制回 `site/`，再失效。

**D9 登录服务发布顺序与失败处理** —— Agent 自定 —— arch.md §8。

| 步骤 | 失败时 | 回滚 |
|---|---|---|
| 1 构建 ARM64 镜像，以提交号为标签推 ECR（标签不可变；已存在则跳过） | 停止，线上不变，重跑 | 不需要 |
| 2 部署 `migrate` 栈，`run-task` 执行 `node dist/migrate.js`，等停止并检查退出码 0 | 停止，服务不动；看任务日志。迁移在事务里，失败不留半套 | 不需要 |
| 3 部署 `app` 栈，等服务稳定，确认主部署是本次任务定义且 COMPLETED | 断路器自动回到旧版；脚本以失败结束 | 自动 |
| 4 线上检查 | 以失败结束，线上是新版 | 手动 `rollback-auth <旧标签>`：只换 `app` 栈镜像，不跑迁移 |

迁移必须向前兼容（arch.md §3），所以回滚镜像不回滚表结构。首次创建失败没有旧版本，栈停在 `ROLLBACK_COMPLETE`，脚本删掉该栈重建；此时域名还没切，没有访客受影响。

服务：集群 `mysecretary`，名 `curryxu-com-auth`，0.25 vCPU / 0.5 GB ARM64，1 个任务，公网 IP（没有 NAT），`minimumHealthyPercent 100 / maximumPercent 200`，部署断路器带回滚，端口 4000。目标组健康检查与容器健康检查都用 `/healthz`（`/readyz` 含数据库，拿它做健康检查会让数据库抖动变成任务被杀）。环境变量按登录服务 design 第 2 条；`DB_USER`、`DB_PASSWORD` 从 `curryxu/db` 注入，密钥从 `curryxu-com/auth` 注入。任务角色只有 `ses:SendEmail`，限该发信身份且 `ses:FromAddress` 为 `no-reply@curryxu.com`。日志组 `/ecs/curryxu-com/auth`，保留 14 天。任务安全组只放行 ALB 到 4000；数据库安全组的入站规则是 `base` 栈里一个独立资源，不改秘书模板。

**D10 发布方式（仓库转私有后仍成立）** —— 备选：`production` Environment 审批（私有仓库免费版、Pro、Team 不能用 required reviewers）；只在本机发布 —— Agent 自定 —— **偏离基线：arch.md §1、§8「`production` Environment 手动批准」**。

- 工作流 `.github/workflows/curryxu-com-release.yml` **只有 `workflow_dispatch`**，没有任何自动触发。输入：动作（`release-all`、`release-auth`、`release-web`、`rollback-auth`、`rollback-web`、`smoke`）、版本（发布时必须等于 `main` 当前提交号的前 8 位；回滚时是目标版本）、目标地址（`smoke` 用）。`release-all` 先登录服务后静态页。
- IAM 信任策略 `sub` 精确等于 `repo:CurryXuXiaoGang@<账号 ID>/curryxu@<仓库 ID>:ref:refs/heads/main`，作业**不写** `environment`。别的分支、PR、别的仓库都拿不到凭证。
- 角色 ARN 与账号 ID 放仓库级 secrets（私有免费仓库可用）。
- 发布作业先跑 `make check`。
- 残余风险：仓库转私有且免费版时没有分支保护，有写权限的人能直接推 `main`，拿着 owner 的 `gh` 令牌的工具（包括 Agent）能触发工作流。单人仓库接受；手册写明 Agent 触发前必须问 owner。

CI 角色只有：推本站 ECR 仓库；部署（首次创建失败时删除）`app`、`migrate` 两栈，读另外的本站栈；注册任务定义、在集群上运行迁移任务、更新 `curryxu-com-auth` 服务；`PassRole` 限本站两个角色给 `ecs-tasks`；静态桶读写（无删除）；对本站分发建失效。没有 IAM 写、`GetSecretValue`、ELB 写。

**D11 密钥** —— Secrets Manager 一个 `curryxu-com/auth`（JSON），owner 在本机跑脚本生成和更换，脚本不打印值，临时文件 600 权限且退出即删，本机不留私钥 —— 备选：CloudFormation `GenerateSecretString`（生成不了 RSA 密钥）；分两个密钥（多 0.40 美元/月）—— Agent 自定 —— arch.md §7。

| 键 | 生成 | 使用方 |
|---|---|---|
| `AUTH_SIGNING_PRIVATE_KEY` | `openssl genpkey` RSA 2048 | 任务 |
| `AUTH_EXTRA_PUBLIC_KEYS` | 更换时从旧私钥导出 | 任务 |
| `AUTH_CODE_HMAC_SECRET` | `openssl rand -hex 32` | 任务 |
| `AUTH_ORIGIN_SECRETS` | 接受值的列表，英文逗号分隔（协调者要求，owner 已批准 2026-12-25） | 任务 |
| `ORIGIN_SEND`、`ORIGIN_ALT` | `openssl rand -hex 32`，平时两者相同 | 分发的自定义头；ALB 规则 |

`base` 栈用参数 `OriginAltDiffers`（`true` / `false`）决定 110 规则是否带 `ORIGIN_ALT`：请求头取值列表不允许重复项，而 `ORIGIN_SEND`、`ORIGIN_ALT` 平时相同。部署脚本按固定的版本 ID 读密钥，在内存里比较后传入 —— Agent 自定。

更换签名密钥的第 ① 步与第 ② 步之间，新私钥暂存在同一密钥的 `AUTH_NEXT_PRIVATE_KEY` 键里（不注入任务，第 ② 步用完即删），本机仍不留私钥（写计划时补，Agent 自定）。

分发与规则用动态引用并带版本 ID（`{{resolve:secretsmanager:…:<版本 ID>}}`），脚本总是传当前版本 ID，值变了栈才会更新。

更换（每步 owner 运行一条命令，前一步检查通过再做下一步）：

- **回源密钥**：① 生成新值放进 `ORIGIN_ALT` 和接受列表 → 重启服务 → 更新 `base`（ALB 同时认两个）；② 新旧对调，更新 `edge`（分发发新值），等分发部署完成；③ 去掉旧值，更新 `base`、重启服务。
- **签名密钥**：按登录服务 design D9 三步（先公开新公钥 → 换私钥、旧公钥留在 `EXTRA` → 至少 15 分 30 秒后删旧公钥），每步重启服务。泄露时直接换、不保留旧公钥。
- **验证码密钥**：直接换并重启；未用的验证码失效，重新获取即可。

回源密钥的值在分发配置和 ALB 规则里能被有只读权限的身份看到（含博客的 CI 角色）。它只防绕过 CDN，泄露后能伪造访客地址，按上面步骤更换。

**D12 切换脚本与 DNS** —— owner 本机运行，按上线清单的四次授权执行 —— Agent 自定。

1. 前置检查：新分发预检通过（owner 贴上 Actions 结果）、AWS CLI 支持 `update-domain-association`、旧分发配置存一份到本机。
2. `cloudfront update-domain-association --domain curryxu.com --target-resource DistributionId=<新>`；因旧分发没停用被拒绝时，加 TXT 记录后用 `associate-alias`（D3）。随后以 `AttachDomain=true` 更新 `edge` 栈，使栈与实际一致。根域名记录不动，回退用同样的办法把目标换回旧 ID（并以 `false` 更新栈）。
3. 线上检查与手机验收通过后，把根域名 A、AAAA `UPSERT` 到新分发。
4. 这两条记录**永远留在 CloudFormation 之外**，不导入 `edge` 栈。原来打算用资源导入收进去，放弃的理由：没有验证过（`get-template-summary` 列出的标识符含 `SetIdentifier`，这两条记录没有，实际是否接受未知），也不需要（记录只在切换和回退时由脚本改，留在栈外不影响站点）。栈不能直接新建（记录已存在），先删后建会中断。导入脚本、资源清单和 `ManageDnsRecords`、`HostedZoneId` 两个栈参数随之删除。已批准（owner 2026-12-26）。

**D13 旧资源删除** —— 切换 7 天后、owner 同意后。脚本先检查：根域名 A、AAAA 不指向 `d1swogufpdr3am.cloudfront.net`；旧分发没有别名；旧分发近 7 天请求数（CloudFront 指标）已列给 owner 看。另由 owner 确认：秘书和 App 里没有 `curryxu.com/download` 链接、APK 能从 GitHub Releases 拿到。删除：停用并删旧分发 → 删 OAC `E2QFRK1Y1B6801` → 清空并删 `curryxu-com-site-*`。**保留** us-east-1 证书和它的验证 CNAME（新分发与 ALB 证书都靠它）。旧站源码仓库保留；秘书的 APK 桶不动。脚本默认只检查，带 `--delete` 才删 —— 7 天与做法为 Agent 自定。

**D14 告警** —— 邮件发到秘书现有的告警主题（已订阅确认；ARN 传参）—— Agent 自定 —— arch.md §8。

| 告警 | 指标与阈值 |
|---|---|
| `curryxu-com-auth-unhealthy` | 目标组 `HealthyHostCount` < 1，连续 5 分钟，缺数据算报警 |
| `curryxu-com-auth-5xx` | 目标组 `HTTPCode_Target_5XX_Count` 5 分钟 ≥ 5（含当天发信额度用完的 503） |
| `curryxu-com-account-event-stuck` | 日志指标过滤器 `{ $.event = "account_event_stuck" }`，1 小时 ≥ 1 |
| `curryxu-com-db-free-storage` | `AWS/RDS FreeStorageSpace` ≤ 4 GiB，连续 15 分钟 |
| `curryxu-com-db-connections` | `AWS/RDS DatabaseConnections` ≥ 60，连续 15 分钟 |
| `curryxu-com-ses-bounce` | `AWS/SES Reputation.BounceRate` ≥ 0.05 |
| `curryxu-com-ses-complaint` | `AWS/SES Reputation.ComplaintRate` ≥ 0.001 |

两项数据库告警看的是共用实例 `mysecretary-db`，秘书没有这类告警，由本站加（已批准（owner 2026-12-26）；阈值为 Agent 自定）。依据：秘书模板是 `db.t4g.micro`、20 GB gp3、没有自动扩容，2026-12-26 只读核对线上一致。存储取 20%（最近 14 天剩余约 18.3 GB）。连接数上限用默认参数组 `LEAST(DBInstanceClassMemory/9531392, 5000)`，1 GiB 最多 112，系统占用内存使实际值更低（没有连库查），所以取 60；最近 14 天最高 4。换实例规格或磁盘大小时要重算这两个数。缺数据按 `missing` 处理：不误报，标识传错时停在 `INSUFFICIENT_DATA` 看得出来。实例标识取 `DbHost` 的第一段，不用给秘书的栈加输出。

SES 两项是整个账号的比率（含秘书的邮件）。静态页与 CloudFront 的错误不设告警（指标在 us-east-1，要另建主题和订阅），靠发布后检查。首次部署 `base` 到服务起来之间，第一项会报一次。

**D15 预算** 单独建 `curryxu-com-monthly`，按标签 `Project=curryxu-com`，上限 20 美元（owner 定 2026-12-25）—— 备选：并入博客预算（博客已改由 blog 仓库发布）—— Agent 自定。

预算通知直接发邮件，不发告警主题：发 SNS 要主题访问策略放行 `budgets.amazonaws.com`，秘书模板没有给主题配访问策略（线上实际策略本机无权读取，未核实）。收件人取自 `mysecretary-base` 的栈参数 `BudgetEmail`，作为 `base` 栈的 `NoEcho` 参数传入，不进仓库 —— Agent 自定。

**D16 本机用户要加的权限，用权限边界防提权** —— 备选：让本机用户随意写角色策略（等于管理员，本机的 Agent 都用这个身份）；`base`、`ci` 两栈改用管理员身份部署 —— 做法为协调者要求，owner 已批准 2026-12-25，范围为 Agent 自定 —— arch.md §7。账号段用 `*` 或 `${aws:PrincipalAccount}`，仓库里不写账号号码。

两个托管策略：

- `curryxu-com-boundary`：执行角色、任务角色、CI 角色权限的并集，不含任何 IAM 写动作。**不挂给任何用户**，只作这三个角色的权限边界；角色的实际权限是「角色自己的策略」与它的交集。
- `curryxu-com-deploy`：挂给用户 `curryxu`。建角色、写和删角色策略、删角色、改信任关系，都只限三个固定角色名，且带条件 `iam:PermissionsBoundary` 等于边界策略。不给建或改托管策略、挂托管策略、换或去掉边界的权限，并显式拒绝改这两个策略和换边界。

条件键支持情况按 IAM 的机器可读授权清单（servicereference.us-east-1.amazonaws.com/v1/iam/iam.json，2026-12-25）核对：`CreateRole`、`PutRolePolicy`、`DeleteRolePolicy`、`DeleteRole`、`UpdateAssumeRolePolicy` 支持 `iam:PermissionsBoundary`；`PassRole`、`TagRole`、`CreatePolicyVersion` 不支持，所以 `PassRole` 改用 `iam:PassedToService` 加固定角色名限制。

能做到的上限：本机身份最多拿到边界里的权限（它可以把角色信任改成自己再代入），即推本站镜像和静态文件、跑本站任务、读 `curryxu-com/auth` 与 `curryxu/db`、以 `no-reply@curryxu.com` 发信；拿不到管理员权限。这只针对本策略：用户上已挂的其他策略读不了，是否另有提权路径要 owner 在控制台看。

**owner 在控制台操作**（用有 IAM 管理权限的身份登录，不是用户 `curryxu`）：

1. IAM → 左侧「策略」→「创建策略」→ 切到「JSON」→ 清空后粘贴下面的**第一段** →「下一步」→ 名称填 `curryxu-com-boundary` →「创建策略」。到此为止，不要附加给任何人。
2. 同样步骤粘贴**第二段**，名称填 `curryxu-com-deploy`。
3. IAM →「用户」→ `curryxu` →「权限」→「添加权限」→「直接附加策略」→ 勾 `curryxu-com-deploy` →「下一步」→「添加权限」（挂后 9/10）。
4. 复查：`curryxu-com-boundary` 的「附加的实体」里没有任何「权限」类实体。

两个名称必须一字不差，策略里按名称引用。两份的文件放 `infra/iam/`，手册内嵌同样内容，测试比对这两处；首次部署遇到 `AccessDenied` 就按报错的动作名补文件与手册（归档后的本节不再改）（写计划时补，Agent 自定）；边界策略只能由 owner 改。两份已用 IAM Access Analyzer `ValidatePolicy` 检查（2026-12-25）：无错误、无警告，各有一条「S3 资源 ARN 冗余」的建议（保留，读起来更清楚）。它只查语法与动作名，权限够不够仍要首次部署时验证。

部署策略的三处修改（已批准（owner 2026-12-26））：`acm:RequestCertificate` 不支持资源级授权，限在 `certificate/*` 上匹配不到，改为单独一条 `Resource: "*"`、用 `acm:DomainNames` 限定 `curryxu.com`；`cloudfront:CreateDistribution` 移到已有的 `Resource: "*"` 语句（按不支持资源级授权处理）；加 `budgets:TagResource`、`UntagResource`、`ListTagsForResource`，因为部署带栈标签，预算可能要打标签。上面的 Access Analyzer 检查早于这些修改（改后的复查结果见下面对照表前的说明）。

部署策略再补本站自有资源的缺口（已批准（owner 2026-12-26））：核对 CloudFormation 处理器权限时发现，只改部署策略，不改边界。「确认」指 AWS 文档或服务授权清单写明需要，「疑似」指只有处理器 schema 列出；都没有实际试部署。

- `cloudfront:TagResource`、`UntagResource` 扩到 `function/curryxu-com-*`（确认）；原有的 `cloudfront:ListTagsForResource` 已被 `cloudfront:List*` 覆盖，删去。
- `s3:TagResource`、`UntagResource`、`ListTagsForResource`（`s3:*Tag*Resource`）：建带标签的桶需要 `s3:TagResource`（确认；处理器在 `CreateBucket` 里带标签是按 schema 推断）。
- `s3:GetAccelerate`/`Analytics`/`IntelligentTiering`/`Inventory`/`Lifecycle`/`Metrics`/`ReplicationConfiguration`（`s3:Get*Configuration`）：原策略缺这些（确认）；读处理器被拒时是否失败（疑似）。
- `acm:RemoveTagsFromCertificate`（疑似），限带 `Project=curryxu-com` 标签的资源，且只能删键 `Project`。
- `cloudformation:TagResource`、`UntagResource`（`cloudformation:*TagResource`）（疑似，依据弱）。
- `cloudwatch:UntagResource`（确认，只在栈标签变化时需要）；`ec2:DeleteTags`（同上），限制同 `acm:RemoveTagsFromCertificate`。
- 这两个动作限定标签键，是因为本机身份能给别站的安全组和证书打上 `Project=curryxu-com`（原有的 `ec2:CreateTags`、`acm:AddTagsToCertificate`），只看资源标签的话就能接着删掉它们的其他标签。现在模板不给安全组和证书打标签，它们只带栈标签 `Project`，够用；以后要给这两类资源加别的标签（如 `Name`），须先在本策略里放开该键，否则删它（含更新失败的回滚）会被拒绝，栈可能停在 `UPDATE_ROLLBACK_FAILED`。

边界策略与 CI 角色补 CloudFormation 处理器需要的权限（已批准（owner 2026-12-26）；贴策略前请 owner 看下面的对照表）。CI 角色写同样的权限，资源用本站的确切 ARN：

- `ecs:ListServiceDeployments` 限本站服务；`ecs:DescribeServiceDeployments` 限本站服务与它的 `service-deployment` ARN（服务授权清单里前者只认 `service` 资源）。
- `ecs:StopServiceDeployment` 加本站服务的 `service-deployment` ARN。
- `ecs:ListTagsForResource` 限本站服务与 `curryxu-com-*` 任务定义。
- `iam:GetRole` 限 `curryxu-com-execution`、`curryxu-com-task`。
- `cloudformation:TagResource` 限 `curryxu-com-app`、`curryxu-com-migrate` 两个栈。
- 部署策略里 `route53:ListHostedZonesByName` 曾放宽为 `route53:ListHostedZones*`，只为记录导入；导入已放弃（D12），2026-12-26 改回原样。
- 部署策略里 `logs:DescribeLogGroups` 放宽为 `logs:Describe*`（已批准（owner 2026-12-26））：日志组处理器 schema 另列出 `DescribeIndexPolicies`、`DescribeResourcePolicies`，都不支持资源级授权。
- 没有加：`ecs:UntagResource`（不在本次同意的清单里；只有去掉任务定义或服务上的标签时才可能用到）、`billing:GetBillingViewData`。

前提：用户 `curryxu` 身上没有别的能建角色的策略。

**这台电脑的身份能碰到别站的东西**（verify S1，本次不收窄，已批准（owner 2026-12-26）；owner 粘贴策略前要知道）：

- `elasticloadbalancing:ModifyRule`、`DeleteRule`、`SetRulePriorities`、`*Tags` 覆盖共用负载均衡 `mysecretary-alb` 的全部监听器规则，能改或删秘书、博客的规则。
- `route53:ChangeResourceRecordSets` 覆盖整个 `curryxu.com` 托管区，能改全部 DNS 记录，含 `mysecretary`、`blog` 和邮件相关记录。

`mysecretary-4-iam-roles-OPTIONAL` 不再需要，粘贴新策略时从用户 `curryxu` 身上摘掉。

**与 owner 批准版（提交 `9e41a29` 的本节两段 JSON）的对照**：逐项比较两版 JSON 得出，只列新增和放宽的。「确认」指 AWS 文档或服务授权清单写明需要，「疑似」指只有处理器 schema 列出或属推断；都没有实际试部署。2026-12-25 的版本已重新用 IAM Access Analyzer `ValidatePolicy` 检查（`IDENTITY_POLICY`）：无错误、无警告，各有一条 `REDUNDANT_RESOURCE` 建议（S3 语句的桶 ARN 与对象 ARN 被通配符重复覆盖，保留）。

| 权限 | 策略 | 为什么 | 确认/疑似 | 能碰到谁的资源 |
|---|---|---|---|---|
| `acm:RequestCertificate` 资源由 `certificate/*` 改为 `*`，加域名条件 | 部署 | 该动作不支持资源级授权，原写法匹配不到 | 确认 | 账号内可新申请证书，域名只能是 `curryxu.com`；碰不到已有证书 |
| `cloudfront:CreateDistribution` 资源由 `distribution/*` 改为 `*` | 部署 | 该动作不支持资源级授权（服务授权清单没有列资源类型） | 确认 | 账号内可新建分发；不因此改到别人已有的分发 |
| `budgets:TagResource`、`UntagResource`、`ListTagsForResource` | 部署 | 栈标签传到预算 | 疑似 | 只有 `curryxu-com-*` 预算 |
| `cloudformation:*TagResource`（即 `TagResource`、`UntagResource`） | 部署 | 部署带栈标签 | 疑似（依据弱） | 只有 `curryxu-com-*` 栈 |
| `cloudfront:*TagResource` 扩到 `function/curryxu-com-*` | 部署 | 栈标签传到函数 | 确认 | 只有本站函数。同一语句里的 `*Invalidation`、`*Distribution*`、`UpdateDomainAssociation`、`AssociateAlias` 也写到了函数 ARN 上，它们不作用于函数，没有实际效果 |
| `s3:*Tag*Resource`（`TagResource`、`UntagResource`、`ListTagsForResource`） | 部署 | 建带标签的桶 | 确认（处理器在建桶时带标签为推断） | 名为 `curryxu-com-*` 的桶与对象，**包含旧站桶 `curryxu-com-site-*`** |
| `s3:Get*Configuration` | 部署 | 读处理器读桶配置 | 缺这些动作为确认；被拒时是否失败为疑似 | 同上，只读 |
| `cloudwatch:*Tag*Resource`（比原来多 `UntagResource`） | 部署 | 栈标签变化时删标签 | 确认 | 只有 `curryxu-com-*` 告警 |
| `acm:RemoveTagsFromCertificate` | 部署 | 删证书或改标签（含首次建 `base` 失败回滚） | 疑似 | 带 `Project=curryxu-com` 标签的证书，只能删键 `Project`。本机身份能先给别站证书打上该标签，所以别站证书的 `Project` 标签仍可能被改掉并删除，其他键删不了 |
| `ec2:DeleteTags` | 部署 | 栈标签变化时删标签 | 确认 | 带 `Project=curryxu-com` 标签的 EC2 资源，只能删键 `Project`。本机身份能先给本区域别站的资源打上该标签（原有的 `ec2:CreateTags`），所以它们的 `Project` 标签仍可能被改掉并删除，其他键删不了 |
| `logs:Describe*`（比原来多 `DescribeIndexPolicies`、`DescribeResourcePolicies` 等列举） | 部署 | 日志组处理器读索引与资源策略 | 疑似 | **账号内全部日志组**的名称与配置，只读；读不了日志内容 |
| `ecs:ListServiceDeployments` | 边界、CI 角色 | `ECS::Service` 创建、更新处理器 | 疑似 | 只有本站服务 |
| `ecs:DescribeServiceDeployments` | 边界、CI 角色 | 同上 | 疑似 | 只有本站服务的部署记录 |
| `ecs:StopServiceDeployment` 加 `service-deployment` ARN | 边界、CI 角色 | 更新取消或失败时停部署 | 疑似 | 只有本站服务的部署 |
| `ecs:ListTagsForResource` | 边界、CI 角色 | `ECS::Service`、`TaskDefinition` 更新处理器 | 疑似 | 只有本站服务和任务定义 |
| `iam:GetRole` | 边界、CI 角色 | `TaskDefinition` 创建、更新、删除处理器 | 疑似 | 只读本站执行角色与任务角色 |
| `cloudformation:TagResource` | 边界、CI 角色 | 建变更集时带栈标签 | 疑似（依据弱） | 只有 `app`、`migrate` 两栈 |

**备选（不采用）：不接受本机能读签名私钥和数据库口令**。owner 2026-12-25 定：接受本机能读，用上面的默认做法。备选的改法记录如下：

- 密钥拆成两个：`curryxu-com/auth`（签名私钥、额外公钥、验证码密钥）本机读写都不给；`curryxu-com/origin`（回源密钥三个键）本机照旧可读写。每月多 0.40 美元。
- `curryxu-com-deploy` 去掉建和改角色、`iam:PassRole`、`ecs:RunTask`；密钥权限只留 `curryxu-com/origin`；对 `curryxu-com/auth` 和 `curryxu/db` 的 `secretsmanager:GetSecretValue`、`PutSecretValue` 显式拒绝。只去掉读密钥不够，本机还能靠改角色或带角色起任务拿到。
- owner 用管理员身份（控制台的 CloudShell，拉仓库后运行脚本）多做：① 上线时生成密钥；② 部署 `base`（首次，以及以后每次改它）；③ 部署 `ci`（同上）；④ 以后更换签名私钥或验证码密钥的每一步。`edge`、回源密钥更换、切换仍由本机做。

这个备选只关掉本策略带来的路径，还有两条没关：这台电脑上的 `gh` 令牌能改 `main` 上的工作流，借 CI 角色起任务读到密钥（私有免费仓库没有分支保护）；用户上已挂的秘书策略读不了，是否能借秘书的任务连数据库或读密钥要 owner 查。

第一段：`curryxu-com-boundary`

```json
{"Version":"2012-10-17","Statement":[
{"Sid":"Star","Effect":"Allow","Action":["ecr:GetAuthorizationToken","cloudformation:GetTemplateSummary","ecs:RegisterTaskDefinition","ecs:DeregisterTaskDefinition","ecs:DescribeTaskDefinition","ecs:DescribeTasks","ecs:ListTasks","ecs:TagResource","ec2:Describe*","elasticloadbalancing:Describe*"],"Resource":"*"},
{"Sid":"Images","Effect":"Allow","Action":["ecr:BatchCheckLayerAvailability","ecr:BatchGetImage","ecr:GetDownloadUrlForLayer","ecr:DescribeImages","ecr:InitiateLayerUpload","ecr:UploadLayerPart","ecr:CompleteLayerUpload","ecr:PutImage"],"Resource":"arn:aws:ecr:ap-southeast-1:*:repository/curryxu-com-*"},
{"Sid":"TaskLogs","Effect":"Allow","Action":["logs:CreateLogStream","logs:PutLogEvents","logs:GetLogEvents"],"Resource":"arn:aws:logs:ap-southeast-1:*:log-group:/ecs/curryxu-com/*"},
{"Sid":"Secrets","Effect":"Allow","Action":"secretsmanager:GetSecretValue","Resource":["arn:aws:secretsmanager:ap-southeast-1:*:secret:curryxu-com/auth-*","arn:aws:secretsmanager:ap-southeast-1:*:secret:curryxu/db-*"]},
{"Sid":"Mail","Effect":"Allow","Action":"ses:SendEmail","Resource":"arn:aws:ses:ap-southeast-1:*:identity/curryxu.com","Condition":{"StringEquals":{"ses:FromAddress":"no-reply@curryxu.com"}}},
{"Sid":"CiStacks","Effect":"Allow","Action":["cloudformation:*ChangeSet","cloudformation:DeleteStack","cloudformation:TagResource"],"Resource":["arn:aws:cloudformation:ap-southeast-1:*:stack/curryxu-com-app/*","arn:aws:cloudformation:ap-southeast-1:*:stack/curryxu-com-migrate/*"]},
{"Sid":"ReadStacks","Effect":"Allow","Action":"cloudformation:DescribeStack*","Resource":"arn:aws:cloudformation:ap-southeast-1:*:stack/curryxu-com-*/*"},
{"Sid":"Service","Effect":"Allow","Action":["ecs:CreateService","ecs:UpdateService","ecs:DeleteService","ecs:DescribeServices","ecs:DescribeClusters","ecs:StopServiceDeployment","ecs:RunTask"],"Resource":["arn:aws:ecs:ap-southeast-1:*:service/mysecretary/curryxu-com-auth","arn:aws:ecs:ap-southeast-1:*:cluster/mysecretary","arn:aws:ecs:ap-southeast-1:*:task-definition/curryxu-com-*:*"]},
{"Sid":"ListDeployments","Effect":"Allow","Action":"ecs:ListServiceDeployments","Resource":"arn:aws:ecs:ap-southeast-1:*:service/mysecretary/curryxu-com-auth"},
{"Sid":"Deployments","Effect":"Allow","Action":["ecs:DescribeServiceDeployments","ecs:StopServiceDeployment"],"Resource":["arn:aws:ecs:ap-southeast-1:*:service/mysecretary/curryxu-com-auth","arn:aws:ecs:ap-southeast-1:*:service-deployment/mysecretary/curryxu-com-auth/*"]},
{"Sid":"ListTags","Effect":"Allow","Action":"ecs:ListTagsForResource","Resource":["arn:aws:ecs:ap-southeast-1:*:service/mysecretary/curryxu-com-auth","arn:aws:ecs:ap-southeast-1:*:task-definition/curryxu-com-*:*"]},
{"Sid":"ReadRoles","Effect":"Allow","Action":"iam:GetRole","Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task"]},
{"Sid":"Pass","Effect":"Allow","Action":"iam:PassRole","Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task"],"Condition":{"StringEquals":{"iam:PassedToService":"ecs-tasks.amazonaws.com"}}},
{"Sid":"Site","Effect":"Allow","Action":["s3:ListBucket","s3:GetObject","s3:PutObject"],"Resource":["arn:aws:s3:::curryxu-com-web-*","arn:aws:s3:::curryxu-com-web-*/*"]},
{"Sid":"Invalidate","Effect":"Allow","Action":["cloudfront:CreateInvalidation","cloudfront:GetInvalidation"],"Resource":"arn:aws:cloudfront::*:distribution/*"}
]}
```

第二段：`curryxu-com-deploy`

```json
{"Version":"2012-10-17","Statement":[
{"Effect":"Allow","Action":["cloudformation:*ChangeSet","cloudformation:DeleteStack","cloudformation:DescribeStack*","cloudformation:GetTemplate","cloudformation:ContinueUpdateRollback","cloudformation:*TagResource"],"Resource":"arn:aws:cloudformation:ap-southeast-1:*:stack/curryxu-com-*/*"},
{"Effect":"Allow","Action":["cloudformation:DescribeStacks","cloudformation:DescribeStackResource"],"Resource":"arn:aws:cloudformation:ap-southeast-1:*:stack/mysecretary-base/*"},
{"Effect":"Allow","Action":["cloudformation:GetTemplateSummary","cloudformation:ValidateTemplate","ec2:Describe*","elasticloadbalancing:Describe*","ecs:Describe*","ecs:ListTasks","logs:Describe*","cloudwatch:DescribeAlarms","cloudwatch:GetMetricStatistics","acm:ListCertificates","route53:ListHostedZonesByName","iam:ListOpenIDConnectProviders","ecr:GetAuthorizationToken","cloudfront:GetCachePolicy","cloudfront:GetOriginRequestPolicy","ce:ListCostAllocationTags","cloudfront:List*","cloudfront:CreateDistribution"],"Resource":"*"},
{"Effect":"Allow","Action":["cloudfront:GetDistribution*","cloudfront:UpdateDistribution","cloudfront:DeleteDistribution","cloudfront:UpdateDomainAssociation","cloudfront:AssociateAlias","cloudfront:*TagResource","cloudfront:*Invalidation"],"Resource":["arn:aws:cloudfront::*:distribution/*","arn:aws:cloudfront::*:function/curryxu-com-*"]},
{"Effect":"Allow","Action":["cloudfront:*Function","cloudfront:*OriginAccessControl*","cloudfront:*ResponseHeadersPolicy*"],"Resource":"*"},
{"Effect":"Allow","Action":["s3:*Bucket*","s3:*EncryptionConfiguration","s3:GetObject","s3:PutObject","s3:DeleteObject","s3:Get*Configuration","s3:*Tag*Resource"],"Resource":["arn:aws:s3:::curryxu-com-*","arn:aws:s3:::curryxu-com-*/*"]},
{"Effect":"Allow","Action":["acm:DescribeCertificate","acm:DeleteCertificate","acm:*TagsToCertificate","acm:ListTagsForCertificate"],"Resource":"arn:aws:acm:*:*:certificate/*"},
{"Effect":"Allow","Action":"acm:RequestCertificate","Resource":"*","Condition":{"ForAllValues:StringEquals":{"acm:DomainNames":"curryxu.com"},"Null":{"acm:DomainNames":"false"}}},
{"Effect":"Allow","Action":["route53:GetHostedZone","route53:ListResourceRecordSets","route53:ChangeResourceRecordSets","route53:GetChange"],"Resource":["arn:aws:route53:::hostedzone/Z08695444PTHE3MWTCGD","arn:aws:route53:::change/*"]},
{"Effect":"Allow","Action":["elasticloadbalancing:*TargetGroup*","elasticloadbalancing:CreateRule","elasticloadbalancing:ModifyRule","elasticloadbalancing:DeleteRule","elasticloadbalancing:SetRulePriorities","elasticloadbalancing:*ListenerCertificates","elasticloadbalancing:*Tags"],"Resource":["arn:aws:elasticloadbalancing:ap-southeast-1:*:targetgroup/curryxu-com-*","arn:aws:elasticloadbalancing:ap-southeast-1:*:listener/app/mysecretary-alb/*","arn:aws:elasticloadbalancing:ap-southeast-1:*:listener-rule/app/mysecretary-alb/*"]},
{"Effect":"Allow","Action":["ec2:CreateSecurityGroup","ec2:DeleteSecurityGroup","ec2:*SecurityGroupIngress","ec2:*SecurityGroupEgress","ec2:CreateTags"],"Resource":"*","Condition":{"StringEquals":{"aws:RequestedRegion":"ap-southeast-1"}}},
{"Effect":"Allow","Action":"ecr:*","Resource":"arn:aws:ecr:ap-southeast-1:*:repository/curryxu-com-*"},
{"Effect":"Allow","Action":["ecs:RegisterTaskDefinition","ecs:DeregisterTaskDefinition","ecs:TagResource"],"Resource":"*"},
{"Effect":"Allow","Action":["ecs:CreateService","ecs:UpdateService","ecs:DeleteService","ecs:StopServiceDeployment","ecs:RunTask"],"Resource":["arn:aws:ecs:ap-southeast-1:*:service/mysecretary/curryxu-com-*","arn:aws:ecs:ap-southeast-1:*:task-definition/curryxu-com-*:*"]},
{"Effect":"Allow","Action":["secretsmanager:CreateSecret","secretsmanager:PutSecretValue","secretsmanager:GetSecretValue","secretsmanager:DescribeSecret","secretsmanager:ListSecretVersionIds","secretsmanager:TagResource"],"Resource":"arn:aws:secretsmanager:ap-southeast-1:*:secret:curryxu-com/*"},
{"Effect":"Allow","Action":"secretsmanager:DescribeSecret","Resource":"arn:aws:secretsmanager:ap-southeast-1:*:secret:curryxu/db-*"},
{"Effect":"Allow","Action":"logs:*","Resource":"arn:aws:logs:ap-southeast-1:*:log-group:/ecs/curryxu-com/*"},
{"Effect":"Allow","Action":["cloudwatch:PutMetricAlarm","cloudwatch:DeleteAlarms","cloudwatch:SetAlarmState","cloudwatch:*Tag*Resource"],"Resource":"arn:aws:cloudwatch:ap-southeast-1:*:alarm:curryxu-com-*"},
{"Effect":"Allow","Action":["acm:RemoveTagsFromCertificate","ec2:DeleteTags"],"Resource":"*","Condition":{"StringEquals":{"aws:ResourceTag/Project":"curryxu-com"},"ForAllValues:StringEquals":{"aws:TagKeys":"Project"},"Null":{"aws:TagKeys":"false"}}},
{"Effect":"Allow","Action":["budgets:ViewBudget","budgets:ModifyBudget","budgets:TagResource","budgets:UntagResource","budgets:ListTagsForResource"],"Resource":"arn:aws:budgets::*:budget/curryxu-com-*"},
{"Effect":"Allow","Action":["iam:CreateRole","iam:PutRolePolicy","iam:DeleteRolePolicy","iam:DeleteRole","iam:UpdateAssumeRolePolicy"],"Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task","arn:aws:iam::*:role/curryxu-com-ci"],"Condition":{"ArnEquals":{"iam:PermissionsBoundary":"arn:aws:iam::${aws:PrincipalAccount}:policy/curryxu-com-boundary"}}},
{"Effect":"Allow","Action":["iam:GetRole","iam:GetRolePolicy","iam:List*RolePolicies","iam:TagRole","iam:UntagRole"],"Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task","arn:aws:iam::*:role/curryxu-com-ci"]},
{"Effect":"Allow","Action":"iam:PassRole","Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task"],"Condition":{"StringEquals":{"iam:PassedToService":"ecs-tasks.amazonaws.com"}}},
{"Effect":"Deny","Action":["iam:PutRolePermissionsBoundary","iam:DeleteRolePermissionsBoundary"],"Resource":"arn:aws:iam::*:role/curryxu-com-*"},
{"Effect":"Deny","Action":["iam:CreatePolicyVersion","iam:SetDefaultPolicyVersion","iam:DeletePolicyVersion","iam:DeletePolicy"],"Resource":["arn:aws:iam::*:policy/curryxu-com-boundary","arn:aws:iam::*:policy/curryxu-com-deploy"]}
]}
```

**D17 博客踩过的坑写成检查项**（归档的 `add-site-deployment`、`fix-web-task-hostname`、`fix-smoke-redirect-port`、`fix-register-nickname`、`fix-agreement-hint`）—— Agent 自定。

| 坑 | 本次检查（自动 = `infra-check`，其余写进手册） |
|---|---|
| ECS 覆盖 `HOSTNAME`，站点只监听内网地址，首发回滚 | 自动：用非默认容器主机名启动登录服务镜像，容器内对 `127.0.0.1` 的健康检查通过 |
| 80 监听器与各层重定向的 `Location` 带 `:443` | 自动：线上检查的比较把 `:443` 视为等价 |
| 改模板默认值不生效 | 自动：断言脚本传了模板的每个参数 |
| CI 角色缺隐含权限，首发 `AccessDenied` | 手册：按 CloudTrail 补；CI 的栈不含 IAM 资源，避免回滚卡死 |
| 首次创建失败的栈不能直接更新 | 自动：脚本处理 `ROLLBACK_COMPLETE` |
| OIDC `sub` 格式不符被 STS 拒绝 | 手册：部署 `ci` 栈前用 `gh api` 取数字 ID；首发失败看 CloudTrail 里的实际 `sub` |
| owner 本机和公司网络访问不了域名、`aws` 报 SSL 错 | 线上检查只在 Actions 跑，人看页面用手机流量；`base.sh` 经 AWS 接口查目标组健康，不访问 `*.curryxu.com` |
| 文档里的预期输出、执行权限与脚本不一致 | 自动：断言手册列出的脚本存在且可执行；手册的预期输出取脚本真实输出 |
| 上游接口变了、注册全挂（昵称） | 手机验收走一遍真实注册 |
| 提示出现在屏幕外 | 手机验收：不勾协议点按钮，看得到提示 |
| 登录服务 keep-alive 短于共用 ALB 空闲超时，偶发 502 | 手册：keep-alive（`apps/auth/src/app.setup.ts`，125 秒）必须大于 ALB 空闲超时（`mysecretary` 的 `deploy/cfn/base.yaml`，120 秒），两边一起改；没有自动检查 |

**D18 发布作业先从 Docker Hub 预拉 Node 基础镜像** —— GitHub 的机器匿名拉 ECR Public 常超限额。`make check` 之前拉 `node:26-slim`、`node:26-bookworm-slim` 并打上 `public.ecr.aws/docker/library/node:` 的同名标签，做法照 `add-login-service` 的 `ci.yml`「预先下载 Node 基础镜像」；后面 `release-auth.sh` 的 `docker build` 也用这份。工作流测试断言清单覆盖 `apps/*/Dockerfile` 里的 `FROM` —— 协调者 2026-12-25。

**D19 实施中补充的决定** —— 除注明来源的以外都是「Agent 自定」。

静态桶与分发：

- 桶策略给本分发的 `s3:ListBucket` 用 `StringLikeIfExists s3:prefix=site/*`，使缺失的文件返回 404 而不是 403。上线保留两项预检：带扩展名的缺失文件得 404；`curl --path-as-is` 各种路径拿不到列表。来源「协调者 2026-12-25」同意（不单独建桶）。
- 固定名：OAC `curryxu-com-web`，函数 `curryxu-com-api-origin`、`curryxu-com-page-paths`，响应头策略 `curryxu-com-pages`、`curryxu-com-api`；HTTP/2 与 HTTP/3，开 IPv6。
- CloudFront 证书只认 us-east-1 里状态为已签发的那一张；`edge` 栈读不出线上 `AttachDomain` 时停下。
- 函数直接生成的 404 由函数自己带五个安全头，不依赖响应头策略（D7 的待确认项）。
- 没有别名时也设 `ViewerCertificate`；默认行为只许 GET/HEAD；HSTS 不带 `includeSubDomains`、`preload`。
- `edge.sh` 按 `AttachDomain=false` 部署前读分发的实际别名，有 `curryxu.com` 或读不到就停下。

发布与回滚：

- `rollback-web` 经本机下载 `releases/<版本>/` 再上传（桶内复制要读写对象标签）；版本以其中有 `index.html` 为准；发布与回滚都等缓存失效完成。
- 任务：健康检查 30 秒间隔、5 秒超时、3 次、启动宽限 60 秒，服务宽限 60 秒，停止超时 30 秒；不设 `AUTH_EMAIL_DAILY_LIMIT`（缺省 200）。发布后最多查 30 次、间隔 10 秒确认部署结果。
- 没有额外公钥时 `AUTH_EXTRA_PUBLIC_KEYS` 存一个空格而不是空串，避开「Fargate 能否注入空值」这个没实测的问题；登录服务解析时去掉空白（镜像检查用同样的值启动容器）；`secrets.sh` 判断有没有值之前先去掉空白 —— 协调者 2026-12-26。
- 回滚作业不构建镜像，回滚后也跑线上检查；预检模式仍查秘书与博客的健康。
- 版本参数只收 8 位小写十六进制；`migrate`、`app` 栈遇 `ROLLBACK_COMPLETE` 删掉重建；迁移失败只打印任务号与日志流名（仓库可能公开，Actions 日志随之公开）。
- `rollback-auth` 只检查 ECR 里有该标签，迁移失败过的版本也有标签：只回滚到发布运行成功过的版本。
- 发布与回滚后的线上检查用工作流的 `url` 输入，必填、没有默认值（协调者 2026-12-26），切换前的首发填新分发默认域名。
- `check-version.sh` 另用 `git ls-remote` 确认远端 `main` 没有前进；线上检查把命中 CDN 缓存的接口响应判失败。
- CI 角色比权限边界更窄（`ecs:TagResource` 限本站资源，`RunTask` 只限迁移任务）。
- `make infra-check` 的主机名覆盖检查要求本机有 Docker 和镜像 `curryxu-auth:local`，镜像不存在即失败，不自动重建旧镜像。

密钥：

- 更换步骤的进度从密钥内容判断，不加新键；下一步先确认上一步已生效（重启服务、部署栈）后才写；长等待后重读密钥，步骤状态变了就不写。
- `signing-leaked`、`code-hmac` 任何状态都可运行，`signing-leaked` 同时删掉暂存的新私钥；新建密钥带标签 `Project=curryxu-com`。
- `signing 3` 要求换任务完成满 930 秒；重启后核对主部署是新的且 `COMPLETED`（断路器回滚后服务也是「稳定」的）。

`base.sh` 怎么判断秘书和博客正常（协调者 2026-12-26；本机访问不了 `*.curryxu.com`）：

- 不请求两个网址，改用 `elbv2 describe-target-health`：默认动作和本站以外的规则转发到的每个目标组，部署前至少 1 个健康实例，部署后不少于部署前（最多查 3 次）。两个网址实际返回 200 由 Actions 里的线上检查和手机确认。
- 目标组检查放在记录监听器和优先级检查之后；删除首次创建失败的栈挪到全部检查之后，任何一项不过都不会有写操作（Agent 自定）。

切换、DNS 与清理：

- **偏离 D3**：两个分发都没有别名时（第二次部署失败回滚会造成），`cutover.sh old` 用 `update-distribution` 把别名加回旧分发（正常路径仍不改旧分发的配置）；`cutover.sh new` 不移别名，先按 `AttachDomain=false` 再按 `true` 部署 `edge`。已批准（owner 2026-12-26）。
- **放宽 D3 的备用条件**：回退时，`update-domain-association` 报 `AccessDenied` 以外的任何错误都改用 `associate-alias`；切换时仍只限 `IllegalUpdate` 或含 `disabl` 的报错。另有 `--associate-alias` 直接走备用办法。已批准（owner 2026-12-26）。
- `update-domain-association` 带 `--if-match <目标分发 ETag>`；移完读回确认别名在目标上；目标分发未启用时拒绝。
- `cleanup-old.sh --delete` 只在终端里接受确认词；确认后和每次写之前复查别名、记录与旧分发配置；旧桶开过版本控制时拒绝（本机删不掉对象版本）。
- `dns.sh point-new` 要求分发部署完成且 `AttachDomain=true`；根记录指向认不出的地方或读不到时，`cutover.sh`（`new` 与 `old`）和改 DNS 都在任何写操作之前拒绝。
- `cleanup-old.sh` 检查整个托管区（忽略 TXT），旧分发的源站、OAC 或桶名前缀不符即拒绝；删分发前把桶名记到本机，中断后可续跑。
- 旧分发配置等本机备份放 `~/.curryxu-com-backup`（`CURRYXU_BACKUP_DIR` 可改），含账号号码，不进仓库。

## 上线当天清单

前提：三个代码 change 已合并（含 `add-login-consent-and-deletion`）。主页构建产物对真实登录服务的联调（重新同意新版协议、注销账号）已于 2026-12-25 做完并通过（提交 `2b473f7`，记录在归档的 `add-login-consent-and-deletion/verification.md`）。脚本要动线上的动作合成四次问 owner，每次问的时候逐条列出动作。

**owner 先做**：按 D16 建两个策略并挂上；升级 AWS CLI。

**第一次授权：上线准备**

1. 建库：`deploy/db-split.sh step1` 已于 2026-12-25 22:48 完成（建了 `curryxu`、`blog` 两个库和账号，没碰秘书库），不用再跑。`step2` 和 `move-users` 不在本站上线里做。
2. 生成密钥 `curryxu-com/auth`。
3. 确认不带边界建角色被拒绝；记录监听器快照与秘书、博客目标组的健康实例数，部署 `base`（改共用 ALB，加 2 条规则和 1 张证书；给数据库安全组加 1 条入站规则）。
4. 部署 `edge`（`AttachDomain=false`）。
5. 部署 `ci`（要用分发 ID 限定权限，所以在 `edge` 之后）。

**owner 做**：写两个仓库 secrets；Actions 运行 `release-all`（版本填 `main` 短提交号）；对新分发默认域名运行 `smoke`。

**第二次授权：切换域名**

1. 存一份旧分发配置到本机。
2. 把 `curryxu.com` 别名移到新分发（`update-domain-association`；被拒绝则加 TXT 记录 `_.curryxu.com` 后用 `associate-alias`），以 `AttachDomain=true` 更新 `edge`。
3. 如果线上检查或手机验收不过：用同样的办法把别名移回旧分发（备用办法要把 TXT 值改成旧分发域名），以 `AttachDomain=false` 更新 `edge`。

**owner 做**：Actions 对 `https://curryxu.com` 运行 `smoke`；手机验收：主页、用**不在秘书里的**邮箱注册（收信、昵称）、登录、退出、协议页、`next` 跳转。

**第三次授权：改 DNS，并测试告警邮件**

1. 根域名 A、AAAA 改指新分发。
2. 把一个告警手动置为 ALARM，再复原，owner 确认收到邮件。
3. 确认 `unhealthy` 有数据点且从 ALARM 回到 OK；用测试账号的注销通知确认 `account-event-stuck` 真的发了邮件。

**第四次授权：7 天后删旧资源**

1. 删除前检查（只读）。
2. 停用并删除旧分发，删旧 OAC，清空并删除旧桶。
3. 加过 TXT 记录的话删掉。根域名 A、AAAA 记录留在栈外（D12）。

误用秘书里的邮箱注册了：在账号页注销那个账号；以后搬账号时如果因此停下，注销后重跑 `db-split.sh move-users`。验收时注销测试账号：秘书的通知接口要到切换窗口（约定 §13 第 3 步）才存在，通知会一直重试，1 小时后告警，属预期。

## 每月新增费用

ap-southeast-1 公开按需价，1 个任务常驻。

| 项目 | 美元/月 |
|---|---|
| Fargate ARM 0.25 vCPU（0.04045/时）+ 0.5 GB（0.00442/GB·时） | 9.0 |
| 任务公网 IPv4（0.005/时） | 3.65 |
| Secrets Manager 2 个（`curryxu-com/auth`、`curryxu/db`） | 0.8 |
| CloudWatch 告警 7 个（账号内超过 10 个后 0.10/个，其中数据库 2 个约 0.2）、自定义指标、日志 | 约 0.8 |
| ECR、S3 | 约 0.1 |
| **合计** | **约 14–15** |

不含：共用 ALB 的小时费与 LCU 增量、RDS、秘书仓库为拆库另建的 `mysecretary/app-db` 和 `blog/db` 两个密钥、SES 发信（0.10/千封，200 封/天上限约 0.6）、超出免费额度的 CloudFront 与出网流量、私有仓库超出免费额度的 Actions 分钟数、税。观察期内旧分发和旧桶几乎不收费。

## Baseline Compliance

owner 于 2026-12-25 批准了本设计列出的偏离基线（下表与 Decisions）。

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch §1 IaC：CloudFormation + bash | 是 | 目录改 `infra/`（D1）；旧证书沿用手工资源（D4）；根域名 DNS 记录一直在栈外、由脚本改（D12） |
| arch §1 CDN | curryxu.com 静态页 CloudFront + S3，接口不缓存 | 否（修订说明行） |
| arch §1 CI/CD「`production` 手动批准」 | 手动触发 + 分支限定的 OIDC | **偏离**（D10） |
| arch §1 密钥与配置 | 密钥在 Secrets Manager；非敏感配置写任务定义 | **偏离**：不用 SSM，与博客已批准的做法相同 |
| arch §1 Region | ap-southeast-1；CloudFront 用现有 us-east-1 证书 | 否 |
| arch §2 绿灯 `make check` | 加 `infra-check`（cfn-lint、模板与工作流断言、假 AWS 脚本测试） | 否（修订命令表） |
| arch §2 测试不访问真实 AWS | 假 `aws`/`curl`/`docker` | 否 |
| arch §3 目录树 | 新增 `infra/` | **偏离**（D1，修订目录树） |
| arch §7 最小权限、OIDC、私有桶、HSTS | D6、D10、D11、D16 | 否；D16 用权限边界限住本机身份 |
| arch §8 发布与回滚 | D8、D9 | **偏离**：合并后不自动构建发布（D10） |
| arch §8 告警 | D14 | 共用 RDS 的存储与连接数告警由本站加（2026-12-26），这一项不再偏离；**仍偏离**：静态页 5xx 不设 |
| arch §8 `/healthz`、`/readyz`、迁移先于部署 | D9 | 否 |
| arch §9 排除目录 | 新脚本的检查排除相同目录 | 否 |
| arch §10、已确认默认值「上限 20 美元只统计博客」 | 另建 curryxu.com 预算 | 上限 20 美元（owner 定 2026-12-25，D15） |
| prod §3 能力地图 | 任务 1.1 登记 `curryxu-com-deployment` | 否 |
| prod §4 BR-9 | 不开 CDN 访问日志；脚本与检查不输出密钥 | 否 |
| prod §8 AC-3 | 迁移失败、发布失败场景 | 否 |
| prod §8 AC-6 错误状态 | 404 场景 | 否 |
| prod §8 AC-1、AC-2、AC-4、AC-5 | 本 change 不展示内容、不新增登录功能与个人数据；发信上限在登录服务 | 不适用 |
| docs/baseline/design.md | 不改界面 | 不适用 |

## Risks / Trade-offs

- [`/api` 回源改写与握手只按文档确认过，没有实测] → 预检就能发现，访客无影响；改用 D5 备选。
- [邮箱主人在搬账号前自己在 curryxu.com 注册了秘书里的同一邮箱（注册要填发到该邮箱的验证码，别人注册不了）] → 搬账号脚本遇到同一邮箱就停下报错，不跳过也不覆盖（协调者要求，owner 已批准 2026-12-25）；在账号页注销新账号后重跑。验收用另一个邮箱。
- [登录服务上线后旧的 App 下载页立即消失，新 App 要到切换窗口才装] → 旧站弃掉是 owner 定的；这段空档随方案批准（owner 已批准 2026-12-25）。
- [共用 ALB、集群、数据库：秘书删栈会连带本站] → 与博客相同，手册写删除顺序；接管是另一个 change。
- [本机身份仍能拿到权限边界内的全部权限，含读登录服务密钥与数据库口令（读到签名私钥即可伪造登录令牌）] → 密钥脚本与栈的动态引用需要读 `curryxu-com/auth`；owner 2026-12-25 接受。
- [`curryxu-com-*` 的 S3 权限也覆盖旧桶] → 删除前检查（D13）。
- [单任务、单可用区数据库] → 个人站点接受。
- [私有仓库的 ARM 运行器计费] → 发布次数少。

## Migration Plan

见上线当天清单。回退分层：切换 → 移回别名（D3）；登录服务与静态页 → D9、D8；监听器异常 → 删 110、111 两条规则，秘书和博客回到原状；整体拆除顺序：`app`、`migrate` → `ci` → `edge`（先移走别名、清空桶）→ `base`。

## Test Strategy

| 层 | 证明什么 |
|---|---|
| 模板与工作流断言（`infra/tests/`，Python） | 规则条件与优先级、无 `ImportValue`、缓存与转发策略、TLS 版本、`/api` 函数不给 `headers.host` 赋值、三个角色带权限边界且权限在边界内、边界不含 IAM 写动作、两份策略各不超过 6144 字符、无自定义错误页、函数与响应头同 `apps/home/edge/` 一致、工作流只有手动触发、IAM `sub` 与权限范围、告警阈值、任务定义环境变量 |
| 脚本测试（假 `aws`、`docker`、`curl`） | 发布顺序与各步失败、回滚、版本号不符、优先级占用、密钥幂等与不打印、轮换步骤、切换与回退、删除前检查、线上检查的通过与失败 |
| 镜像检查 | 覆盖主机名后健康检查通过 |
| `cfn-lint` | 模板语法 |
| 上线后（`smoke` 与手机验收） | HTTPS、重定向、404 头、直连 403、伪造来源 429、预检与切换、秘书与博客不受影响 |

「新版本起不来」「发布前打开的页面」「更换回源密钥」的最终证明在线上；离线由断路器断言、发布脚本不删除断言、轮换脚本顺序测试证明。

`smoke` 项：页面 200 与响应头、404、http 重定向、`/assets` 长缓存、`jwks`、`/api/legal/version`、`session` 为 `anonymous`、不存在的账号登录得 401（证明数据库通）、缺 `Origin` 得 403、直连 ALB（`--connect-to curryxu.com:443:mysecretary.curryxu.com:443`）得 403、第 11 次登录得 429、秘书与博客健康。输入地址必填。预检模式跳过直连、重定向域名相关项。

## Open Questions

无。预算上限已定：20 美元（owner 2026-12-25）。
