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

```bash
# 【GitHub】action: release-all（先登录服务后静态页）、release-auth、release-web
# 版本号取下面两条的输出
git fetch origin
git rev-parse --short=8 origin/main
gh workflow run curryxu-com-release.yml --ref main -f action=release-all -f version=<main 当前提交前 8 位> -f url=https://curryxu.com
```

版本必须等于远端 `main` 当前提交；要回到旧版本用回滚。发布作业先跑 `make check`，发布后自动跑线上检查（`url` 必填：切换后填 `https://curryxu.com`，切换前填默认域名）。

**协议 V3.1（客服来信）**：合并不会上线，但合并以后，任何一次 `release-auth` 或 `release-all` 都会把新协议发出去。版本号和生效日期取自 `apps/auth/src/legal/legal.service.ts` 的 `LEGAL_VERSION`（现为 `2026-12-27`）：发布日期如果不是 2026-12-27，发布前要先改它并合进 `main`。发布后如果退回上一版，网页上已同意新版的账号会被要求同意旧版，重新发布新版时再同意一次；App 续期不受影响。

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

```text
[错误] 版本 0a1b2c3d 的镜像不存在，没有做任何改动
```

工作流里实际跑的脚本是 `infra/check-version.sh`、`infra/release-auth.sh`、`infra/release-web.sh`、`infra/smoke.sh`。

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

## 共用栈

ALB、集群、数据库、发信身份、告警主题所在的栈 `mysecretary-base`，模板（`infra/cfn/shared.yaml`）和脚本（`infra/shared.sh`）由本仓库管；栈名、资源名和标签不改。设计见 `openspec/changes/refactor-shared-infra-ownership/design.md`（归档后在 `openspec/changes/archive/` 下）。

**切换完成之前，不要在下面「切换共用栈」的步骤之外运行 `apply`。** 合并顺序：本仓库的 PR 21（新 `smoke.sh` 与 `shared.sh`）按 design.md 在步 10 合并，**步 5 建好 `shared.curryxu.com` 解析记录之前绝对不能合并**：发布工作流发布后跑的线上检查直连这个名字，主页和登录服务的发布检查都会失败。合并之前要运行 `shared.sh`，用这个 PR 分支的检出。

### shared.sh

【管理员】运行，本机要有 `aws` 和 `python3`，区域固定 `ap-southeast-1`。

| 子命令 | 做什么 |
|---|---|
| `bash infra/shared.sh apply u1\|u2\|u3\|u4\|final` | 按阶段更新：检查前提 → 建变更集 → 按该阶段的清单检查 → 输入 `yes` 才执行这一份。`final` 是切换完成后的日常更新（有删除项时多问一次；秘书目标组还在栈里时拒绝） |
| `bash infra/shared.sh rollback u1\|u2\|u3` | 用上一阶段的模板退回一步，同样先看变更清单再输入 `yes` |
| `bash infra/shared.sh compare [u0\|u1\|u2\|u3\|final]` | 只读，比对线上模板与本地模板，默认 `final` |
| `bash infra/shared.sh lock` | 挂拒绝一切更新的栈策略。之后 `apply`、`rollback` 执行时临时放开，结束收回 |

`infra/cfn/shared-u*.yaml` 只供迁移用，切换完成后可删（要连同用它们的子命令和测试一起改）。阶段与步号的对应见下一节。

脚本超过限时（`apply u2`、`rollback u2` 3 分钟，其他 20 分钟）就不再等。**超时不等于失败**：不取消、不退回，更新可能仍在进行，更新结束前建不了变更集；按它打印的提示做。中途被打断或失败时它会说明怎样查栈状态；提示栈策略没有收回时马上 `bash infra/shared.sh lock`。

## 切换共用栈（步 4–11）

步号同 design.md「步骤」。一次性的操作，做完后本节可删。**照本节从上到下做；任何一步的输出和这里写的不一样，就停。**

**命令一次只粘贴一条，等它结束再粘下一条**（一个函数定义算一条）。macOS 自带的 bash 3.2 下，脚本问 `yes` 时会把粘进来的下一行当成回答读掉。

步 6–10 按秘书 PR 133 的提交 `476d4a95` 写；写本节时 PR 头是 `7c5ef9c6`（解掉了和 main 的冲突，脚本和模板与 `476d4a95` 相同），`is_stack_ready` 还在修，之后还会有一个提交。**步 6–10 待按新提交核对**，核对完、把这一段的提交号改掉再开始；以后头再变，同样要重新核对。

### 开始前

现状（2026-12-26 晚）：S1（秘书 PR 131）已合并部署，`ops` 栈已部署，共用栈的 12 个导出没有任何栈引用；B1（博客 PR 5）已合并；演练 R1–R7 已跑完并清理。

