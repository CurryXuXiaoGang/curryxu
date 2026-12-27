# Verification: add-ai-news-page

## Implementation Evidence

时间：2026-12-28 03:00（+0800）。代码 commit：`635982c`（本文件之后只有文档提交）。

### 命令与结果

| 命令 | 结果 |
|---|---|
| `make check` | 退出码 0。后端 pytest 77 通过；Vitest：`apps/web` 721、`apps/home` 789 通过 1 跳过（样本用例，见下）、`apps/auth` 664；部署脚本 63 通过 0 失败；`infra-check`：unittest 189（跳过 1）、node 52、脚本用例 377 通过 0 失败；首屏 JS 118404 B、`/news` 首屏 143836 B（上限 153600 B）；后端、站点、登录服务镜像构建成功。actionlint 本机未安装，跳过 |
| `make e2e E2E_APP=home` | 149 通过（macOS） |
| `AIDAILY_SAMPLES=~/aidaily-samples npx vitest run src/features/daily-news/samples.test.tsx` | 1 通过：本机 5 期真实早报逐词比对，文字没有丢；样本不进仓库 |
| `openspec validate add-ai-news-page --strict` | 通过 |

GitHub 检查（协调者推送到 PR 27）：Task 1–8 各自的提交全部通过；Task 9（`aebd4e7`）端到端 147 过 1 失败，见下；`734a81e`（含 Task 10 与横滑修复）全部通过、未重跑。终审修正 `635982c`：全部通过、未重跑。只多文档的 `cd64502`：同样全部通过、未重跑。其后只有文档提交。

协调者在本机另做过一次联调（用的是假存储，不是线上）：用 aidaily PR 87 的代码处理 5 份样例，再用本分支的打包产物打开，5 天都能正常显示，没有露出星号，没有非 https 链接，手机上没有横向滚动。此项为协调者转述，本会话未复核。

### Linux 上的横滑用例（Task 9）

- 现象：CI 两次都是 `news.spec.ts`「翻看往期：点按上一期、选日期，横滑宽表格只滚表格」失败，`scrollLeft` 为 0。
- 重现：Linux arm64 容器（`mcr.microsoft.com/playwright:v1.66.1-noble`，Node 26.15.1），提交 `aebd4e7`，`--repeat-each=10`：**修之前 10 次失败 10 次**。
- 原因：`Input.synthesizeScrollGesture` 在 Linux 上只发 `touchstart`、`touchend`，没有 `touchmove`；不含本站代码的最小页面同样滚不动。改用逐步发送的真实触摸事件后，375/320/412px 下都能划动表格，竖划仍滚页面。结论：测试工具问题，页面未改。只在 Chromium 触屏模拟里验证，没有真机。
- 修复 `734a81e`：**修之后 30 次通过 30 次**。反向对照：给表格加 `touch-action: pan-y` 后 3 次失败 3 次。GitHub（x86_64）上 `734a81e` 通过。

### 评审

每个 Task 由没参与实现的子 Agent 评审通过。整体终审（`89d225e..734a81e`）：0 Critical、3 Important、7 Minor。处理：中文旁加粗露星号（`aa3dbb6`）、冒烟检查缺 `/news`（`4625a41`）、本文件缺失、正文颜色、链接悬停、空链接已修；复审发现删除线回归，已修（`f078e39`，先失败后通过）。

### Scenario → 测试

测试名以 Requirement / Scenario 开头；下表列所在文件。

| Requirement / Scenario | 证明 |
|---|---|
| 早报公开阅读 / 访客阅读；认证服务不可用 | `NewsPage.test.tsx`、`e2e/news.spec.ts` |
| 早报内容与版式 / 三个场景 | `NewsPage.test.tsx`、`daily-feed/index.test.ts` |
| 页面语言 / 英文界面、阅读中切换语言 | `NewsPage.test.tsx` |
| 翻看往期 / 上一期与后退、两端、同一天重发 | `NewsPage.test.tsx`、`index.test.ts`、`news.spec.ts` |
| 缺期与当天未发布 / 三个场景 | `NewsPage.test.tsx`、`index.test.ts` |
| 加载与读取失败 / 读取慢、失败后重试、内容无法识别 | `NewsPage.test.tsx`、`index.test.ts` |
| 早报按不可信内容显示 / 三个场景 | `Markdown.test.tsx`、`samples.test.tsx`、`news.spec.ts` |
| 早报数据不可当网页打开 / 被写入网页内容、其他文件名 | `edge/edge.test.ts`、`infra/tests/test_edge.py`、`news.spec.ts` |
| 公开范围限于公开副本 / 读不到原始早报、直接访问存储 | `test_edge.py`、`edge.test.ts`；线上行为只能上线时验 |
| 公开版只含给读者看的内容（六个场景） | **本仓库无实现无测试**：由 aidaily 按 `docs/contracts/daily-digest.md` 实现 |
| 更新与撤下的生效时间 / 新一期、撤下、没带缓存头 | `test_edge.py`（不缓存）、`index.test.ts`、`NewsPage.test.tsx`（403/404）；5 分钟内生效上线时验 |
| 网页发布不影响早报 / 回退网页 | `infra/tests/release_web_test.sh`（只写本站桶） |
| 网页发布不影响早报 / 只发早报 | **无专门的自动化测试**：页面每次读取数据、边缘不缓存（同上两行）；上线时验 |
| 顶部导航 / 桌面、手机菜单、英文 | `app/Header.test.tsx`、`e2e/home.spec.ts` |
| 地址可直接打开 / 直接打开某一期 | `news.spec.ts`、`edge.test.ts` |

### 基线自检（对照 design.md Baseline Compliance）

- 绿灯与分层：见上表命令。
- 禁止散落 `fetch`、`dangerouslySetInnerHTML`：`fetch` 只在 `lib/daily-feed/index.ts`；本分支新增行里没有 `innerHTML`。
- 首屏 JS ≤ 150 KB：构建检查两处都过。
- 正文用 `--fg-reading`：终审时发现没做到，已改，端到端有断言。
- 没有改登录、账号、`lib/auth-api`、`e2e/support/fake-auth`。
- `x-baseline-rev` 为 `7710f7b`；之后基线的变化只来自 `update-home-profile` 合入。
- 偏离两处（`/daily/*` 不缓存、数据走静态文件不走 `/api/v1`），见 design.md；前者 owner 已批准。
- 上线动作、真实 AWS 行为：没有运行任何 AWS 命令，未验证。

### 保留未改

- `apps/home/e2e/sign-in.spec.ts:160`（服务超时）：容器里偶发失败（14910/14978 ms < 15000）。15 秒在页面里计时，测试用另一个钟量。不是本次改动，按协调者意见不改断言。
- `/daily/*` 的 `Content-Type` 仍取自 aidaily 上传的元数据。若对象被写成脚本类型、且本站另有 HTML 注入，可被同源 `<script src>` 加载。
- 手机上宽表格：看不见的列换行会把行撑得很高；没有明显的可横滑提示（版式照样图，未改）。
- 闭合 `**` 后紧跟拉丁字母仍显示星号（CommonMark 行为）。
- `isDate` 接受不存在的日期；`pnpm dev` 没有 `/daily` 数据；存储写入的脚本测试只检查 `s3 cp`。
- 其余评审 Minor：窄表格在没有 ResizeObserver 时只在挂载时判断可聚焦；恶意嵌套强调解析较慢；链接 title 丢弃；`####` 开头的部分标题级别跳级；从不存在的日期进入时新日期可能不播报；加载与失败样式照抄协议页。
