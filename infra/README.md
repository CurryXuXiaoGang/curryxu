# curryxu.com 部署手册

`curryxu.com`（主页 `apps/home` 与登录服务 `apps/auth`）的上线、发布、回滚、换密钥和拆除。设计与理由见 `openspec/changes/archive/2026-12-26-add-curryxu-com-deployment/design.md`，下文的 D 编号指它。博客是另一套部署（`blog` 仓库），不在这里。

## 先读：身份与授权

**本机默认的 AWS 身份不一定是 `curryxu`**，敲任何写命令前先确认身份。每条命令前面标了该用的身份：

| 标记 | 身份 | 用法 |
|---|---|---|
| 【curryxu】 | IAM 用户 `curryxu`（权限有上限，见「权限」） | `export AWS_PROFILE=<本机里这个用户的 profile 名>` |
| 【管理员】 | 控制台或本机管理员 | 只在标了它的步骤用 |
| 【GitHub】 | 本机 `gh`（owner 的账号） | 不需要 AWS 身份 |

切换身份后先确认，输出应以 `user/curryxu` 结尾（管理员步骤相反）：

```bash
aws sts get-caller-identity --region ap-southeast-1 --query Arn --output text
```

首次部署也用 `curryxu`：用管理员部署会把缺的权限藏起来，到第一次更新或删除时才暴露。唯一的例外是「收信转发」的栈，它一直用【管理员】（那一节只有查日志能用【curryxu】）。

**Agent 运行任何会改 AWS 或 GitHub 的命令、或触发任何工作流之前，必须先问 owner，并逐条列出要做的动作。** 只读命令（`describe`、`get`、`list`）不用问。上线时合并成三次授权（见「上线」）。

下面的输出样例取自脚本在假命令下的实际运行；时间、ID、域名是示例值。脚本的日志和报错写到 stderr。

## 权限

两个托管策略目前账号里都不存在。**边界策略要先建好**：没有它，`base`、`ci` 两栈建角色对任何身份（包括管理员）都会失败。

以下是仓库当前版本，**和 owner 当初批准的版本不同**，不同之处已批准（owner 2026-12-26）；贴之前看一眼 design.md D16 的对照表。与 `infra/iam/` 逐字一致由测试保证。

1. 【管理员】控制台 IAM → 策略 → 创建策略 → JSON，清空后粘贴第一段，名称 `curryxu-com-boundary`。**不要附加给任何人**。
2. 同样粘贴第二段，名称 `curryxu-com-deploy`。
3. IAM → 用户 → `curryxu` → 添加权限 → 直接附加策略 → `curryxu-com-deploy`。
4. **必做**：`mysecretary-4-iam-roles-OPTIONAL` 不再需要，粘贴新策略时从用户 `curryxu` 身上摘掉。
5. 复查：`curryxu-com-boundary` 的「附加的实体」里没有任何「权限」类实体；用户 `curryxu` 的权限里有 `curryxu-com-deploy`、没有 `mysecretary-4-iam-roles-OPTIONAL`。

两个名称必须一字不差，策略里按名称引用。贴之前可以用 IAM Access Analyzer 复核（只读；已知两份各有一条 S3 ARN 冗余的建议，无错误、无警告）：

```bash
# 【管理员】
for p in curryxu-com-boundary curryxu-com-deploy; do
  aws accessanalyzer validate-policy --region ap-southeast-1 --policy-type IDENTITY_POLICY --policy-document "file://infra/iam/$p.json"
done
```

权限够不够只有首次部署能验证。`ValidatePolicy` 通过也不代表控制台能建成：2026-12-26 就遇到过控制台报 `The policy failed legacy parsing`，`ValidatePolicy` 没有发现问题。遇到 `AccessDenied`：按报错（CI 里看 CloudTrail）的动作名，改 `infra/iam/` 里的文件和本节对应的 JSON（测试要求两处一致），owner 在控制台给策略建新版本；边界策略只能 owner 改，CI 角色的权限还要同步 `infra/cfn/ci.yaml`。

第一段 `curryxu-com-boundary`：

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

第二段 `curryxu-com-deploy`：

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
{"Effect":"Allow","Action":["iam:CreateRole","iam:PutRolePolicy","iam:DeleteRolePolicy","iam:DeleteRole","iam:UpdateAssumeRolePolicy"],"Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task","arn:aws:iam::*:role/curryxu-com-ci"],"Condition":{"ArnLike":{"iam:PermissionsBoundary":"arn:aws:iam::*:policy/curryxu-com-boundary"}}},
{"Effect":"Allow","Action":["iam:GetRole","iam:GetRolePolicy","iam:List*RolePolicies","iam:TagRole","iam:UntagRole"],"Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task","arn:aws:iam::*:role/curryxu-com-ci"]},
{"Effect":"Allow","Action":"iam:PassRole","Resource":["arn:aws:iam::*:role/curryxu-com-execution","arn:aws:iam::*:role/curryxu-com-task"],"Condition":{"StringEquals":{"iam:PassedToService":"ecs-tasks.amazonaws.com"}}},
{"Effect":"Deny","Action":["iam:PutRolePermissionsBoundary","iam:DeleteRolePermissionsBoundary"],"Resource":"arn:aws:iam::*:role/curryxu-com-*"},
{"Effect":"Deny","Action":["iam:CreatePolicyVersion","iam:SetDefaultPolicyVersion","iam:DeletePolicyVersion","iam:DeletePolicy"],"Resource":["arn:aws:iam::*:policy/curryxu-com-boundary","arn:aws:iam::*:policy/curryxu-com-deploy"]}
]}
```

验证「不带边界建角色被拒绝」：**在部署 `base` 之前做**（「上线」第一次授权第 3 步），之后这个角色名已存在，会报 `EntityAlreadyExists`，说明不了问题。下面这条应当报 `AccessDenied`；如果成功了，说明上限没生效：停下来查，并由【管理员】删掉这个角色：

```bash
# 【curryxu】预期失败
aws iam create-role --region ap-southeast-1 --role-name curryxu-com-task --assume-role-policy-document \
  '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ecs-tasks.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
```

## 上线

### 前提

- 三个代码 change 已合并（含 `add-login-consent-and-deletion`），发布工作流在 `main` 上。
- 主页的构建产物对真实登录服务的联调（重新同意新版协议、注销账号）**已于 2026-12-25 做完并通过**：提交 `2b473f7`，记录在归档的 `add-login-consent-and-deletion/verification.md`。
- 「权限」一节做完。
- us-east-1 里有域名为 `curryxu.com`、DNS 验证、状态 `ISSUED` 的 ACM 证书，且只有一张（`edge.sh` 按此查找，没有或多于一张就停）。没有哪个栈会创建它，拆除时又可能删掉：没有就由【管理员】在 ACM（us-east-1）申请、按它给的值建 DNS 验证记录，等签发后再运行 `edge.sh`。
- 共用栈 `mysecretary-base` 已经更新过（2026-12-25 只读确认 `UPDATE_COMPLETE`，三个库的密钥和本站要读的输出都在）；建库第一步（`db-split.sh step1`）**已于 2026-12-25 22:48 完成**。

所有脚本在仓库根目录运行。`base.sh`、`edge.sh`、`ci.sh` 可重复运行。

**这台电脑访问不了 `*.curryxu.com`**（公司网络会断开连接）；AWS 接口、`*.cloudfront.net` 和 S3 可以访问。脚本不依赖前者。要看 `curryxu.com`、秘书或博客的页面，用手机流量打开，或在 Actions 里运行 `action=smoke`。

### 第一次授权：上线准备

**1. 建库：已完成（2026-12-25 22:48），不用再跑。** `step2`、`move-users` 不在本站上线里做。

**2. 生成密钥**：

```bash
# 【curryxu】
infra/secrets.sh init
```

```text
[10:00:00] 密钥 curryxu-com/auth 已创建
```

已经存在时输出 `密钥 curryxu-com/auth 已经存在，保持原值`。

**3. 确认权限上限生效**：运行「权限」一节末尾的 `aws iam create-role`，应当报 `AccessDenied`。必须在下一步之前做。

**4. 部署 `base`**（改共用 ALB：加 2 条规则、1 张证书；给数据库安全组加 1 条入站规则）。脚本自己记下监听器，并经 AWS 接口查秘书、博客目标组里的健康实例数；部署前每个目标组至少要有 1 个，部署后不能变少：

```bash
# 【curryxu】
infra/base.sh
```

```text
[10:00:00] 目标组 blog-web 健康实例 1
[10:00:00] 目标组 secretary-api 健康实例 1
[10:00:00] 部署栈 curryxu-com-base
[10:00:00] 目标组 blog-web 健康实例 1
[10:00:00] 目标组 secretary-api 健康实例 1
[10:00:00] 栈 curryxu-com-base 部署完成，监听器原有项未变
```

部署后再用手机流量打开 `https://mysecretary.curryxu.com/health` 和 `https://blog.curryxu.com/healthz`，都应正常返回（之后的线上检查也会查这两个地址：博客不是 200 算失败，秘书不是 200 只打印「提示」；线上检查还会不带令牌 POST 博客的账号事件接口，不是 401 算失败）。

