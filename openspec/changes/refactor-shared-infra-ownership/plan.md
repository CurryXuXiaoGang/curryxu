# Implementation Plan: refactor-shared-infra-ownership

Spec: openspec/changes/refactor-shared-infra-ownership/（design.md 为准，「交接记录」优先）
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 本仓库接管共用栈 `mysecretary-base` 的模板和脚本（C2），线上检查不再依赖秘书域名（C1）。

**Architecture:** 整份的阶段模板 `shared-u0 → u1 → u2 → u3 → shared.yaml`；`infra/shared.sh` 对每个阶段只放行固定的变更清单；离线测试保证相邻模板只差设计里写的那一步。

**Tech Stack:** CloudFormation YAML、bash（兼容 3.2）、AWS CLI、Python unittest + PyYAML + jmespath、`infra/tests/harness.sh`。

## Global Constraints
- 只做离线工作。**不运行任何 `aws` 命令、不运行会改线上的脚本、不跑演练、不建变更集。**不跑 `make check`。不推送、不开 PR、不合并。
- 不改 `openspec/changes/refactor-shared-infra-ownership/rehearsal/`，不改 mysecretary、blog 仓库。命令里不用 `rm`（已有脚本里清自己临时文件的除外）。
- 文档与测试数据里不写真实账号号码、密钥、邮箱（假账号用 `123456789012`，假邮箱用 `owner@example.com`）。模板里照抄来的公共常量（ELB 日志账号、`no-reply` 默认值）保留。
- bash 兼容 macOS 自带 3.2；脚本所有 AWS 调用经 `aws_cli`；**不得调用** `cfn_deploy`（会把标签改成 `Project=curryxu-com`）和 `prepare_stack`（会删 `ROLLBACK_COMPLETE` 的栈）。
- 共用资源的属性逐字照抄 `shared-u0.yaml`，尤其 `Name`、`GroupDescription`、`Description`；负载均衡的 `Retain`、`deletion_protection.enabled: 'true'`、`idle_timeout.timeout_seconds: '120'`、参数 `BudgetEmail` 原样保留。
- 栈名 `mysecretary-base`，标签 `Project=mysecretary`，区域 `ap-southeast-1`（`lib/common.sh` 已设）。
- JMESPath 里 `!A.B` 等于 `(!A).B`；取反一律写 `!(A.B)`。
- 单项测试命令：`bash infra/tests/run.sh <名称>`；模板断言 `uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_shared.py'`；模板 lint `uvx cfn-lint==1.64.0 infra/cfn/shared*.yaml`；`shellcheck --shell=bash --severity=warning <文件>`。
- 提交信息 Conventional Commits，末尾加 `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`。

## Tasks

### Task 1: 阶段模板与模板断言
- OpenSpec tasks: 2.2
- Proves: shared-infrastructure / 停掉秘书不影响其他站点；默认证书和默认动作不属于任何站点
- Files: 新建 `infra/cfn/shared-u0.yaml`、`shared-u1.yaml`、`shared-u2.yaml`、`shared-u3.yaml`、`shared.yaml`、`infra/tests/test_shared.py`；改 `scripts/infra-check.sh`
- Interfaces（产出，Task 2 依赖）：五个模板文件名如上。新增逻辑 ID `NeutralCertificate`、`NeutralDnsRecord`；新增输出 `LoadBalancerDnsName`、`LoadBalancerZoneId`（不导出）。
- 内容：
  - `u0`：逐字复制秘书清理后的模板。来源（只读）：`cd /Users/cxu160/curryxuxiaogang/mysecretary && gh api 'repos/{owner}/{repo}/contents/deploy/cfn/base.yaml?ref=CurryXuXiaoGang/split-login-cleanup' -H 'Accept: application/vnd.github.raw'`，写到本仓库；文件头不加任何行。
  - `u1` = u0 + 给 `Repository`、`TaskSecurityGroup`、`TargetGroup`、`Certificate`、`AppDbSecret`、`DnsRecord` 加 `DeletionPolicy: Retain` 和 `UpdateReplacePolicy: Retain`；加 `NeutralCertificate`（`DomainName: !Sub 'shared.${HostedZoneName}'`、`ValidationMethod: DNS`、`DomainValidationOptions` 带 `HostedZoneId: !Ref HostedZoneId`）；加 `NeutralDnsRecord`（A 别名到负载均衡，写法同 `DnsRecord`，名字 `!Sub 'shared.${HostedZoneName}'`）；加两个输出（`!GetAtt LoadBalancer.DNSName`、`!GetAtt LoadBalancer.CanonicalHostedZoneID`）。
  - `u2` = u1，只改 `HttpsListener`：`Certificates: [{CertificateArn: !Ref NeutralCertificate}]`，`DefaultActions: [{Type: fixed-response, FixedResponseConfig: {StatusCode: '404', ContentType: text/plain, MessageBody: Not Found}}]`。
  - `u3` = u2，只删 `DbSecurityGroup` 的 `SecurityGroupIngress` 属性（`GroupDescription` 不动）。
  - `shared.yaml` = u3 去掉那 6 个资源；去掉输出 `RepositoryUri`、`TargetGroupArn`、`TaskSecurityGroupId`、`AppDbSecretArn`、`Url`；去掉参数 `DomainName`、`ContainerPort`。注释改成指向本仓库（空闲超时注释写明登录服务 `apps/auth/src/app.setup.ts` 等各站的 keepalive 要长于它）。
