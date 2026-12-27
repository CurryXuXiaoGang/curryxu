# Verification

## 演练 R1–R6

- 时间：2026-12-26 21:15:45 – 21:28:17（CST），`rehearse.sh run` 用时 12 分 32 秒，退出码 0。
- 代码：提交 55b1aae。身份 `user/admin`，区域 `ap-southeast-1`。owner 在演练会话里亲口同意（「同意运行演练，跑完看过结果后清理」）。
- 结果：R1–R6 全部通过。
- **中途干预一次**：R3 换默认证书后的第一次 `openssl s_client` 握手连上了但不往下走，从 21:21:55 挂到约 21:26（脚本没给握手设时限，重试轮不到）。核对命令行属于本次 R3 后只停掉了这一个进程（pid 27406），这次按「连不上」算，脚本重试后通过。同一台机器同样参数另试三次都在 1 秒内返回，判断是这一条连接碰巧卡住。所以这次的总用时里含约 4 分钟的等待。

跑完后脚本已给每次握手加 15 秒时限（到点算「连不上」并重试），这处改动只用假命令测过，没有为它重跑演练。

### 预期、实际、过没过

```text
===== R1 =====
  [通过] 加保留策略的变更集不替换任何资源（列出会替换的）
        预期：
        实际：（空）
  [通过] 移出时只有 4 个 Remove，全是保留
        预期：Remove:Repo:Retain Remove:Secret:Retain Remove:Sg:Retain Remove:Tg:Retain
        实际：Remove:Repo:Retain Remove:Secret:Retain Remove:Sg:Retain Remove:Tg:Retain
  [通过] 开着终止保护也能移出，栈状态
        预期：UPDATE_COMPLETE
        实际：UPDATE_COMPLETE
  [通过] 导入后栈状态
        预期：IMPORT_COMPLETE
        实际：IMPORT_COMPLETE
  [通过] 导入后 4 个物理编号不变
        预期：sg-0baf2bf69893a1f58 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r1-tg-1226211610/17279bcc68e9453d rehearsal-r1-repo-1226211610 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r1-secret-1226211610-dKb2PH
        实际：sg-0baf2bf69893a1f58 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r1-tg-1226211610/17279bcc68e9453d rehearsal-r1-repo-1226211610 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r1-secret-1226211610-dKb2PH
  [通过] 密钥当前版本不变
        预期：46d0017a-2462-8864-760d-609fc2420510
        实际：46d0017a-2462-8864-760d-609fc2420510
  [通过] 导入后只补输出能生效
        预期：sg-0baf2bf69893a1f58
        实际：sg-0baf2bf69893a1f58
  [通过] 导入后没有漂移
        预期：IN_SYNC
        实际：IN_SYNC
  [通过] 退回导入原栈后物理编号不变
        预期：sg-0baf2bf69893a1f58 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r1-tg-1226211610/17279bcc68e9453d rehearsal-r1-repo-1226211610 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r1-secret-1226211610-dKb2PH
        实际：sg-0baf2bf69893a1f58 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r1-tg-1226211610/17279bcc68e9453d rehearsal-r1-repo-1226211610 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r1-secret-1226211610-dKb2PH

===== R2 =====
  [通过] 开始时有内联和别人的独立规则
        预期：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877
        实际：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877
  [通过] 开始时内联规则放行
        预期：5432-5432
        实际：5432-5432
  [通过] 临时规则能与原规则并存
        预期：5432-5432 5432-5433
        实际：5432-5432 5432-5433
  [通过] U3 的变更集恰好一项、不替换
        预期：Modify:Db:False
        实际：Modify:Db:False
  [通过] 删掉内联属性后只撤内联那条，别人的规则还在
        预期：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877
        实际：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877
  [通过] 这时靠临时规则放行
        预期：5432-5433
        实际：5432-5433
  [通过] 独立规则能与临时规则并存
        预期：5432-5432 5432-5433
        实际：5432-5432 5432-5433
  [通过] 撤临时规则后剩独立规则
        预期：5432-5432
        实际：5432-5432
  [通过] 退回：垫上临时规则后两条并存
        预期：5432-5432 5432-5433
        实际：5432-5432 5432-5433
  [通过] 退回：删掉独立规则后靠临时规则放行
        预期：5432-5433
        实际：5432-5433
  [通过] 退回内联的变更集恰好一项、不替换
        预期：Modify:Db:False
        实际：Modify:Db:False
  [通过] 退回：内联规则恢复后两条并存
        预期：5432-5432 5432-5433
        实际：5432-5432 5432-5433
  [通过] 退回后内联规则回来
        预期：5432-5432
        实际：5432-5432
  [通过] 别人的规则始终还在
        预期：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877
        实际：sg-09972e2dcb5a567a3 sg-0f3a42affb171a877

===== R3 =====
  [通过] 换之前不带 SNI 拿到原默认证书
        预期：465dd1fc3a7a0242e51ad4f2e67bbd798a7455bc
        实际：465dd1fc3a7a0242e51ad4f2e67bbd798a7455bc
  [通过] 换默认的变更集恰好一项、不替换
        预期：Modify:Listener:False
        实际：Modify:Listener:False
  [通过] 换后秘书域名拿到新栈的证书
        预期：238270621c18de15fee2b4eef8aeaf8011860902
        实际：238270621c18de15fee2b4eef8aeaf8011860902
  [通过] 换后不带 SNI 拿到中性证书
        预期：47644d1022ab4973306fe65dad38fccefea87146
        实际：47644d1022ab4973306fe65dad38fccefea87146
  [通过] 换后秘书域名仍走到目标组（空目标组回 503）
        预期：503
        实际：503
  [通过] 换后别的域名得 404
        预期：404
        实际：404
  [通过] 退回默认的变更集恰好一项、不替换
        预期：Modify:Listener:False
        实际：Modify:Listener:False
  [通过] 退回后不带 SNI 又拿到原默认证书
        预期：465dd1fc3a7a0242e51ad4f2e67bbd798a7455bc
        实际：465dd1fc3a7a0242e51ad4f2e67bbd798a7455bc
  [通过] 退回后别的域名又走默认目标组
        预期：503
        实际：503

===== R4 =====
  [通过] 不写验证项的第二张证书签发
        预期：ISSUED
        实际：ISSUED
  [通过] 删第一张后验证记录还在
        预期：_bf69192b7531388146041b467d120352.wzccmgtwzk.acm-validations.aws.
        实际：_bf69192b7531388146041b467d120352.wzccmgtwzk.acm-validations.aws.
  [通过] 第二张仍是已签发
        预期：ISSUED
        实际：ISSUED

===== R5 =====
  [通过] 移出记录的变更集只有一个 Remove，且保留
        预期：Remove:Record:Retain
        实际：Remove:Record:Retain
  [通过] 移出后仍能解析
        预期：192.0.2.1
        实际：192.0.2.1
  [通过] 脚本写同值后仍是原值
        预期：192.0.2.1
        实际：192.0.2.1

===== R6 =====
  [通过] 拒绝策略下改现有资源的更新失败
        预期：失败
        实际：失败
  [通过] 失败后栈回到原样
        预期：UPDATE_ROLLBACK_COMPLETE
        实际：UPDATE_ROLLBACK_COMPLETE
  [通过] 现有资源没被改
        预期：old
        实际：old
  [通过] 顺带要新建的资源没留下
        预期：
        实际：（空）
  [通过] 放开后能更新
        预期：new
        实际：new

===== 汇总 =====
R1 通过
R2 通过
R3 通过
R4 通过
R5 通过
R6 通过
```

