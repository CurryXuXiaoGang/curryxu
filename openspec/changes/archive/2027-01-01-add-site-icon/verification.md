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

## OpenSpec Verify

### 2027-01-01 22:35（commit 0e16c27e，新上下文：是，核对者未参与实现）

范围：origin/main（61787ad1）到 0e16c27e。完整性：任务 4/4，新增需求 1 条。正确性：需求 1/1 有实现，Scenario 4/4 有测试。一致性：D1–D9 与实现一致。

CRITICAL（0）：无。

WARNING（1）：

1. 「网站图标」写「每个页面……（包括页面不存在的地址），添加到 iPhone 主屏幕时 MUST 使用同一图案」，但边缘生成的 404 页不声明 `apple-touch-icon`（design D4、proposal Non-goals），站点根目录也没有 `/apple-touch-icon.png`。按此推断，从不存在的地址添加到主屏幕得不到笔尖图，而 `/admin` 能得到（未在 iPhone 上实看）。处理结论：本次不改；标签图标不受影响。需要时收窄规格措辞，或在 `public/` 根目录加一张 `apple-touch-icon.png`。

   已解决（2027-01-01 归档后）：`apps/home/public/apple-touch-icon.png` 放了与 `icons/` 逐字节相同的一份，发布到网站根目录，没有声明图标的 404 页由 iPhone 按固定地址取到；边缘与规格未改。`site-icon.test.ts`、`site-icon.spec.ts` 各加一条，放文件前失败（文件不存在、404），放后通过。iPhone 上仍未实看。

SUGGESTION（1）：

1. e2e「不存在的地址与后台地址图标相同」只断言两页的图标声明，不比较 SVG 与 ico 的图案；两者相同靠看图确认。处理结论：不改，换图时需人工对照。

另行核对：

| 项 | 方法与结果 |
|---|---|
| 图没有被改过 | `cmp`：四个文件及构建结果里的对应文件与 `.superpowers/input/` 逐字节相同 |
| 图片附加信息 | PNG 与 ico 内嵌 PNG 只有 IHDR、IDAT、IEND，尾部无多余字节；SVG 无元数据、无 `style`、无外部引用（只有文件内的 `url(#bg)`） |
| 发布 | `bash infra/tests/run.sh release_web`：13 通过，0 失败（根目录 `no-cache`，`assets/` 长期缓存） |
| 边缘与内容安全策略 | e2e 假站点用真实的 `viewer-request.js` 与 `headers.json`；图标用例通过 |
| 没有顺带变化 | `infra/`、`apps/auth/`、`apps/home/edge/`、依赖清单、另一分支的五个文件：diff 为空 |
| 首屏 JS | origin/main 125237 B、/news 151642 B；本分支 125235 B、151637 B |
| 公开内容 | 提交说明与文本 diff 未发现本机路径、AWS 账号号码、个人邮箱、密钥 |

命令（apps/home）：

| 命令 | 结果 |
|---|---|
| `pnpm run test` | 1435 passed，1 skipped |
| `pnpm run lint`、`typecheck`、`format:check`、`build` | 退出码 0 |
| `make e2e E2E_ARGS="e2e/site-icon.spec.ts e2e/download.spec.ts e2e/account.spec.ts"` | 29 passed |
| `openspec validate add-site-icon --strict` | valid |

反向验证：删掉三个图标声明和三个文件后，`site-icon.test.ts` 4 个失败、`site-icon.spec.ts` 3 个失败；换回旧 `SiteLinks.tsx` 后其测试 2 个失败。恢复后 6 个单元、3 个 e2e 通过，工作区干净。

未验证：真实浏览器标签栏、iPhone 主屏幕、Safari 与 Firefox、线上响应头；停用状态截图；`apps/auth` 测试、`make check`、完整 `make e2e`（推送后由 GitHub 跑）；G1 阅读确认（design D6）。

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §3 分层与目录 | 只改 `apps/home`；图标放 `icons/`、`public/` | 符合 |
| arch.md §4 编码与注释 | lint、typecheck、format 通过；新注释只写原因 | 符合 |
| arch.md §5 测试与可追溯 | 4 个 Scenario 都有同名测试 | 符合 |
| arch.md §6 首屏 JS ≤ 150 KB | 125235 B，/news 151637 B | 符合 |
| arch.md §7 依赖与第三方 | 依赖清单无变化；图标同源 | 符合 |
| design.md §1、§4 不用渐变 | 渐变只在 owner 选定的图标图片里，界面样式没有新增 | 不算偏离 |
| design.md §2 令牌 | CSS 只删声明，没有写死的值 | 符合 |
| design.md §7 图片与可访问性 | 装饰图 `alt=""`、写明宽高；链接名字不变；账号页 axe 用例通过 | 符合 |
| design.md §8 响应式与深浅色 | 320px、深浅色 e2e 通过 | 符合 |