失败时照它打印的提示做：

- 部署失败但监听器原有项未变：脚本只让你看 `describe-stack-events`。修掉原因后重跑；首次创建失败留下的栈，脚本自己删掉重建。
- `目标组健康实例不够`：部署前报的，什么都没改，先让秘书或博客恢复；部署后报的，看那个服务的事件，确认是不是它自己正在发布，恢复后重跑。
- 监听器比对不符：首次部署提示删整个栈（不要手工删规则）；已经部署过的提示**不要删规则或栈**，先查清差异。
- **删 `base` 栈会一起删掉 ECR 仓库里的全部镜像和 ALB 证书。**

优先级 110、111 被别人占了会在改任何东西之前停下：

```text
[错误] 优先级 110 被别的规则占用：arn:aws:elasticloadbalancing:ap-southeast-1:123456789012:listener-rule/app/mysecretary-alb/abc/def/other。先查清是谁加的，没有做任何改动。
```

**5. 部署 `edge`**（首次 `AttachDomain=false`，不挂域名）：

```bash
# 【curryxu】
infra/edge.sh
```

```text
[10:00:00] 部署栈 curryxu-com-edge（AttachDomain=false）
[10:00:00] 栈 curryxu-com-edge 部署完成：https://d111.cloudfront.net
```

记下最后一行的默认域名，下面叫 `<默认域名>`。

**6. 部署 `ci`**（要用分发 ID，所以在 `edge` 之后；本机 `gh` 要已登录）：

```bash
# 【curryxu】+【GitHub】
infra/ci.sh
```

```text
[10:00:00] 部署栈 curryxu-com-ci
[10:00:00] 栈 curryxu-com-ci 部署完成。仓库 secret AWS_ROLE_ARN 的值：
arn:aws:iam::123456789012:role/curryxu-com-ci
```

最后一行是角色 ARN（带账号号码，不要贴进仓库或 Issue）。

### 写仓库 secrets 并首次发布（owner 做）

```bash
# 【GitHub】两条都会提示输入值，避免进命令历史
# AWS_ROLE_ARN 填 ci.sh 最后一行
gh secret set AWS_ROLE_ARN
# EXPECTED_ACCOUNT_ID 填账号号码
gh secret set EXPECTED_ACCOUNT_ID
```

```bash
# 【GitHub】先取远端最新的 main，输出即版本号
git fetch origin
git rev-parse --short=8 origin/main
gh workflow run curryxu-com-release.yml --ref main -f action=release-all -f version=<版本> -f url=https://<默认域名>
gh run watch
```

首次发布 `url` 必填，没有默认值，这次**必须**填默认域名：此时 `curryxu.com` 还没有指向本站，对它做线上检查必然失败。

首次发布成功后查一次仓库里的镜像条目数，应为 1：

```bash
# 【curryxu】
aws ecr describe-images --region ap-southeast-1 --repository-name curryxu-com-auth --query 'length(imageDetails)' --output text
```

多于 1 说明一次发布产生了不止一个条目，「只保留最近 10 个」实际留下的版本会更少：给 `infra/release-auth.sh` 的 `docker build` 加上 `--provenance=false`。

再单独跑一次预检（发布作业里已经跑过一次；**一分钟内重跑，第一次登录会得 429**，隔一分钟）：

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=smoke -f url=https://<默认域名>
```

```text
预检模式（https://d111.cloudfront.net）：跳过 http 重定向与直连负载均衡两项
通过 / 页面（200，带安全响应头）
通过 / 入口每次回源确认
通过 /assets/index-abc.css 长期缓存
通过 /assets/index-abc.js 长期缓存
通过 /login 页面（200，带安全响应头）
通过 /no-such-page 页面（404，带安全响应头）
通过 jwks 公钥
通过 /api/legal/version
通过 /api/auth/session 未登录
通过 不存在的账号登录得 401
通过 续期请求缺 Origin 得 403
通过 第 10 次登录仍是 401
通过 第 11 次登录被限流（伪造 X-Forwarded-For 无效）
通过 https://mysecretary.curryxu.com/health
通过 https://blog.curryxu.com/healthz
通过 https://blog.curryxu.com/api/v1/internal/account-events
线上检查全部通过
```

秘书的健康检查不是 200 时只打印一行 `提示 …`，不算失败（秘书可能是主动停掉的）。

### 预检：挂域名之前必须做

这些只能在线上确认（CloudFront Function 的语法、非 ASCII 内容、S3 的实际行为）。都走 `*.cloudfront.net` 和 S3，本机可以访问。

```bash
D=https://<默认域名>
# 应为 200，带五个安全头
curl -sS -i "$D/" | head -20
# 应为 404，中文正常显示，带五个安全头
curl -sS -i -H 'Accept-Language: zh' "$D/nope"
# 应为 200
curl -sS -i "$D/404.css"
# 应为 404；如果是 403，停下来改桶策略里 ListBucket 的条件
curl -sS -o /dev/null -w '%{http_code}\n' "$D/nope.js"
for p in '/..' '//' '/%2e%2e' '/../releases/' '/../releases/<版本>/index.html'; do
  echo "== $p"; curl -sS --path-as-is -i "$D$p" | head -30
done
```

最后一组：任何一个响应都不能是文件列表（`<ListBucketResult`），也不能取到 `releases/` 里的文件。五个安全头是 `Content-Security-Policy`、`Strict-Transport-Security`、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`。

再查静态桶不能匿名直读，以及线上分发的 TLS 设置。第一条取桶名（`WebBucketName`）和分发 ID（`DistributionId`），`curl` 不带任何凭证：

```bash
# 【curryxu】
aws cloudformation describe-stacks --region ap-southeast-1 --stack-name curryxu-com-edge --query 'Stacks[0].Outputs' --output table
curl -sS -o /dev/null -w '%{http_code}\n' 'https://<桶名>.s3.ap-southeast-1.amazonaws.com/site/index.html'
aws cloudfront get-distribution-config --region ap-southeast-1 --id <分发 ID> --output json --query 'DistributionConfig.{viewer: ViewerCertificate.MinimumProtocolVersion, origin: Origins.Items[?Id==`api`].CustomOriginConfig | [0].{policy: OriginProtocolPolicy, protocols: OriginSslProtocols.Items}}'
```

`curl` 应打印 `403`。最后一条应显示 `viewer` 为 `TLSv1.2_2021`，`origin` 的 `policy` 为 `https-only`、`protocols` 只有 `TLSv1.2`。

### 第二次授权：挂域名

重建时根域名还留着旧记录的，先由【管理员】在 Route 53 控制台确认后删掉，再挂域名（CloudFront 会不会因为旧记录拒绝挂域名，没有核实过）。下面的命令本身不改根域名记录。

```bash
# 【curryxu】
infra/edge.sh --attach-domain true
```

```text
[10:00:00] 部署栈 curryxu-com-edge（AttachDomain=true）
[10:00:00] 栈 curryxu-com-edge 部署完成：https://d111.cloudfront.net
```

这时根域名还没有记录，`curryxu.com` 打不开；线上检查和手机验收在下一步写完记录之后做。

### 第三次授权：改 DNS，测告警邮件

```bash
# 【curryxu】预检过了、域名挂上之后做
infra/dns.sh point-new
```

```text
[10:00:00] 把 curryxu.com 的 A、AAAA 记录指向 d111.cloudfront.net
```