| 要确认的事 | 怎么确认 |
|---|---|
| owner 同意**继续**（S1 已合并部署；design.md「步 1 预先同意的范围」第 5 项按字面不满足，问的是要不要接着做） | 协调方通知结果 |
| owner 事先接受：**步 9 的 `apply u4` 之后只能向前做完**，design 没有退回办法 | owner 亲口 |
| 步 6–10 已按 PR 133 现在的头核对过（见本节开头） | 协调方 |
| 秘书仓库已在 PR 133 里修好：导入失败后栈是 `IMPORT_ROLLBACK_COMPLETE`，`step9-import` 要能重跑。`476d4a95`、`7c5ef9c6` 的 `is_stack_ready` 不认这个状态，重跑会直接退出 | 协调方确认已修 |
| PR 133 能合并、CI 通过 | `gh pr view 133 -R CurryXuXiaoGang/mysecretary --json mergeable --jq .mergeable` 应为 `MERGEABLE`；`gh pr checks 133 -R CurryXuXiaoGang/mysecretary` 全过 |
| PR 21 的 CI 通过，PR 头就是本机检出的提交 | 下面「只跑一次」 |
| 本机两个检出干净，秘书的配置和令牌文件在 | 下面「只跑一次」 |
| 终端是管理员身份，有 `aws`、`python3`、`git`、已登录的 `gh` | 下面「只跑一次」 |
| 不在上海时间 02:00、04:00 前后（批处理、账号清理、测试账号任务） | 看钟 |
| 时段里没有人合并会触发发版的 PR、发布、跑 `infra.sh` 或一次性任务（三个仓库） | 打招呼 |

**owner 必须在场**：步 7（5 分钟内用手机打开三个站）、步 8（手机登录秘书查数据）、步 9 和步 10 结束时（手机打开三个站）；步 10 由管理员和 owner 一起做。

**预计时长**：没有整段实测，不给总数。已知：演练 R7（临时资源上走步 6–10）连等待共 13 分 21 秒，步 10 和退回的两次栈更新各约 4 秒；步 7 验证最多 5 分钟。数据库快照和正式证书签发要多久没有数据。

**手机验收的三个地址**（步 7、9、10 说的“打开三个站”；用手机流量，任何一个打不开或浏览器报证书问题就算不过）：`https://curryxu.com` 主页正常显示；`https://mysecretary.curryxu.com` 秘书网页版打开；`https://blog.curryxu.com` 博客首页打开。

**整个切换停下的条件**：任一脚本拒绝执行或变更清单和预期不符；`compare` 不一致；任一健康检查不过；导入前核对或漂移检查不过；数据库规则编号变了；需要 owner 时联系不上。停下后按该步的「退回」「能否停」处理。

### 总表

| 步 | 做什么 | 仓库与状态 | 成功的标志 | 能停在做完这步 | 退回 |
|---|---|---|---|---|---|
| 4 | 核对 S1、B1、`ops`（都已上线）；停发版和分诊 | 秘书 `main` | 12 个导出无引用，健康检查过 | 能 | 撤回 PR 131、PR 5，重发版、重跑 `ops` |
| 5 | 快照；`apply u1` | 本仓库 PR 21 分支 | `apply u1 完成` | 能 | `rollback u1` |
| 6 | 建秘书新栈 | 秘书 PR 133 分支 | 证书 `ISSUED`，规则 120 | 能 | 删 `mysecretary-site`（只在步 8 之前） |
| 7 | 换默认证书和默认动作 `apply u2` | 本仓库 PR 21 分支 | 三项验证全过 | 能 | `rollback u2` |
| 8 | 数据库规则换归属 | 本仓库 PR 21 分支 + 秘书 PR 133 分支 | 正好 2 条 5432 规则 | 能（临时规则在就能停） | 手工变更集 + `rollback u3` |
| 9 | 4 个资源换归属 | 同上 | 4 个输出都有了 | **不能停在中间** | **没有**，只能向前 |
| 10 | 合并 PR 133、PR 21；部署最终模板 | 两个仓库的 `main` | 规则编号没变，两栈变更集为空 | 能 | 手工变更集 + 撤回两个 PR |
| 11 | 锁栈、删旧证书、开回发版和分诊 | 本仓库（任一检出）、秘书 `main` | `栈 mysecretary-base 已锁定` | 完成 | 栈策略换成全部允许 |

### 准备

整节命令都在 **bash** 里跑（先敲 `bash`；zsh 不认命令后的注释）。本仓库的命令从头到尾用 `$CUR`：PR 21 合并后不用换目录，`shared.sh` 和模板与合并后的 `main` 相同。

