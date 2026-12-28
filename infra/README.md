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

**Agent 运行任何会改 AWS 或 GitHub 的命令、或触发任何工作流之前，必须先问 owner，并逐条列出要做的动作。** 只读命令（`describe`、`get`、`list`）不用问。上线时合并成四次授权（见「上线」）。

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
- AWS CLI 升级到认识 `cloudfront update-domain-association` 的版本（`cutover.sh` 第一步会检查）。
- 秘书的 `mysecretary-base` 栈已经更新过（2026-12-25 只读确认 `UPDATE_COMPLETE`，三个库的密钥和本站要读的输出都在）；建库第一步（`db-split.sh step1`）**已于 2026-12-25 22:48 完成**。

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

部署后再用手机流量打开 `https://mysecretary.curryxu.com/health` 和 `https://blog.curryxu.com/healthz`，都应正常返回（之后的线上检查也会查这两个地址：博客不是 200 算失败，秘书不是 200 只打印「提示」）。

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

首次发布 `url` 必填，没有默认值，这次**必须**填默认域名：此时 `curryxu.com` 还是旧站，对它做线上检查必然失败。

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

### 第二次授权：切换域名

根域名记录这一步不改。两个分发都不停用。

```bash
# 【curryxu】
infra/cutover.sh new
```

```text
[10:00:00] 旧分发配置已存到 ~/.curryxu-com-backup/old-distribution-20261225-232808.json
[10:00:00] 移别名之前先按原值部署一次
[10:00:00] 部署栈 curryxu-com-edge（AttachDomain=false）
[10:00:00] 栈 curryxu-com-edge 部署完成：https://d111.cloudfront.net
[10:00:00] update-domain-association：把 curryxu.com 移到分发 E111
[10:00:00] 部署栈 curryxu-com-edge（AttachDomain=true）
[10:00:00] 栈 curryxu-com-edge 部署完成：https://d111.cloudfront.net
[10:00:00] 切换完成：curryxu.com 在分发 E111 上。根域名记录没有改
```

它先把旧分发配置存到 `~/.curryxu-com-backup`（含账号号码，不要进仓库），按原值部署一次 `edge`，移别名，再以 `AttachDomain=true` 部署。`update-domain-association` 因旧分发没停用被拒时，它自动改用备用办法（写 TXT 记录 `_.curryxu.com` 后 `associate-alias`）。生效要几分钟，期间不同地区可能看到旧站或新站。

然后 owner 做：

```bash
# 【GitHub】
gh workflow run curryxu-com-release.yml --ref main -f action=smoke -f url=https://curryxu.com
```

手机验收（用手机流量，不要连公司网络）：主页；用**不在秘书里的**邮箱注册（收得到验证码信，昵称正确）；不勾协议直接点按钮，看得到提示；登录、退出、协议页、`next` 跳转。

- 误用了秘书里的邮箱：在账号页注销那个账号。账号这时还没搬，不用做别的；以后搬账号时如果因为这个邮箱停下（它遇到冲突一行都不写），注销后由【管理员】在秘书仓库重跑 `deploy/db-split.sh move-users`。
- 注销测试账号后，秘书的通知接口在切换窗口（约定 §13 第 3 步）之前不存在，通知会一直重试，1 小时后 `curryxu-com-account-event-stuck` 报警，属预期；下面「第三次授权」用它确认告警真的能送到，所以验收时**一定要注销一次测试账号**。

#### 回退

线上检查或手机验收不过：

```bash
# 【curryxu】
infra/cutover.sh old
```

```text
[10:00:00] update-domain-association：把 curryxu.com 移到分发 EDBL6ZL4AAU2D
[10:00:00] 部署栈 curryxu-com-edge（AttachDomain=false）
[10:00:00] 栈 curryxu-com-edge 部署完成：https://d111.cloudfront.net
[10:00:00] 回退完成：curryxu.com 在旧分发上
```

它会先把根域名记录改回旧分发（如果改过），再移回别名。

#### 切换脚本报错时

下表的命令身份都是【curryxu】。

| 现象 | 做法 |
|---|---|
| `记录指向 …，既不是旧分发也不是新分发`、`记录不是唯一一条别名记录` | `new`、`old` 都在改任何东西之前停下。到 Route 53 查清 `curryxu.com` 的 A、AAAA 是谁改的，改回指向两个分发之一后重跑 |
| `读不到 curryxu.com 的 A 记录`（或 AAAA） | 什么都没改。确认身份和网络后重跑 |
| `移别名之前的部署失败，别名没有动` | 修掉原因，重跑 `infra/cutover.sh new` |
| `现在读不到别名在哪里` | 用手机流量打开 `https://curryxu.com`，或在 Actions 里运行 `smoke`：打不开就马上 `infra/cutover.sh old`；正常就等栈不再是 `*_IN_PROGRESS` 后重跑 `infra/cutover.sh new` |
| `两个分发现在都没有别名` | **现在**运行 `infra/cutover.sh old` |
| `别名不在新分发上了（回滚摘掉了它）` | **马上** `infra/cutover.sh old`，查清原因之前不要再切 |
| `别名仍在新分发上` | 站点正常。修掉原因后重跑 `infra/cutover.sh new`，或 `old` 回退 |
| CloudFront 报「DNS 记录指向另一个分发」一类的错 | 先 `infra/cutover.sh old`，再 `infra/cutover.sh new` |
| `new` 报 `移别名失败`，原因是源分发没有停用 | 两个分发都不要停用；运行 `infra/cutover.sh new --associate-alias` |
| `old` 报没有权限移别名（`AccessDenied`） | 可试 `infra/cutover.sh old --associate-alias` |
| `associate-alias 失败` | TXT 刚写入可能还查不到，过几分钟同样参数重跑；一直失败且站点打不开，控制台给目标分发加备用域名 `curryxu.com` |

第二步部署失败后没有任何分发挂着域名时，直接 `infra/cutover.sh old`：

```text
[10:00:00] 两个分发都没有别名 curryxu.com，用 update-distribution 加回旧分发
[10:00:00] 回退完成：curryxu.com 在旧分发上
```

### 第三次授权：改 DNS，测告警邮件

```bash
# 【curryxu】线上检查与手机验收都过了才做
infra/dns.sh point-new
```

```text
[10:00:00] 把 curryxu.com 的 A、AAAA 记录指向 d111.cloudfront.net
```

回退仍是 `infra/cutover.sh old`。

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

### 第四次授权：切换 7 天后删旧资源

先让 owner 看检查结果，并确认秘书和 App 里没有 `curryxu.com/download` 链接、APK 能从 GitHub Releases 拿到。

```bash
# 【curryxu】只检查，什么都不删
infra/cleanup-old.sh
```

```text
旧分发近 7 天请求数：42.0
将删除：
  CloudFront 分发 EDBL6ZL4AAU2D（d1swogufpdr3am.cloudfront.net）
  源访问控制 E2QFRK1Y1B6801
  S3 桶 curryxu-com-site-123456789012（连同全部对象）
[10:00:00] 检查通过。确认要删再运行 infra/cleanup-old.sh --delete
```

同意后（要在终端里运行，按提示输入 `curryxu.com`；**删完就不能再 `cutover.sh old`**）：

```bash
# 【curryxu】
infra/cleanup-old.sh --delete
```

删旧分发、旧 OAC、旧桶。证书、它的验证记录和所有 DNS 记录保留。中途失败可重跑。

旧桶开过版本控制时，脚本在删任何东西之前就拒绝，重跑也不会继续。这时三样都要【管理员】在控制台手工删：停用并删除旧分发 `EDBL6ZL4AAU2D`，删除源访问控制 `E2QFRK1Y1B6801`，清空（含全部对象版本）并删除旧桶。删之前照样要过上面的检查和确认。

用过备用办法的话，【管理员】在 Route 53 控制台删掉 TXT 记录 `_.curryxu.com`。

根域名的 A、AAAA 记录一直留在 CloudFormation 之外，只由 `infra/dns.sh point-new` 和 `infra/cutover.sh old` 改。

到这里本站上线结束。之后博客和秘书按约定 §13 另外切换，顺序是博客切换上线、`db-split.sh step2`、`move-users`、三站共用协议、秘书 PR 122（管理员跑它的 `release.sh`）、新 App，步骤在各自的手册里，由协调者安排。秘书上线后，核对 `move-users` 搬账号之后有没有新增、注销或改密码的账户。

## 发布与回滚

只能手动触发，推送和合并不会发布。AWS 侧只认 `main` 分支。**Agent 触发前必须问 owner。**

**账号页改版（`update-account-page`，连同两步验证）这次上线不用 `release-all`**，也不照下面的样例发，按「两步验证」一节里的「账号页改版这次的上线顺序」做。

```bash
# 【GitHub】action: release-all（先登录服务后静态页）、release-auth、release-web
# 版本号取下面两条的输出
git fetch origin
git rev-parse --short=8 origin/main
gh workflow run curryxu-com-release.yml --ref main -f action=<release-all、release-auth 或 release-web> -f version=<main 当前提交前 8 位> -f url=https://curryxu.com
```

**前提：密钥 `curryxu-com/auth` 里要先有 `AUTH_TOTP_KEY`，否则登录服务不能发布**（`release-auth`、`release-all`、`rollback-auth` 都一样）。补法见「两步验证」上线步骤第 1 步。没补就发布：新任务取不到密钥、起不来，部署断路器回到旧版，发布以失败结束；旧版继续服务，但 `release-*` 这次的数据库迁移已经跑过；`release-all` 的静态页也不会发。补上密钥后重跑即可。账号页改版这次先发静态页、后发登录服务，两次分开发，补上密钥后只重跑 `release-auth`。

版本必须等于远端 `main` 当前提交；要回到旧版本用回滚。发布作业先跑 `make check`，发布后自动跑线上检查（`url` 必填：切换后填 `https://curryxu.com`，切换前填默认域名）。