### 清理

- `rehearse.sh cleanup`：21:28:48 – 21:38:46（10 分钟），退出码 0，输出“清理完成”，一次跑完。删掉 9 个剩余的栈（R2、R4 各有 1 个栈已在演练中删掉）、1 个负载均衡、2 个目标组、5 张证书、6 个安全组、1 个镜像仓库、1 个密钥、2 条解析记录。
- 只读核对：栈、密钥（含计划删除）、镜像仓库、目标组、负载均衡、安全组、证书、网卡里都没有 `rehearsal-` 的东西。
- `curryxu.com` 解析记录开跑前 15 条，清理后 15 条，逐条内容一致。
- 演练期间账号里另有两处删除，属同时进行的秘书上线，不是演练做的（CloudTrail）：21:27:07 删 `mysecretary-db-admin` 栈；21:31:21 CloudFormation 删密钥 `mysecretary/jwt`。

## 演练 R7（秘书新栈的步 6 到步 10）

- 时间：2026-12-26 22:50:04 – 23:03:25（CST），`rehearse.sh run R7` 用时 13 分 21 秒，退出码 0。
- 代码：提交 635552c。身份 `user/admin`，区域 `ap-southeast-1`。owner 在演练会话里亲口同意（「同意运行 R7，跑完看过结果后清理」）。
- 模板：秘书 S2 的 5 份原件（与 a7b3ae7 一致），只换证书来源和默认值。
- 结果：R7 通过。