#### 每个终端都跑

变量和函数。开新终端（步 7 要开第二个）要重跑这一块。

```bash
CUR=~/curryxuxiaogang/curryxu/.worktrees/refactor-shared-infra-ownership
MYS=~/curryxuxiaogang/mysecretary
S2=~/curryxuxiaogang/mysecretary-s2-cutover
export DEPLOY_ENV_FILE="$MYS/deploy/deploy.local.env"
export AWS_PAGER=""
ZONE=$(aws route53 list-hosted-zones-by-name --region ap-southeast-1 --dns-name curryxu.com --query 'HostedZones[0].Id' --output text)
out() { aws cloudformation describe-stacks --region ap-southeast-1 --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue | [0]" --output text; }
res() { aws cloudformation describe-stack-resource --region ap-southeast-1 --stack-name "$1" --logical-resource-id "$2" --query 'StackResourceDetail.PhysicalResourceId' --output text; }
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
  prev=$(last)
  gh workflow run curryxu-com-release.yml -R CurryXuXiaoGang/curryxu --ref main -f action=smoke -f url=https://curryxu.com || return 1
  # 等新的这次出现，免得盯着上一次的结果
  id=$prev
  while [ "$id" = "$prev" ]; do sleep 5; id=$(last); done
  gh run watch "$id" -R CurryXuXiaoGang/curryxu --exit-status
  gh run view "$id" -R CurryXuXiaoGang/curryxu --log | cut -f3- | grep -E ' (提示|失败) |线上检查(全部通过|没有通过)'
}
dbrules() { aws ec2 describe-security-group-rules --region ap-southeast-1 --filters "Name=group-id,Values=$(out mysecretary-base DbSecurityGroupId)" --query 'SecurityGroupRules[?IsEgress==`false`].[SecurityGroupRuleId,FromPort,ToPort,ReferencedGroupInfo.GroupId]' --output text; }
# 秘书任务安全组（参数）自己那条 5432-5432 规则的编号；没有就什么都不打印
ownrule() { aws ec2 describe-security-group-rules --region ap-southeast-1 --filters "Name=group-id,Values=$(out mysecretary-base DbSecurityGroupId)" --query "SecurityGroupRules[?IsEgress==\`false\` && IpProtocol=='tcp' && FromPort==\`5432\` && ToPort==\`5432\` && ReferencedGroupInfo.GroupId=='$1'].SecurityGroupRuleId" --output text; }
# 本机的秘书脚本是不是 PR 133 现在的头
s2head() { [ "$(git -C "$S2" rev-parse HEAD)" = "$(gh pr view 133 -R CurryXuXiaoGang/mysecretary --json headRefOid --jq .headRefOid)" ] && echo "PR 133 头一致" || echo "PR 133 头变了：停下，重新核对步 6–10"; }
```

下文的**健康检查** = `smoke` 的输出里有 `线上检查全部通过`，并且 `health` 全部 `healthy`。

#### 只跑一次

输出应以 `user/admin` 结尾：

```bash
aws sts get-caller-identity --region ap-southeast-1 --query Arn --output text
```

不是的话，看本机每个 profile 各是什么身份，对是 `user/admin` 的那个 `export AWS_PROFILE=` 它的名字，再查一次；一个都没有就停（`curryxu` 身份做不了本节）：

```bash
for p in $(aws configure list-profiles); do echo "$p $(aws sts get-caller-identity --region ap-southeast-1 --profile "$p" --query Arn --output text 2>&1)"; done
```

两个检出应干净（两条都没有输出），两个文件都列得出来：

```bash
git -C "$CUR" status --porcelain --untracked-files=no
git -C "$MYS" status --porcelain --untracked-files=no
ls "$MYS/deploy/deploy.local.env" "$MYS/deploy/github-issue-token.local"
```

PR 21 的 CI 全过，PR 头就是本机的提交（应打印 `PR 21 头一致`；不一致就停）：

```bash
gh pr checks 21 -R CurryXuXiaoGang/curryxu
```

```bash
[ "$(git -C "$CUR" rev-parse HEAD)" = "$(gh pr view 21 -R CurryXuXiaoGang/curryxu --json headRefOid --jq .headRefOid)" ] && echo "PR 21 头一致" || echo "PR 21 头不一致"
```

取步 6 到步 9 用的秘书脚本（应打印 `PR 133 头一致`）：

```bash
git -C "$MYS" fetch origin pull/133/head && git -C "$MYS" worktree add --detach "$S2" FETCH_HEAD && s2head
```

### 步 4：核对已上线的部分，停发版和分诊