脚本只新建缺的记录（两条都缺时同一批写）；两条都已指向本站分发时什么都不改。记录指向别处或不是别名记录时（例如重建时残留的旧记录），脚本拒绝执行：【管理员】在 Route 53 控制台确认后删掉那条记录，再重跑。

记录生效后 owner 做：

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=smoke -f url=https://curryxu.com
```

手机验收（用手机流量，不要连公司网络）：主页；用**不在秘书里的**邮箱注册（收得到验证码信，昵称正确）；不勾协议直接点按钮，看得到提示；登录、退出、协议页、`next` 跳转。

- 误用了秘书里的邮箱：在账号页注销那个账号。账号这时还没搬，不用做别的；以后搬账号时如果因为这个邮箱停下（它遇到冲突一行都不写），注销后由【管理员】在秘书仓库重跑 `deploy/db-split.sh move-users`。
- 注销测试账号后，秘书的通知接口在切换窗口（约定 §13 第 3 步）之前不存在，通知会一直重试，1 小时后 `curryxu-com-account-event-stuck` 报警，属预期；下面用它确认告警真的能送到，所以验收时**一定要注销一次测试账号**。

告警发到秘书现有的告警主题。手动触发一次，owner 确认收到邮件后复原：

```bash
# 【curryxu】
aws cloudwatch set-alarm-state --region ap-southeast-1 --alarm-name curryxu-com-auth-5xx --state-value ALARM --state-reason "test"
aws cloudwatch set-alarm-state --region ap-southeast-1 --alarm-name curryxu-com-auth-5xx --state-value OK --state-reason "test done"
```

上面只证明邮件送得到，不证明告警取到了数据。再查两件事：

**1. `unhealthy` 有数据点，并且从 ALARM 回到了 OK。** 首次部署 `base` 到服务起来之间它会报一次并发邮件，属预期；服务起来几分钟后应变成 `OK`。它把缺数据当作报警，所以能到 `OK` 就说明取到了数据点。两项数据库告警也应是 `OK`；`INSUFFICIENT_DATA` 说明没取到数据，核对实例标识：

```bash
# 【curryxu】
aws cloudwatch describe-alarms --region ap-southeast-1 --alarm-name-prefix curryxu-com- --query 'MetricAlarms[].[AlarmName,StateValue,StateUpdatedTimestamp,StateReason]' --output table
```

服务正常而 `curryxu-com-auth-unhealthy` 一直是 `ALARM`：核对告警里 `TargetGroup`、`LoadBalancer` 两个维度。

**2. `account-event-stuck` 真的发了邮件。** 手机验收时注销过测试账号，它的通知送不到秘书；注销满 1 小时后的下一次重试（再等最多 50 分钟）会记一行日志，随后应收到这个告警的邮件。没收到就先看日志有没有，再看过滤器：

```bash
# 【curryxu】应至少有一行，event 在最外层
aws logs filter-log-events --region ap-southeast-1 --log-group-name /ecs/curryxu-com/auth --filter-pattern '{ $.event = "account_event_stuck" }' --query 'events[].message' --output text
# 【curryxu】过滤器的 filterPattern 应与上面引号里的一致
aws logs describe-metric-filters --region ap-southeast-1 --log-group-name /ecs/curryxu-com/auth
```

有日志、过滤器也一致却没有邮件：看上面表里这个告警的状态。没有日志：确认注销成功，且已过 2 小时。

根域名的 A、AAAA 记录一直留在 CloudFormation 之外，只由 `infra/dns.sh point-new` 写。

到这里本站上线结束。之后博客和秘书按约定 §13 另外切换，顺序是博客切换上线、`db-split.sh step2`、`move-users`、三站共用协议、秘书 PR 122（管理员跑它的 `release.sh`）、新 App，步骤在各自的手册里，由协调者安排。秘书上线后，核对 `move-users` 搬账号之后有没有新增、注销或改密码的账户。

## 发布与回滚

只能手动触发，推送和合并不会发布。AWS 侧只认 `main` 分支。**Agent 触发前必须问 owner。**

```bash
# 【GitHub】action: release-all（先登录服务后静态页）、release-auth、release-web
# 版本号取下面两条的输出
git fetch origin
git rev-parse --short=8 origin/main
gh workflow run curryxu-com-release.yml --ref main -f action=<release-all、release-auth 或 release-web> -f version=<main 当前提交前 8 位> -f url=https://curryxu.com
```

**登录服务依赖密钥 `curryxu-com/auth` 里的 `AUTH_TOTP_KEY`**（2026-12-28 已经补上），**不能改也不能删**。缺了它新任务起不来：部署断路器回到旧版，发布以失败结束，但 `release-*` 这次的数据库迁移已经跑过。

**站长后台（`curryxu.com/admin`）** 认的账号由仓库 secret `AUTH_OWNER_ACCOUNT_ID` 指定，`release-*` 和 `rollback-auth` 都把它传给登录服务；没填时后台对所有人是「页面不存在」，其他功能不受影响。上线前做三步（Agent 改仓库设置前须问 owner）：

1. 查到站长的账号编号（站长登录后打开 `https://curryxu.com/api/auth/session`，里面的 `user.id`）。
2. 【GitHub】`gh secret set AUTH_OWNER_ACCOUNT_ID`（会提示输入值，避免进命令历史；编号不写进仓库）。
3. 站长在账号页确认两步验证已开启。

只想关掉后台：删掉这个 secret 后重新发布。填了不是正整数的值时新任务起不来，断路器回到旧版。

每日 AI 新闻已经上线（2026-12-29，网页版本 `612f5490`），上线步骤与记录见 `openspec/changes/archive/2026-12-29-add-ai-news-page/` 的 verification.md。

版本必须等于远端 `main` 当前提交；要回到旧版本用回滚。发布作业先跑 `make check`，发布后自动跑线上检查（`url` 必填：域名记录已指向本站时填 `https://curryxu.com`，还没指向时（首次部署或重建）填默认域名）。

**协议 V3.2（两步验证数据）已于 2026-12-28 生效。** 以后改协议正文：合并不会上线，但合并以后，任何一次 `release-auth` 或 `release-all` 都会把新协议发出去。版本号和生效日期取自 `apps/auth/src/legal/legal.service.ts` 的 `LEGAL_VERSION`，**必须等于实际发布日期**：不是就先改它并合进 `main` 再发。发布后如果退回上一版，网页上已同意新版的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。

**协议 V3.3（账号语言和秘书数据条款，`add-account-language`、`add-secretary-data-clauses`）**：两个 PR 都合进 `main` 后一起发，用 `release-all`，已于 2026-12-29 上线。

**协议 V3.4（账号语言由博客和秘书共用，`add-shared-language`）**：用 `release-all`，作业先迁移数据库（加 `users.language_rev`，已有语言的账号补 1），再换登录服务，再发网页。`LEGAL_VERSION` 当时为 `2026-12-29`。这个版本号当天上午发过 V3.3，owner 同意当天用 V3.4 盖掉，已同意过的账号不会被要求重新同意；只因为现在没有真实用户才这样做，有了真实用户以后，改协议文字必须换新的日期。过了零点才发布的话，先把它改成实际发布日并合进 `main`；改它时，测试里的日期断言要一起改（`apps/auth/test/unit/legal-content.test.ts` 等，跑一次 `pnpm --dir apps/auth test` 找全）。已于 2026-12-29 22:11 上线。

- **发布前**记下登录服务和网页当前运行的两个版本号，作为退回版本。
- **迁移到换服务之间**旧服务照常工作，这几分钟里改的语言不加计数（见下）。
- **迁移任务超时**（发布脚本约 10 分钟后放弃）时，任务可能还在等锁：先停掉那个 ECS 任务，查清 `users` 表上谁占着锁，再重跑。这时登录服务没有换版本。
- **退回**：`rollback-auth`、`rollback-web` 到记下的版本（命令见下）；数据库不回退，`language_rev` 留着。只退网页时，只是没有了保存语言后的续期和退出前的中止。
- 退回旧登录服务期间各站的表现：访问令牌不带 `language`、`language_rev`，秘书和 App 按「旧版登录服务」处理，只用本地的语言；博客页面查 `GET /api/auth/signed-in`（404）和保存语言都没有跨域头，保存在预检就被浏览器拦下、POST 不会发出，页面只看到网络错误；`POST /api/auth/language/sync` 秘书服务器调用得 403，App 得 404；两版版本号相同，退回和重新发布都不会要求重新同意。
- 退回期间、以及迁移到换服务之间改的语言不加计数，也不补：主页和博客读账号里的值，不受影响；「我的秘书」要等用户下次再点才跟上。没选过语言的账号在这期间选了的，读访问令牌的一方（「我的秘书」和 App）仍按没选过处理；主页和博客只看账号里的语言，非空就按选过处理。重新发布后不用做任何事，下一次保存起照常计数。