**协议 V3.2（两步验证数据）**：合并不会上线，但合并以后，任何一次 `release-auth` 或 `release-all` 都会把新协议发出去。版本号和生效日期取自 `apps/auth/src/legal/legal.service.ts` 的 `LEGAL_VERSION`（现为 `2026-12-28`，是预定日期）：发布日期如果不是 2026-12-28，发布前要先改它并合进 `main`。账号页改版这次还要求秘书和静态页先发完，才能 `release-auth`（见「账号页改版这次的上线顺序」）。发布后如果退回上一版，网页上已同意新版的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。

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
- 只要有任何账号开启了两步验证，就不要单独回滚静态页：旧登录页没有验证码框，开启的人在网页上登不进去。要回滚先回滚登录服务（`infra/rollback-auth.sh`），否则向前修。

```text
[错误] 版本 0a1b2c3d 的镜像不存在，没有做任何改动
```

工作流里实际跑的脚本是 `infra/check-version.sh`、`infra/release-auth.sh`、`infra/release-web.sh`、`infra/smoke.sh`。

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

### 账号页改版这次的上线顺序（update-account-page）

账号页改版（`update-account-page`）和两步验证同一天上线，顺序固定：**秘书 → 网页（`release-web`）→ 登录服务（`release-auth`）**。**不用 `release-all`**（它先发登录服务），期间不做别的发布，`main` 也不再合并别的改动。两步验证的开启和验证见下面「上线步骤」第 3–5 步。**Agent 运行或触发任何一步之前必须先问 owner。**

上线前：

- **合并本 change 之前**：先看 `main` 上有没有合了还没发布的网页改动。`release-web` 发的是 `main` 当前提交，这些改动会跟着一起发出去。目前在排队的：每日 AI 新闻（PR #27，发它之前要先运行 `infra/edge.sh`）、首页自媒体。有的话先单独发掉，确认没问题，再按本节顺序做。单独发只能在合并前做（发布版本只能是 `main` 当前提交）；本 change 已经合进去了就分不开，停下来问 owner。
- 两个 change 都已合进 `main`，owner 看过协议正文。
- `LEGAL_VERSION`（`apps/auth/src/legal/legal.service.ts`，现为 `2026-12-28`）**必须等于实际发布日期**；不是就先改它并合进 `main`，再开始。
- 提前通知秘书方哪天上线，请他们当天发版。秘书的改动在 mysecretary 仓库 PR #138，合进它的 `main` 就自动部署，**上线当天之前一直保持草稿，不要合**。
- **先记下退回用的版本号**（当天发过静态页以后，最近一次成功的发布就是新版了，容易认错）：登录服务用上一次成功的 `release-auth` 或 `release-all` 的版本，静态页用上一次成功的 `release-web` 或 `release-all` 的版本。用 `gh run list --workflow curryxu-com-release.yml` 找发布记录，`gh run view <编号> --log` 看那次的动作和版本。
  - 登录服务退回版本：______
  - 静态页退回版本：______

上线当天按序做，上一步没成功不做下一步：

**1. 秘书。** 请秘书合并 #138，确认部署成功。这时登录服务还是旧的，秘书行为和原来一样。

**2. 网页。**

```bash
# 【GitHub】版本号取第二条的输出
git fetch origin
git rev-parse --short=8 origin/main
gh workflow run curryxu-com-release.yml --ref main -f action=release-web -f version=<版本> -f url=https://curryxu.com
gh run watch
```

这时账号页已是新版式，还看不到日期、改昵称和两步验证，属正常。

**3. 补加密密钥。** 必须在发登录服务之前。输出和注意事项见下面「上线步骤」第 1 步。

```bash
# 【curryxu】
infra/secrets.sh totp-key
```

**发登录服务之前，owner 记下两个昵称**：账号页和秘书里现在各是什么，记在 `acceptance.md` 里。这时登录服务还是旧的，打开秘书不会同步昵称；发了之后再打开就对齐了，原来的值看不到了。

**4. 登录服务。** 先迁移后换服务。协议换了版本，网页上所有账号要重新同意一次。

```bash
# 【GitHub】版本号同第 2 步
gh workflow run curryxu-com-release.yml --ref main -f action=release-auth -f version=<版本> -f url=https://curryxu.com
gh run watch
```

**`release-auth` 当天没发成、改天再发**：只改 `LEGAL_VERSION` 这一个日期（改成实际发布日期），合进 `main`，再用新的版本号（`git rev-parse --short=8 origin/main`）发 `release-auth`。网页不用重发：只有登录服务用这个日期，网页上的协议版本号是从登录服务的接口取的。这是「`main` 不再合并别的改动」的唯一例外。

如果发布只在最后的线上检查这一步失败，新的登录服务和隐私政策已经在线上：决定退不退；决定保留的话，第 5 步照样通知博客。

**5. 通知博客。** `release-auth` 成功后告诉博客方：新隐私政策已经上线。博客的写作接口在等它。

**6. 验收。** owner 照 change `update-account-page` 的 `acceptance.md`（归档后在 `openspec/changes/archive/` 下）逐条打勾（清单里的「两步验证」一节就是下面「上线步骤」的第 3、4 步，做过不用再做一遍），再做第 5 步。

退回：版本号用「上线前」记下的两个，不要照发布记录里最近一次成功的取。**先退登录服务**（`rollback-auth`，命令见本节末尾），账号页自动收起新功能，隐私政策一起退回。登录服务没退时**不要单独退秘书**。确需再退网页、秘书时，放在退登录服务之后：网页用 `rollback-web`（命令见「发布与回滚」），秘书请秘书方退回。新列留着，不回滚迁移。

- 重新发布时，网页也退过的话先发网页（`release-web`），再发登录服务（`release-auth`），不用 `release-all`。
- 退登录服务后 15 分钟内，旧令牌还可能让秘书改昵称提示失败。
- 退回期间在秘书里改的昵称只存在秘书，重新发布后两边不一定自动对齐，要等用户再改一次。
- 单独退网页时，隐私政策里「可在账号页面修改昵称」暂时不成立，要尽快修好重发。开启过两步验证后不能单独退网页，见本节末尾。

### 上线步骤

账号页改版这次，第 1、2 步已经包含在上面的上线顺序里，不要单独再跑。

按顺序做。**Agent 运行或触发任何一步之前必须先问 owner。**

前提：本 change 已合进 `main`（排在首页改版之后）；owner 看过协议正文；`apps/auth/src/legal/legal.service.ts` 的 `LEGAL_VERSION` 已改成实际发布日期（晚于 2026-12-27）并合进 `main`。

**1. 补加密密钥。** 必须在发布新登录服务之前，缺了它新任务起不来。在含有本 change 的检出里运行。已有时不改动；不重启服务，发布时任务才读它。首次部署用 `infra/secrets.sh init` 生成的密钥已经带它。

```bash
# 【curryxu】
infra/secrets.sh totp-key
```

```text
[10:00:00] 密钥已更新
```

已经有时打印 `AUTH_TOTP_KEY 已经存在，保持原值`。现有的值是空的或不是 64 位十六进制时报错退出、不覆盖，先手工查清。

**2. 发布。** 按上面「账号页改版这次的上线顺序」第 1–5 步做：秘书、静态页（`release-web`）、登录服务（`release-auth`），**不用 `release-all`**。没开启两步验证的账号，旧网页和旧 App 行为不变；协议换了版本，网页上所有账号要重新同意一次。

**3. owner 开启**（手机和浏览器，不用 AWS 身份）：先在手机上确认 App 是拆分登录之后的版本；保持网页和 App 都登录着；在网页账号页开启，**把恢复码存好**。

**4. 验证**（不用 AWS 身份）：用无痕窗口走一次网页两步登录；App 退出登录后，把验证器里的 6 位验证码直接接在密码后面登录一次。任何一步不行，就在仍登录着的网页上关闭两步验证。

**5. 接口约定**（不用 AWS 身份）：把 `docs/contracts/login.md`（已含两步验证）转给博客和秘书应用。

回滚：

```bash
# 【GitHub】旧版本取本次发布之前最后一次成功的 release-auth 或 release-all；账号页改版这次用「上线前」记下的版本
gh run list --workflow curryxu-com-release.yml
gh workflow run curryxu-com-release.yml --ref main -f action=rollback-auth -f version=<旧版本> -f url=https://curryxu.com
```

新表和新列留着，不用回滚迁移。**回滚期间两步验证不生效，只凭密码就能登录**，要告诉 owner。

只要有任何账号开启了两步验证，就不要单独回滚静态页：旧登录页没有验证码框，开启的人在网页上登不进去。要回滚先回滚登录服务（`infra/rollback-auth.sh`），否则向前修。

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

**切换完成之前，不要在下面「切换共用栈」的步骤之外运行 `apply`。** 本仓库的 PR 21（新 `smoke.sh` 与 `shared.sh`）在步 10 合并。它不能早于步 5 合并（发布后的线上检查直连步 5 建的 `shared.curryxu.com`）；步 5 已做完，这一条已满足。合并之前要运行 `shared.sh`，用这个 PR 分支的检出。

### shared.sh

【管理员】运行，本机要有 `aws` 和 `python3`，区域固定 `ap-southeast-1`。

