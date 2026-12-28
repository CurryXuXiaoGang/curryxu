# Design

## Context

见 proposal.md。起点是归档 `2026-12-27-refactor-shared-infra-ownership/verification.md` 的「清理建议」和 S1、S3。owner 没有看过本方案和代码；安排是各会话自己往下做，另派一个没参与的会话核对后归档、合并。

## Goals / Non-Goals

**Goals:** 删掉迁移和旧站代码；`shared.sh` 日常更新的保护逐条有测试。
**Non-Goals:** 旧博客代码（S2）；归档文档；IAM 策略；运行任何改 AWS 的命令。

## Decisions

- **D1 子命令为 `apply`、`compare`、`lock`** —— 备选：保留 `apply final`、`compare final` —— 只剩一个阶段，`final` 是迁移期用词 —— Agent 自定 —— arch.md 编码规范。
- **D2 删掉两处只在迁移时有用的行为**：`apply` 前「栈里还有秘书 TargetGroup 就拒绝」；变更集为空且栈锁着时放开再收回（原注释即「迁移完成后的验证」，没有更新却短暂解锁） —— 备选：保留 —— Agent 自定。
- **D3 参数**：读线上参数名和模板的「有没有默认值」（不读任何值）。线上有的传 `UsePreviousValue`；线上没有且有默认值的不传；没有默认值的在建变更集前报错。读不到线上参数就停 —— Agent 自定 —— arch.md §7。
- **D4 删 `cutover.sh`、`cleanup-old.sh` 整个文件**：两者都要读旧分发，现在必然失败；重建时挂域名用 `edge.sh --attach-domain true`，拆除时在控制台摘备用域名。`lib/cf.sh` 删旧资源常量和 `backup_dir` —— Agent 自定。
- **D5 保留 `dns.sh`**（重建时写根域名记录要用）：去掉「旧分发」分支后改为：没有记录就新建，已指本站分发不动，其他一律拒绝 —— 备选：允许改写指向任意 `*.cloudfront.net` 的记录（会盖掉有意的改动） —— Agent 自定。重建时残留的旧记录要管理员先删。只写缺的那几条、同一批、动作用 `CREATE`：查过之后被别处建出来的记录不会被盖掉 —— Agent 自定。
- **D6 手册「上线」改写而不是删**：「第二次授权」改用 `edge.sh`，「第三次授权」去掉回退到旧站 —— 首次部署和重建仍照它做 —— Agent 自定。
- **D7 `curryxu-com-deployment` 移除两条要求、新增一条** —— 任务单只点名另外两个规格，但这两条要求依赖被删的脚本 —— Agent 自定。
- **D8 `site-deployment` 的 Purpose 直接改主规格**：delta 改不了已有能力的 Purpose，schema 的 specs 说明要求直接编辑；与 CLAUDE.md 硬性规则 5 有冲突，单独一个提交，便于核对时撤掉 —— Agent 自定。核对后、归档前，`curryxu-com-deployment` 的 Purpose 按同一办法去掉「切换」（对应的要求本次移除）—— 协调会话定。
- **D9 删掉迁移模板的测试后补一条**：`shared.yaml` 除两个中性资源和预算外都带 `Retain`（原来靠逐阶段比对间接保证） —— Agent 自定。
- **D10 手册里 smoke 与手机验收挪到 `dns.sh point-new` 之后**：没有旧站和根记录时，写记录之前 `curryxu.com` 解析不到，原顺序做不了 —— Agent 自定。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 CloudFormation + bash | 只删改现有脚本与模板 | 否 |
| arch.md §2 绿灯 = `make check` | 本机跑 infra 相关检查，全量由协调方推到 GitHub 上跑 | 否（全量在 CI） |
| arch.md §5 测试不访问真实 AWS | 假 `aws` | 否 |
| arch.md §7 最小权限、不打印密钥 | 参数值不读；IAM 不改 | 否 |
| prod.md §8 通用验收项 | 不涉及展示内容、登录、个人数据 | 不适用 |

## Risks / Trade-offs

- [迁移退回路径删掉] → 旧证书已删，本来就走不通；git 历史里还在。
- [`infra/iam` 里移别名、删分发的权限没有脚本用了] → 不改，改策略要 owner 操作。
- [与两个未合并分支同改 `infra/README.md`] → 不动它们改过的段落，提交前试合。

## Migration Plan

无。不部署、不改 AWS。

## Test Strategy

脚本测试（`infra/tests/run.sh`，假 `aws`）证明 `shared-infrastructure`、`curryxu-com-deployment` 的脚本行为；`infra/tests` 的 Python 测试证明模板与查询；涉及线上现状的场景（默认证书、秘书访问）模板未变，不重新验证。