- RED：`test_shared.py`（用 `cfn.load`）的断言，先写、确认因文件不存在而失败：
  - `test_u0_shape`：u0 有 26 个资源，没有 `JwtSecret`；带 `DeletionPolicy: Retain` 和 `UpdateReplacePolicy: Retain` 的恰好 19 个。
  - `test_u1_only_adds`、`test_u2_only_listener`、`test_u3_only_db_ingress`、`test_final_only_removes_secretary`：把前一份模板（dict，深拷贝）按上面的规则改完，`assertEqual` 整份等于下一份。
  - `test_final_shape`：恰好 22 个资源；`json.dumps` 里不含 `TargetGroup`、`TaskSecurityGroup`、`AppDbSecret"`、`Repository`、`ImportValue`；`LoadBalancerAttributes` 含 `idle_timeout.timeout_seconds=120`、`deletion_protection.enabled=true`；`LoadBalancer` 两个 Policy 都是 `Retain`；`BudgetEmail` 参数在。
  - `test_reader_outputs`：final 的输出含 `HttpsListenerArn`、`AlbSecurityGroupId`、`DbSecurityGroupId`、`ClusterName`、`AlertTopicArn`、`SesIdentityArn`、`DbEndpoint`、`LoadBalancerDnsName`、`LoadBalancerZoneId`。
- GREEN：写模板；把 `scripts/infra-check.sh` 改成与分支 `feature/fix-mail-hosted-zone` **逐字相同**（`git diff main feature/fix-mail-hosted-zone -- scripts/infra-check.sh`，只改这个文件的那两处，避免合并冲突）。
- Verify：模板断言全过；`uvx cfn-lint==1.64.0 infra/cfn/shared*.yaml` 无错误（有告警就记下原文，不改照抄的属性）。
- 提交：`feat(infra): 加共用栈的阶段模板`

### Task 2: `infra/shared.sh`
- OpenSpec tasks: 2.2
- Proves: shared-infrastructure / 共用资源防误改 / 变更超出范围、变更符合预期；共用资源由本仓库统一管理；秘书的改动碰不到共用资源 / 旧版本的秘书脚本
- Files: 新建 `infra/shared.sh`（可执行）、`infra/tests/shared_test.sh`；在 `infra/tests/test_shared.py` 追加 `QueryTest`
- Interfaces：
  - `shared.sh apply u1|u2|u3|u4|final`、`shared.sh rollback u1|u2|u3`、`shared.sh compare [u0|u1|u2|u3|final]`（默认 final）、`shared.sh lock`。其他参数：打印用法，非零退出，不调用 AWS。
  - 阶段 → 模板 → 放行清单（`动作 逻辑ID`）：

    | 命令 | 模板 | 必须恰好是 |
    |---|---|---|
    | apply u1 | shared-u1 | Add NeutralCertificate、NeutralDnsRecord；另外**可以有** Modify 那 6 个（Scope 里只许 `DeletionPolicy`、`UpdateReplacePolicy`） |
    | rollback u1 | shared-u0 | Remove NeutralCertificate、NeutralDnsRecord；可以有同样的 6 个 Modify |
    | apply u2 / rollback u2 | shared-u2 / shared-u1 | Modify HttpsListener |
    | apply u3 / rollback u3 | shared-u3 / shared-u2 | Modify DbSecurityGroup |
    | apply u4 | shared.yaml | Remove 那 6 个，PolicyAction 全是 `Retain` |
    | apply final | shared.yaml | 任意 Add、Modify；Remove 只许 PolicyAction 为 `Retain`。栈里还有逻辑资源 `TargetGroup` 时，建变更集之前就拒绝 |

    所有阶段：Modify 的 `Replacement` 只能是 `False`；动作只能是 Add、Modify、Remove（出现 Import、Dynamic 等即拒绝）。除 rollback u1 的两项和 apply u4 的 6 项外，`Remove` 的 PolicyAction 不是 `Retain` 就拒绝。
