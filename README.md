# curryxu

curry 的个人网站 `curryxu.com`：主页与登录服务。

<!-- SDD:START（由 SDD 脚手架维护；修改走 PR） -->
## 开发流程（SDD）

本仓库用「OpenSpec 管规格 + Superpowers 管执行」的流程开发，两者都已内置在仓库里，clone 后不需要另外安装。

- 在仓库根目录运行 `claude` 即可开始（首次会询问是否信任该目录）。
- 本机需要 Node >= 22.20（用 nvm、fnm 或 volta 管理版本即可，包装器会自动找到合适的版本）。
- 操作手册：[docs/sdd/workflow.md](docs/sdd/workflow.md)
- 流程与产物格式标准：[docs/sdd/sdd-standard.md](docs/sdd/sdd-standard.md)
- 项目基线索引：[docs/baseline/README.md](docs/baseline/README.md)
- 环境自检：`.sdd/scripts/doctor.sh`
<!-- SDD:END -->

## 本地开发

前置工具要求见 [docs/baseline/arch.md §2「本地环境前置」](docs/baseline/arch.md)（Docker 运行时、Node 26、pnpm 12、uv、GNU Make ≥ 3.81）。用到 Node 或 pnpm 的 `make` 目标会先检查版本（要求取自 `.node-version` 与 `apps/home/package.json` 的 `packageManager`），不符就直接报错退出，不会拖到构建时才失败。

**首次安装**

```
pnpm --dir apps/home install
pnpm --dir apps/auth install
```

**常用命令**

```
make check      # 全量检查（绿灯）：lint + typecheck + test + build + 镜像与基础设施检查
make e2e        # 端到端（Playwright）
make auth-dev   # 本地起登录服务（含 PostgreSQL，假发信）
```

**端口覆盖**（宿主机已占用默认端口时）

```
POSTGRES_PORT=5433 make auth-dev
```

## 部署

发布、回滚与密钥更换见 [infra/README.md](infra/README.md)。