| 子命令 | 做什么 |
|---|---|
| `bash infra/shared.sh apply u1\|u2\|u3\|u4\|final` | 按阶段更新：检查前提 → 建变更集 → 按该阶段的清单检查 → 输入 `yes` 才执行这一份。`final` 是切换完成后的日常更新（有删除项时多问一次；秘书目标组还在栈里时拒绝） |
| `bash infra/shared.sh rollback u1\|u2\|u3` | 用上一阶段的模板退回一步，同样先看变更清单再输入 `yes` |
| `bash infra/shared.sh rollback u4` | 退回步 9：把 4 个资源导回本栈，再补 4 个输出，各问一次 `yes`。可以重跑。之后 `rollback u3`、`rollback u2` 会被拒绝 |
| `bash infra/shared.sh compare [u0\|u1\|u2\|u3\|u3r\|final]` | 只读，比对线上模板与本地模板，默认 `final`。`u3r` 是 `rollback u4` 做完后的样子 |
| `bash infra/shared.sh lock` | 挂拒绝一切更新的栈策略。之后 `apply`、`rollback` 执行时临时放开，结束收回 |

`infra/cfn/shared-u*.yaml` 只供迁移用，切换完成后可删（要连同用它们的子命令和测试一起改）。阶段与步号的对应见下一节。

脚本超过限时（`apply u2`、`rollback u2` 3 分钟，其他 20 分钟）就不再等。**超时不等于失败**：不取消、不退回，更新可能仍在进行，更新结束前建不了变更集；按它打印的提示做。中途被打断或失败时它会说明怎样查栈状态；提示栈策略没有收回时马上 `bash infra/shared.sh lock`。

## 切换共用栈（步 4–11）

**2026-12-27 已全部做完。** 以下是当时的操作手册，只作记录，不要照着再执行。

步号同 design.md「步骤」。一次性的操作，做完后本节可删。

**步 4–6 已于 2026-12-27 00:10–00:27 做完，今天从步 7 开始**：先做「准备」，再按步 7 到步 11 的顺序往下。**任何一步的输出和这里写的不一样，就停。**

步 6–10 的秘书脚本按秘书 PR 133 的提交 `8c59ad80` 核对过。头再变，要重新核对。

### owner 要做的事

全部命令由协调会话运行。owner 只在群里回话、用手机看，一共回 **4 次**，不用在任何会话里输入。

| 顺序 | 什么时候 | 做什么 | 要多久 |
|---|---|---|---|
| 1 | 「今天开始前」的检查都过了 | 手机切到流量，看完下面的同意内容，回「同意，我在」。**只问这一次**，回了就立刻开始步 7 | 看一段话 |
| 2 | 步 7 换完、协调会话自己的检查过了 | 手机打开三个地址，回「正常」或哪里不对 | **换完起 5 分钟内**；到点没回就先退回 |
| 3 | 步 8 做完 | 手机登录秘书，查一次数据，回「正常」。**回了之后会接着做步 9、10，中途不能停，做完之前不要关电脑** | 一次登录；步 9、10 没有整段实测 |
| 4 | 步 10 做完 | 手机打开三个地址，登录秘书查一次数据，回「正常」（步 9 和步 10 合成这一次） | 三个页面加一次登录 |

同意的内容（协调会话原样发给 owner）：

> 检查都过了，现在可以开始。请先把手机切到流量，看完回「同意，我在」，我马上开始。同意的是：
> 1. 现在做步 7–11，包括合并秘书 PR 133 和主页仓库 PR 21；结果不对就按手册退回，不再另问。
> 2. 同意步 10 在本 change 做 verify（G2）和归档之前合并 PR 21，步 11 之后补做，走一个后续 PR。
> 3. 知道这些代码只经过子 Agent 评审，没有人工评审的记录。
>
> 换完网站入口后我会请你打开三个网址，5 分钟内没有结果我会先退回。

另外两种情况会找 owner：

- **结果和预期不同，或者要退回**：协调会话会说明停在哪、三个站是否正常、接下来做什么。退回不用再同意。
- **有命令被自动模式拦下**：协调会话不绕过，把那一条命令原样发给 owner，owner 在自己的终端里运行，见「命令被拦时」。

**手机要看的三个地址**（用手机流量；任何一个打不开或浏览器报证书问题就算不过）：`https://curryxu.com` 主页正常显示；`https://mysecretary.curryxu.com` 秘书网页版打开；`https://blog.curryxu.com` 博客首页打开。

步 9 不单独看手机：它只改 4 个资源归哪个栈，不改实物和访问路径，由物理 ID、密钥版本、`smoke`、`health` 核对。步 7 和步 8 不能并进来：它们直接改线上，要当场决定退不退。

协调会话只能在一轮结束时给 owner 发消息，所以要 owner 看手机的地方，都是发完消息就结束这一轮，等 owner 回复再继续。

### 总表

「yes」= 脚本会停下来问几次。协调会话每次都先看完变更清单再回答。

| 步 | 做什么 | 用哪份代码 | yes | 成功的标志 | 能停在做完这步 | 退回 |
|---|---|---|---|---|---|---|
| 4 已做完 | 核对 S1、B1、`ops`；停发版和分诊 | 秘书 `main` | — | 12 个导出无引用，健康检查过 | 能 | 「步 4」的退回 |
| 5 已做完 | 快照；`apply u1` | 本仓库 PR 21 | 1 | `apply u1 完成` | 能 | `rollback u1` |
| 6 已做完 | 建秘书新栈 | 秘书 PR 133 | 1 | 证书 `ISSUED`，规则 120 | 能 | 删 `mysecretary-site`（**只在步 7 之前**；做过步 7 的，先 `rollback u2` 成功并核对默认证书和动作已换回，再删） |
| **7** | 换默认证书和默认动作 `apply u2` | 本仓库 PR 21 | 1 | 三项验证全过 | 能 | `rollback u2` |
| **8** | 数据库规则换归属 | 本仓库 PR 21 + 秘书 PR 133 | `apply u3` 1，`step8` 1 | 正好 2 条 5432 规则 | 能（临时规则在就能停） | 「步 8 的退回」 |
| **9** | 4 个资源换归属 | 同上 | `apply u4` 1，`step9-import` 1，`step9` 1；`check` 不问 | 4 个输出都有了 | 能；**步 9 自己不能停在中间** | 「步 9 的退回」，只能退到步 8 做完的样子 |
| **10** | 合并 PR 133、PR 21；部署最终模板 | 两个仓库的 `main` | `infra.sh` 2，再跑一次 0；`apply final` 0 | 规则编号没变，两栈变更集为空 | 能 | 「步 10 的退回」 |
| **11** | 锁栈、删旧证书、开回发版和分诊 | 本仓库、秘书 `main` | 0 | `栈 mysecretary-base 已锁定` | 完成 | 栈策略换成全部允许 |

**要一路退回时的顺序**（每一步成功了才做下一步）：

- 做过步 9 的 `apply u4`：（做过步 10 的先做「步 10 的退回」）→「步 9 的退回」→ **到此为止**，不能再往前退。
- 没做过 `apply u4`：「步 8 的退回」→ `rollback u2` 并核对已换回 → 删 `mysecretary-site` → `rollback u1`。没做过的步跳过。

**整个切换停下的条件**：任一脚本拒绝执行或变更清单和预期不符；`compare` 不一致；任一健康检查不过；导入前核对或漂移检查不过；数据库规则编号变了；需要 owner 时联系不上。停下后按该步的「退回」「能否停」处理。步 9 停下时不能放着：要么修好接着做完，要么退回。

**预计时长**：没有整段实测，不给总数。已测到的：`smoke` 不到 1 分钟；快照约 3 分钟；`apply u1` 165 秒；步 6 约 1 分钟；演练 R7（临时资源上走步 6–10）连等待共 13 分 21 秒，其中步 10 和退回的两次栈更新各约 4 秒。步 7 的验证最多 5 分钟。

**今天就到这里（提前收工）**：做完步 7 或步 8、或退回做完之后可以收工，**步 9 中间不行**。收工要开回秘书的发版和分诊，否则秘书发不了新版、出错也没人知道：

```bash
gh workflow enable deploy-backend.yml -R CurryXuXiaoGang/mysecretary
bash "$MYS/deploy/deploy.sh" ops </dev/null
```

输出里有 `错误分诊：运行中`。下次接着做之前，重跑步 4 的「停发版」「停分诊」和下面的「准备」。

### 准备

#### 更新检出，生成环境文件

协调会话每次调用都是新的 shell，变量和函数留不下来，所以放进一个文件。本仓库的命令用 `~/curryxuxiaogang/curryxu-cutover`（步 4–6 时在 `6333229`），**步 7 之前必须更新到 PR 21 的最终提交**，旧提交没有这里要用的 `compare u3r`。PR 分支先推上去，再运行：

```bash
git -C ~/curryxuxiaogang/curryxu-cutover fetch origin pull/21/head && git -C ~/curryxuxiaogang/curryxu-cutover checkout --detach FETCH_HEAD
mkdir -p ~/curryxuxiaogang/cutover-run
awk '/^#### 环境文件/ { s = 1 } s && /^```$/ { exit } p { print } s && /^```bash$/ { p = 1 }' ~/curryxuxiaogang/curryxu-cutover/infra/README.md >~/curryxuxiaogang/cutover-run/env.sh
bash -n ~/curryxuxiaogang/cutover-run/env.sh && grep -c '' ~/curryxuxiaogang/cutover-run/env.sh
```

最后一条应打印行数（一百行上下），没有报错。**README 里的环境文件每改一次，都要重跑这一块重新生成**；已经用 `save` 记下的值在另一个文件里，不会丢。

**之后本节的每个代码块都这样跑**：bash（不是 zsh），第一行读环境文件，一个代码块一次调用，调用时限设成 10 分钟：

```bash
/bin/bash <<'EOF'
. ~/curryxuxiaogang/cutover-run/env.sh
# 这里放代码块的内容
EOF
```

PR 21 合并后不用换目录，`shared.sh` 和模板与合并后的 `main` 相同。

#### 环境文件

上面的 `awk` 从这里取内容，不用手抄。

