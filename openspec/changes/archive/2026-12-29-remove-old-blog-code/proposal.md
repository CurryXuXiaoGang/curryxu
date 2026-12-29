## Why

博客已搬到 `CurryXuXiaoGang/blog` 并从那边发布，本仓库的旧博客代码没有用处，却仍占用 CI 与发布时间，并让基线和文档描述一套不存在的东西。

## What Changes

- **BREAKING** 删除 `apps/web`、`apps/api`、`deploy/`、`.github/workflows/deploy.yml`，以及只为它们服务的脚本与 `make` 目标。
- 主页和登录服务间接依赖旧代码的地方改指向留下的文件；共用的工具链检查与密钥扫描配置的测试搬到 `infra/tests`。
- 移除三份只讲旧博客的主规格。
- 更新基线、`CLAUDE.md`、`README.md`；硬性规则 5 写明已有能力的 Purpose 可直接改主规格。

## Capabilities

### New Capabilities

无

### Modified Capabilities

- `account`：全部要求移除。
- `site-deployment`：全部要求移除。
- `site-shell`：全部要求移除。

## Impact

- 用户可见行为、URL / SEO、内容兼容、公开可见性、个人数据：无。
- 数据库迁移、接口契约、任务与队列：无。
- 基础设施与权限、AWS 成本：不改任何线上资源。
- 安全：少扫描已删依赖；留下的扫描不变。
- 构建与发布：`make check`、`make e2e`、CI、发布作业各缩短约 2 分钟。
- 性能、可访问性、可观测性、外部依赖：无。

## Non-goals

不改 `blog` 仓库与 AWS 资源；不改写提交历史；不升级依赖；不改主页与登录服务的行为。