S1、B1、`ops` 都已上线，这里只核对。应依次打印 `MERGED`、最近一次秘书发版 `completed success`、`MERGED`：

```bash
gh pr view 131 -R CurryXuXiaoGang/mysecretary --json state --jq .state
gh run list -R CurryXuXiaoGang/mysecretary --workflow deploy-backend.yml --limit 1
gh pr view 5 -R CurryXuXiaoGang/blog --json state --jq .state
```

（博客那次发版停在 `production` 审批，切换用不着批准。）

12 个导出每个都应报 `is not imported`；任何一个列出了栈名就停：

```bash
for n in $(aws cloudformation list-exports --region ap-southeast-1 --query "Exports[?starts_with(Name, 'mysecretary-base-')].Name" --output text); do echo "== $n"; aws cloudformation list-imports --region ap-southeast-1 --export-name "$n" --query 'Imports' --output text 2>&1; done
```

做健康检查（`smoke`，再 `health`）：

```bash
smoke
health
```

过了才停发版。`Deploy backend`（`deploy-backend.yml`）那一行应是 `disabled_manually`：

```bash
gh workflow disable deploy-backend.yml -R CurryXuXiaoGang/mysecretary
gh workflow list --all -R CurryXuXiaoGang/mysecretary
```

停分诊（步 11 开回来）。配置文件里可能写着 `TRIAGE_ENABLED`，所以拼一份临时配置，把关闭写在最后，用完删掉。输出里有 `错误分诊：已停止（TRIAGE_ENABLED=false）`：

```bash
git -C "$MYS" switch main && git -C "$MYS" pull --ff-only
f=$(mktemp); cat "$DEPLOY_ENV_FILE" >"$f"; printf '\nTRIAGE_ENABLED=false\n' >>"$f"
(cd "$MYS" && DEPLOY_ENV_FILE="$f" bash deploy/deploy.sh ops)
rm "$f"
```

`gh pr revert` 应打印新 PR 的地址；`gh pr checks` 说还没有检查时，等一会儿重跑。步 10 的退回同样。

退回（**只能在步 9 的 `apply u4` 之前**；撤回后发版会改应用栈，见第 5 项的预览结果，做之前先告诉协调方）。撤回 S1，CI 过了再合并，手动发版，重跑 `ops`：

```bash
git -C "$MYS" switch main
url=$(gh pr revert 131 -R CurryXuXiaoGang/mysecretary); echo "$url"
gh pr checks "$url" --watch
```

```bash
gh pr merge "$url" --squash
gh workflow enable deploy-backend.yml -R CurryXuXiaoGang/mysecretary && gh workflow run deploy-backend.yml -R CurryXuXiaoGang/mysecretary --ref main
git -C "$MYS" pull --ff-only
(cd "$MYS" && bash deploy/deploy.sh ops)
```

撤回 B1（只改博客的部署脚本，只能在步 7 之前）：

```bash
url=$(gh pr revert 5 -R CurryXuXiaoGang/blog); echo "$url"
gh pr checks "$url" --watch
```

```bash
gh pr merge "$url" --merge
```

### 步 5：快照与 `apply u1`

给要搬走的 6 个资源加 `Retain`，新增中性证书和 `shared.curryxu.com` 记录。模板另外多两个输出 `LoadBalancerDnsName`、`LoadBalancerZoneId`，**不出现在变更清单里**，比对模板时看到它们不要停下。

输出里有 `一致：线上模板与 shared-u0.yaml`；不一致就停：

```bash
bash "$CUR/infra/shared.sh" compare u0
```

```bash
SNAP="mysecretary-before-split-$(date +%Y%m%d-%H%M)"
aws rds create-db-snapshot --region ap-southeast-1 --db-instance-identifier "$(res mysecretary-base Database)" --db-snapshot-identifier "$SNAP"
aws rds wait db-snapshot-available --region ap-southeast-1 --db-snapshot-identifier "$SNAP"
```

看完变更清单输入 `yes`；成功时输出里有 `apply u1 完成`：

```bash
bash "$CUR/infra/shared.sh" apply u1
```

输出里有 `一致：`，证书状态是 `ISSUED`：

```bash
bash "$CUR/infra/shared.sh" compare u1
certstate "$(res mysecretary-base NeutralCertificate)"
```

退回：`bash "$CUR/infra/shared.sh" rollback u1`。

### 步 6：建秘书新栈 `mysecretary-site`

变更清单应恰好是 Add `Certificate`、`ListenerCertificate`、`HostRule`；看完输入 `yes`。命令要等证书签发完才返回。

**待按新提交核对。** 先应打印 `PR 133 头一致`：

```bash
s2head
```

```bash
(cd "$S2" && bash deploy/site-migrate.sh step6)
```