### 步 10 的结论（退回步相同）

| 问题 | 结果 |
|---|---|
| 变更集里的 `Replacement` | `DbIngress`：**True**（`SourceSecurityGroupId`，Static / DirectModification）；`HostRule`：False（`Actions`） |
| 执行时 CloudFormation 有没有动这两个资源 | **没有**。栈事件里两者在步 10 和退回中一条事件都没有，只有导入的 4 个资源各一条 `UPDATE_COMPLETE` |
| 执行后规则编号 | 5432 规则、主机名规则编号和目标组都没变 |
| 过程中查规则和请求 | 步 10、退回各 4 个样本，全部查得到、全部 503 |

**采样的局限**：两次更新各只用了约 4 秒（步 10：23:01:02–23:01:06；退回：23:02:30–23:02:35），样本间隔实际 7–20 秒（本机调 AWS 命令慢，脚本里估的 3–5 秒偏乐观），**没有样本落在执行窗口内**。“不会断”的依据是栈事件、操作记录和编号不变，不是采样。

变更集显示 `Replacement: True` 不代表会换：切换当天看到 `DbIngress` 是 True 属预期；前提是参数值与引用到的资源编号相同（导入后天然相同）。

### 预期、实际、过没过

```text
===== R7 =====
  [通过] 步 6：请求按主机名规则走到目标组（空目标组回 503）
        预期：503
        实际：503
  [通过] 步 8：变更集只加数据库规则
        预期：Add:DbIngress:-
        实际：Add:DbIngress:-
  [通过] 步 9：A 移出 4 个，全是保留
        预期：Remove:Repo:Retain Remove:Secret:Retain Remove:TaskSg:Retain Remove:Tg:Retain
        实际：Remove:Repo:Retain Remove:Secret:Retain Remove:TaskSg:Retain Remove:Tg:Retain
  [通过] 步 9：导入变更集恰好 4 个导入
        预期：Import:AppDbSecret Import:Repository Import:TargetGroup Import:TaskSecurityGroup
        实际：Import:AppDbSecret Import:Repository Import:TargetGroup Import:TaskSecurityGroup
  [通过] 步 9：导入后栈状态
        预期：IMPORT_COMPLETE
        实际：IMPORT_COMPLETE
  [通过] 步 9：导入后 4 个物理编号不变
        预期：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
        实际：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
  [通过] 步 9：密钥当前版本不变
        预期：c2ce5477-0c18-3d3a-eca6-a64e20df87a6
        实际：c2ce5477-0c18-3d3a-eca6-a64e20df87a6
  [通过] 步 9：导入后没有漂移
        预期：IN_SYNC
        实际：IN_SYNC
  [通过] 步 9：补输出不改任何资源
        预期：
        实际：（空）
  [通过] 步 9：4 个输出都有了
        预期：AppDbSecretArn RepositoryUri TargetGroupArn TaskSecurityGroupId
        实际：AppDbSecretArn RepositoryUri TargetGroupArn TaskSecurityGroupId
  [记录] 步 10 的变更集：Modify:AppDbSecret:False Modify:DbIngress:True Modify:HostRule:False Modify:Repository:False Modify:TargetGroup:False Modify:TaskSecurityGroup:False
  [通过] 步 10：变更集有变更可执行
        预期：有
        实际：有
  [记录] DbIngress 的 Replacement：True
  [记录] DbIngress 的变更细节：SourceSecurityGroupId:Always:Static:DirectModification
  [记录] HostRule 的 Replacement：False
  [记录] HostRule 的变更细节：Actions:Never:Static:DirectModification
  [通过] 步 10：4 个导入资源都不替换
        预期：
        实际：（空）
  [记录] 步 10：采样次数和起止：4 次，23:00:59 到 23:01:42
  [记录] 步 10：见过的组合（次数、5432 规则、主机名规则、返回码）：
   4 sgr-0074fbff1c7c5951f	arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2	503
  [通过] 步 10：更新后的栈状态
        预期：UPDATE_COMPLETE
        实际：UPDATE_COMPLETE
  [通过] 步 10：过程中 5432 规则每次都查得到（查不到的次数）
        预期：0
        实际：0
  [通过] 步 10：过程中主机名规则每次都查得到（查不到的次数）
        预期：0
        实际：0
  [通过] 步 10：过程中请求每次都走到目标组（不是 503 的次数）
        预期：0
        实际：0
  [通过] 步 10：5432 规则编号不变
        预期：sgr-0074fbff1c7c5951f
        实际：sgr-0074fbff1c7c5951f
  [通过] 步 10：主机名规则编号和目标组不变
        预期：arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2
        实际：arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2
  [通过] 步 10：4 个物理编号不变
        预期：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
        实际：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
  [记录] 退回的变更集：Modify:AppDbSecret:False Modify:DbIngress:True Modify:HostRule:False Modify:Repository:False Modify:TargetGroup:False Modify:TaskSecurityGroup:False
  [通过] 退回：变更集有变更可执行
        预期：有
        实际：有
  [记录] 退回：DbIngress 的 Replacement：True
  [记录] 退回：HostRule 的 Replacement：False
  [记录] 退回：采样次数和起止：4 次，23:02:27 到 23:03:04
  [记录] 退回：见过的组合（次数、5432 规则、主机名规则、返回码）：
   4 sgr-0074fbff1c7c5951f	arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2	503
  [通过] 退回：更新后的栈状态
        预期：UPDATE_COMPLETE
        实际：UPDATE_COMPLETE
  [通过] 退回：过程中 5432 规则每次都查得到（查不到的次数）
        预期：0
        实际：0
  [通过] 退回：过程中主机名规则每次都查得到（查不到的次数）
        预期：0
        实际：0
  [通过] 退回：过程中请求每次都走到目标组（不是 503 的次数）
        预期：0
        实际：0
  [通过] 退回：5432 规则编号不变
        预期：sgr-0074fbff1c7c5951f
        实际：sgr-0074fbff1c7c5951f
  [通过] 退回：主机名规则编号和目标组不变
        预期：arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2
        实际：arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:listener-rule/app/rehearsal-r7-1226225101/293e1008b0a84727/cb479705bccc2024/a79b993fd10d09ac arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2
  [通过] 退回：4 个物理编号不变
        预期：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
        实际：rehearsal-r7-1226225101-backend sg-074b83104cac168f3 arn:aws:elasticloadbalancing:ap-southeast-1:<账号>:targetgroup/rehearsal-r7-1226225101-tg/a6fe7a6db3ebbac2 arn:aws:secretsmanager:ap-southeast-1:<账号>:secret:rehearsal-r7-1226225101/app-db-aPl2BO
  [通过] 退回：密钥当前版本不变
        预期：c2ce5477-0c18-3d3a-eca6-a64e20df87a6
        实际：c2ce5477-0c18-3d3a-eca6-a64e20df87a6

===== 汇总 =====
R7 通过
```