**协议 V3.5（博客搜索的词怎样记录，`update-privacy-blog-search`）**：只用 `release-auth`，不用发网页，没有数据库迁移。`LEGAL_VERSION` 现为 `2026-12-31`，必须等于实际发布日：不是就先改它（连同测试里的日期断言）并合进 `main`。发布后如果退回上一版，网页上已同意新版的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。

**协议 V3.6（复盘建议、网页版充值、按周练习、网页版语音输入、补上网页版，`update-privacy-secretary-features`）**：和 V3.5 计划同一天发，用同一个版本号 `2026-12-31`，只用 `release-auth`，没有数据库迁移，不发网页。版本号不变，已同意 V3.5 的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2026-12-31 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里 V3.5 的日期也要核对。复盘建议、网页版充值、按周练习在本版上线以后才对用户打开。

- **退回到 V3.5**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.5；已经打开的上述三个功能要先关掉。
- **退回到 V3.4 或更早**：网页上已同意 `2026-12-31` 的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。三个功能同样要先关掉。

**协议 V3.7（博客的评论、点赞和多人写作，`update-privacy-blog-interactions`）**：和 V3.5、V3.6 同一天上线，用同一个版本号 `2026-12-31`，只用 `release-auth`，没有数据库迁移，不发网页。版本号不变，已经同意过的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2026-12-31 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里 V3.5、V3.6 的日期也要核对。博客的阅读量、点赞、收藏、评论、举报和邀请在本版上线以后才打开。

- **退回到 V3.6**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.6；退回前先关掉博客的阅读量、点赞、收藏、评论、举报和邀请。
- **`add-blog-account-events`（注销时通知博客）**：博客的接收接口已于 2026-12-31 20:37 上线；博客里存账号编号的功能要等本改动上线以后才打开（见下一段）。

**注销时也通知博客（`add-blog-account-events`）**：博客的接收接口（`POST https://blog.curryxu.com/api/v1/internal/account-events`）已于 2026-12-31 20:37 上线（博客 `5f38ed01`）。博客要是退回到它之前的版本，博客那条通知会一直得 404，满 1 小时触发 `curryxu-com-account-event-stuck`。线上检查（`smoke`）不带令牌 POST 这个地址，应得 401。