```bash
CUR=~/curryxuxiaogang/curryxu-cutover
MYS=~/curryxuxiaogang/mysecretary
S2=~/curryxuxiaogang/mysecretary-s2-cutover
ST=~/curryxuxiaogang/cutover-run
export DEPLOY_ENV_FILE="$MYS/deploy/deploy.local.env"
export AWS_PAGER=""
# 记下变量，以后每次读环境文件都有
save() { local v; for v in "$@"; do printf '%s=%q\n' "$v" "${!v}" >>"$ST/state.sh"; done; }

# ---- 会问 yes 的脚本：ask 名字 命令… 在后台跑，输出进 $ST/名字.log；看完清单再 answer 名字
waiting() {
  kill -0 "$(cat "$ST/$1.pid")" 2>/dev/null &&
    ! grep -q '^退出码 ' "$ST/$1.log" &&
    [ "$(grep -o -e '输入 yes 执行：' -e '输入 yes 确认删除：' -e '输入 yes：' "$ST/$1.log" | wc -l)" -gt "$(grep -o '〔已回答 ' "$ST/$1.log" | wc -l)" ]
}
ask() {
  local n="$1" log="$ST/$1.log" p="$ST/$1.in"
  shift
  if [ -e "$log" ]; then
    if kill -0 "$(cat "$ST/$n.pid")" 2>/dev/null; then echo "〔$n 还没结束，不重复跑〕"; return 1; fi
    mv "$log" "$log.$(date +%H%M%S)"
  fi
  # 每次换新的管道：上次残留的进程读不到这次的回答
  rm -f "$p" "$ST/$n.end"
  mkfifo "$p"
  : >"$log"
  { "$@"; printf '\n退出码 %s\n' "$?"; date +%s >"$ST/$n.end"; } 0<>"$p" >>"$log" 2>&1 &
  echo "$!" >"$ST/$n.pid"
  look "$n"
}
# 最多等 100 秒，等到它提问或结束，打印全部输出
look() {
  local i=0 pid
  pid=$(cat "$ST/$1.pid")
  while [ "$i" -lt 100 ] && ! waiting "$1" && kill -0 "$pid" 2>/dev/null; do sleep 1; i=$((i + 1)); done
  cat "$ST/$1.log"
  echo
  if waiting "$1"; then echo "〔$1 在等回答：清单对就 answer $1，不对就 answer $1 no〕"
  elif kill -0 "$pid" 2>/dev/null; then echo "〔$1 还在跑：再 look $1〕"
  elif grep -q '^退出码 ' "$ST/$1.log"; then echo "〔$1 结束〕"
  else echo "〔$1 中断了，没有退出码：先查栈状态〕"; fi
}
answer() {
  waiting "$1" || { echo "〔$1 没在等回答，没有发〕"; return 1; }
  printf '〔已回答 %s〕\n' "${2:-yes}" >>"$ST/$1.log"
  printf '%s\n' "${2:-yes}" 1<>"$ST/$1.in"
  look "$1"
}

# 名字 那个脚本结束后的第 N 秒还剩几秒；alarm 等到那时再退出。查不到结束时间就当作到点
left() { echo $(($(cat "$ST/$1.end" 2>/dev/null || echo 0) + $2 - $(date +%s))); }
alarm() {
  local s
  s=$(left "$1" "$2")
  [ "$s" -le 0 ] || sleep "$s"
  echo "〔到点了：$1 结束已满 $2 秒〕"
}

# ---- 查询
out() { aws cloudformation describe-stacks --region ap-southeast-1 --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue | [0]" --output text; }
res() { aws cloudformation describe-stack-resource --region ap-southeast-1 --stack-name "$1" --logical-resource-id "$2" --query 'StackResourceDetail.PhysicalResourceId' --output text; }
stackstate() { aws cloudformation describe-stacks --region ap-southeast-1 --stack-name "$1" --query 'Stacks[0].StackStatus' --output text; }
certstate() { aws acm describe-certificate --region ap-southeast-1 --certificate-arn "$1" --query 'Certificate.Status' --output text; }
# 三个目标组的健康状态：每个组一行起，全部应是 healthy
health() {
  for a in $(aws elbv2 describe-target-groups --region ap-southeast-1 --names mysecretary-tg curryxu-blog-web-tg curryxu-com-auth --query 'TargetGroups[].TargetGroupArn' --output text); do
    echo "${a#*:targetgroup/}"
    aws elbv2 describe-target-health --region ap-southeast-1 --target-group-arn "$a" --query 'TargetHealthDescriptions[].TargetHealth.State' --output text
  done
}
# 线上检查（GitHub）。一分钟内不要连跑两次，登录限流会让它误报
smoke() {
  last() { gh run list -R CurryXuXiaoGang/curryxu --workflow curryxu-com-release.yml --event workflow_dispatch --limit 1 --json databaseId --jq '.[0].databaseId'; }
  prev=$(last) && [ -n "$prev" ] || return 1
  gh workflow run curryxu-com-release.yml -R CurryXuXiaoGang/curryxu --ref main -f action=smoke -f url=https://curryxu.com || return 1
  # 等新的这次出现，免得盯着上一次的结果
  id=$prev
  while [ -z "$id" ] || [ "$id" = "$prev" ]; do sleep 5; id=$(last); done
  gh run watch "$id" -R CurryXuXiaoGang/curryxu --exit-status >/dev/null
  gh run view "$id" -R CurryXuXiaoGang/curryxu --log | cut -f3- | grep -E ' (提示|失败) |线上检查(全部通过|没有通过)'
}
# 规则条件里有回源密钥：只打印摘要。查不到就什么都不打印并返回非零
rulehash() {
  local rules
  rules=$(aws elbv2 describe-rules --region ap-southeast-1 --listener-arn "$L" --query 'Rules[?Priority!=`"default"`].[Priority,Conditions,Actions]' --output json) || return 1
  case "$rules" in *TargetGroupArn*) printf '%s' "$rules" | shasum -a 256 ;; *) return 1 ;; esac
}
dbrules() { aws ec2 describe-security-group-rules --region ap-southeast-1 --filters "Name=group-id,Values=$(out mysecretary-base DbSecurityGroupId)" --query 'SecurityGroupRules[?IsEgress==`false`].[SecurityGroupRuleId,FromPort,ToPort,ReferencedGroupInfo.GroupId]' --output text; }
# 某个安全组自己那条 5432-5432 规则的编号；没有就什么都不打印
ownrule() { aws ec2 describe-security-group-rules --region ap-southeast-1 --filters "Name=group-id,Values=$(out mysecretary-base DbSecurityGroupId)" --query "SecurityGroupRules[?IsEgress==\`false\` && IpProtocol=='tcp' && FromPort==\`5432\` && ToPort==\`5432\` && ReferencedGroupInfo.GroupId=='$1'].SecurityGroupRuleId" --output text; }
# 要换归属的 4 个资源的物理 ID；应用库密钥现在的版本
ids() { for r in Repository TaskSecurityGroup TargetGroup AppDbSecret; do res "$1" "$r"; done; }
ver() { aws secretsmanager list-secret-version-ids --region ap-southeast-1 --secret-id mysecretary/app-db --query 'Versions[?contains(VersionStages, `"AWSCURRENT"`)].VersionId' --output text; }
# 秘书域名的解析记录；查不到就什么都不打印并返回非零
dns() {
  local record
  record=$(aws route53 list-resource-record-sets --region ap-southeast-1 --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Name=='mysecretary.curryxu.com.' && Type=='A']" --output json) || return 1
  case "$record" in *AliasTarget*) printf '%s\n' "$record" ;; *) return 1 ;; esac
}
# 本机的检出是不是 PR 现在的头
s2head() { [ "$(git -C "$S2" rev-parse HEAD)" = "$(gh pr view 133 -R CurryXuXiaoGang/mysecretary --json headRefOid --jq .headRefOid)" ] && echo "PR 133 头一致" || echo "PR 133 头变了：停下，重新核对步 6–10"; }
curhead() { [ "$(git -C "$CUR" rev-parse HEAD)" = "$(gh pr view 21 -R CurryXuXiaoGang/curryxu --json headRefOid --jq .headRefOid)" ] && echo "PR 21 头一致" || echo "PR 21 头不一致：停下"; }

[ ! -f "$ST/state.sh" ] || . "$ST/state.sh"
```

下文的**健康检查** = `smoke` 的输出里有 `线上检查全部通过`，并且 `health` 全部 `healthy`。

#### 怎么回答脚本的 `yes`

协调会话没有键盘输入，脚本会停在提问处。`ask` 让脚本从一个管道文件读回答，所以能先看清单再回答：

1. `ask 名字 命令…`：在后台跑，打印到提问为止。打印 `还在跑` 就 `look 名字`。
2. 把变更清单和本节写的逐项对一遍。
3. 一致才 `answer 名字`；不一致 `answer 名字 no`，脚本删掉变更集退出，什么都没改。
4. 还有第二问的，`answer` 打印出新的提问后，看过再 `answer` 一次。**不要一次发两个回答。**
5. 最后要有 `退出码 0`。

`ask` 和 `answer` 分两次调用，中间才看得到清单。不该有提问的命令后面带 `</dev/null`：万一提问，读不到 `yes` 就退出，不会执行。

#### 命令被拦时

协调会话不换写法、不绕过，把被拦的那个代码块**原样**发给 owner。owner 在自己的终端里先运行这两行（一个终端只要一次），再粘贴那个代码块：

```bash
/bin/bash
. ~/curryxuxiaogang/cutover-run/env.sh
```

- `ask` 开的脚本，两边看的是同一份输出：owner 粘贴 `ask …` 之后，协调会话照常 `look`，清单对了再 `answer`。
- 只有 `answer 名字` 被拦：脚本还在等，owner 只运行 `answer 名字` 这一条，**不要重新 `ask`**。

owner 跑完后，协调会话自己用只读命令核对该步的成功标志，然后接着做。

#### 今天开始前

输出应以 `user/admin` 结尾：