### 清理

- `rehearse.sh cleanup`：23:05:21 – 23:23:02（17 分 41 秒），退出码 0。
- **中途干预一次**：删 `rehearsal-r7-a-*` 栈时停住。保留下来的 `TaskSg` 有一条入站规则引用着栈里的 `AlbSg`，AWS 不让删 `AlbSg`，CloudFormation 一直重试。23:21 核对编号在本次记录里、名字以 `rehearsal-r7-a-1226225101-TaskSg-` 开头、没有网卡在用之后，用脚本的 `delete_sg`（带名字核对）删了 `TaskSg`，清理随后自己跑完。脚本已改为删栈前先撤记录里安全组互相引用的规则，只用假命令测过，没有重跑演练。
- 只读核对：`rehearsal-` 开头的东西为零；栈 16、密钥 9、镜像仓库 4、目标组 3、负载均衡 1、安全组 6、证书 3，与开跑前一致；`curryxu.com` 15 条解析记录逐条内容一致。
- CloudTrail（清理后查，事件已到齐）：步 10 和退回前后（23:00–23:05）没有 `AuthorizeSecurityGroupIngress`、`RevokeSecurityGroupIngress`、`CreateRule`、`ModifyRule`、`DeleteRule`。

## 上线：步 4–6（2026-12-27 00:10–00:27 CST）

- **同意**：owner 在群里和待办里回「可以」，同意当晚用管理员身份做步 4–6，有不对就停下退回。
- **谁做的**：协调会话运行，下面的结果由它报告。代码：本仓库 `6333229`（`~/curryxuxiaogang/curryxu-cutover`），秘书 `8c59ad80`（`~/curryxuxiaogang/mysecretary-s2-cutover`）。
- 今天剩下的从步 7 开始。