- 发布用 `release-all`（注销确认说明也改了，所以网页要一起发；不能只用 `release-auth`）。没有数据库迁移。
- **前提**：博客里凡是存账号编号的功能（点赞、收藏、评论、举报、作者资料），都要等本改动上线以后才打开。所以发布前已经注销的账号不用补发。阅读量不存账号，不受影响。
- **博客开放存账号的功能以后，出问题优先往前修，不要退回到不含本改动的版本。** 一定要退时：
  - 先查登录库，结果是 0 才能退回：`SELECT count(*) FROM account_events WHERE target = 'blog';`（查这张表见 [apps/auth/README.md「注销通知」](../apps/auth/README.md#注销通知)）。不要靠卡住日志判断：事件满 1 小时才会记。旧版不看目标，会把剩下的博客通知发给秘书，秘书返回 2xx 后就删掉了。查完到旧版接管之前又有人注销的，这条检查挡不住。
  - 退回期间注销的账号，旧版只给秘书写通知，博客收不到，**重新发布以后也不会自动补**。服务日志和事件表里都查不出是哪些账号（注销不记日志，事件送达后即删）。
  - 只能人工对照：账号编号不复用、登录库的账号行只有注销会删，所以博客库里存着、登录库 `users` 表里查不到的编号，就是注销过的账号。这个办法没有演练过。

**协议 V3.8（聊天时发给 DeepSeek 的内容，`update-privacy-chat-history`）**：和 V3.5、V3.6、V3.7 同一天上线，用同一个版本号 `2026-12-31`，只用 `release-auth`，没有数据库迁移，不发网页。版本号不变，已经同意过的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2026-12-31 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里 V3.5、V3.6、V3.7 的日期也要核对。

- **退回到 V3.7**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.7。要先退回我的秘书里靠这一版才能上线的两样：发给 DeepSeek 的历史消息带发送日期、App 的上滑发送和读屏录音。

**协议 V3.9（目标可以不拆任务、按周月季年复盘，博客保存的时间，`update-privacy-standalone-goals`）**：只用 `release-auth`，没有数据库迁移，不发网页。`LEGAL_VERSION` 现为 `2027-01-01`，必须等于实际发布日：不是就先改它（连同测试里的日期断言）并合进 `main`。版本号变了，已经同意过的账号会被要求重新同意一次。

- **退回到 V3.8**：网页上已经同意 `2027-01-01` 的账号会被要求同意旧版，重新发布时再同意一次；App 续期不受影响。退回前要先退回或关掉靠这一版才能上线的几样：我的秘书的「目标可以不拆任务、按周月季年复盘」，博客的阅读量，博客的点赞和收藏（会存注销标记），博客的评论（同样存注销标记），我的秘书 App 用读屏等辅助功能录音。

**协议 V3.10（有道云笔记、接入外部服务、复盘归类、插件市场，`update-privacy-plugin-market`）**：和 V3.9 同一天上线，用同一个版本号 `2027-01-01`，只用 `release-auth`，没有数据库迁移，不发网页。先单独发布 V3.9，再发布这一版，不要合成一次发：历史版本里写着 V3.9 在 2027 年 1 月 1 日生效，「退回到 V3.9」也要它真的上过线才成立。版本号不变，已经同意过 V3.9 的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2027-01-01 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里 V3.9 的日期也要核对。我的秘书的上述四个功能在本版上线以后才对用户打开。

- **退回到 V3.9**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.9。退回前先关掉我的秘书的下面四个功能，都改它的线上配置，改法见它的 `deploy/README.md`：有道云笔记清空 `youdao_notes.allowed_user_ids`；外部服务清空 `remote_plugins.allowed_user_ids`；插件市场清空 `plugin_market.allowed_user_ids` 和 `plugin_market.reviewer_user_ids`（只关掉浏览、安装和上架，已经装上的市场插件里自建那一类照常能用）；复盘归类把 `review_categories.enabled` 设为 `false`。已经有人用过这四个功能时，不要退回，往前修一版：关掉功能以后，存下的密钥、送审的插件和归类结果都还在，V3.9 的正文没有写到它们。

**协议 V3.11（博客登录就能写、评论只由我们审核、有道云笔记选文件夹、一件事算几个目标、目标之间的上下级，`update-privacy-open-writing`）**：和 V3.9、V3.10 同一天上线，用同一个版本号 `2027-01-01`，只用 `release-auth`，没有数据库迁移，不发网页。版本号不变，已经同意过的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2027-01-01 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里的日期也要核对。博客对别人开放的写作和作者主页，以及我的秘书的「有道选文件夹」「一件事算几个目标」「目标之间的上下级」，在本版上线以后才打开。

- **退回到 V3.10**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.10。退回前要先关掉博客对别人开放的写作和作者主页，退回我的秘书的「有道选文件夹」「一件事算几个目标」「目标之间的上下级」。已经有人用过这些功能时，不要退回，往前修一版。

**协议 V3.12（管理页面上能看到什么、博客全站每天的阅读总数，`update-privacy-owner-console`）**：和 V3.9 到 V3.11 同一天上线，用同一个版本号 `2027-01-01`，只用 `release-auth`，没有数据库迁移，不发网页。版本号不变，已经同意过的账号不会被要求重新同意；只因为现在没有真实用户才这样做。上线日不是 2027-01-01 时，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，历史版本里的日期也要核对。管理页面的用户和概况、博客每天的阅读总数，在本版上线以后才打开。

- **退回到 V3.11**：版本号相同，不会要求任何人重新同意，只是正文回到 V3.11。退回前要先关掉管理页面的用户和概况，停掉博客每天的阅读总数。阅读总数已经开始记了，就不要退回，往前修一版。

**协议 V3.13（印象笔记插件，`update-privacy-yinxiang-notes`）**：只用 `release-auth`，没有数据库迁移，不发网页。`LEGAL_VERSION` 现为 `2027-01-02`，必须等于实际发布日：不是就先改它（连同测试里的日期断言）并合进 `main`。版本号变了，所有账号登录时都要重新同意一次。我的秘书的「印象笔记」插件在本版上线以后才打开。

- **退回到 V3.12**：网页上已经同意 `2027-01-02` 的账号会被要求同意旧版，重新发布时再同意一次；App 续期不受影响。退回前先清空我的秘书线上配置的 `yinxiang_notes.allowed_user_ids`。已经有人连过印象笔记时不要退回，往前修一版。

**协议 V3.14（博客关注作者、备份天数，`update-privacy-author-follows`）**：和 V3.13 同一天上线，用同一个版本号 `2027-01-02`，用 `release-all`（网页的注销提示也改了），没有数据库迁移。版本号不变，已经同意过 V3.13 的账号不会再被问一次（站长 2027-01-02 决定当天上线）。必须在 2027 年 1 月 2 日当天发布；过了零点，先把 `LEGAL_VERSION` 改成实际日期并合进 `main`，测试里的日期断言一起改，再发。博客「关注」的开关在本版上线以后才打开。

- **退回到 V3.13**：版本号相同，不会要求任何人重新同意，只是正文和注销提示回到上一版。退回前先关掉博客的关注开关。已经有人关注过作者时不要退回，往前修一版。

登录服务发布顺序：构建推镜像 → 迁移数据库 → 更新服务。任一步失败即停，可重跑：

```text
[10:00:00] 版本 0a1b2c3d 的镜像已在仓库里，跳过构建和推送
[10:00:00] 部署栈 curryxu-com-migrate（版本 0a1b2c3d）
[10:00:00] 运行数据库迁移任务
[错误] 迁移失败（任务 task0001，退出码 1），服务没有改动。日志：/ecs/curryxu-com/auth 里的流 migrate/migrate/task0001
```

- 迁移失败：服务没动。按打印的日志流名到 `/ecs/curryxu-com/auth` 日志组看。
- 新版本起不来：部署断路器自动回到旧版，脚本以失败结束。
- 线上检查不过：新版本已在线上，手动回滚。

回滚：

```bash
# 【GitHub】
# 找以前成功的发布
gh run list --workflow curryxu-com-release.yml
gh workflow run curryxu-com-release.yml --ref main -f action=rollback-auth -f version=<旧版本> -f url=https://curryxu.com
gh workflow run curryxu-com-release.yml --ref main -f action=rollback-web -f version=<旧版本> -f url=https://curryxu.com
```

- `rollback-auth`（`infra/rollback-auth.sh`）只换镜像，不跑迁移，表结构不回退。**只回滚到发布运行成功过的版本**：脚本只检查 ECR 里有这个标签，迁移失败过的版本也有标签。ECR 只保留最近 10 个镜像。
- `rollback-web`（`infra/rollback-web.sh`）把 `releases/<版本>/` 换回线上并清缓存。**同样只回滚到发布运行成功过的版本**：发布中途失败也可能已经存下这个目录。旧的 `assets/` 从不删除，发布前打开的页面仍可用。
- 版本不存在时什么都不改。
- **不要单独把静态页回滚到 `d09e67e1`（账号页改版）之前的版本**：更早的登录页没有验证码框，开启了两步验证的账号在网页上登不进去。要退到那么早，先回滚登录服务（`infra/rollback-auth.sh`），否则向前修。

```text
[错误] 版本 0a1b2c3d 的镜像不存在，没有做任何改动
```

工作流里实际跑的脚本是 `infra/check-version.sh`、`infra/release-auth.sh`、`infra/release-web.sh`、`infra/smoke.sh`。

### 首页「最近的文章」：上线顺序，以及分辨还没有文章和没取到

首页「最近的文章」接博客接口，2026-12-29 12:01 已上线（网页版本 `077315ba`）。安全策略要先放行博客来源，所以当时的顺序是：先运行了 `infra/edge.sh`，再用 `release-web` 发布了静态页；登录服务没有动。顺序反了，请求会被旧策略拦下，这一段显示占位两句，直到边缘更新。核对按下面的办法。

要退回：`rollback-web`，版本 `fa0c428a`（这次上线前的网页版本，命令见「发布与回滚」）。边缘多一个允许来源无害，不用退。

页面先带 `author=curry` 取文章，两种语言都为空时（比如博客没打开作者资料）再不带它取一遍。

两种情况页面一样，都显示「文章即将上线」。用能访问线上的电脑浏览器打开 `https://curryxu.com/`，开着开发者工具刷新一次：

- 控制台**没有**以「最近的文章没取到」开头的警告，网络面板里 `/api/v1/posts?author=curry&language=…&page_size=3` 以及随后不带 `author` 的请求都是 200 或 304 且 `items` 为空：还没有文章。
- 控制台**有**这条警告：没取到。按警告里的原因排查：
  - `状态码 …`：看博客服务。
  - `超时`：8 秒没答复。
  - `网络或被拦`：看网络面板里这条请求，是跨域头（博客只对 `https://curryxu.com` 放行）、安全策略（边缘是否已更新）还是连不上。
  - `格式不对`：答复和约定不一致，包括文章地址不在 `https://blog.curryxu.com/` 下。

发第一篇文章后确认首页出现；下线后刷新首页确认消失。

### 早报数据（`/daily/*`）

`/daily/*` 回源到另一个项目 aidaily 的桶 `ai-daily-<账号>-<区域>`，只读它的 `public/`。格式与权限约定见 `docs/contracts/daily-digest.md`。

读权限不在本仓库：aidaily 的桶策略（它的 `ai-daily-ci` 栈）要把本站分发 ID（`curryxu-com-edge` 的输出 `DistributionId`）作为参数传进去。**换了分发（ID 变化）后要一起更新**，否则页面读不到早报。

网页的发布与回退只写本站桶，不影响早报数据。

## 更换密钥

密钥是 Secrets Manager 里的 `curryxu-com/auth`。脚本不打印密钥值，本机不留私钥。身份【curryxu】。**一步一条命令，上一步检查通过再做下一步。** 服务还没部署时重启会跳过。

| 换什么 | 命令（【curryxu】） | 说明 |
|---|---|---|
| 回源密钥 | `infra/secrets.sh origin 1`，然后 `origin 2`，然后 `origin 3` | ① 负载均衡同时认新旧两个 → ② 分发改发新值 → ③ 去掉旧值 |
| 签名私钥（例行） | `infra/secrets.sh signing 1`，然后 `signing 2`，然后 `signing 3` | ① 公开新公钥 → ② 换私钥 → ③ 换任务完成满 930 秒后删旧公钥 |
| 签名私钥泄露 | `infra/secrets.sh signing-leaked` | 直接换，现有访问令牌立刻失效 |
| 验证码密钥 | `infra/secrets.sh code-hmac` | 未用的验证码失效，重新获取即可 |

每一步做完看一次线上检查（`-f action=smoke -f url=https://curryxu.com`）。`signing 3` 做早了会拒绝：

```text
旧私钥签的令牌可能还没过期：要满 930 秒，还差 309 秒
[错误] 没有删旧公钥
```

失败后运行什么（以脚本实际打印的提示为准）：

| 失败在 | 接着运行 |
|---|---|
| `origin 1` 写入之后（重启或 base 部署） | `origin 2`（`origin 1` 不能重跑；`origin 2` 会先重做重启和 base 部署） |
| `origin 2`、`origin 3` | 重跑同一条 |
| `signing 1` 写入之后 | `signing 2`（会先重做重启） |
| `signing 2`、`signing 3` | 重跑同一条 |
| `signing-leaked`、`code-hmac` | 重跑同一条（会再换一次新值） |
| `等待期间密钥被别处改过` | 查清是谁改的，按当前状态运行 |
| `现在的状态是 …，不能做第 N 步` | 按提示里的状态做对应的下一步 |

```text
[10:00:00] 密钥已更新
[10:00:00] 重启服务 curryxu-com-auth
[错误] base 栈部署失败。查清原因后运行 infra/secrets.sh origin 2（origin 1 已经写入，不能重跑；origin 2 会先重做重启和 base 部署）
```

怀疑回源密钥泄露时按上面的三步换。

## 两步验证

登录服务的两步验证（验证器验证码）。设计见 change `add-two-step-verification` 的 design.md（归档后在 `openspec/changes/archive/` 下）。验证器密钥加密后存库，加密密钥是 `curryxu-com/auth` 里的 `AUTH_TOTP_KEY`。**这个值没有更换工具，不要改也不要删**：改了以后已开启账号的验证码全部失效（恢复码和下面的清除命令仍可用）。

### 账号页改版的上线记录（2026-12-28）

账号页改版（`update-account-page`）和两步验证在 2026-12-28 上线，顺序是秘书 → 网页 → 登录服务。验收见两个 change 归档目录里的 verification.md。接口约定在 `docs/contracts/login.md`，改了要转给博客和秘书应用。

| 步 | 版本 | 退回用的版本 |
|---|---|---|
| 秘书（mysecretary PR #138） | `588406b3` | 请秘书方退回 |
| 网页（`release-web`） | `d09e67e1` | `95a1c351` |
| 登录服务（`release-auth`） | `d09e67e1` | `578b0ed3` |

### 退回

用上表的退回版本。**先退登录服务**，账号页自动收起新功能，隐私政策一起退回。登录服务没退时**不要单独退秘书**。确需再退网页、秘书时，放在退登录服务之后：网页用 `rollback-web`（命令见「发布与回滚」），秘书请秘书方退回。

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=rollback-auth -f version=578b0ed3 -f url=https://curryxu.com
```

- 新表和新列留着，不回滚迁移。**回滚期间两步验证不生效，只凭密码就能登录**，要告诉 owner。
- 退登录服务后 15 分钟内，旧令牌还可能让秘书改昵称提示失败。
- 退回期间在秘书里改的昵称只存在秘书，重新发布后两边不一定自动对齐，要等用户再改一次。
- **不要单独把静态页回滚到 `d09e67e1`（账号页改版）之前的版本**：更早的登录页没有验证码框，开启了两步验证的账号在网页上登不进去。要退到那么早，先回滚登录服务（`infra/rollback-auth.sh`），否则向前修。
- 网页退到 `d09e67e1` 之前时，隐私政策里「可在账号页面修改昵称」暂时不成立，要尽快修好重发。

### 退回之后重新发布

**Agent 运行或触发任何一步之前必须先问 owner。** 网页也退过的话先发网页，再发登录服务，不用 `release-all`。上一步没成功不做下一步。版本号取 `git rev-parse --short=8 origin/main`。

**1. 网页**（没退过网页就跳过）。

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=release-web -f version=<版本> -f url=https://curryxu.com
```

**2. 确认加密密钥还在。** 已经有时打印 `AUTH_TOTP_KEY 已经存在，保持原值`，不改任何东西。

```bash
# 【curryxu】
infra/secrets.sh totp-key
```

**3. 登录服务。** 先看 `LEGAL_VERSION`：协议正文没变就不用改。

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=release-auth -f version=<版本> -f url=https://curryxu.com
```

**发新协议时 `release-auth` 当天没发成、改天再发**：只改 `LEGAL_VERSION` 这一个日期（改成实际发布日期），合进 `main`，再用新的版本号发 `release-auth`。网页不用重发：只有登录服务用这个日期，网页上的协议版本号是从登录服务的接口取的。

**4. 验证**：用无痕窗口走一次网页两步登录（验证器验证码，或一个恢复码）。

### 清除一个账号的两步验证

验证器和恢复码都丢了时用。删掉该账号的密钥、恢复码和全部会话，解除账号锁定；之后只凭密码登录，需要的话重新开启。没有任何网络接口能做这件事。要求含本功能的版本已经发布过（脚本用迁移栈里最后一次发布的任务定义）。

运行前先确认来信的人就是账号本人：

1. 只处理从该账号注册邮箱发来的来信。不以发件人显示名称为准，也不接受信里另给的地址。
2. 回信发到注册邮箱，等对方从该邮箱回复确认后，才运行下面的脚本。
3. 清除后回信提醒：先重置密码，再重新开启两步验证。

```bash
# 【curryxu】邮箱只在本机算成 SHA-256，AWS 记录和日志里没有邮箱
infra/totp-reset.sh <邮箱>
```

```text
[10:00:00] 运行清除两步验证的任务
[10:00:00] 已清除（任务 task0001）。现在只凭密码即可登录
```

只有任务确定没有启动时，脚本才说「什么都没改」。其余失败（启动结果不明、等待超时、读不到结果、退出码不是 0）都说「不确定有没有清除」，并打印查日志的命令，例如邮箱没有账号时：

```text
[错误] 不确定有没有清除：任务 task0001 没有成功结束，退出码 1。日志里 totp_reset_failed 的原因是 account_not_found 时，是邮箱没有账号，什么都没清
确认方法（任务和日志可能有延迟，没查到就过几分钟再查）：
  aws logs filter-log-events --region ap-southeast-1 --log-group-name /ecs/curryxu-com/auth --log-stream-name-prefix migrate/migrate/task0001 --start-time 1798362000000 --filter-pattern '?totp_cleared ?totp_reset_failed' --query 'events[].message' --output text
有 totp_cleared 就是已清除。直接重跑是安全的（清除可以重复做）。
```

日志里成功是 `totp_cleared`（只带账号编号），失败是 `totp_reset_failed`。查日志用【curryxu】。邮箱会留在本机的命令历史里。

## 共用栈

ALB、集群、数据库、发信身份、告警主题所在的栈 `mysecretary-base`，模板（`infra/cfn/shared.yaml`）和脚本（`infra/shared.sh`）由本仓库管；栈名、资源名和标签不改。设计见 `openspec/changes/archive/2026-12-27-refactor-shared-infra-ownership/design.md`。

### shared.sh

【管理员】运行，本机要有 `aws` 和 `python3`，区域固定 `ap-southeast-1`。

| 子命令 | 做什么 |
|---|---|
| `bash infra/shared.sh apply` | 用 `infra/cfn/shared.yaml` 更新：建变更集 → 检查变更清单 → 输入 `yes` 才执行这一份（有删除项时多问一次） |
| `bash infra/shared.sh compare` | 只读，比对线上模板与本地模板 |
| `bash infra/shared.sh lock` | 挂拒绝一切更新的栈策略。之后 `apply` 执行时临时放开，结束收回 |

变更清单只放行新增、`Replacement=False` 的修改、保留实物（`PolicyAction=Retain`）的删除，其他一律拒绝、不执行。

参数：线上栈已有的沿用原值（脚本不读值）。模板里新增的参数，有默认值的用默认值；没有默认值的，脚本在建变更集之前报出参数名并停下，给它在模板里写上默认值再跑。改已有参数的默认值不会生效（仍沿用线上值）。

脚本超过 20 分钟就不再等。**超时不等于失败**：不取消、不退回，更新可能仍在进行，更新结束前建不了变更集；按它打印的提示做。中途被打断或失败时它会说明怎样查栈状态；提示栈策略没有收回时马上 `bash infra/shared.sh lock`。

撤销一次改动：把 `shared.yaml` 改回去再 `apply`。新加的资源如果没带 `DeletionPolicy: Retain`，改回去时会被脚本拒绝（真删）。

## 收信转发

发到 `support@curryxu.com` 的信转到 owner 的私人邮箱。栈是 `support-mail`，规格见 `openspec/specs/support-mail/spec.md`，设计见 `openspec/changes/archive/2026-12-26-add-support-mail-forwarding/design.md`。**本节的 AWS 命令除查处理日志外都用【管理员】**：日常身份读不了收信规则集，也建不了这个栈。

原信在 S3 保存 30 天，日志保存 14 天。桶名是 `support-mail-<栈 ID 里的 UUID>`，刻意不带 `curryxu-com-` 前缀：日常身份能读、删、改所有 `curryxu-com-*` 桶，客户来信不能放在里面。栈名 `support-mail` 和告警名 `support-mail-*` 不带这个前缀也是同一个原因：日常身份能改、能删带前缀的栈和告警，改栈能把收件邮箱读出来。费用仍按标签 `Project=curryxu-com` 记在本站预算里。

### 部署

先在本机写配置文件 `~/.config/curryxu-com/mail.env`（放在别处时用环境变量 `CURRYXU_MAIL_CONF` 指过去），只要一行。不加引号，不能是 `@curryxu.com` 的地址；**这个地址不要写进仓库、Issue 或聊天记录**。

```text
FORWARD_TO=<你的邮箱>
```

```bash
# 【管理员】
infra/mail.sh
```

```text
[10:00:00] 部署栈 support-mail
Successfully created/updated stack - support-mail
[10:00:00] 栈 support-mail 部署完成，收信规则集 curryxu-com-mail 已生效
```

脚本在改任何东西之前停下的情形：身份是 `curryxu` 或 `curryxu-com-*` 角色、权限不够、配置文件缺失或格式不对、区域里正在生效的是别的收信规则集（一个区域只能生效一套，脚本不会顶掉别人的）。部署期间别人启用了另一套时，栈照常部署，但不启用本站的规则集，处理完再重跑。

首次部署失败时会留下一个空桶（模板设了删栈保留），里面可能有 SES 建规则时写的测试对象；可以在控制台先清空、再删掉。

改了转发程序（`infra/mail/index.js`）、模板或收件邮箱后，重跑 `infra/mail.sh` 即可更新。

### 验证

1. 用另一个邮箱给 `support@curryxu.com` 发一封带中文主题和附件的信，几分钟内应收到转发，发件人名字与附件正常。
2. 在收到的信上点回复，收件人应是原发件人。对方会看到你的私人邮箱。
3. 在登录页发一次验证码，确认发信照常。
4. 【管理员】查 DKIM，应为 `SUCCESS`：

```bash
# 【管理员】
aws sesv2 get-email-identity --region ap-southeast-1 --email-identity curryxu.com --query DkimAttributes.Status --output text
```

### 让 curryxu 能读处理日志

做一次即可。`infra/iam/support-mail-log-read.json` 只允许对日志组 `/aws/lambda/curryxu-com-mail` 做 `logs:FilterLogEvents`；`curryxu-com-deploy` 快到字符上限，所以作为内联策略单独加到用户 `curryxu`。在仓库根目录运行：

```bash
# 【管理员】添加
aws iam put-user-policy --user-name curryxu --policy-name support-mail-log-read --policy-document file://infra/iam/support-mail-log-read.json
```

撤掉：

```bash
# 【管理员】撤销
aws iam delete-user-policy --user-name curryxu --policy-name support-mail-log-read
```

加了之后 `curryxu` 仍读不到来信和函数配置（里面有收件邮箱），也改不了收信栈和告警。

### 告警

都发到现有的运维告警邮件。邮件里没有信的内容和编号，编号到日志里查。

| 告警 | 意思 | 怎么办 |
|---|---|---|
| `support-mail-alert` | 日志里出现 `MAIL_ALERT`：超过每小时上限、扫描没有结论、发送结果不明、改发了短通知，或收件地址对不上 | 按下面的步骤查 `reason`，需要时取原信 |
| `support-mail-errors` | 函数出错或超时 | 查日志里的 `failed`，取原信 |
| `support-mail-dropped` | 重试用完，这封信的事件被丢弃 | 取原信；日志里没有时列出桶里的对象 |
| `support-mail-bounce` | 转发信被你的邮箱退回 | 取原信，再查抑制名单 |
| `support-mail-reject` | SES 拒发了转发信（例如检出病毒） | 取原信，**不要打开附件** |
| `support-mail-complaint` | 转发信被标成垃圾邮件 | 查抑制名单。**不要在邮箱里把转发信标为垃圾** |

### 查看没转发成的信

**扣下、超限、发送结果不明的信不会自动补发**，要人来取。函数抛错时 Lambda 自己最多重试 2 次，之后丢弃。

扣下的信（垃圾或病毒、仿冒发件域、退信或自动回复）不触发告警，正常来信被误判时只能这样发现。**每周至少查一次**：日志只留 14 天，过期后查不到编号。

1. 从日志找编号（`messageId`）和原因（`reason`）。加了上面的只读策略后，下面三条现在用日常身份就能跑。

每周查按规则扣下的信（不告警）。`days` 是往前查几天（最多 14）；要查指定的一段，把 `start`、`end` 换成毫秒时间戳。什么也没输出就是没有被扣下的：

```bash
# 【curryxu】
days=7
end=$(( $(date +%s) * 1000 ))
start=$(( end - days * 86400 * 1000 ))
aws logs filter-log-events --region ap-southeast-1 --log-group-name /aws/lambda/curryxu-com-mail --start-time "$start" --end-time "$end" --filter-pattern '?held_scan ?held_dmarc ?held_loop' --query 'events[].message' --output text
```

需要时再查：

```bash
# 【curryxu】需要你处理的
aws logs filter-log-events --region ap-southeast-1 --log-group-name /aws/lambda/curryxu-com-mail --filter-pattern MAIL_ALERT --query 'events[].message' --output text
# 【curryxu】某一封信的全部记录
aws logs filter-log-events --region ap-southeast-1 --log-group-name /aws/lambda/curryxu-com-mail --filter-pattern '"<messageId>"' --query 'events[].message' --output text
```

| `reason` | 意思 |
|---|---|
| `received` | 收到来信，记下扫描结论；之后还有一行处理结果 |
| `duplicate_sent`、`duplicate_held` | 同一封信又被处理了一次（`duplicate_*`），之前已发出或已扣下，这次什么都不做 |
| `forwarded` | 已转发 |
| `notice`、`rejected` | 原样发不了（过大、格式异常或被拒收），改发了短通知 |
| `held_scan`、`held_dmarc`、`held_loop` | 垃圾或病毒、仿冒发件域、退信或自动回复，按规则扣下 |
| `verdict_unknown` | 扫描没有结论，没有转发 |
| `rate_limited` | 过去 60 分钟已发满 20 封，没有转发 |
| `unconfirmed` | 上次发送结果不明，为免重复不再发 |
| `recipient_mismatch` | 收信规则调了函数，但收件人里没有客服地址，没有转发；查收信规则和程序的地址匹配 |
| `failed` | 处理出错，`error` 是错误名 |

转发信里不带原来的收件人和抄送；想看发给了谁、抄送了谁，也按下面的步骤取原信。

2. 取出原信。先取桶名，再按编号下载到一个新的临时目录：

```bash
# 【管理员】
aws cloudformation describe-stacks --region ap-southeast-1 --stack-name support-mail --query "Stacks[0].Outputs[?OutputKey=='MailBucket'].OutputValue | [0]" --output text
# 【管理员】日志里找不到编号时，按时间列出所有来信。
# 其中 inbound/AMAZON_SES_SETUP_NOTIFICATION 是 SES 建规则时写的测试对象，不是来信
aws s3 ls s3://<桶名>/inbound/ --region ap-southeast-1
# 【管理员】
d="$(mktemp -d)"
aws s3 cp "s3://<桶名>/inbound/<messageId>" "$d/mail.eml" --region ap-southeast-1
open -R "$d/mail.eml"
```

用邮件客户端或文本编辑器看，不要点里面的链接和附件。**`held_scan` 的信可能带病毒，不要打开**。看完在访达里把这个本地副本移到废纸篓并清倒。

### 收件人进了抑制名单

你的邮箱退信或投诉一次后，SES 会把它列入账号的抑制名单，之后的转发都送不到。先解决退信原因（邮箱满了、拦截规则），再移出：

```bash
# 【管理员】查；不在名单里时报 NotFoundException
aws sesv2 get-suppressed-destination --region ap-southeast-1 --email-address '<你的邮箱>'
# 【管理员】移出
aws sesv2 delete-suppressed-destination --region ap-southeast-1 --email-address '<你的邮箱>'
```

### 每年清一次 QQ 邮箱

隐私政策承诺：客服来信在 QQ 邮箱里的副本和我们的回信，处理完后 1 年内删除。每年清一次，两次之间不超过 12 个月（在日历里设提醒），第一次在收信上线后 12 个月内做。

平时：在 QQ 邮箱建「客服」文件夹。处理完一封就把它移进去；客户以后直接发到你 QQ 邮箱的后续来信也移进去。

每年清：

1. 打开「客服」，记下里面的客户地址（转发来信看发件人名称，「[未直接转发]」通知看正文的「发件人」一行）。再到各邮件夹搜 `forwarder@curryxu.com`，补上忘了移的；收件箱里客户直接发来的信，地址也记下。
2. 逐个搜这些地址，范围是所有邮件夹：收件箱、「客服」、「垃圾箱」、「已发送」、「草稿箱」、「已删除」和自建的邮件夹。
3. 处理完的来信、通知、回信和草稿全部删除，不论处理完多久；未处理完的留着。
4. 最后清「已删除」：刚删进来的和原先就在里面的，都彻底删除。

### 停用与撤销

停用（只停收信规则集，栈和已存的信都留着）。停用期间发给 `support@` 的信会被退回。重新启用就重跑 `infra/mail.sh`。

```bash
# 【管理员】
infra/mail.sh off
```

彻底撤销：**先停用**（生效中的规则集删不掉），再删栈，MX 记录随之删除。桶会保留，里面的信仍在收到 30 天后自动删除；之后在控制台删掉空桶。

```bash
# 【管理员】
aws cloudformation delete-stack --region ap-southeast-1 --stack-name support-mail
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name support-mail
```

### 费用

每月约 1 美元以内：6 个告警和 1 个自定义指标约 0.8；SES 收发每千封约 0.1；Lambda、DynamoDB、S3、日志在这个用量下接近 0。

## 踩坑检查

「自动」指 `make infra-check` 会查。它现在需要 Docker 和本机镜像 `curryxu-auth:local`（先 `make build`，或 `docker build -t curryxu-auth:local apps/auth`；**不会自动重建旧镜像**）。

| 坑 | 怎么查 |
|---|---|
| ECS 覆盖 `HOSTNAME`，服务只监听内网地址，首发回滚 | 自动：`infra/tests/check-auth-listen.sh` |
| `/api` 全部 502 且 `x-cache: Error from cloudfront`，负载均衡有 TLS 握手失败（`ClientTLSNegotiationErrorCount`） | 查 `infra/cfn/edge.yaml` 函数 `curryxu-com-api-origin` 里的 `hostHeader`、`sni`、`allowedCertificateNames`。自动部分只断言模板里三项都是 `curryxu.com`，线上握手要部署后请求 `/api` 才能确认 |
| 各层重定向的 `Location` 带 `:443` | 自动：线上检查把 `:443` 视为等价 |
| 改模板默认值不生效 | 自动：断言脚本传了模板的每个参数 |
| 首次创建失败的栈不能更新 | 自动：脚本处理 `ROLLBACK_COMPLETE`（删掉重建） |
| 文档里的脚本不存在或不可执行 | 自动：测试检查本手册 |
| 登录服务 keep-alive 必须大于共用 ALB 空闲超时，否则偶发 502 | **手动**：现在是 125 秒（`apps/auth/src/app.setup.ts`）对 120 秒（本仓库 `infra/cfn/shared.yaml`，2026-12-25 只读查线上也是 120）。改一边要同时改另一边 |
| CI 角色缺隐含权限，首发 `AccessDenied` | 按 CloudTrail 的动作名补；CI 的栈不含 IAM 资源，不会因回滚卡死 |
| OIDC `sub` 格式不符被 STS 拒绝 | `ci.sh` 用 `gh api` 取数字 ID；首发失败看 CloudTrail 里实际的 `sub` |
| 本机访问不了 `*.curryxu.com`（公司网络断开连接） | 线上检查只在 Actions 跑，人看页面用手机流量；`base.sh` 经 AWS 接口查秘书和博客。`aws` 自己报 SSL 错时换网络 |
| 上游接口变了、注册全挂 | 手机验收走一遍真实注册 |
| 提示出现在屏幕外 | 手机验收：不勾协议点按钮，看得到提示 |
| 改了 `apps/home/edge/` 忘了同步模板 | 自动：函数与响应头逐字比对 |

## 费用

每月新增（ap-southeast-1 公开按需价，1 个任务常驻）：

| 项目 | 美元/月 |
|---|---|
| Fargate ARM 0.25 vCPU + 0.5 GB | 9.0 |
| 任务公网 IPv4 | 3.65 |
| Secrets Manager 2 个（`curryxu-com/auth`、`curryxu/db`） | 0.8 |
| CloudWatch 告警（7 个，其中数据库 2 个约 0.2）、自定义指标、日志 | 约 0.8 |
| ECR、S3 | 约 0.1 |
| **合计** | **约 14–15** |

不含共用 ALB 与 RDS、秘书为拆库另建的两个密钥、SES 发信、超出免费额度的 CloudFront、流量与 Actions 分钟数、税。预算 `curryxu-com-monthly` 按标签 `Project=curryxu-com`，上限 20 美元，邮件直接发给 owner。

## 拆除顺序

先问 owner。共用的 ALB、集群、数据库在栈 `mysecretary-base` 里（见「共用栈」）。删秘书自己的栈不影响本站，但**删 `mysecretary-base` 会连带本站**。

收信栈 `support-mail` 用着 `mysecretary-base` 的 SES 身份和告警主题：删那个栈之前，【管理员】先按「收信转发」的「停用与撤销」停用并删掉它。

1. 【curryxu】删 `curryxu-com-app`，等删完；再删 `curryxu-com-migrate`：

```bash
# 【curryxu】
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-app
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-app
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-migrate
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-migrate
```

2. 删 CI 角色与仓库 secrets：

```bash
# 【curryxu】
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-ci
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-ci
# 【GitHub】
gh secret delete AWS_ROLE_ARN
gh secret delete EXPECTED_ACCOUNT_ID
```

3. `edge`：
   1. 摘掉别名：【管理员】在控制台从分发上去掉备用域名（`edge.sh` 不会替你摘）。
   2. 【curryxu】清空静态桶（桶名是栈输出 `WebBucketName`），再删栈：

```bash
# 【curryxu】
aws s3 rm s3://<桶名> --recursive --region ap-southeast-1
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-edge
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-edge
```

根域名记录会保留，【管理员】在 Route 53 控制台手工删或改指别处。
4. 删 `base`：**会一起删掉 ECR 仓库里的全部镜像和 ALB 证书**，并移除监听器上本站的两条规则和证书。

```bash
# 【curryxu】
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-base
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-base
```

5. 【管理员】删密钥 `curryxu-com/auth`、用户上的 `curryxu-com-deploy` 和两个策略，并撤掉内联策略 `support-mail-log-read`（命令见「收信转发」的「让 curryxu 能读处理日志」）。`curryxu` 库在共用的 RDS 上，另行决定。us-east-1 证书若别处不用可删。

### 监听器出问题时紧急止损

删掉优先级 110、111 两条规则，秘书和博客回到原状；发往 `curryxu.com` 的请求（含 `/api`）会落到监听器的默认动作（固定 404），本站接口不可用。

```bash
# 【curryxu】先取两条规则的 ARN
aws cloudformation describe-stack-resources --region ap-southeast-1 --stack-name curryxu-com-base --query "StackResources[?ResourceType=='AWS::ElasticLoadBalancingV2::ListenerRule'].PhysicalResourceId" --output text
# 【curryxu】每个 ARN 运行一次
aws elbv2 delete-rule --region ap-southeast-1 --rule-arn <ARN>
```

直接重跑 `base.sh` 不会补回规则。恢复按这个顺序做：

1. 【curryxu】删 `curryxu-com-app`（它用着 `base` 的目标组），等删完：上面第 1 步的前两条命令。
2. 【curryxu】删 `curryxu-com-base`，等删完：

```bash
# 【curryxu】
aws cloudformation delete-stack --region ap-southeast-1 --stack-name curryxu-com-base
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name curryxu-com-base
```

3. 【curryxu】运行 `infra/base.sh`。
4. 【GitHub】重新发布登录服务（`action=release-auth`，版本是 `main` 当前提交，`url` 填 `https://curryxu.com`）。

删 `base` 时 ECR 里的镜像全部丢失，**之前的版本不能再用 `rollback-auth` 回滚**。
