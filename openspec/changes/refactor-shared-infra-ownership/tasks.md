# Tasks

按推荐方案（只加固）写；owner 若选择搬，按 design.md「若 owner 仍选择搬」重写。本 change 声明 skip_specs；Req 指现有规格里的「不影响秘书与博客」。秘书的改动见 cross-repo-checklist.md。

## 1. 挡住脚本和整栈删除

- [ ] 1.1 确认秘书 PR 128 已合并、秘书 worktree 已更新（Req: 不影响秘书与博客；Verify: `gh pr view 128` 为 MERGED，PM 回报 worktree 状态）
- [ ] 1.2 确认 `mysecretary-base` 已开终止保护（Req: 不影响秘书与博客；Verify: `describe-stacks` 中 `EnableTerminationProtection` 为真）

## 2. 资源保护

- [ ] 2.1 确认秘书加固模板已部署（Req: 不影响秘书与博客；Verify: `get-template` 里 19 个资源为 `Retain`，负载均衡删除保护为开，物理 ID 不变，三个健康检查 200）

## 3. 本仓库记录依赖

- [ ] 3.1 在 `infra/README.md` 写明本站依赖 `mysecretary-base` 的哪些东西、靠什么保护、什么情况下重新考虑搬（Req: 不影响秘书与博客；Verify: `make check` 通过，owner 评审）