- apply / rollback 的顺序：
  1. 栈状态（用 `stack_status`）只接受 `CREATE_COMPLETE`、`UPDATE_COMPLETE`、`UPDATE_ROLLBACK_COMPLETE`、`IMPORT_COMPLETE`、`IMPORT_ROLLBACK_COMPLETE`；其余（含 `NONE`、`ROLLBACK_COMPLETE`）直接停，不删不建。
  2. 参数名取自 `validate-template --query 'Parameters[].ParameterKey'`，每个传 `ParameterKey=K,UsePreviousValue=true`；脚本不读任何参数值。
  3. `create-change-set --change-set-type UPDATE --tags Key=Project,Value=mysecretary --template-body file://…`，名字 `shared-<阶段>-<date +%s>`；`wait change-set-create-complete`。失败时查 `Status`/`StatusReason`：理由含 `didn't contain changes` 或 `No updates are to be performed` → 打印「变更集为空」，删变更集，退出 0；否则打印理由，删变更集，非零退出。
  4. 变更清单一条查询取出，制表符分隔、空值为 `-`：
     `Changes[].ResourceChange.[Action, LogicalResourceId, Replacement || '-', PolicyAction || '-', join(',', Scope || `[]`) || '-']`
  5. 打印整张清单；任何一项不合规则，指出那一项、删变更集、非零退出。
  6. 打印 `输入 yes 执行：`（stdout），读一行；不是 `yes` → 删变更集、非零退出、什么都没改。
  7. 记下 `describe-stack-resources` 的（逻辑 ID，物理 ID）；栈策略（`get-stack-policy --query StackPolicyBody --output text`）含 `"Deny"` 时，先设全部允许，并装 `EXIT` 陷阱设回拒绝（执行失败、中断都要设回）。
  8. `execute-change-set`，`wait stack-update-complete`；失败非零退出并提示看 `describe-stack-events`。
  9. 再取一次资源，两次都有的逻辑 ID 物理 ID 必须相同，不同就报出并非零退出。
  - `apply final` 得到空变更集且栈策略含 `"Deny"`：放开再收回一次，打印「栈策略放开并收回正常」（design 步 11 的验证）。
- lock：`set-stack-policy` 设 `{"Statement":[{"Effect":"Deny","Action":"Update:*","Principal":"*","Resource":"*"}]}`，再读回确认含 `"Deny"`。放开用同样结构、`"Effect":"Allow"`。
- compare：`get-template --template-stage Original --query TemplateBody --output text`；线上与本地两边都经同一个 `python3 -I -c` 归一化（UTF-8 解码后每个非 ASCII 字符换成 `?`，丢掉整行注释和空行，去行尾空白），`diff` 相同则打印「一致」退出 0，不同则打印 diff、退出 1。
- 错误输出里的邮箱过滤：照 `infra/mail.sh` 末尾的 `mask_emails` 写法（含那两行注释说明的 bash 3.2 细节）。临时文件用 `mktemp -d "${TMPDIR:-/tmp}/shared.XXXXXX"`，退出时清掉（陷阱要和栈策略收回合在一起）。
- RED：`shared_test.sh`（假 `aws`，写法看 `mail_test.sh`），至少这些用例，先确认失败：
  `apply u2 恰好一项，输入 yes 后执行`（断言 `UsePreviousValue=true`、`Key=Project,Value=mysecretary`、顺序 create→describe→execute→wait）；`输入不是 yes 不执行`；`u2 多一项就拒绝`；`替换为 True 或 Conditional 拒绝`；`u4 有 Delete 拒绝`；`u4 少一项拒绝`；`u4 六项 Retain 通过`；`u1 只有两个新增也通过`、`u1 带 DeletionPolicy 改动通过`、`u1 的 Modify 含 Properties 拒绝`；`rollback u1 删两个中性资源通过`；`final 在栈里还有 TargetGroup 时不建变更集`；`ROLLBACK_COMPLETE 时停下且不删栈`；`空变更集退出 0`；`锁着时先放开、执行后收回`；`执行失败也收回`；`物理 ID 变了报错`；`lock 设拒绝策略`；`compare 只有注释和中文不同算一致`、`compare 描述里 ASCII 改一个字报不一致`；`参数不对不调用 AWS`。任何用例都不许出现 `delete-stack`。
  `QueryTest`（`test_shared.py`）：用正则取出 `shared.sh` 里全部 `--query '…'` / `"…"`，每条 `jmespath.compile`；对变更清单那条用仿 DescribeChangeSet 的样例 dict 求值，断言 Add（无 `Replacement`、无 `Scope`、无 `PolicyAction`）得 `['Add','X','-','-','-']`，Remove 带 `PolicyAction: Retain`、Modify 带 `Scope: ['Properties']` 各得预期值；对 `StackResources`、`Parameters` 的查询同样用样例求值。jmespath 用 `import jmespath`。
