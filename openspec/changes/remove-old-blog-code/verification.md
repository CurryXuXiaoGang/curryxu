# Verification: remove-old-blog-code

## Implementation Evidence

### 删除前

记录时间：2026-12-29。删完后按 design.md「删完后怎么证明没有变弱」和这里对比。

**来源**：协调者说明，全量检查放在 GitHub 上跑，不在本机跑，所以本节没有在本机执行 `make build`、`make check`、`make e2e`。用例数和耗时取自 GitHub Actions 运行 52446589182（`main`，提交 `301bfce`，push 触发，结论 success），读取命令是 `gh run view 52446589182 --log` 和 `--json jobs`。记录时 worktree 在 `963c84a`，与 `301bfce` 的差别只有本 change 目录下的规划文件。

#### `make -n check`

本机只做 dry run（`963c84a`）。

```text
scripts/check-toolchain.sh
scripts/check-api-contract.sh
cd apps/api && uv run ruff check .
cd apps/api && uv run ruff format --check .
pnpm --dir apps/web exec eslint .
pnpm --dir apps/web exec prettier --check .
pnpm --dir apps/home exec eslint .
pnpm --dir apps/home exec prettier --check .
pnpm --dir apps/auth lint
cd apps/api && uv run mypy .
pnpm --dir apps/web exec tsc --noEmit
pnpm --dir apps/home exec tsc --noEmit
pnpm --dir apps/auth exec tsc --noEmit
cd apps/api && uv run pytest
pnpm --dir apps/web exec vitest run
pnpm --dir apps/home exec vitest run
pnpm --dir apps/auth exec vitest run
pnpm --dir apps/web build
pnpm --dir apps/home build
pnpm --dir apps/auth build
docker build -t curryxu-api:local apps/api
docker build -t curryxu-web:local apps/web
docker build -t curryxu-auth:local apps/auth
scripts/check-auth-image.sh
scripts/deploy-check.sh
scripts/infra-check.sh
```

#### `make -n e2e`

```text
scripts/check-toolchain.sh
E2E_APP="" E2E_ARGS="" scripts/e2e.sh
```

#### 用例数（取自运行 52446589182 的日志）

| 检查 | 结果 |
|---|---|
| `apps/api` pytest | 77 passed |
| `apps/web` Vitest | 721 passed（59 个文件） |
| `apps/home` Vitest | 1259 passed、1 skipped，共 1260（50 个文件通过、1 个跳过） |
| `apps/auth` Vitest | 912 passed（44 个文件） |
| `infra` 的 `unittest` | `Ran 170 tests`，`OK (skipped=1)` |
| `infra` 的 `node --test` | tests 52，pass 52，fail 0 |
| `infra/tests/run.sh` | `脚本测试：通过 304，失败 0，断言 2166` |
| `make e2e` 旧博客（`apps/web`） | `Running 204 tests`，204 passed |
| `make e2e` 主页（`apps/home`） | `Running 268 tests`，268 passed |

主页 Playwright 总数 268 取自日志，没有在本机跑 `playwright test --list`。

该运行的 `check` 作业里 `infra-check` 打印「actionlint：未安装，跳过」；actionlint 在 `security` 作业里单独安装和运行。

#### 作业耗时（同一运行）

| 作业 | 耗时 |
|---|---|
| `check` | 375 秒 |
| `e2e` | 484 秒 |
| `security` | 26 秒 |