| 步 | 协调会话报告的结果 |
|---|---|
| 4 | 12 个导出都没有被引用；smoke 通过，三个目标组健康；`Deploy backend` 工作流已停用；`deploy.sh ops` 只移除了 `ErrorSubscription`，密钥和函数代码没变 |
| 5 | `compare u0` 一致；快照约 3 分钟；`apply u1` 清单是 2 个新增、6 个只改保留策略，用时 165 秒；`compare u1` 一致，中性证书 `ISSUED`，终止保护开着 |
| 6 | 清单恰好 3 个新增，约 1 分钟；证书 `ISSUED` 并挂上监听器，规则 120 指向 `mysecretary-tg`；smoke 通过，三个目标组健康，没有告警 |

**步 5 多出的 `Database` 更新**：栈事件里有一次约 3 秒的 `Database` 更新，变更清单里没有。2026-12-26 19:44 加固那次更新也有同样的事件。协调会话查过 RDS 事件没有修改记录、配置没变、没有待生效的改动，不当作异常。

**另行只读核对**（写本记录的 Agent，2026-12-27 用 AWS 只读接口，没有重跑脚本）：

- `mysecretary-base`：`UPDATE_COMPLETE`，28 个资源（含 `NeutralCertificate`、`NeutralDnsRecord`），终止保护开，没有栈策略；12 个导出都没有被引用。
- `mysecretary-site`：`CREATE_COMPLETE`，恰好 `Certificate`、`ListenerCertificate`、`HostRule`，终止保护没有开。
- `mysecretary-db-admin` 不存在。
- 快照 `mysecretary-before-split-20261227-0013` 是 `available`；`mysecretary-db` 单可用区、`available`、没有待生效的改动。
- 监听器默认动作仍转发秘书目标组，默认证书仍是秘书旧证书；规则优先级 100、110、111、120；三个目标组健康；中性证书和秘书两张证书都是 `ISSUED`。
- 栈事件：`Database` 更新在 00:17:35–00:17:37；`apply u1` 从 00:17:30 到 00:20:10。2026-12-26 19:44 也有同样的一次。
- 任务安全组按描述和 VPC 恰好查到一个（`rollback u4` 靠它找实物）。
- `Deploy backend` 是 `disabled_manually`；秘书 PR 133 头是 `8c59ad80`，`MERGEABLE`，CI 通过。

没有独立核对的：smoke 的结果、`ops` 改了什么、`compare` 的输出、快照用时、RDS 事件、告警状态。

## 手册核对（2026-12-27）

- 秘书 PR 133 `8c59ad80`：`deploy/` 相对 `476d4a95` 只改了 `is_stack_ready`（认 `IMPORT_ROLLBACK_COMPLETE`）和一个测试。步 6–10 按这个提交核对过。
- 步 9 退回用的模板：`site-step8.yaml` 的 5 个参数在步 9 的两份模板里都有；4 个资源在步 9 的两份模板里都带 `Retain`；步 8 与步 9 导入模板的其他资源相同。
- 脚本的提问次数按源码数过：`apply u2`、`u3`、`u4` 各 1，`step8`、`step9-import`、`step9` 各 1，`check` 不问，`infra.sh` 有 `DbIngress` 误报时 2、没有变更时 0，`apply final` 没有变更时 0，`rollback u4` 2（导入做过后重跑是 1）。
- 看过清单再回答 `yes` 的办法：在系统自带的 bash 3.2 下用假脚本试过，也用假 `aws` 跑过秘书的 `site-migrate.sh step8`（1 问）和 `infra.sh`（2 问），后台进程跨两次调用还在。没有对真实 AWS 试。

### 步 9 退回的前提（协调会话 2026-12-27 报告，只读，没有建变更集；写本记录的 Agent 没有重跑）

- 对真实账号运行了 `find_importable`、`check_found`、`check_site_released` 三段代码：4 个实物各恰好查到一个，编号与共用栈里的一致，`mysecretary-site` 里没有它们。
- 导入会更新 `LastUpdatedTime`：演练栈 `rehearsal-r1-a-1226211610` 最后一次操作是导入，`LastUpdatedTime` 等于 `IMPORT_IN_PROGRESS` 的时间，约 5 秒后 `IMPORT_COMPLETE`。所以 `wait_update` 靠它判断“是不是本次更新”成立。
- 导入清单的写法与 R1、R7 成功用过的一致。
- `ask`、`answer` 在协调会话里跨几次调用试过：停在提问处，能回答，没在等时不发。
- 导入本身没有在真实的栈上试过。