```bash
# 应打印 CREATE_COMPLETE、ISSUED
aws cloudformation describe-stacks --region ap-southeast-1 --stack-name mysecretary-site --query 'Stacks[0].StackStatus' --output text
certstate "$(res mysecretary-site Certificate)"
# 应列出上面那张证书
L=$(out mysecretary-base HttpsListenerArn)
aws elbv2 describe-listener-certificates --region ap-southeast-1 --listener-arn "$L" --query 'Certificates[].[CertificateArn,IsDefault]' --output text
# 应打印秘书目标组（mysecretary-tg）
aws elbv2 describe-rules --region ap-southeast-1 --listener-arn "$L" --query "Rules[?Priority=='120'].Actions[0].TargetGroupArn" --output text
smoke
health
```

退回（只在步 8 之前，这时栈里只有这三样）：

```bash
aws cloudformation delete-stack --region ap-southeast-1 --stack-name mysecretary-site
aws cloudformation wait stack-delete-complete --region ap-southeast-1 --stack-name mysecretary-site
```

### 步 7：换默认证书和默认动作

开始前（缺一不做）：

| 前提 | 谁查 |
|---|---|
| 步 6 的秘书证书 `ISSUED` 且在监听器证书列表里（默认证书不算） | 脚本 |
| 监听器有只按 `mysecretary.curryxu.com` 主机名转发的规则，其目标组有健康目标 | 脚本 |
| 中性证书 `ISSUED`；变更集恰好一项：修改 `HttpsListener`（`Replacement=False`） | 脚本 |
| 那条规则的优先级是 120 | 人（步 6 的查询；脚本不看优先级） |
| B1（博客 PR 5）已合并 | 人 |
| 博客目标组健康 | 人（`health`；脚本只看秘书的） |
| GitHub 上没有正在跑的发布 | 人：`gh run list -R CurryXuXiaoGang/curryxu --workflow curryxu-com-release.yml` |
| owner 在线，手机能用流量 | 人 |

**待按新提交核对**（步 6 建出来的资源）。先记现状，开好第二个 bash 终端（跑「每个终端都跑」那一块），退回命令放在手边：

```bash
L=$(out mysecretary-base HttpsListenerArn)
# 规则条件里有回源密钥：只比较摘要，不要打印条件
rulehash() { aws elbv2 describe-rules --region ap-southeast-1 --listener-arn "$L" --query 'Rules[?Priority!=`"default"`].[Priority,Conditions,Actions]' --output json | shasum -a 256; }
BEFORE=$(rulehash)
health
```

看完变更清单输入 `yes`；成功时输出里有 `apply u2 完成`：

```bash
bash "$CUR/infra/shared.sh" apply u2
```

**从变更集执行完起最多 5 分钟**，三件事同时做：

| 谁 | 做什么 | 通过 |
|---|---|---|
| 【管理员】 | 下面第一块命令 | 默认证书是中性证书、默认动作是固定 404；证书列表里有秘书的新证书和博客、本站的证书；规则摘要与换之前相同；三个目标组健康 |
| 【GitHub】（第二个终端） | `smoke` | 输出里有 `线上检查全部通过` |
| 【手机】owner | 打开上面的三个地址 | 都正常 |

```bash
certstate "$(res mysecretary-base NeutralCertificate)"
res mysecretary-base NeutralCertificate; res mysecretary-site Certificate
aws elbv2 describe-listeners --region ap-southeast-1 --listener-arns "$L" --query 'Listeners[0].[Certificates[].CertificateArn, DefaultActions]'
aws elbv2 describe-listener-certificates --region ap-southeast-1 --listener-arn "$L" --query 'Certificates[].[CertificateArn,IsDefault]' --output table
[ "$(rulehash)" = "$BEFORE" ] && echo 规则没变 || echo 规则变了
health
```

**任何一项不过，立即退回；5 分钟到了还有任何一项没有结果（GitHub 排队、owner 没回），也先退回**，查清再做。

看完变更清单输入 `yes`；退回后再跑一次上面的【管理员】命令和 `smoke`：

```bash
bash "$CUR/infra/shared.sh" rollback u2
```

`apply u2` 等了 3 分钟超时（更新还在进行），按脚本提示二选一：等它结束再 `rollback u2`；或趁栈还是 `UPDATE_IN_PROGRESS` 取消，CloudFormation 会自己退回上一份模板，之后不用再 `rollback u2`：

```bash
# 只用于 apply u2 超时
aws cloudformation cancel-update-stack --stack-name mysecretary-base --region ap-southeast-1
```

`rollback u2` 自己超时：等它结束，**不要取消**（取消会退回 u2 的状态）。

