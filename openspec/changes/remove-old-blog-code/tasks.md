# Tasks

本 change 只移除要求，没有新增行为；「Req」写所服务的移除项或设计决定。前置（已满足）：PR 27、31、36、34 已合并；提交历史已改写完。

## 1. 起点与对照数据

- [x] 1.1 在新历史的最新 `main` 上重新核对事实和提交号（按标题找），重新搜索对旧代码的引用，核对 `baseline-edits.md`，更新 `x-baseline-rev`（Req: 设计「先后」；Verify: 搜索结果与 design.md 清单一致，新增项已补进产物）
- [ ] 1.2 记录删除前的 `make -n check`、`make -n e2e` 与各套测试用例数（Req: 设计「没有变弱」；Verify: 写入 verification.md）

## 2. 先把共用检查搬走

- [ ] 2.1 在 `infra/tests` 用 `unittest` 重写工具链测试与 gitleaks 配置测试，目标清单按新 `Makefile`（Req: D2；Verify: `make infra-check` 通过；旧版本号与缺注释两种故意破坏下失败）
- [ ] 2.2 把 pnpm 版本来源改到 `apps/home/package.json`：检查脚本与两个工作流（Req: D1；Verify: 工具链测试与 `test_workflow.py` 通过）

## 3. 摘掉接线

- [ ] 3.1 改 `Makefile`、`scripts/e2e.sh`、`docker-compose.yml`，删五个只服务旧代码的脚本（Req: D4、D5；Verify: `make -n` 对比只少 web、api、deploy 相关行；`make auth-dev` 能起）
- [ ] 3.2 改 `ci.yml`、`curryxu-com-release.yml` 与 `test_workflow.py`（Req: 设计工作流表、D9、D10、D12；Verify: `make infra-check` 与 actionlint 通过）
- [ ] 3.3 删 `tokens.test.ts` 里「与博客一致」一条（Req: site-shell 移除；Verify: `apps/home` 用例数恰好少 1）

## 4. 删除

- [ ] 4.1 删 `apps/web`、`apps/api`、`deploy/`、`deploy.yml`，单独一个提交（Req: account、site-deployment、site-shell 移除；Verify: `git show --stat` 只有删除；`make check`、`make e2e` 通过）

## 5. 文档

- [ ] 5.1 按 `baseline-edits.md` 改三份基线与 `CLAUDE.md`（Req: 设计 D6、D7；Verify: 逐行对照；文末「保留的四处」仍在；`docs/baseline/arch.md` 里搜 `Python`、`FastAPI`、`apps/api`、`worker`、`pytest` 只剩历史记录）
- [ ] 5.2 改 `README.md`、`openspec/config.yaml`、`infra/README.md`「最近的文章」和提到旧代码的注释（Req: 同上；Verify: 全仓库搜 `apps/web`、`apps/api`、`deploy/`，只剩归档与历史放行条目；`.sdd/scripts/check.sh` 通过）

## 6. 整体核对

- [ ] 6.1 在干净克隆上跑 `make check`、`make e2e`，与 1.2 对比，看 PR 的三个 CI 作业与耗时（Req: 设计「没有变弱」；Verify: 写入 verification.md）

## Workflow follow-up

- 归档时确认三份主规格被整份移除（`retire_capabilities: true`），之后 `openspec validate --all --strict` 通过。
- 合并后 owner 下一次发布 `curryxu.com` 时确认发布作业正常。
- owner 清理 GitHub `production` 环境与本机未入库残留。