## 上线：步 7–11（2026-12-27 10:15–10:58 CST）

协调会话运行。下表的过程来自它的结果记录和本机原始输出（`~/curryxuxiaogang/cutover-run/*.log`，含账号号码，不入库）。“核对”一列是写本记录的 Agent 当天 11:18–11:28 用只读接口、CloudTrail、`gh` 查的。步 10 末尾的两次空变更集和步 11 没有原始输出文件，输出在协调会话里，下面照录（来源：协调会话）。

| 步 | 结果（协调会话） | 核对 |
|---|---|---|
| 7 第一次 | 10:19 `apply u2` 完成，清单只有 `HttpsListener`；smoke 通过；没有等到 owner 的手机结果，`rollback u2` 退回 | CloudTrail：两次 `ModifyListener`（10:18:54、10:25:26）。smoke 运行 52043524070、52044220917 通过 |
| 7 第二次 | 10:30:23 `apply u2` 完成；smoke 通过；owner 回「都正常」 | CloudTrail 10:30:14；smoke 运行 52044733841。现状：默认证书 `shared.curryxu.com`，默认动作固定 404，证书列表有秘书、博客、本站三张且都 `ISSUED`，规则 100、110、111、120，三个目标组健康 |
| 8 | 临时规则 → `apply u3` → 秘书栈加 `DbIngress` → 撤临时规则；owner 回「数据都在」 | CloudTrail 顺序：加临时 10:33:29、撤内联 10:34:40、加独立 10:36:23、撤临时 10:37:17，全程至少一条放行。现状恰好 2 条 5432 入站规则，秘书那条是 `mysecretary-site/DbIngress` |
| 9 | `apply u4` 6 个 `Remove` 全 `Retain`；导入 4 个，漂移检查通过；补 4 个输出 | `u4.log`、`import9.log`、`out9.log`。现状 4 个物理 ID 与切换前记下的一致，应用库密钥版本不变；共用栈 22 个资源，秘书栈 8 个 |
| 10 | 合并秘书 PR 133、本仓库 PR 21；`infra.sh` 问两次；解析记录没变；两栈变更集为空 | PR 133 `721b8bb`（10:49:13）、PR 21 `578b0ed`（10:49:17）。`infra10.log`：只有 `DbIngress` 标替换，规则编号没变。smoke 运行 52047065182 通过，无提示行。两栈变更集为空，原文见下（来源：协调会话）；现状 `compare final` 一致 |
| 11 | `lock`、`apply final`、删旧证书、开回发版和分诊 | CloudTrail：栈策略 10:55:19 拒绝、10:55:31 放开、10:55:32 收回，其间共用栈没有执行变更集；10:56:08 删旧证书；10:56:49 更新 `ops`（新建 `ErrorSubscription`）。现状栈策略拒绝一切更新，旧证书 `ResourceNotFound`，验证记录在，`TriageRunning=true`，`Deploy backend` 为 `active`，账号内 21 个告警全部 `OK`；smoke 运行 52047487017 通过 |

步 7 第一次的时间：`apply u2` 10:19:03 结束；到点没有结果，10:24:17 启动退回，10:25:34 完成。

步 10、11 的输出原文（来源：协调会话）：

- 步 10，`deploy/infra.sh </dev/null`，退出码 0：`[10:52:48] 变更集为空，栈 mysecretary-site 没有要改的`
- 步 10，`shared.sh apply final </dev/null`，退出码 0，10:53:24 结束：`变更集为空，没有要改的`
- 步 11，`shared.sh lock`：`[10:55:20] 栈 mysecretary-base 已锁定`
- 步 11，`shared.sh apply final </dev/null`，退出码 0，10:55:33 结束：`变更集为空，没有要改的`、`栈策略放开并收回正常`
- 步 11，开回分诊：`密钥 mysecretary/github-issue-token 内容没有变化，不更新`、`错误分诊：运行中`
- 步 11，删证书后再查旧证书：`ResourceNotFoundException`

和手册不同的地方：

- 步 7 第一次只在群里请 owner 看手机，owner 没看到；重做时同时放到待办上。
- 步 8 记的“日志没有数据库连接错误”证明力很弱：`/ecs/mysecretary` 最后一条日志在当天 04:00，切换时段内一行都没有。能查数据靠 owner 的手机结果。

另行核对：