### 步 8：数据库规则换归属

**待按新提交核对。** 顺序：加临时规则 → `apply u3` → 秘书栈加独立规则 → 撤临时规则。全程至少有一条规则放行 5432。

加临时规则（端口 5432-5433，好和原规则并存）。`dbrules` 应有一行 `5432 5433`：

```bash
s2head
```

```bash
DB=$(out mysecretary-base DbSecurityGroupId)
TASK=$(out mysecretary-base TaskSecurityGroupId)
aws ec2 authorize-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]"
dbrules
```

看完变更清单输入 `yes`；成功时输出里有 `apply u3 完成`：

```bash
bash "$CUR/infra/shared.sh" apply u3
```

变更清单应恰好是 Add `DbIngress`，输入 `yes`：

```bash
(cd "$S2" && bash deploy/site-migrate.sh step8)
```

撤临时规则。这条命令先查秘书自己的 `5432 5432` 规则在不在，不在就不撤：

```bash
ownrule "$TASK" | grep -q '^sgr-' && aws ec2 revoke-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]" || echo "没有撤：秘书自己的 5432 规则查不到，停下"
```

撤干净的标志：`dbrules` 正好 2 行，端口都是 `5432 5432`（秘书一条、本站一条），没有 `5433`：

```bash
dbrules
health
```

再让 owner 用手机登录秘书查一次数据。

#### 步 8 的退回

只能在步 9 之前。`step8` 还没执行过的话跳过第 2 条。

1. 临时规则要在（撤掉了就加回去），`dbrules` 有 `5432 5433` 一行才往下做：

```bash
DB=$(out mysecretary-base DbSecurityGroupId)
TASK=$(out mysecretary-base TaskSecurityGroupId)
dbrules | grep -q "$(printf '5432\t5433')" || aws ec2 authorize-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]"
dbrules
```

2. 秘书栈换回步 6 的模板，删掉 `DbIngress`。变更清单应**恰好**一行 `Remove DbIngress`：

```bash
CS="rollback8-$(date +%s)"
aws cloudformation create-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body "file://$S2/deploy/cfn/migration/site-step6.yaml" --parameters ParameterKey=DomainName,UsePreviousValue=true ParameterKey=HttpsListenerArn,UsePreviousValue=true ParameterKey=TargetGroupArn,UsePreviousValue=true
aws cloudformation wait change-set-create-complete --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output text
```

清单对了才执行：

```bash
aws cloudformation execute-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation wait stack-update-complete --region ap-southeast-1 --stack-name mysecretary-site
```

3. 共用栈恢复内联规则，看完清单输入 `yes`：

```bash
bash "$CUR/infra/shared.sh" rollback u3
```

内联规则回来了才撤临时规则：

```bash
ownrule "$TASK" | grep -q '^sgr-' && aws ec2 revoke-security-group-ingress --region ap-southeast-1 --group-id "$DB" --ip-permissions "IpProtocol=tcp,FromPort=5432,ToPort=5433,UserIdGroupPairs=[{GroupId=$TASK}]" || echo "没有撤：秘书自己的 5432 规则查不到，停下"
dbrules
```

### 步 9：4 个资源换归属

**待按新提交核对。** 做完本步之前秘书发版和一次性任务一定失败，**不停在中间**；`apply u4` 之后**没有退回，只能向前**。`apply u4` 要求没有栈再引用要移出的 4 个导出、`mysecretary-db-admin` 栈已删，两项脚本都查。

应报 `Stack with id mysecretary-db-admin does not exist`：

```bash
s2head
```

```bash
aws cloudformation describe-stacks --region ap-southeast-1 --stack-name mysecretary-db-admin
```

记下现在的物理 ID 和密钥版本：

```bash
ids() { for r in Repository TaskSecurityGroup TargetGroup AppDbSecret; do res "$1" "$r"; done; }
ver() { aws secretsmanager list-secret-version-ids --region ap-southeast-1 --secret-id mysecretary/app-db --query 'Versions[?contains(VersionStages, `"AWSCURRENT"`)].VersionId' --output text; }
IDS=$(ids mysecretary-base); VER=$(ver); echo "$IDS"; echo "$VER"
```

先只读核对要导入的 4 个资源（应全部是 `一致：…`），通过了才接着 `apply u4`。`apply u4` 的变更清单应是 6 个 `Remove`、`PolicyAction` 全是 `Retain`，输入 `yes`；成功时输出里有 `apply u4 完成`：

```bash
(cd "$S2" && bash deploy/site-migrate.sh check) && bash "$CUR/infra/shared.sh" apply u4
```

变更清单应恰好是 4 个 `Import`，输入 `yes`；成功时输出里有 `漂移检查通过：栈 mysecretary-site 和模板一致`：

