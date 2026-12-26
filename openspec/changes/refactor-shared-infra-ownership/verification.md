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
