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