- `shared.sh compare final`（11:18 CST）：`一致：线上模板与 shared.yaml`。
- 共用栈终止保护开；8 个导出都没有被引用；线上模板里没有秘书的资源（`ImportValue` 只出现在一行注释里）。
- 秘书 `origin/main`（`00f61e4`）的脚本对 `mysecretary-base` 只读，`deploy/cfn/` 里没有基础栈模板。
- CI 角色 `mysecretary-github-deploy` 能 `DescribeStacks` `mysecretary-site`。切换后秘书的发版工作流还没有跑过。

## Implementation Evidence

apply 阶段没有写这一节；以下是 G2 时在提交 `578b0ed` 上补记的。

- `make check`（排队锁内，2026-12-27）：通过。`infra` 部分 185 个模板与脚本断言 `OK (skipped=1)`，`infra/tests/run.sh`、`cfn-lint`、shellcheck 通过；`actionlint` 本机未装，跳过。
- `openspec validate refactor-shared-infra-ownership --strict`：`Change ... is valid`。

| Requirement / Scenario | 自动化测试 | 线上或演练证据 |
|---|---|---|
| 停掉秘书 / 部署分开 | `test_shared.py` `test_final_shape` | 两栈资源清单、`list-imports`、线上模板 |
| 停掉秘书 / 数据库规则归属 | `test_u3_only_db_ingress` | 安全组规则、秘书栈 `DbIngress` |
| 秘书碰不到 / 部署自己的部分 | 秘书仓库 `test_infra.sh`（本次没有重跑） | 秘书栈清单；步 10 部署后共用栈无更新 |
| 秘书碰不到 / 旧版本脚本 | `shared_test.sh`「lock 设拒绝策略」 | 演练 R6；现状栈策略。没有对真实栈试旧模板 |
| 统一管理 / 从本仓库核对 | `shared_test.sh`「apply final 空变更集且锁着」 | 步 11；`compare final` |
| 统一管理 / 读取共用值 | `test_reader_outputs` | `infra/base.sh`、秘书 `lib/common.sh`、博客 `lib/common.sh` 都按输出名读 |
| 默认证书 / 主机名不属于任何站点 | `test_u2_only_listener` | 监听器现状 |
| 默认证书 / 秘书域名照常 | `smoke_test.sh`「全部通过」 | smoke 运行 52047487017 |
| 防误改 / 超出范围、符合预期 | `shared_test.sh` 的拒绝与放行用例 | 步 7–9 清单与物理 ID |
| 不影响秘书与博客（两条） | `base_test.sh`（本次未改） | 现状规则与默认动作 |
| 线上检查（三条） | `smoke_test.sh` | smoke 运行 |

## OpenSpec Verify

### 2026-12-27，提交 `578b0ed`，新上下文（没有参与实现）

| Dimension | Status |
|---|---|
| Completeness | 10/11 tasks；5 个 ADDED、2 个 MODIFIED 需求都有实现，1 个 REMOVED 已确认 |
| Correctness | 7/7 需求有实现证据；场景见上表 |
| Coherence | design 的 Decisions 与实现一致 |

REMOVED「接入共用负载均衡不影响『我的秘书』」：本仓库博客发布工作流 `deploy` 为 `disabled_manually`，博客由 `blog` 仓库发布。本仓库 `deploy/` 目录还在（见 S2）。

**CRITICAL（2，都要 owner 处理）**

- C1 任务 2.3 未完成：它的验证方式是「owner 评审」，没有任何评审记录（PR 21 的 reviews 为空）。
- C2 G2 条件不满足（sdd-standard §5「关键代码经过人工 review」）：代码只经过子 Agent 评审（design D20）。
- 处理结论：C1、C2 已处理（2026-12-27），依据是 owner 在待办 59 的回答，范围见「Human Acceptance」。

**WARNING（3）**

- W1 验收标准 2 规定的办法没有做全：切换后没有对 `-app`、`-ops` 生成变更集来查看。替代依据：两栈的资源清单里没有共用资源（变更集只会列本栈的资源），`-ops` 在步 11 的实际更新只动了 `ErrorSubscription`。处理：按 design D21 接受；owner 2026-12-27 接受。
- W2 arch.md §5 要求测试名含 Requirement 或 Scenario 名称：`shared_test.sh`、`test_shared.py` 的用例名没有。处理：本次不改代码；owner 2026-12-27 接受，只限本 change。
- W3 切换后秘书的发版工作流还没有跑过，「从 `mysecretary-site` 读值发版」只有权限和代码层面的证据。处理：下一次秘书发版时看结果。