- GREEN：写 `shared.sh`，全部查询放进单引号字面量（让 `test_query.py` 合并后能解析）。
- Verify：`bash infra/tests/run.sh shared`、模板与查询断言、`shellcheck --shell=bash --severity=warning infra/shared.sh`、`bash -n`。
- 提交：`feat(infra): 加共用栈部署脚本 shared.sh`

### Task 2b: `shared.sh` 执行前检查前提
- OpenSpec tasks: 2.2
- Proves: shared-infrastructure / 共用资源防误改
- Files: 改 `infra/shared.sh`、`infra/tests/shared_test.sh`、`infra/tests/test_shared.py`
- Interfaces: 子命令和放行清单不变。变更清单合格不代表前提满足：顺序弄反时清单照样合格，线上却会断。下面的检查全用只读调用，放在建变更集**之前**；任一项不满足就说明缺哪项、非零退出、不建变更集。查询失败也算不满足。
- 内容：
  - `apply u2`（design.md「步 7 细节」）：
    1. 监听器 ARN 取栈输出 `HttpsListenerArn`（用 `stack_output`）。
    2. `elbv2 describe-listener-certificates`：**非默认**证书里至少有一张，`acm describe-certificate` 得 `Status=ISSUED` 且 `DomainName=mysecretary.curryxu.com`。
    3. `elbv2 describe-rules`：有一条规则条件只有一项、是 `host-header` 且值含 `mysecretary.curryxu.com`、动作为 `forward`；它的目标组 `describe-target-health` 至少一个 `healthy`。
    4. 栈资源 `NeutralCertificate` 的证书 `ISSUED`。
    读规则的查询**只能取出目标组 ARN**，不得取出或打印任何条件的值（别的规则条件里有回源密钥）；出错时也不回显响应。
  - `apply u3`：`ec2 describe-security-group-rules --filters Name=group-id,Values=<输出 DbSecurityGroupId>`，必须有一条入站规则：来源安全组是输出 `TaskSecurityGroupId`、协议 `tcp`、`FromPort<=5432<=ToPort`，且**不是** `5432-5432`（那条是内联的）。即临时规则在。
  - `rollback u2`：栈资源 `Certificate`（旧证书）`ISSUED`。
  - `apply u4`：`stack_status mysecretary-db-admin` 是 `NONE`；`mysecretary-base-RepositoryUri`、`-TargetGroupArn`、`-TaskSecurityGroupId`、`-AppDbSecretArn` 四个导出逐个 `cloudformation list-imports`：报错且含 `is not imported` 算通过；返回了栈名、或别的报错，都停下。
  - `apply final`：清单逐项列出（已有）。清单里有 `Remove` 时，先单独问 `有删除项（移出后实物保留），输入 yes 确认删除：`，再问原来的 `输入 yes 执行：`，任一不是 `yes` 都不执行。补测试：`Modify` 的 `Replacement` 为 `-` 时 final 拒绝。
