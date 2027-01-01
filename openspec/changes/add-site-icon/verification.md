# Verification: add-site-icon

## Implementation Evidence

commit：6ddde129

| 命令（apps/home） | 结果 |
|---|---|
| `pnpm run test`（最终代码） | 1433 passed，1 skipped |
| `vitest run src/features/download src/features/account src/site-icon.test.ts`（之后） | 160 passed |
| `pnpm run lint`、`typecheck`（最终代码） | 退出码 0 |
| `pnpm run format:check`（之后） | 退出码 0 |
| `pnpm run build` | 首屏 JS 125237 B，/news 151642 B，上限 153600 B |
| `make e2e E2E_ARGS="e2e/site-icon.spec.ts e2e/download.spec.ts e2e/account.spec.ts"` | 29 passed |
| `openspec validate add-site-icon --strict` | valid |

先红：实现前 `site-icon.test.ts` 4 个失败、`site-icon.spec.ts` 3 个失败。换 app-icon.png 未另写失败测试（design D8）。

未跑：`make check`、完整 `make e2e`（任务要求，推送后由 GitHub 跑）；G1 阅读确认（design D6）。

| Scenario | 测试 |
|---|---|
| 页面声明的图标能取到 | e2e 同名用例；单元「声明的文件都在构建结果里」「180×180，没有透明角」 |
| 固定地址的图标 | 单元与 e2e 同名用例；缓存头靠现有 `infra/tests/release_web_test.sh`（本次未跑） |
| 不存在的地址与后台地址图标相同 | e2e 同名用例 |
| 换图后拿到新图 | 单元同名用例 |

另：临时用例在完整版 Chromium（无界面）里打开 /、/admin、/no-such-page，网络日志里有对带哈希 SVG 和 /favicon.ico 的请求；控制台只有 /admin 与 /no-such-page 的 404 资源提示，没有内容安全策略拦截。下载页、账号页截图在 `.superpowers/shots/`（不进 git）。标签栏本身和 iPhone 主屏幕没有实看。

Baseline 自检：arch.md §5、§6、§7 见上表与构建输出；无新依赖；注释只写原因。

### 追加：账号页博客那一格（commit 21f3a9df）

- 先红：`SiteLinks.test.tsx` 2 个失败（博客那一格是 `span`）。
- `pnpm run test`：1435 passed，1 skipped；`lint`、`typecheck`、`format:check` 退出码 0。
- `make e2e E2E_ARGS="e2e/zz-shots.spec.ts e2e/account.spec.ts e2e/site-icon.spec.ts"`：27 passed（其中 2 个是截图用的临时用例，跑完已删）。
- `openspec validate add-site-icon --strict`：valid。
- 截图 `.superpowers/shots/account.png`、`account-dark.png`：两格同一图标。停用状态没有单独截图，两格同一个样式类（单元测试断言）。