```bash
(cd "$S2" && bash deploy/site-migrate.sh step9-import)
```

没成功时分两种，先查栈状态：

```bash
aws cloudformation describe-stacks --region ap-southeast-1 --stack-name mysecretary-site --query 'Stacks[0].StackStatus' --output text
```

- **导入失败**（`IMPORT_ROLLBACK_COMPLETE`）：修掉原因后重跑 `step9-import`（要求「开始前」里那项已在 PR 133 修好）。这期间 4 个资源带 `Retain`，不在任何栈里也照常工作。
- **导入成功、漂移检查不过**（`IMPORT_COMPLETE`）：**不要重跑 `step9-import`**。按打印的差异处理，然后 `(cd "$S2" && bash deploy/site-migrate.sh drift)` 通过了再做 `step9`。

变更清单应是“没有资源变更”，输入 `yes`；成功时输出里有 `4 个输出都有了`：

```bash
(cd "$S2" && bash deploy/site-migrate.sh step9)
```

应打印 `物理ID和密钥版本不变`，再做健康检查，owner 打开三个地址：

```bash
[ "$(ids mysecretary-site)" = "$IDS" ] && [ "$(ver)" = "$VER" ] && echo 物理ID和密钥版本不变 || echo 变了
smoke
health
```

### 步 10：合并，部署最终模板

**待按新提交核对。** PR 21 只能在这一步合并（最早也要在步 5 之后）。它现在是草稿，要先 `gh pr ready`。秘书仓库只允许 squash。

记下解析记录和数据库规则：

```bash
s2head
```

```bash
dns() { aws route53 list-resource-record-sets --region ap-southeast-1 --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Name=='mysecretary.curryxu.com.' && Type=='A']" --output json; }
DNS_BEFORE=$(dns); echo "$DNS_BEFORE"
dbrules
```

```bash
gh pr merge 133 -R CurryXuXiaoGang/mysecretary --squash
gh pr ready 21 -R CurryXuXiaoGang/curryxu
gh pr merge 21 -R CurryXuXiaoGang/curryxu --merge
```

两个都是 `MERGED` 才往下（应打印 `两个都已合并`）：

```bash
[ "$(gh pr view 133 -R CurryXuXiaoGang/mysecretary --json state --jq .state)" = MERGED ] && [ "$(gh pr view 21 -R CurryXuXiaoGang/curryxu --json state --jq .state)" = MERGED ] && echo 两个都已合并 || echo 还有没合并的
```

```bash
git -C "$MYS" switch main && git -C "$MYS" pull --ff-only
```

变更清单里 **`DbIngress` 标 `Replacement=True` 是预期的**（预览误报：`SourceSecurityGroupId` 的值没变，只是从参数改成引用本栈资源；R7 里栈事件没有 `DbIngress`、`HostRule`，CloudTrail 没有撤、加、改规则的操作，两条规则编号不变：**没有动过，所以预计不中断**。更新只约 4 秒，4 次请求探测都没落在里面，没有实测过中断与否）。脚本先核对现有规则，单独问一次 `yes`，再问执行的 `yes`。其他任何资源标替换，或脚本说核对不通过：它会停下，不要绕过。

```bash
(cd "$MYS" && bash deploy/infra.sh)
```

成功：输出里有 `数据库规则编号没变：…`、`栈 mysecretary-site：UPDATE_COMPLETE…` 和解析记录 `已经指向负载均衡器，不改`。

应打印 `记录没变`：

```bash
[ "$(dns)" = "$DNS_BEFORE" ] && echo 记录没变 || echo 记录变了
```

两栈变更集都应为空（输出里有 `变更集为空`）；有要改的就不要输入 `yes`：

```bash
(cd "$MYS" && bash deploy/infra.sh)
```

```bash
bash "$CUR/infra/shared.sh" apply final
```

合并后的健康检查，`smoke` 的输出里不能有 `提示` 行；owner 打开三个地址：

```bash
smoke
health
```

#### 步 10 的退回

秘书栈先换回步 9 的模板（4 个导入资源带回 `Retain`），再撤回两个 PR。记下秘书数据库规则编号：

```bash
TG=$(out mysecretary-site TargetGroupArn)
TASK=$(out mysecretary-site TaskSecurityGroupId)
RULE=$(ownrule "$TASK"); echo "$RULE"
```

变更清单里**不能有 `Add` 或 `Remove`**（`DbIngress` 标 `Replacement=True` 同样是预览误报）：