**SUGGESTION（3）**

- S1 `site-deployment` 主规格的 Purpose 仍写「与『我的秘书』共用负载均衡而不影响它」，删掉那条需求后过时；并入 design 里说的清理 change。
- S2 本仓库 `deploy/` 是搬走前的博客部署，`lib/common.sh` 仍按内部资源编号读共用栈；随清理 change 删掉。
- S3 `shared.sh` 给模板的每个参数传 `UsePreviousValue`，以后给 `shared.yaml` 加参数会建不出变更集；清理迁移代码时一起处理。

本次结论：2 critical issue(s) found. Fix before archiving.

清理建议（只列，不做；另开 change）：

1. `infra/README.md`「切换共用栈」整节（约一千行）删掉；「共用栈」一节里「切换完成之前，不要……运行 `apply`」那段同时删掉。长期有用的只有 `shared.sh` 用法表和超时处理。
2. 迁移用的 `infra/cfn/shared-u0、u1、u2、u3、u3r、u4i.yaml` 删掉，连同 `shared.sh` 的 `u1`–`u4` 阶段、`rollback`、前提检查和对应测试。旧证书已删，这些退回路径已经走不通或只剩一部分。`compare` 保留 `final`。
3. 和 S1–S3 一起处理。

### 2026-12-27，owner 回答后重新得出结论（同一会话；没有重跑代码核对，`578b0ed` 之后只改过文档）

- CRITICAL：0。C1、C2 已处理。
- WARNING：3。W1、W2 owner 接受；W3 保留，理由：只能在下一次秘书发版时看到结果。
- SUGGESTION：3（S1–S3），留给清理 change。
- 结论：No critical issues. 3 warning(s) to consider. Ready for archive (with noted improvements).

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §1 CloudFormation + bash | `infra/cfn/shared.yaml`、`infra/shared.sh`；解析记录由秘书脚本维护 | 符合 |
| arch.md §1 共用 ALB、数据库归属 | arch.md 两行已更新，和线上一致 | 符合（改基线本身，归属由 owner 2026-12-26 批准；owner 2026-12-27 看过新增文字） |
| arch.md §2 绿灯 = `make check` | 见「Implementation Evidence」 | 符合 |
| arch.md §5 测试不访问真实 AWS | 假 `aws`、假 `curl` | 符合 |
| arch.md §5 测试名可追溯 | 见 W2 | 偏离，owner 2026-12-27 接受，只限本 change |
| arch.md §6 备份 | 切换前手动快照 `available`（见「上线：步 4–6」） | 符合 |
| arch.md §7 IAM 最小权限 | CI 角色对 `mysecretary-site` 只有 `DescribeStacks` | 符合 |
| arch.md §8 发布与回滚 | 本站发布流程未改 | 符合 |
| design.md（界面基线）、prod.md §8 | 不涉及界面和个人数据 | 不适用 |

## Human Acceptance

- 验收人：owner，在待办 59 回复四次（2026-12-27）。

| 回复 | 对应 |
|---|---|
| 「同意，我在」 | 开始步 7 |
| 「都正常」 | 步 7：手机打开三个站 |
| 「数据都在」 | 步 8：登录秘书查数据 |
| 「都正常」 | 步 10 之后（含步 9）：三个站加登录 |

- 结论：关键功能人工验收通过。步 7 第一次没等到结果退回后，owner 另回过「我在，重来」。
### 代码与文档评审（2026-12-27，待办 59）

| 问题 | owner 的回答 |
|---|---|
| 「这 5 处代码可以吗？可以的话我就归档，并合并只改文档的 PR。可以吗？」 | 「看过了，可以」 |
| 「两处没有完全照流程做的地方，这次接受吗？」（W2、design D21） | 「接受」 |

评审范围：协调会话把关键代码摘成一页给 owner 看，默认展开约 80 行，**不是逐行看完整个 `shared.sh`**。摘录是：

- `infra/cfn/shared.yaml` 的 `HttpsListener`、`DbSecurityGroup` 两段切换前后对比；整份模板的全部改动在同一页的折叠部分。
- `infra/shared.sh` 三段：`check_changes` 里判断单项动作的 `case`；`change_set` 里检查清单、输入 `yes` 的部分；`on_exit` 里收回栈策略的部分。
- `infra/smoke.sh` 本次的全部改动。
- `docs/baseline/arch.md` 新加的三句、`infra/README.md`「共用栈」一节的开头，并附整个文件的链接（任务 2.3）。