- RED：每一项前提一个失败用例（缺证书、证书是默认那张、域名不对、未签发、没有主机名规则、目标不健康、中性证书未签发、没有临时规则、只有内联规则、旧证书失效、db-admin 还在、导出仍被引用、list-imports 别的报错、final 删除项没确认），断言没有 `create-change-set`；通过路径各一个；一个用例断言输出和假 aws 日志里不出现假的回源密钥值且规则查询里不含 `HttpHeaderConfig`。查询用真的 jmespath 对仿真响应求值（仿真规则里带 `http-header` 条件和假密钥，结果里不能出现它）。
- GREEN：写实现。查询放进引号字面量，让 `test_query.py` 能解析。
- Verify：`bash infra/tests/run.sh shared`、`test_shared.py` 与 `test_query.py`、shellcheck；提交前排队跑一遍全量 `run.sh`。
- 提交：`feat(infra): shared.sh 建变更集前检查前提`

### Task 3: 线上检查不再依赖秘书域名（C1）
- OpenSpec tasks: 2.1
- Proves: curryxu-com-deployment / 线上检查在 GitHub Actions 里运行 / 全部通过、秘书已停
- Files: 改 `infra/smoke.sh`、`infra/tests/smoke_test.sh`
- Interfaces：`check_direct` 改用 `--connect-to curryxu.com:443:shared.curryxu.com:443`；秘书 `https://mysecretary.curryxu.com/health` 不是 200 时打印以 `提示 ` 开头、含实际值的一行，不置 `FAILED`；博客仍是失败项。
- RED：`smoke_test.sh`：「全部通过」断言直连用 `shared.curryxu.com`、且直连调用里没有 `mysecretary`；「连不上时逐项失败而不是中途退出」改用博客超时；新增「秘书已停只提示」：秘书 `curl: (6) Could not resolve host` 退出码 6 → 脚本退出 0，输出含 `提示 https://mysecretary.curryxu.com/health` 和 `Could not resolve host`；秘书得 503 → 同样只提示、含 `503`。
- GREEN：改 `smoke.sh`。
- Verify：`bash infra/tests/run.sh smoke`、shellcheck。
- 提交：`fix(infra): 线上检查直连改用 shared.curryxu.com，秘书健康检查只提示`

### Task 4: 手册与架构基线记下归属
- OpenSpec tasks: 2.3
- Proves: shared-infrastructure / 共用资源由本仓库统一管理
- Files: 改 `infra/README.md`、`docs/baseline/arch.md`
- 内容：
  - README 加一节「共用栈」：归属（本仓库管 `mysecretary-base` 的模板和脚本，名字和标签不改）；`shared.sh` 四个子命令；阶段表（design 步 5、7、8、9、11 分别对应 u1、u2、u3、u4、lock，各自的 rollback；u4 没有脚本退回）；要管理员身份；模板里 `shared-u*.yaml` 是迁移用的，切换完成后可删；**切换完成之前不要跑 `apply`**；切换前先 `compare u0`。
  - README 里把「空闲超时在秘书仓库 `deploy/cfn/base.yaml`」改成本仓库 `infra/cfn/shared.yaml`；「秘书删栈会连带本站」两处改成切换完成前后的区别。`grep -n '秘书' infra/README.md` 逐条过一遍，只改与归属和默认动作有关的。
  - `arch.md`：共用 ALB 与数据库相关条目改为「模板与脚本在本仓库（`infra/cfn/shared.yaml`、`infra/shared.sh`），物理名字与栈名仍是 `mysecretary-*`」；版本号与日期按该文件现有惯例更新。
- RED：纯文档，没有新测试；改前后都跑 `test_readme.py` 保持通过。
- Verify：`uv run --with pyyaml==6.0.5 --with jmespath==1.0.1 python -m unittest discover -s infra/tests -p 'test_readme.py'`。
- 提交：`docs(infra): 记下共用栈归属与 shared.sh 用法`