```bash
CS="rollback10-$(date +%s)"
aws cloudformation create-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body "file://$S2/deploy/cfn/migration/site-step9.yaml" --parameters ParameterKey=ProjectName,UsePreviousValue=true ParameterKey=DomainName,UsePreviousValue=true ParameterKey=HttpsListenerArn,UsePreviousValue=true ParameterKey=VpcId,UsePreviousValue=true ParameterKey=ContainerPort,UsePreviousValue=true ParameterKey=AlbSecurityGroupId,UsePreviousValue=true ParameterKey=DbSecurityGroupId,UsePreviousValue=true "ParameterKey=TargetGroupArn,ParameterValue=$TG" "ParameterKey=TaskSecurityGroupId,ParameterValue=$TASK"
aws cloudformation wait change-set-create-complete --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation describe-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS" --query 'Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]' --output text
```

清单对了才执行。应打印 `规则编号没变`：

```bash
aws cloudformation execute-change-set --region ap-southeast-1 --stack-name mysecretary-site --change-set-name "$CS"
aws cloudformation wait stack-update-complete --region ap-southeast-1 --stack-name mysecretary-site
[ -n "$RULE" ] && [ "$(ownrule "$TASK")" = "$RULE" ] && echo 规则编号没变 || echo 规则编号变了
```

然后撤回两个 PR，各自 CI 过了再合并（解析记录没有变过，不用动）：

```bash
u133=$(gh pr revert 133 -R CurryXuXiaoGang/mysecretary)
u21=$(gh pr revert 21 -R CurryXuXiaoGang/curryxu)
echo "$u133" "$u21"
gh pr checks "$u133" --watch
gh pr checks "$u21" --watch
```

```bash
gh pr merge "$u133" --squash
gh pr merge "$u21" --merge
```

### 步 11：锁栈、删旧证书、收尾

输出里有 `栈 mysecretary-base 已锁定`：

```bash
bash "$CUR/infra/shared.sh" lock
```

输出里有 `变更集为空，没有要改的` 和 `栈策略放开并收回正常`：

```bash
bash "$CUR/infra/shared.sh" apply final
```

删不再使用的旧秘书证书。先找出它：

```bash
NEW=$(res mysecretary-site Certificate)
OLD=$(aws acm list-certificates --region ap-southeast-1 --query "CertificateSummaryList[?DomainName=='mysecretary.curryxu.com' && CertificateArn!='$NEW'].CertificateArn" --output text)
echo "$OLD"
```

`$OLD` 应恰好一个 ARN，且 `NEW` 不为空；不是就停下。

`InUseBy` 应是 `[]`（仍在用时删除也会被拒绝）：

```bash
aws acm describe-certificate --region ap-southeast-1 --certificate-arn "$OLD" --query 'Certificate.InUseBy' --output json
```

```bash
[ -n "$NEW" ] && aws acm delete-certificate --region ap-southeast-1 --certificate-arn "$OLD"
# 应打印 ISSUED；验证记录应还在（至少一条 CNAME）
certstate "$NEW"
aws route53 list-resource-record-sets --region ap-southeast-1 --hosted-zone-id "$ZONE" --query "ResourceRecordSets[?Type=='CNAME' && ends_with(Name, '.mysecretary.curryxu.com.')].Name" --output text
gh workflow enable deploy-backend.yml -R CurryXuXiaoGang/mysecretary
(cd "$MYS" && bash deploy/deploy.sh ops)
git -C "$MYS" worktree remove "$S2"
smoke
health
```

`ops` 按配置文件开回分诊（默认开），输出里有 `错误分诊：运行中`。

退回锁（旧证书不需退回）：

```bash
aws cloudformation set-stack-policy --region ap-southeast-1 --stack-name mysecretary-base --stack-policy-body '{"Statement":[{"Effect":"Allow","Action":"Update:*","Principal":"*","Resource":"*"}]}'
```

### 演练记录

R1–R7 于 2026-12-26 全部通过并清理完，记录在 `openspec/changes/refactor-shared-infra-ownership/verification.md`。

**步 10 里演练没有覆盖的，当天要多看一眼**：

| 演练里 | 当天实际 | 多看什么 |
|---|---|---|
| R7 直接建、执行变更集，没有经秘书的 `infra.sh` | 步 10 走 `infra.sh`，它还接手解析记录 | 变更清单和两次 `yes` 的提示是否和步 10 写的一样；解析记录值前后一致 |
| 证书是自签后导入的 | 步 6 向 ACM 现申请正式证书 | 步 6 返回后证书是 `ISSUED`；步 10 的清单里 `Certificate` 不能标替换 |
| 导入的是临时建的资源 | 导入的是秘书正在用的 4 个真实资源 | 步 9 的 `check` 和漂移检查全过；物理 ID、密钥版本不变；健康检查 |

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