```bash
aws sts get-caller-identity --region ap-southeast-1 --query Arn --output text
```

不是的话，看本机每个 profile 各是什么身份；对是 `user/admin` 的那个运行 `echo 'export AWS_PROFILE=名字' >>"$ST/state.sh"`，再查一次。一个都没有就停（`curryxu` 身份做不了本节）：

```bash
for p in $(aws configure list-profiles); do echo "$p $(aws sts get-caller-identity --region ap-southeast-1 --profile "$p" --query Arn --output text 2>&1)"; done
```

记下托管区，应打印 `/hostedzone/` 开头的一行：

```bash
ZONE=$(aws route53 list-hosted-zones-by-name --region ap-southeast-1 --dns-name curryxu.com --query 'HostedZones[0].Id' --output text)
save ZONE; echo "$ZONE"
```

三个检出应干净（前三条没有输出），两个文件都列得出来，两个 PR 头都一致（`$S2` 已经有了，不用再建）：

```bash
git -C "$CUR" status --porcelain --untracked-files=no
git -C "$MYS" status --porcelain --untracked-files=no
git -C "$S2" status --porcelain --untracked-files=no
ls "$MYS/deploy/deploy.local.env" "$MYS/deploy/github-issue-token.local"
curhead
s2head
```

两个 PR 的 CI 全过，都是 `MERGEABLE`：

```bash
gh pr checks 21 -R CurryXuXiaoGang/curryxu
gh pr checks 133 -R CurryXuXiaoGang/mysecretary
gh pr view 21 -R CurryXuXiaoGang/curryxu --json mergeable --jq .mergeable
gh pr view 133 -R CurryXuXiaoGang/mysecretary --json mergeable --jq .mergeable
```

步 4–6 的结果还在：`Deploy backend` 是 `disabled_manually`；`TriageRunning` 是 `false`；有 `一致：线上模板与 shared-u1.yaml`；`mysecretary-site` 是 `CREATE_COMPLETE`；健康检查过：

```bash
gh workflow list --all -R CurryXuXiaoGang/mysecretary
out mysecretary-ops TriageRunning
bash "$CUR/infra/shared.sh" compare u1
stackstate mysecretary-site
smoke
health
```

还要满足：

| 要确认的事 | 怎么确认 |
|---|---|
| 不在上海时间 02:00、04:00 前后（批处理、账号清理、测试账号任务） | `date` |
| 时段里没有人合并会触发发版的 PR、发布、跑 `infra.sh` 或一次性任务（三个仓库） | 打招呼 |

已满足，不用再查：S1（秘书 PR 131）、B1（博客 PR 5）已合并；演练 R1–R7 已跑完并清理；PR 133 已修好 `is_stack_ready`，导入失败后（`IMPORT_ROLLBACK_COMPLETE`）能重跑 `step9-import`。

上面都过了，才把「owner 要做的事」里的同意内容发给 owner，结束这一轮。owner 回「同意，我在」后立刻开始步 7。隔了 1 小时以上才回的，先重跑上面「步 4–6 的结果还在」那一块，再看一次钟。

### 步 4：核对已上线的部分，停发版和分诊（已做完）

2026-12-27 已做完，结果见 verification.md。下面留着供核对和退回。

应依次打印 `MERGED`、最近一次秘书发版 `completed success`、`MERGED`：

```bash
gh pr view 131 -R CurryXuXiaoGang/mysecretary --json state --jq .state
gh run list -R CurryXuXiaoGang/mysecretary --workflow deploy-backend.yml --limit 1
gh pr view 5 -R CurryXuXiaoGang/blog --json state --jq .state
```

12 个导出每个都应报 `is not imported`；任何一个列出了栈名就停。`mysecretary-db-admin` 应报 `does not exist`（2026-12-26 已删，2026-12-27 核对仍不在）：

```bash
for n in $(aws cloudformation list-exports --region ap-southeast-1 --query "Exports[?starts_with(Name, 'mysecretary-base-')].Name" --output text); do echo "== $n"; aws cloudformation list-imports --region ap-southeast-1 --export-name "$n" --query 'Imports' --output text 2>&1; done
stackstate mysecretary-db-admin
```

健康检查过了才停发版。`Deploy backend`（`deploy-backend.yml`）那一行应是 `disabled_manually`：

```bash
gh workflow disable deploy-backend.yml -R CurryXuXiaoGang/mysecretary
gh workflow list --all -R CurryXuXiaoGang/mysecretary
```

停分诊（步 11 开回来）。配置文件里可能写着 `TRIAGE_ENABLED`，所以拼一份临时配置，把关闭写在最后，用完删掉。输出里有 `错误分诊：已停止（TRIAGE_ENABLED=false）`：

```bash
git -C "$MYS" switch main && git -C "$MYS" pull --ff-only
f=$(mktemp); cat "$DEPLOY_ENV_FILE" >"$f"; printf '\nTRIAGE_ENABLED=false\n' >>"$f"
DEPLOY_ENV_FILE="$f" bash "$MYS/deploy/deploy.sh" ops </dev/null
rm "$f"
```

**退回**：共用栈还有那 4 个导出时才行，也就是没做过步 9 的 `apply u4`，或者 `rollback u4` 已做完。**这个方向没有试过**，做之前先告诉协调方和 owner。

- 发版工作流保持停用，由管理员在本机跑 `deploy/release.sh`（要 docker 或 colima 在运行，它要构建镜像）。
- 应用栈的变更预览多半会标出 IAM 改动和两处替换，正向那次也这样标过、实际没有变。CI 角色没有改 IAM 的权限，真有变化的话走 CI 会停在 `UPDATE_ROLLBACK_FAILED`，所以不走 CI。

撤回 S1。`gh pr revert` 应打印新 PR 的地址；`gh pr checks` 说还没有检查时，等一会儿重跑：

```bash
git -C "$MYS" switch main
url=$(gh pr revert 131 -R CurryXuXiaoGang/mysecretary); save url; echo "$url"
gh pr checks "$url" --watch
```

```bash
gh pr merge "$url" --squash
git -C "$MYS" pull --ff-only
docker info >/dev/null && bash "$MYS/deploy/release.sh" </dev/null
```

`release.sh` 打印 `发布完成` 才重跑 `ops`：

```bash
bash "$MYS/deploy/deploy.sh" ops </dev/null
```

撤回 B1（只改博客的部署脚本，只能在步 7 之前，或 `rollback u2` 之后）：

```bash
url=$(gh pr revert 5 -R CurryXuXiaoGang/blog); save url; echo "$url"
gh pr checks "$url" --watch
```

```bash
gh pr merge "$url" --merge
```

### 步 5：快照与 `apply u1`（已做完）

给要搬走的 6 个资源加 `Retain`，新增中性证书和 `shared.curryxu.com` 记录。模板另外多两个输出 `LoadBalancerDnsName`、`LoadBalancerZoneId`，**不出现在变更清单里**，比对模板时看到它们不要停下。

**栈事件里多一次 `Database` 更新是正常的**：变更清单里没有它，事件里有约 3 秒。2026-12-26 19:44 加固那次更新也一样；RDS 事件里没有修改记录，配置没变，也没有待生效的改动，所以不当作异常。

`mysecretary-db` 是单可用区，做快照时读写可能短暂停顿，要挑访问少的时候。

```bash
bash "$CUR/infra/shared.sh" compare u0
```

```bash
SNAP="mysecretary-before-split-$(date +%Y%m%d-%H%M)"
aws rds create-db-snapshot --region ap-southeast-1 --db-instance-identifier "$(res mysecretary-base Database)" --db-snapshot-identifier "$SNAP"
aws rds wait db-snapshot-available --region ap-southeast-1 --db-snapshot-identifier "$SNAP"
```

```bash
ask u1 bash "$CUR/infra/shared.sh" apply u1
```

```bash
bash "$CUR/infra/shared.sh" compare u1
certstate "$(res mysecretary-base NeutralCertificate)"
```

**退回**：只在 `mysecretary-site` 已删之后（顺序见总表下面）。清单里应有 Remove `NeutralCertificate`、`NeutralDnsRecord`，看过再 `answer rb-u1`。做完 `shared.curryxu.com` 就没有了，PR 21 不能合并：

```bash
ask rb-u1 bash "$CUR/infra/shared.sh" rollback u1
```

### 步 6：建秘书新栈 `mysecretary-site`（已做完）

变更清单恰好是 Add `Certificate`、`ListenerCertificate`、`HostRule`：

```bash
ask site6 bash "$S2/deploy/site-migrate.sh" step6
```

核对（今天也可以重跑，只读）：应打印 `CREATE_COMPLETE`、`ISSUED`；证书列表里有那张证书；规则 120 的目标组是 `mysecretary-tg`：

```bash
stackstate mysecretary-site
SC=$(res mysecretary-site Certificate); echo "$SC"; certstate "$SC"
L=$(out mysecretary-base HttpsListenerArn)
aws elbv2 describe-listener-certificates --region ap-southeast-1 --listener-arn "$L" --query 'Certificates[].[CertificateArn,IsDefault]' --output text
aws elbv2 describe-rules --region ap-southeast-1 --listener-arn "$L" --query "Rules[?Priority=='120'].Actions[0].TargetGroupArn" --output text
```

**退回：只在步 7 之前**。步 7 之后秘书的域名全靠这个栈里的证书和规则，直接删，秘书马上打不开。做过步 7 的，先 `rollback u2` 成功；做过步 8 的，再往前先做「步 8 的退回」。

先核对默认证书和动作是秘书原来的，应打印 `默认证书和动作是原来的`；不是就不要删：

