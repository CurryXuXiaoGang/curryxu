# Tasks

本 change 声明 skip_specs；Req 指现有规格里的「不影响秘书与博客」。秘书和博客仓库的改动见 cross-repo-checklist.md，由各自的维护者做。

## 1. 加固（归属不变）

- [ ] 1.1 确认秘书 PM 删旧身份列、撤授权、删 JWT 密钥已合并并部署（Req: 不影响秘书与博客；Verify: 线上 `mysecretary-base` 状态为完成，且不含 `JwtSecret`）
- [ ] 1.2 确认秘书的加固改动已部署（Req: 不影响秘书与博客；Verify: `get-template` 里 13 个资源为 `Retain`，负载均衡删除保护为开，三个健康检查 200）

## 2. 新栈的模板与脚本

- [ ] 2.1 编写 `infra/cfn/shared.yaml` 与模板断言（Req: 不影响秘书与博客；Verify: `make infra-check` 通过，断言覆盖与原模板逐字段一致）
- [ ] 2.2 编写 `infra/shared.sh` 与假 AWS 测试：建栈、取参数现值、开终止保护、可重复运行（Req: 不影响秘书与博客；Verify: `make infra-check` 通过）
- [ ] 2.3 编写 `infra/iam/curryxu-shared-deploy.json` 与断言（Req: 不影响秘书与博客；Verify: `make infra-check` 通过，去空白后小于 6144 字符）
- [ ] 2.4 编写搬与搬回的手册，含前后比对清单和预览判定条件（Req: 不影响秘书与博客；Verify: `infra/README.md` 有这一节，`make check` 通过）

## 3. 演练

- [ ] 3.1 由 owner 用管理员身份对两个临时栈做重构与反向重构，回答 design.md 的 Open Questions（Req: 不影响秘书与博客；Verify: verification.md 记录命令与输出，临时栈已删）

## 4. 搬

- [ ] 4.1 确认博客改查法与秘书换参数两项改动已部署（Req: 不影响秘书与博客；Verify: 导出值与部署前逐条相同）
- [ ] 4.2 运行 `infra/shared.sh` 建空的新栈（Req: 不影响秘书与博客；Verify: 栈状态完成、终止保护开）
- [ ] 4.3 做手动快照并记录基准（Req: 不影响秘书与博客；Verify: 快照 available，物理 ID、导出值、监听器、健康状态已存入 verification.md）
- [ ] 4.4 由 owner 核对预览后执行重构（Req: 不影响秘书与博客；Verify: 恰好 13 个移动；物理 ID、数据库与负载均衡创建时间不变；三个健康检查 200）

## 5. 收尾

- [ ] 5.1 把 `infra/base.sh`、`infra/edge.sh` 改为读 `curryxu-shared`（Req: 不影响秘书与博客；Verify: `make check` 通过，线上重跑无资源变更）
- [ ] 5.2 由 owner 贴上新权限策略（Req: 不影响秘书与博客；Verify: 本机身份能 `describe-stacks` 读新栈）
- [ ] 5.3 确认秘书与博客的收尾改动已合并，再删透传输出（Req: 不影响秘书与博客；Verify: 三站各发布一次、回滚一次成功）
- [ ] 5.4 回填 `docs/baseline/arch.md` §1 的归属描述（Req: 不影响秘书与博客；Verify: owner 评审通过）

## Workflow follow-up

- 搬完 30 天无问题后删手动快照。
- 另议：收回秘书权限里对这 13 个资源的写权限。
