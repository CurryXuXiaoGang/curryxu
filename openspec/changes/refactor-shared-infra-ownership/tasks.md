# Tasks

步号对应 design.md「步骤」。本 change 暂为 skip_specs；Req 指现有规格「不影响秘书与博客」，1.2 补 delta spec 后改指新需求。秘书、博客的任务见 cross-repo-checklist.md。

## 1. 开工前

- [ ] 1.1 确认步 0 已上线（Req: 不影响秘书与博客；Verify: `mysecretary-base` 26 个资源、终止保护开、19 个 `Retain`、`mysecretary-db-admin` 不在）
- [ ] 1.2 owner 批准后补 delta spec、去掉 `skip_specs`，写 plan.md（Req: 不影响秘书与博客；Verify: `openspec validate --strict`）

## 2. 本仓库代码（与别的仓库同时做）

- [ ] 2.0 开工前把本分支更新到最新的 main（含客服收信 `7ffb927`）（Req: 不影响秘书与博客；Verify: `git log HEAD..origin/main` 为空，`make check`）
- [ ] 2.1 `smoke.sh` 直连改用 `shared.curryxu.com`，秘书检查只提示；步 10 合并（Req: 不影响秘书与博客；Verify: `make check`，线上 smoke 通过）
- [ ] 2.2 `infra/cfn/shared.yaml`、`infra/shared.sh`、迁移中间模板与测试（Req: 不影响秘书与博客；Verify: `make check`，最终模板与线上 `get-template` 逐项比对）
- [ ] 2.3 `infra/README.md`、`docs/baseline/arch.md` 记下归属（Req: 不影响秘书与博客；Verify: owner 评审）

## 3. 演练

- [ ] 3.1 编写并执行 R1–R6，清理临时资源（Req: 不影响秘书与博客；Verify: verification.md 有结果，`list` 无 `rehearsal-` 资源）

## 4. 上线

- [ ] 4.1 步 4：design.md「步 1 预先同意的范围」6 项全过后，S1、B1 合并部署，手动部署 `ops`（Req: 不影响秘书与博客；Verify: verification.md 记下各项结果；`list-imports` 无秘书引用，三个健康检查 200）
- [ ] 4.2 步 5–7：快照、U1、建 B、换默认（Req: 不影响秘书与博客；Verify: design.md「步 7 细节」）
- [ ] 4.3 步 8–9：数据库规则（临时规则垫着）与 4 个资源换归属（Req: 不影响秘书与博客；Verify: 安全组正好 2 条 5432 规则，物理 ID 与密钥版本不变，秘书能查数据）
- [ ] 4.4 步 10–11：合并 S2、C1、C2，挂栈策略，删旧证书（Req: 不影响秘书与博客；Verify: design.md「Migration Plan」验收 4 条）