```bash
L=$(out mysecretary-base HttpsListenerArn)
NOW=$(aws elbv2 describe-listeners --region ap-southeast-1 --listener-arns "$L" --query 'Listeners[0].[Certificates[0].CertificateArn,DefaultActions[0].TargetGroupArn]' --output text)
[ "$NOW" = "$(printf '%s\t%s' "$(res mysecretary-base Certificate)" "$(out mysecretary-base TargetGroupArn)")" ] && echo 默认证书和动作是原来的 || echo "不是原来的：不要删 mysecretary-site"
```

栈里应只有 `Certificate`、`HostRule`、`ListenerCertificate` 三样，才删。这个栈没有开终止保护，不用先关；共用栈开着终止保护，不受影响，也不要关：

```bash
aws cloudformation describe-stack-resources --region ap-southeast-1 --stack-name mysecretary-site --query "StackResources[?ResourceStatus!='DELETE_COMPLETE' && ResourceStatus!='DELETE_SKIPPED'].[LogicalResourceId,ResourceStatus]" --output text
```

```bash
aws cloudformation delete-stack --region ap-southeast-1 --stack-name mysecretary-site && aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name mysecretary-site && echo 已删
smoke
health
```

### 步 7：换默认证书和默认动作

开始前（缺一不做）：

| 前提 | 谁查 |
|---|---|
| 步 6 的秘书证书 `ISSUED` 且在监听器证书列表里（默认证书不算） | 脚本 |
| 监听器有只按 `mysecretary.curryxu.com` 主机名转发的规则，其目标组有健康目标 | 脚本 |
| 中性证书 `ISSUED`；变更集恰好一项：修改 `HttpsListener`（`Replacement=False`） | 脚本 |
| 那条规则的优先级是 120（脚本不看优先级） | 协调会话：下面第一块的最后一行打印秘书目标组 |
| 博客目标组健康（脚本只看秘书的） | 协调会话：`health` |
| GitHub 上没有正在跑的发布 | 协调会话：下面第一块的 `gh run list` 里没有 `in_progress`、`queued` |
| owner 回了「同意，我在」 | 群里 |

先记现状。应打印一行摘要，三个目标组都是 `healthy`，最后一行是 `mysecretary-tg` 的 ARN：

```bash
L=$(out mysecretary-base HttpsListenerArn)
BEFORE=$(rulehash); echo "规则摘要：$BEFORE"
save L BEFORE
health
gh run list -R CurryXuXiaoGang/curryxu --workflow curryxu-com-release.yml --limit 5
aws elbv2 describe-rules --region ap-southeast-1 --listener-arn "$L" --query "Rules[?Priority=='120'].Actions[0].TargetGroupArn" --output text
```

摘要是空的就停。

清单应只有一行 `Modify HttpsListener False`：

```bash
ask u2 bash "$CUR/infra/shared.sh" apply u2
```

```bash
answer u2
```

有 `apply u2 完成` 和 `退出码 0` 后，从脚本结束起**最多 5 分钟**，三项都要过：

| 顺序 | 谁 | 做什么 | 通过 |
|---|---|---|---|
| 1 | 协调会话 | 核对配置 | 默认证书是中性证书、默认动作是固定 404；证书列表里有秘书的新证书和博客、本站的证书；`规则没变`；三个目标组健康 |
| 2 | 协调会话 | `smoke` | `线上检查全部通过` |
| 3 | owner 手机 | 三个地址 | 都正常 |

**先定闹钟**。这一块要用**后台方式**运行（Bash 工具的 `run_in_background`），到点退出时会叫醒协调会话，哪怕那一轮已经结束：

```bash
alarm u2 300
```

然后核对配置。这一块和下一块的调用时限设成 2 分钟：

```bash
echo "中性证书：$(res mysecretary-base NeutralCertificate)"
echo "秘书新证书：$(res mysecretary-site Certificate)"
aws elbv2 describe-listeners --region ap-southeast-1 --listener-arns "$L" --query 'Listeners[0].[Certificates[].CertificateArn, DefaultActions]'
aws elbv2 describe-listener-certificates --region ap-southeast-1 --listener-arn "$L" --query 'Certificates[].[CertificateArn,IsDefault]' --output table
NOW=$(rulehash); [ -n "$BEFORE" ] && [ -n "$NOW" ] && [ "$NOW" = "$BEFORE" ] && echo 规则没变 || echo 规则变了或没查到
health
```

`smoke` 放在后台跑，不会卡住退回。最后一行是离 5 分钟还剩几秒：

```bash
ask smoke7 smoke
left u2 300
```

打印 `还在跑` 就再看一次；剩余秒数到 0 还没结果，不等它，立即退回：

```bash
look smoke7
left u2 300
```

**这两项有一项不过，立即退回，不等 owner。** 都过了，给 owner 发消息，结束这一轮：

> 网站入口换好了，我这边检查都过了。请现在用手机流量打开 https://curryxu.com 、https://mysecretary.curryxu.com 、https://blog.curryxu.com ，都正常就回「正常」，有问题直接说哪个。几分钟内没有回复我会先退回。

- owner 先回「正常」：步 7 通过，做步 8。之后闹钟响了不用管。
- owner 说有问题，或闹钟响了还没有结果：立即退回，查清再做。

#### 步 7 的退回

做过步 8 的，先做「步 8 的退回」。`smoke7` 还在跑也不用等。清单同样只有一行 `Modify HttpsListener False`：

```bash
ask rb-u2 bash "$CUR/infra/shared.sh" rollback u2
```

```bash
answer rb-u2
```

有 `rollback u2 完成` 后，应打印 `默认证书和动作是原来的`、`规则没变`，健康检查过，再请 owner 看一次手机。离上一次 `smoke` 不到一分钟的，先等够一分钟，免得误报：

```bash
NOW=$(aws elbv2 describe-listeners --region ap-southeast-1 --listener-arns "$L" --query 'Listeners[0].[Certificates[0].CertificateArn,DefaultActions[0].TargetGroupArn]' --output text)
[ "$NOW" = "$(printf '%s\t%s' "$(res mysecretary-base Certificate)" "$(out mysecretary-base TargetGroupArn)")" ] && echo 默认证书和动作是原来的 || echo 不是原来的
NOW=$(rulehash); [ -n "$BEFORE" ] && [ -n "$NOW" ] && [ "$NOW" = "$BEFORE" ] && echo 规则没变 || echo 规则变了或没查到
smoke
health
```

`apply u2` 等了 3 分钟超时（更新还在进行），按脚本提示二选一：等它结束再 `rollback u2`；或趁栈还是 `UPDATE_IN_PROGRESS` 取消，CloudFormation 会自己退回上一份模板，之后不用再 `rollback u2`：

```bash
# 只用于 apply u2 超时
aws cloudformation cancel-update-stack --stack-name mysecretary-base --region ap-southeast-1
```

`rollback u2` 自己超时：等它结束，**不要取消**（取消会退回 u2 的状态）。

### 步 8：数据库规则换归属

顺序：加临时规则 → `apply u3` → 秘书栈加独立规则 → 撤临时规则。全程至少有一条规则放行 5432。

先应打印 `PR 133 头一致`；`dbrules` 应正好 2 行，端口都是 `5432 5432`：

```bash
s2head
DB=$(out mysecretary-base DbSecurityGroupId)
TASK=$(out mysecretary-base TaskSecurityGroupId)
save DB TASK; echo "$DB $TASK"
dbrules
```

加临时规则（端口 5432-5433，好和原规则并存）。`dbrules` 应多一行 `5432 5433`：

```bash
aws ec2 authorize-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]"
dbrules
```

清单应只有一行 `Modify DbSecurityGroup False`；`answer u3` 之后有 `apply u3 完成`：

```bash
ask u3 bash "$CUR/infra/shared.sh" apply u3
```

```bash
answer u3
```

清单应只有一行 `Add DbIngress`；`answer site8` 之后是 `退出码 0`：

```bash
ask site8 bash "$S2/deploy/site-migrate.sh" step8
```

```bash
answer site8
```

撤临时规则。这条命令先查秘书自己的 `5432 5432` 规则在不在，不在就不撤：

```bash
ownrule "$TASK" | grep -q '^sgr-' && aws ec2 revoke-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]" || echo "没有撤成：停下，看 dbrules"
```

撤干净的标志：`dbrules` 正好 2 行，端口都是 `5432 5432`（秘书一条、本站一条），没有 `5433`：

```bash
dbrules
health
```

都过了，给 owner 发消息，结束这一轮：

> 步 8 做完了。请用手机登录秘书查一次数据，正常就回「正常」。你回了之后我接着做步 9 和步 10，中途不能停，做完之前请不要关电脑。

owner 说查不了，就做「步 8 的退回」。

#### 步 8 的退回

只能在步 9 的 `apply u4` 之前；做过之后（包括 `rollback u4` 之后）`rollback u3` 会拒绝。先看 `apply u3` 有没有成功过：

```bash
bash "$CUR/infra/shared.sh" compare u2
```

- 一致：`apply u3` 没成功过，内联规则还在。**跳过第 1–4 条，只做第 5 条**撤临时规则。
- 不一致：从第 1 条做起。`step8` 没成功过的话跳过第 2 条。

1. 临时规则要在（撤掉了就加回去），`dbrules` 有 `5432 5433` 一行才往下做：

```bash
dbrules | grep -q "$(printf '5432\t5433')" || aws ec2 authorize-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]"
dbrules
```

2. 秘书栈换回步 6 的模板，删掉 `DbIngress`。变更清单应**恰好**一行 `Remove DbIngress`：

```bash
CS="rollback8-$(date +%s)"; save CS
aws cloudformation create-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body "file://$S2/deploy/cfn/migration/site-step6.yaml" --parameters ParameterKey=DomainName,UsePreviousValue=true ParameterKey=HttpsListenerArn,UsePreviousValue=true ParameterKey=TargetGroupArn,UsePreviousValue=true
aws cloudformation wait change-set-create-complete --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output text
```

清单对了才执行，应打印 `已执行`：