### Task 5: 步 9 的退回 `shared.sh rollback u4`
- OpenSpec tasks: 2.2
- Proves: shared-infrastructure / 共用资源防误改
- Files: 新建 `infra/cfn/shared-u4i.yaml`、`shared-u3r.yaml`、`shared-u2r.yaml`、`shared-u1r.yaml`；改 `infra/shared.sh`、测试、`infra/README.md`、design.md
- 事实：`AWS::CertificateManager::Certificate` 和 `AWS::Route53::RecordSet` 不支持导入，另 4 个（`Repository`、`TaskSecurityGroup`、`TargetGroup`、`AppDbSecret`）支持。所以退回后旧证书和解析记录留在栈外。
- 模板（逐项断言）：
  - `u4i` = `shared.yaml` 加回那 4 个资源（带两种 `Retain`，属性与 u3 逐字一致）和参数 `ContainerPort`，输出与 `shared.yaml` 相同（导入时不能改输出）。
  - `u3r` = `u4i` 加回 4 个输出及导出；等于 u3 去掉 `Certificate`、`DnsRecord`、参数 `DomainName`、输出 `Url`。
  - `u2r` = `u3r` 加回内联入站规则；等于 u2 做同样删减。
  - `u1r` = u1 做同样删减，监听器默认证书改为参数 `OldCertificateArn`（默认动作仍转发 `TargetGroup`）。
- `rollback u4`：
  - 前提（只读，建变更集前）：栈里没有那 4 个逻辑 ID；`mysecretary-site` 不存在或其资源里没有那 4 个（还在就停，提示先从 B 移出）；4 个实物各查到恰好一个（仓库 `mysecretary-backend`、目标组 `mysecretary-tg`、密钥 `mysecretary/app-db`、安全组按模板里的 `GroupDescription` 加 VPC）。
  - 第一步 `--change-set-type IMPORT`，清单必须恰好 4 个 `Import`；输入 `yes` 执行，等 `IMPORT_COMPLETE`。第二步用 `u3r` 更新补输出，清单必须没有资源变更，再问一次 `yes`。第一步已完成时重跑只做第二步。
  - 完成后实物编号与导入前查到的一致。
- 退回之后继续退：栈里没有 `DnsRecord` 时，`rollback u3` 用 `u2r`、`rollback u2` 用 `u1r`（旧证书 ARN 取域名 `mysecretary.curryxu.com`、`ISSUED`、且不是 `mysecretary-site` 管的那张，恰好一张）；`apply u4` 要求移出的是栈里实际还有的那几个。`apply u3` 同理用 `u3r`。
- 参数：栈里已有的用 `UsePreviousValue`；新参数用模板默认值（`ContainerPort`）或脚本给值（`OldCertificateArn`）。
- 手册：步 9 两种情况（`apply u4` 后、B 未导入；B 已导入，先从 B 移出）的逐字命令；留在栈外的两样怎么处理；退回后怎么确认秘书能发版；「演练没有覆盖的」写明导回 A 没用 A 的真实模板试过；「不停在中间」保留。
- Verify: `bash infra/tests/run.sh shared`、Python 全部、cfn-lint、shellcheck、排队全量。
- 提交：`feat(infra): shared.sh 支持退回步 9`

## 上线时注意
- 步 5（`u1`）比 design.md 原先写的多两个输出 `LoadBalancerDnsName`、`LoadBalancerZoneId`（秘书的 `mysecretary-site` 要读）。输出不会出现在变更清单里，比对模板时看到它们不要停下。

## Review Focus
1. 线上模板和 `u0` 不一致（PR 130 变基后改了东西、或有人手改过栈）：切换前 `compare u0` 要能看出来（Task 2 的 compare 用例）。
2. 按顺序之外的阶段被执行（例如 u3 在 u2 之前）：清单对不上，拒绝（Task 2 的「多一项就拒绝」）。
3. 栈处于 `UPDATE_ROLLBACK_FAILED` 或进行中：停下，不做任何改动（Task 2 增加该状态用例）。
4. 执行中按 Ctrl-C：栈策略要收回（Task 2 的 `EXIT` 陷阱，执行失败用例覆盖）。
5. `curl` 连不上 `shared.curryxu.com`（记录还没建就合并了 C1）：直连项失败并打印 `curl` 报错（已有行为，Task 3 保留）。

## Coverage: tasks.md → Plan Task
| tasks.md | Plan Task |
|---|---|
| 1.1 | 上线前由管理员核对（不在本次代码里） |
| 1.2 | 本计划 |
| 2.0 | 已合并 main `7ffb927`（提交 3b6187b）；修复分支合并后再合一次 |
| 2.1 | Task 3 |
| 2.2 | Task 1、2、2b |
| 2.3 | Task 4 |
| 3.1 | 另一个会话（`feature/shared-rehearsal`） |
| 4.x | 切换时段 |