```bash
aws cloudformation execute-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" && aws cloudformation wait stack-update-complete --region ap-southeast-1 --stack-name mysecretary-site && echo 已执行
```

3. 秘书自己的 5432 规则要已经没有了，否则恢复内联规则会撞上。应打印 `可以恢复内联规则`，不是就停：

```bash
OWN=$(ownrule "$TASK") && [ -z "$OWN" ] && dbrules | grep -q "$(printf '5432\t5433')" && echo 可以恢复内联规则 || echo "停下：秘书自己的规则还在（$OWN）、临时规则不在，或没查到"
```

4. 共用栈恢复内联规则，清单应只有一行 `Modify DbSecurityGroup False`；`answer rb-u3` 之后有 `rollback u3 完成`：

```bash
ask rb-u3 bash "$CUR/infra/shared.sh" rollback u3
```

```bash
answer rb-u3
```

5. 内联规则回来了才撤临时规则。`dbrules` 应正好 2 行，端口都是 `5432 5432`：

```bash
ownrule "$TASK" | grep -q '^sgr-' && aws ec2 revoke-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]" || echo "没有撤成：停下，看 dbrules"
dbrules
health
```

### 步 9：4 个资源换归属

**不能停在中间**：从 `apply u4` 到 4 个输出补上之前，秘书发版和一次性任务一定失败（三个站照常访问）。要么做完，要么按「步 9 的退回」退回。owner 对步 8 回了「正常」才开始，不用再通知；做完接着做步 10。

先应打印 `PR 133 头一致`，`mysecretary-db-admin` 应报 `does not exist`：

```bash
s2head
stackstate mysecretary-db-admin
```

记下现在的物理 ID 和密钥版本。应打印 4 行 ID 和 1 行版本，少了就停：

```bash
IDS=$(ids mysecretary-base); VER=$(ver)
save IDS VER; echo "$IDS"; echo "$VER"
```

只读核对要导入的 4 个资源。应全部是 `一致：…`，最后打印 `核对通过`，否则停下，这时还什么都没改：

```bash
bash "$S2/deploy/site-migrate.sh" check </dev/null && echo 核对通过
```

清单应恰好 6 个 `Remove`（`Repository`、`TaskSecurityGroup`、`TargetGroup`、`Certificate`、`AppDbSecret`、`DnsRecord`），`PolicyAction` 全是 `Retain`。退回过再来一次的，只有 4 个，没有 `Certificate`、`DnsRecord`。`answer u4` 之后有 `apply u4 完成`：

```bash
ask u4 bash "$CUR/infra/shared.sh" apply u4
```

```bash
answer u4
```

`apply u4` 失败、栈是 `UPDATE_ROLLBACK_COMPLETE`：CloudFormation 已自己退回，资源没有离开共用栈，可以停。

清单应恰好是 4 个 `Import`；`answer import9` 之后有 `漂移检查通过：栈 mysecretary-site 和模板一致`：

```bash
ask import9 bash "$S2/deploy/site-migrate.sh" step9-import
```

```bash
answer import9
```

没成功时分两种，先查栈状态：

```bash
stackstate mysecretary-site
```

- **导入失败**（`IMPORT_ROLLBACK_COMPLETE`）：这期间 4 个资源不在任何栈里，照常工作。修掉原因后重跑 `step9-import`；修不好就按「步 9 的退回」退回。
- **导入成功、漂移检查不过**（`IMPORT_COMPLETE`）：**不要重跑 `step9-import`**。按打印的差异处理，然后 `bash "$S2/deploy/site-migrate.sh" drift </dev/null` 通过了再做 `step9`；处理不了就退回。

清单应是 `（没有资源变更，只改输出）`；`answer out9` 之后有 `4 个输出都有了`：

```bash
ask out9 bash "$S2/deploy/site-migrate.sh" step9
```

```bash
answer out9
```

应打印 `物理ID和密钥版本不变`，再做健康检查：

```bash
[ -n "$IDS" ] && [ -n "$VER" ] && [ "$(ids mysecretary-site)" = "$IDS" ] && [ "$(ver)" = "$VER" ] && echo 物理ID和密钥版本不变 || echo 变了或没查到
smoke
health
```

都过了，接着做步 10。手机验收并到步 10 之后。

#### 步 9 的退回

退到步 8 做完的样子：4 个资源和它们的输出回到共用栈，秘书又能发版。做过步 10 的，先做「步 10 的退回」。**只能退到这里**：旧证书和秘书的解析记录不支持导入，退回后仍在栈外，所以 `rollback u3`、`rollback u2` 会拒绝，看到拒绝就停，联系协调方。

先看 4 个资源在不在 `mysecretary-site` 里：

```bash
aws cloudformation describe-stack-resources --region ap-southeast-1 --stack-name mysecretary-site --query "StackResources[?ResourceStatus!='DELETE_COMPLETE' && ResourceStatus!='DELETE_SKIPPED'].LogicalResourceId" --output text
```

**情况一：没有 `Repository`、`TaskSecurityGroup`、`TargetGroup`、`AppDbSecret`**（还没导入，或导入失败退回了）。直接做下面的「导回共用栈」。

**情况二：有这 4 个**（导入过，不论输出补没补）。先把它们从 `mysecretary-site` 移出，换回步 8 的模板。清单必须**恰好** 4 行 `Remove`，`PolicyAction` 全是 `Retain`，没有别的：

```bash
CS="rollback9-$(date +%s)"; save CS
aws cloudformation create-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body "file://$S2/deploy/cfn/migration/site-step8.yaml" --parameters ParameterKey=DomainName,UsePreviousValue=true ParameterKey=HttpsListenerArn,UsePreviousValue=true ParameterKey=TargetGroupArn,UsePreviousValue=true ParameterKey=DbSecurityGroupId,UsePreviousValue=true ParameterKey=TaskSecurityGroupId,UsePreviousValue=true
aws cloudformation wait change-set-create-complete --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query 'Changes[].ResourceChange.[Action,LogicalResourceId,PolicyAction]' --output text
```

有一行是 `Delete` 或多出别的行，就**不要执行**：执行会真的删掉资源。清单对了才执行，应打印 `已移出`：

```bash
aws cloudformation execute-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" && aws cloudformation wait stack-update-complete --region ap-southeast-1 --stack-name mysecretary-site && echo 已移出
```

**导回共用栈**（两种情况都做）。问两次：第 1 次清单恰好 4 个 `Import`；第 2 次没有资源变更，只补输出：

```bash
ask rb-u4 bash "$CUR/infra/shared.sh" rollback u4
```

```bash
answer rb-u4
```

看过第 2 次的清单，再回答一次，最后有 `rollback u4 完成`：

```bash
answer rb-u4
```

中途失败可以重跑 `ask rb-u4 …`：导入已经做完的，它跳过第 1 步，只问 1 次。

核对。应有 `一致：线上模板与 shared-u3r.yaml`（这时和 `u3`、`final` 比都会不一致，属正常）和 `物理ID和密钥版本不变`；最后 4 行是秘书发版时会读到的值，都不能是空的或 `None`：

```bash
bash "$CUR/infra/shared.sh" compare u3r
[ -n "$IDS" ] && [ -n "$VER" ] && [ "$(ids mysecretary-base)" = "$IDS" ] && [ "$(ver)" = "$VER" ] && echo 物理ID和密钥版本不变 || echo 变了或没查到
( . "$MYS/deploy/lib/common.sh"; load_config; for k in RepositoryUri TargetGroupArn TaskSecurityGroupId AppDbSecretArn; do own_output "$k"; done )
smoke
health
```

4 个值都有，秘书就能发版了；然后按「提前收工」开回工作流。要真发一次才算试过，由 owner 决定发不发。

留在栈外的两样东西：

- **`mysecretary.curryxu.com` 的解析记录：不要删**，秘书正在用它。没有栈管它，也照常解析。
- **旧的秘书证书：不用管**，没有监听器在用它，留着不花钱。不要现在删，步 11 会删。

以后接着做，从步 9 开头重来：`apply u4` 可以再跑，这次只移出 4 个。

### 步 10：合并，部署最终模板

PR 21 只能在这一步合并。它是草稿，要先 `gh pr ready`。秘书仓库只允许 squash。

先应打印 `PR 133 头一致`、`PR 21 头一致`，PR 21 的 CI 全过：

```bash
s2head
gh pr ready 21 -R CurryXuXiaoGang/curryxu
gh pr checks 21 -R CurryXuXiaoGang/curryxu --watch
curhead
```

记下解析记录和数据库规则。解析记录是空的就停：

```bash
DNS_BEFORE=$(dns); save DNS_BEFORE; echo "$DNS_BEFORE"
dbrules
```

合并。`--match-head-commit` 保证合并的就是本机核对过的提交，头变了会拒绝：

```bash
gh pr merge 133 -R CurryXuXiaoGang/mysecretary --squash --match-head-commit "$(git -C "$S2" rev-parse HEAD)"
gh pr merge 21 -R CurryXuXiaoGang/curryxu --merge --match-head-commit "$(git -C "$CUR" rev-parse HEAD)"
```

两个都是 `MERGED` 才往下（应打印 `两个都已合并`）：

```bash
[ "$(gh pr view 133 -R CurryXuXiaoGang/mysecretary --json state --jq .state)" = MERGED ] && [ "$(gh pr view 21 -R CurryXuXiaoGang/curryxu --json state --jq .state)" = MERGED ] && echo 两个都已合并 || echo 还有没合并的
```

```bash
git -C "$MYS" switch main && git -C "$MYS" pull --ff-only
```

变更清单里 **`DbIngress` 标 `Replacement=True` 是预期的**（预览误报：`SourceSecurityGroupId` 的值没变，只是从参数改成引用本栈资源；R7 里栈事件没有 `DbIngress`、`HostRule`，CloudTrail 没有撤、加、改规则的操作，两条规则编号不变：**没有动过，所以预计不中断**。更新只约 4 秒，4 次请求探测都没落在里面，没有实测过中断与否）。其他任何资源标替换，或脚本说核对不通过：它会停下，不要绕过。

`infra.sh` 问两次：先问 `确认按误报处理`，再问执行（清单没把 `DbIngress` 标成替换时，只问执行这一次）：

```bash
ask infra10 bash "$MYS/deploy/infra.sh"
```

```bash
answer infra10
```

第二个提问出来后再回答一次：

```bash
answer infra10
```

成功：输出里有 `数据库规则编号没变：…`、`栈 mysecretary-site：UPDATE_COMPLETE…` 和解析记录 `已经指向负载均衡器，不改`。

应打印 `记录没变`：

```bash
NOW=$(dns); [ -n "$DNS_BEFORE" ] && [ -n "$NOW" ] && [ "$NOW" = "$DNS_BEFORE" ] && echo 记录没变 || echo 记录变了或没查到
```

两栈变更集都应为空（各有一行 `变更集为空`），不会提问：

```bash
bash "$MYS/deploy/infra.sh" </dev/null
bash "$CUR/infra/shared.sh" apply final </dev/null
```

健康检查，`smoke` 的输出里不能有 `提示` 行：

```bash
smoke
health
```

都过了，请 owner 打开三个地址，并登录秘书查一次数据，结束这一轮。owner 回「正常」再做步 11。

#### 步 10 的退回

要用 `$S2` 里的模板；步 11 删掉了的话先建回来：`git -C "$MYS" worktree add --detach "$S2" 8c59ad80`。

秘书栈先换回步 9 的模板（4 个导入资源带回 `Retain`），再撤回两个 PR。**`infra.sh` 没有更新成功过的话，秘书栈还是步 9 的模板，跳过换模板，直接撤回两个 PR**。拿不准就照做：建变更集后 `wait` 报错、下面打印 `didn't contain changes`，就是这种情况。

记下秘书数据库规则编号，三个值都不能是空的：

```bash
TG=$(out mysecretary-site TargetGroupArn)
TASK=$(out mysecretary-site TaskSecurityGroupId)
RULE=$(ownrule "$TASK")
save TG TASK RULE; echo "$TG $TASK $RULE"
```

变更清单里**不能有 `Add` 或 `Remove`**（`DbIngress` 标 `Replacement=True` 同样是预览误报）。最后一行是变更集状态，应是 `CREATE_COMPLETE`；是 `FAILED` 加 `didn't contain changes` 就跳到撤回两个 PR，是别的原因就停：

```bash
CS="rollback10-$(date +%s)"; save CS
aws cloudformation create-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body "file://$S2/deploy/cfn/migration/site-step9.yaml" --parameters ParameterKey=ProjectName,UsePreviousValue=true ParameterKey=DomainName,UsePreviousValue=true ParameterKey=HttpsListenerArn,UsePreviousValue=true ParameterKey=VpcId,UsePreviousValue=true ParameterKey=ContainerPort,UsePreviousValue=true ParameterKey=AlbSecurityGroupId,UsePreviousValue=true ParameterKey=DbSecurityGroupId,UsePreviousValue=true "ParameterKey=TargetGroupArn,ParameterValue=$TG" "ParameterKey=TaskSecurityGroupId,ParameterValue=$TASK"
aws cloudformation wait change-set-create-complete --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output text
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query '[Status,StatusReason]' --output text
```

清单对了才执行。应打印 `已执行`、`规则编号没变`：

```bash
aws cloudformation execute-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" && aws cloudformation wait stack-update-complete --region ap-southeast-1 --stack-name mysecretary-site && echo 已执行
[ -n "$RULE" ] && [ "$(ownrule "$TASK")" = "$RULE" ] && echo 规则编号没变 || echo 规则编号变了或没查到
```

然后撤回两个 PR（解析记录没有变过，不用动）。`gh pr revert` 应各打印一个新 PR 的地址；`gh pr checks` 说还没有检查时，是还没登记上，等一会儿重跑：

```bash
u133=$(gh pr revert 133 -R CurryXuXiaoGang/mysecretary)
u21=$(gh pr revert 21 -R CurryXuXiaoGang/curryxu)
save u133 u21; echo "$u133" "$u21"
gh pr checks "$u133" --watch
gh pr checks "$u21" --watch
```

两个 PR 的检查**都列出来并且全过**，才合并：

```bash
gh pr merge "$u133" --squash
gh pr merge "$u21" --merge
git -C "$MYS" switch main && git -C "$MYS" pull --ff-only
```

### 步 11：锁栈、删旧证书、收尾

输出里有 `栈 mysecretary-base 已锁定`：

```bash
bash "$CUR/infra/shared.sh" lock
```

输出里有 `变更集为空，没有要改的` 和 `栈策略放开并收回正常`：

```bash
bash "$CUR/infra/shared.sh" apply final </dev/null
```

删不再使用的旧秘书证书。先找出它：

```bash
NEW=$(res mysecretary-site Certificate)
OLD=$(aws acm list-certificates --region ap-southeast-1 --query "CertificateSummaryList[?DomainName=='mysecretary.curryxu.com' && CertificateArn!='$NEW'].CertificateArn" --output text)
save NEW OLD; echo "新：$NEW"; echo "旧：$OLD"
```

新、旧都应恰好一个 ARN，而且不同；不是就停下。

`InUseBy` 应是 `[]`（仍在用时删除也会被拒绝）：

```bash
aws acm describe-certificate --region ap-southeast-1 --certificate-arn "$OLD" --query 'Certificate.InUseBy' --output json
```

应打印 `ISSUED`；验证记录应还在（至少一条 CNAME）：

```bash
[ -n "$NEW" ] && [ -n "$OLD" ] && aws acm delete-certificate --region ap-southeast-1 --certificate-arn "$OLD"
certstate "$NEW"
aws route53 list-resource-record-sets --region ap-southeast-1 --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Type=='CNAME' && ends_with(Name, '.mysecretary.curryxu.com.')].Name" --output text
```

开回发版和分诊。`Deploy backend` 应是 `active`；输出里有 `错误分诊：运行中`：

```bash
gh workflow enable deploy-backend.yml -R CurryXuXiaoGang/mysecretary
gh workflow list --all -R CurryXuXiaoGang/mysecretary
bash "$MYS/deploy/deploy.sh" ops </dev/null
```

`ops` 正常会打印 `密钥 mysecretary/github-issue-token 内容没有变化，不更新`。如果打印的是 `更新密钥 …（令牌有变化）`，说明本机的令牌和线上原来的不同，要确认分诊还能开 Issue：按秘书仓库 `deploy/README.md`「验证整条链路（合成日志）」试一次（会在公开仓库开一个测试 Issue，试完关掉）。

最后一次健康检查，过了再删秘书的临时检出：

```bash
smoke
health
```

```bash
git -C "$MYS" worktree remove "$S2"
```

通知 owner 全部做完。

退回锁（旧证书不需退回）：

```bash
aws cloudformation set-stack-policy --region ap-southeast-1 --stack-name mysecretary-base --stack-policy-body '{"Statement":[{"Effect":"Allow","Action":"Update:*","Principal":"*","Resource":"*"}]}'
```

### 演练记录

R1–R7 于 2026-12-26 全部通过并清理完，记录在 `openspec/changes/archive/2026-12-27-refactor-shared-infra-ownership/verification.md`。

**演练没有覆盖的，当天要多看一眼**：

| 演练里 | 当天实际 | 多看什么 |
|---|---|---|
| R7 直接建、执行变更集，没有经秘书的 `infra.sh` | 步 10 走 `infra.sh`，它还接手解析记录 | 变更清单和两次 `yes` 的提示是否和步 10 写的一样；解析记录值前后一致 |
| 证书是自签后导入的 | 步 6 向 ACM 现申请正式证书（已签发） | 步 10 的清单里 `Certificate` 不能标替换 |
| 导入的是临时建的资源 | 导入的是秘书正在用的 4 个真实资源 | 步 9 的 `check` 和漂移检查全过；物理 ID、密钥版本不变；健康检查 |
| R1 用简化模板做过「移出新栈、导回原栈」 | 步 9 的退回用秘书的真实模板和共用栈的真实模板，**没有试过**。协调会话只读核对过前提：4 个实物各恰好一个，编号和共用栈里的一致，`mysecretary-site` 里没有它们 | 移出的清单恰好 4 个 `Remove`、全是 `Retain`；`rollback u4` 两次的清单；`compare u3r`；物理 ID、密钥版本不变 |
| 没有试过撤回 S1 | 步 4 的退回 | 应用栈的变更和服务是否稳定 |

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

先问 owner。共用的 ALB、集群、数据库在栈 `mysecretary-base` 里（见「共用栈」）。**切换完成之前，删秘书的栈会连带本站**，删秘书之前先做完这里；切换完成之后删秘书自己的栈不影响本站，但**删 `mysecretary-base` 仍会连带本站**。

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
   1. 移走别名。旧分发还在时用【curryxu】`infra/cutover.sh old`；已删时【管理员】在控制台从分发上去掉备用域名（`edge.sh` 不会替你摘）。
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

5. 【管理员】删密钥 `curryxu-com/auth`、用户上的 `curryxu-com-deploy` 和两个策略，并撤掉内联策略 `support-mail-log-read`（命令见「收信转发」的「让 curryxu 能读处理日志」）。`curryxu` 库在秘书的 RDS 上，另行决定。us-east-1 证书若别处不用可删。

### 监听器出问题时紧急止损

删掉优先级 110、111 两条规则，秘书和博客回到原状；发往 `curryxu.com` 的请求（含 `/api`）会落到监听器的默认动作（切换步 7 之前是秘书，之后是固定 404），本站接口不可用。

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
