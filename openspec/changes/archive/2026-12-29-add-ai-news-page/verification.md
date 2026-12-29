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

## OpenSpec Verify

时间：2026-12-28 04:00（+0800）。代码 commit `635982c`，分支头 `5f095d4`（其后只有文档）。**新上下文，没有参与实现。**

**有两条安全问题，已单独报告，定为合并前修。**（2026-12-28 已修，见下面 W1、W2 与「安全修复」一节。）

### 本次运行的命令

| 命令 | 结果 |
|---|---|
| `npx vitest run src/features/daily-news src/lib/daily-feed edge src/app e2e/support` | 322 通过 1 跳过 |
| `AIDAILY_SAMPLES=/Users/cxu160/aidaily-samples npx vitest run …/samples.test.tsx` | 1 通过 |
| `python -m unittest discover -s infra/tests -p test_edge.py` | 24 通过 |
| `cfn-lint==1.64.0 infra/cfn/edge.yaml` | 通过 |
| `bash infra/tests/run.sh` | 通过 377，失败 0 |
| `pnpm build`（排队锁内） | 首屏 118404 B，`/news` 143836 B，上限 153600 B |
| `npx playwright test news.spec home.spec routing.spec download.spec`（macOS，Chromium） | 64 通过 |
| `openspec validate add-ai-news-page --strict` | 通过 |
| `gh pr checks 27`（`5f095d4`） | check ×2、e2e、security 全部通过 |

另用临时探针（跑完已删）试了放行函数的路径写法、早报的恶意写法、320px 版式和 768–1100px 页眉。没有运行任何 AWS 命令，没有真机。`origin/main` 仍是 `89d225e`，分支没有落后。

### 结论

| 维度 | 状态 |
|---|---|
| Completeness | 13/13 任务；daily-news 与 home-page 的要求里，「公开版只含给读者看的内容」本仓库无实现（由 aidaily 做） |
| Correctness | 41 个场景：31 个有测试证明，2 个只证明了一部分，2 个本仓库没有测试，6 个不在本仓库（未验证） |
| Coherence | 实现与 design.md D1–D8、D13–D19 一致（D9–D10 属 aidaily，未验证）；没有发现未批准的偏离 |

**CRITICAL 0 条，WARNING 4 条，SUGGESTION 7 条。** 有未验证项，不下「可以归档」的结论。

#### WARNING

| # | 内容 | 合并前要不要修 | 处理结论 |
|---|---|---|---|
| W1 | 安全问题一（见单独报告） | 要 | 已修，`509221f`。用例在 `Markdown.test.tsx`「表格与正文长度上限」、`news.spec.ts`「长度取到上限的…在限时内显示完」 |
| W2 | 安全问题二（见单独报告） | 要 | 已修，`509221f`、`eac51e8`。用例在 `Markdown.test.tsx`「链接文字里的网址与去向一致」「不保留改变文字方向的控制字符」 |
| W3 | 「公开版只含给读者看的内容」6 个场景：本仓库无实现、无测试，由 aidaily PR 87 实现（未合并）。按技能默认会记 CRITICAL，这里降为 WARNING：design.md D9 与 Test Strategy 本来就把它划给 aidaily | 不在本 PR 修 | 上线前必须先合并 aidaily PR 87；归档会把这条要求写进主规格，归档时确认它已合并 |
| W4 | 「网页发布不影响早报 / 只发早报」「公开范围限于公开副本 / 直接访问存储」没有自动化测试能证明。上文 Scenario 表把后者记到 `test_edge.py`，它只断言了模板里的源配置，证明不了匿名访问得 403（那取决于 aidaily 桶的设置）。arch.md §5「每个 Scenario 至少一个自动化测试」在这两条上没做到 | 不用 | design.md Test Strategy 已列为上线后人工验收（见下面步 7、步 10） |

#### SUGGESTION

1. 「同一天重发」：`lib/daily-feed/index.test.ts` 只证明日期列表去重，没证明「只显示后一份内容」。后半靠同名覆盖（aidaily）与 `cache: 'no-cache'`。**已补**（`509221f`）：`NewsPage.test.tsx`「同一天重发：再次打开只显示后一份内容」。
2. 「英文导航」：`Header.test.tsx:59` 起只查链接存在和地址，没查「第三项」。顺序来自同一个 `NAV` 数组，中文键盘顺序用例间接证明。**已补**（`509221f`）：该用例现在断言导航链接的完整顺序。
3. `/daily/*` 的 `Content-Type` 建议在本站固定，评估见下。**保留未改**：CloudFront 是否接受没有文档能证实，不拿上线去试（协调者定）。
4. 页眉多一项后放大字号更容易折行（D17 已记）。实测 768px：中文 24px 由 1 行变 2 行，32px 变 3 行；英文 32px、768–800px 由 2 行变 4 行（高 228px）。768–1100px、16–32px、两种语言共 40 组，无横向滚动、无重叠；默认 16px 下高度不变。
5. `infra/edge.sh` 之后、静态页发布之前（以及回退网页之后），直接输入 `/news` 会看到「服务暂时不可用，请稍后重试」，状态码 200。此时旧页面没有导航入口。实测方法：让当前打包产物打开一个它没有路由的地址。
6. 一期都没发过时没有 `index.json`，页面显示「早报没有读取到」，不是「还没有早报」（D13 的结果）。按下面的顺序先有数据再发页面即可避开。
7. `infra/smoke.sh` 只查 `/news` 返回 200，不查 `/daily/*` 的响应头与放行规则；以后模板改坏了线上检查看不出来。

### 场景与测试的核对

逐个读了测试断言。上表列出的以外，daily-news 与 home-page 的场景都有断言对应场景本身。三类只能离线证明到配置层，真实行为上线时验：「读不到原始早报」「被写入了网页内容」（端到端用假站点套同一份响应头，模板测试比对一致）「5 分钟内生效」。「回退网页」的脚本测试只检查 `s3 cp`（上文已记）。

### 原始早报读不读得到

放行函数本机试过：大小写、`//`、`./`、`../`、结尾的 `.` `/` 换行空格、`%00`、`%69`、全角数字、`%2e%2e%2f`、反斜杠、分号、带查询串，全部 404；只有 `index.json` 和 `YYYY-MM-DD.json` 放行。默认行为对 `/news-data/…`、`/public/…`、`/Daily/…` 只会去本站桶。模板：源路径固定 `/public`，只许 GET、HEAD，不转发查询串、Cookie、请求头。结论：离线没有找到读到 `public/daily/` 之外的办法。CloudFront 的路径归一化发生在行为匹配时，函数拿到的是归一化前还是后**没有证实**；两种情况下能放行的地址都只对应公开文件名。真实行为用步 7 的命令验。

### `/daily/*` 的 `Content-Type`

现状：取自 aidaily 上传的对象元数据。要利用它，得同时能写 aidaily 的 `public/daily/`，又能在本站页面里插入 `<script src>`（本次没有找到插入办法）。`attachment` 不阻止脚本引用，`nosniff` 只在类型不是脚本时阻止。

固定的代价小：在 `DailyHeadersPolicy` 和 `daily-headers.json` 各加一项 `Content-Type: application/json; charset=utf-8`（Override），改两处测试，约十行；部署权限不用扩大。CloudFront 是否允许响应头策略覆盖 `Content-Type` **没有证实**（文档的禁删名单里没有它），部署时若被拒，栈会回滚；备用办法是加一个 viewer-response 函数（约二十行，部署策略已允许 `curryxu-com-*` 函数）。建议做，不阻塞合并。

### 批准记录

- 「网页直接读文件、不走公开接口」：design.md「批准记录」逐条写明的项里有「一处偏离：网页直接读文件，不走统一的公开接口（arch.md §3）」，e1752。写明了。
- 「早报数据不进缓存」：D5 与 Baseline Compliance 表记有待办 82、事件 e1763。
- 只核对了仓库里的记录，没有查看事件原文。

### 页面在各种情况下的样子（读代码与组件测试）

| 情况 | 访客看到 |
|---|---|
| 一期都没发布过（没有 `index.json`） | 「早报没有读取到」+「重试」 |
| `index.json` 的 `dates` 为空 | 「还没有早报」 |
| 当天还没发或当天失败 | 最新一期，上方「今天的早报还没发布」（北京时间 0 点起） |
| 过去某天失败 | 翻页跳过；直接访问该日为「这一天没有早报」+「查看最新一期」 |
| aidaily 停了几天 | 同「当天还没发」，靠日期看出是旧的 |
| 撤掉桶策略 | 「早报没有读取到」+「重试」 |

### 安全修复（2026-12-28）

代码 `509221f`，规格与契约 `aba86b8`。决定见 design.md D20。上面的 OpenSpec Verify 是针对 `635982c` 做的，这次改动没有重跑整套 verify，改由没参与的子代理评审 `80fae86..aba86b8`。

在 `aba86b8` 上运行：

| 命令 | 结果 |
|---|---|
| `make check`（排队锁内） | 退出 0；`apps/home` 858 通过 1 跳过；`/news` 首屏 JS 144758 B，上限 153600 B |
| `make e2e E2E_APP=home`（排队锁内） | 退出 0，152 通过（Chromium） |
| `AIDAILY_SAMPLES=… npx vitest run …/samples.test.tsx` | 1 通过 |
| `openspec validate add-ai-news-page --strict` | 通过 |

改前先红：表格上限的用例在旧代码上让测试进程内存耗尽；链接文字与控制字符 30 条失败；浏览器端限时用例超时。

另在提交前用临时用例（跑完已删）核对了 5 份真实早报：新旧代码渲染出的 HTML 逐字节相同，链接 112 个。

**评审（子代理，没有参与实现）**：没有发现卡死、绕过、丢字或回退。三条建议都是按设计的行为，不改：长串标点最后不足一段的部分不加断点；`~` 很多时更快用完扫描量上限而按原文显示；超过单元格上限后，后面的小表格也按原文显示。

**没有验证**：Safari、Firefox、真机。限时只在 jsdom 和本机 Chromium 量过。

#### 复验与补充（2026-12-28）

`9eb83eb` 的 GitHub 检查全部通过，没有重跑（协调者查看）。

协调者在本机 Chromium 里用 `2896b4c`（代码同 `eac51e8`）的打包产物复验（不是真机）：
- 冒充别的网站的链接写法 24 种（含 7 种点两边加空格的），全部处理正确。
- 普通文字 9 种，都照常显示。
- 想拖慢页面的写法 18 种，都在 1 秒内打开。
- 5 份真实早报的文字和链接没有变化。

此前用 `9eb83eb` 复验时漏掉一种（点两边加空格），在 `eac51e8` 修复，用例在 `Markdown.test.tsx`「链接文字里的网址与去向一致」（改前 7 条失败）。取舍见 design.md D20：只有点后面带空格时，仅在后面是常见域名后缀时认作网址。子代理评审 `eac51e8`：没有发现超线性耗时或误判。

在 `eac51e8` 上运行（排队锁内）：

| 命令 | 结果 |
|---|---|
| `make check` | 退出 0；`apps/home` 873 通过 1 跳过，`apps/web` 721 通过，`apps/auth` 664 通过；`/news` 首屏 JS 144808 B |
| `make e2e E2E_APP=home` | 退出 0，152 通过 |
| `AIDAILY_SAMPLES=… npx vitest run …/samples.test.tsx` | 1 通过 |
| 临时用例对比 5 份真实早报（跑完已删） | 与 `80fae86` 渲染出的 HTML 逐字节相同，链接 112 个 |

## Baseline Compliance

对照 arch.md、design.md（基线）与本 change design.md 的 Baseline Compliance 表。

| 条款 | 证据 | 结论 |
|---|---|---|
| arch §1 静态页与回源结构 | `docs/baseline/arch.md` 本分支已记第三个源 | 符合（改基线） |
| arch §1 缓存遵循源站 | `edge.yaml` `/daily/*` 用 CachingDisabled | 偏离，已批准（e1763） |
| arch §3 公开读接口在 `/api/v1/` | `/daily/*` 是静态文件 | 偏离，已批准（e1752） |
| arch §3 前端分层、不散落 `fetch` | 非认证的 `fetch` 只在 `lib/daily-feed/index.ts`；`features/daily-news` 经 `index.ts` 引用 | 符合 |
| arch §4 无 `any`、无 `dangerouslySetInnerHTML` | 对两个新目录搜 `: any`、`innerHTML` 无结果 | 符合 |
| arch §4 外部调用有超时 | 读取 15 秒超时，有用例 | 符合 |
| arch §5 每个 Scenario 有自动化测试 | 见 W3、W4 | 部分符合 |
| arch §5 可访问性 axe | `news.spec.ts` 两种语言、两种外观、320px、16/32px | 符合 |
| arch §6 首屏 JS ≤ 150 KB | 118404 / 143836 B | 符合 |
| arch §7 最小权限、桶私有 | 本站只加源与行为；读权限在 aidaily 桶策略（未验证） | 本仓库部分符合 |
| arch §7 输入白名单消毒（BR-5） | 元素与链接协议白名单；规模上限与链接文字核对（design.md D20，`509221f`） | 符合（两条安全问题已修） |
| arch §7 依赖说明 | `marked`，MIT，只在懒加载块 | 符合 |
| design §2/§4 令牌 | `src/styles` 24 个用例通过；栏宽 55rem 与点按高度 2.75rem 是写死值（D8） | 符合 |
| design §3 字号 | 按 D8；h1 用 `text-page-title`，随方案批准 | 符合 |
| design §5 导航与链接 | §5 清单已更新；正文链接常驻下划线、悬停加粗（`news.spec.ts`） | 符合 |
| design §6 加载、空、失败 | 1 秒占位、重试、空列表均有用例 | 符合 |
| design §7 键盘、焦点、语义、播报 | 键盘滚动表格、翻到头不丢焦点、`aria-live`、`lang="zh-CN"` 有用例 | 符合 |
| design §8 320px 无横向滚动 | 端到端用例，另试 15 种长内容，页宽都是 320 | 符合 |
| design §8 浏览器范围 | 只跑了 Chromium | Safari、Firefox 未验证；iPhone 待上线后验收 |
| design §9 文案与日期 | `content.ts`；日期 `2026-12-27` | 符合 |
| design §10 深浅色、200% 字号、标题层级、单一 h1 | 同上用例；`####` 开头的部分会跳一级（上文已记） | 基本符合 |
| design §10 减少动态效果 | 唯一过渡用 `--motion-fast`，该偏好下归零 | 符合 |
| prod §3 能力地图、BR-6、AC-1 | `prod.md` 登记 `daily-news`；访问不发 `/api` | 符合 |
| 版式与样图一致 | 写本表时 owner 只看过样图；2026-12-29 看过真早报在电脑和手机上的截图（见 Human Acceptance） | 真机待上线后验收 |

## 上线步骤（本次验证整理；步 1–4 已做完，见各步注记）

身份见 `infra/README.md`「先读」。【curryxu】是 IAM 用户，【管理员】是控制台或本机管理员，【owner】是 owner 的 `gh`。改 AWS、GitHub 或触发工作流的步骤，Agent 代跑前要先问 owner。aidaily 仓库里的部署、开关、撤下命令本次按要求没有读，写明由它提供。

**2026-12-29 注记**：步 1–3 已在 2026-12-28 做完（aidaily 的桶策略已加、公开发布开关已开），部署和开关不用再做；此项为协调者告知，本仓库会话没有运行 AWS 命令复核。但后面要用的变量是步 2、步 3 的只读命令定义的：步 6 用 `$DIST`，步 7 用 `$D`、`$BUCKET`，开新终端时要先重跑步 2 整段（【curryxu】），`BUCKET` 由步 3 代码块里那一行取（【管理员】）。

**步 0**（协调者）两条安全问题修完并复验，PR 27 检查通过，按流程归档。

**步 1**（已做完 2026-12-28）（owner 合并，aidaily 自动部署）合并 aidaily PR 87。应看到 app 栈部署成功。

**步 2**（已做完 2026-12-28；取变量的命令仍要跑）【curryxu】取分发 ID：

```bash
export AWS_REGION=ap-southeast-1
aws sts get-caller-identity --query Arn --output text    # 应以 user/curryxu 结尾
DIST=$(aws cloudformation describe-stacks --stack-name curryxu-com-edge --query "Stacks[0].Outputs[?OutputKey=='DistributionId'].OutputValue" --output text)
D=https://$(aws cloudformation describe-stacks --stack-name curryxu-com-edge --query "Stacks[0].Outputs[?OutputKey=='DistributionDomainName'].OutputValue" --output text)
echo "$DIST $D"
```

**步 3**（已做完 2026-12-28，部署不用再做）（owner，【管理员】）部署 `ai-daily-ci` 栈，参数传 `$DIST`（命令由 aidaily 提供）。然后核对：

```bash
# 【管理员】
export AWS_REGION=ap-southeast-1
BUCKET=ai-daily-$(aws sts get-caller-identity --query Account --output text)-ap-southeast-1
aws s3api get-bucket-location --bucket "$BUCKET" --output text          # ap-southeast-1；否则停下，edge.yaml 里的源域名对不上
aws s3api get-public-access-block --bucket "$BUCKET"                    # 四项都是 true
aws s3api get-bucket-policy --bucket "$BUCKET" --query Policy --output text
# 主体只有 cloudfront.amazonaws.com，动作只有 s3:GetObject，资源只到 /public/*，AWS:SourceArn 是 $DIST 那个分发
```

**步 4**（已做完 2026-12-29；以下为协调者告知，本仓库会话没有运行 AWS 命令复核）公开发布开关 2026-12-28 打开。第一份公开版早报 2026-12-29 08:02 写出，日期列表和当天的文件都在；格式符合 `docs/contracts/daily-digest.md`；协调者和私有那份逐条对照，公开版没有多出句子，去掉的只有标题、导语、要点和注释；匿名直接读存储是 403。步 7 用 `DAY=2026-12-29`，`RAW` 按步 7 的命令取。当时的核对命令（【管理员】）：

```bash
aws s3 ls "s3://$BUCKET/public/daily/"              # index.json 和至少一个日期文件
aws s3 cp "s3://$BUCKET/public/daily/index.json" -  # {"version":1,"dates":[…]}
```

**步 5**（owner）合并 PR 27。合并后到步 6 完成前不要跑线上检查、发布或回退：`smoke.sh` 会查 `/news`，此时还是 404。

**步 6**【curryxu】部署边缘栈（先于发布静态页，否则导航点进去是 404）：

```bash
git switch main && git pull --ff-only
infra/edge.sh          # 应打印 AttachDomain=true 和「部署完成」
aws cloudfront get-distribution --id "$DIST" --query Distribution.Status --output text   # 等到 Deployed
```

**步 7**（任何人，走 `*.cloudfront.net`，本机可访问）。`DAY` 用步 4 看到的日期；`RAW` 是原始早报文件名，【管理员】用 `aws s3 ls "s3://$BUCKET/news-data/"` 取。任何一项不符就停，不发布页面。

```bash
DAY=<YYYY-MM-DD>; RAW=<news-data 里的文件名>
# 7.1 两个数据文件：200；content-type application/json；content-security-policy: default-src 'none'; sandbox; frame-ancestors 'none'；
#     x-content-type-options: nosniff；content-disposition: attachment；另有 HSTS、x-frame-options: DENY、referrer-policy
curl -sS -D - -o /dev/null "$D/daily/index.json"
curl -sS -D - -o /dev/null "$D/daily/$DAY.json"
curl -sS -D - -o /dev/null "$D/daily/$DAY.json" | grep -i x-cache      # Miss from cloudfront（不缓存）
# 7.2 没有的日期：403，头同上；响应体里不应出现账号号码（12 位数字）或 arn:（有就先停下告诉协调者）
curl -sS -i "$D/daily/2000-01-01.json"
# 7.3 路径写法：每个都是 403 或 404，响应体里没有早报内容、没有 <ListBucketResult
for p in /daily/x.html /daily/x.js /daily/a/index.json /daily/INDEX.json /daily//index.json /daily/index.json/ \
  "/daily/../news-data/$RAW" "/daily/%2e%2e/news-data/$RAW" "/daily/..%2fnews-data%2f$RAW" "/daily/%2e%2e%2fnews-data%2f$RAW" \
  /daily/%2e%2e%2fconfig%2fconfig.json "/news-data/$RAW" "/%2e%2e/news-data/$RAW" "//news-data/$RAW" /public/daily/index.json; do
  echo "== $p"; curl -sS --path-as-is -i "$D$p" | head -15
done
# 7.4 编码过的合法名字：404，或 200 且内容与公开的 index.json 相同
curl -sS --path-as-is -i "$D/daily/%69ndex.json" | head -15
# 7.5 查询串不转给存储：前两个与 index.json 内容相同，第三个 404
curl -sS "$D/daily/index.json?list-type=2&prefix=news-data/"
curl -sS "$D/daily/index.json?versionId=x&response-content-type=text/html"
curl -sS -i "$D/daily/?list-type=2&prefix=news-data/"
# 7.6 方法：写方法与 OPTIONS 全是 403；HEAD 是 200
for m in POST PUT PATCH DELETE OPTIONS; do curl -sS -o /dev/null -w "$m %{http_code}\n" -X $m "$D/daily/index.json"; done
curl -sS -I "$D/daily/index.json" | head -1
# 7.7 匿名直接访问存储：全是 403（BUCKET 同步 3）
for k in public/daily/index.json "news-data/$RAW" "?list-type=2"; do
  curl -sS -o /dev/null -w '%{http_code}\n' "https://$BUCKET.s3.ap-southeast-1.amazonaws.com/$k"
done
# 7.8 明文：301 到 https
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' "${D/https:/http:}/daily/index.json"
```

**步 8**（owner，或经 owner 同意的 Agent）只发静态页。**仍然只发网页，不要用 `release-all`**：新版协议和两步验证已经在线上，本 change 不改登录服务；`release-all` 会先重新构建、迁移并部署登录服务，是这次用不着的变更和风险。

这次发的是合并后的 `main`，会把 PR 33（用指针关掉二维码后自媒体那一排照常移动）一起发出去：它合进 `main` 了，网页最后一次成功发布仍是 `7119adfb`（2026-12-29 只读查发布记录）。退回到 `7119adfb` 也会一起退掉它。

```bash
git fetch origin
gh workflow run curryxu-com-release.yml -R CurryXuXiaoGang/curryxu --ref main -f action=release-web \
  -f version=$(git rev-parse --short=8 origin/main) -f url=https://curryxu.com
# 应成功，日志里有「通过 /news 页面」和「线上检查全部通过」
```

**步 9**（owner）做下面的 iPhone 清单。

**步 10**（owner）试一次撤下（命令由 aidaily 提供）：撤掉某一天，5 分钟内重新打开 `/news?date=<那天>` 应显示「这一天没有早报」，再重新发布。下一次早报发出后 5 分钟内打开 `/news` 应看到新一期。

**退回**

```bash
gh run list -R CurryXuXiaoGang/curryxu --workflow curryxu-com-release.yml        # 确认 7119adfb 之后没有别的成功发布；有就改用那一个
gh workflow run curryxu-com-release.yml -R CurryXuXiaoGang/curryxu --ref main -f action=rollback-web -f version=7119adfb -f url=https://curryxu.com
```

退回版本是 `7119adfb`（PR 32，2026-12-28 15:35 发布，本次发布前线上的网页版本）。**任何情况下旧版本都必须是账号页改版上线之后成功发布过的网页版本**：两步验证已经在用，更早的登录页没有验证码框，开启的账号在网页上登不进去（`infra/README.md`「发布与回滚」）。回退后导航里没有新项，直接输入 `/news` 见 SUGGESTION 5；边缘栈不用退。要停止公开早报内容，关 aidaily 开关并删公开目录，或撤掉桶策略——只回退网页时 `/daily/*` 仍然读得到。

## iPhone 验收清单（owner）

用手机流量，Safari。

1. 打开 `curryxu.com`，点右上角菜单，点「每日 AI 新闻」。
2. 从上往下看：标题、一句说明、日期、「内容由 AI 生成，请以原文为准」，然后是重点新闻、GitHub 趋势、Hacker News 热议、今日洞察（当天没有的部分不显示），最后是「基于开源项目 AI Daily」。
3. 快速划一遍：没有露出 `**`、`##` 这类符号，整页不能左右拖动。
4. 点一条「原文」：在新标签页打开对应网站；关掉回来。
5. 找到一张表格左右划：只有表格动。
6. 回到顶部点「上一期」，日期变早；用 Safari 返回键回到最新；再用「往期」选一天。（要有两期以上）
7. 点语言按钮切到英文：界面文字变英文，正文还是中文，日期不变；切回中文。
8. 地址栏输入 `curryxu.com/news?date=2020-01-01`：看到「这一天没有早报」，点「查看最新一期」回到最新。
9. 系统切到深色外观，看一眼文字和链接是否清楚。
10. 用地址栏的大小菜单放大到 200%：页眉和正文不重叠、不缺字。
11. 再打开首页、下载页、登录页，和以前一样。

## 合并 main 后的复核（2026-12-28）

合入 `origin/main` `d09e67e1`（PR 29 首页自媒体、PR 26 两步验证、PR 28 账号页改版，均已上线），合并提交 `7701d3a`，原分支头 `2da5794`。之后是 `c92e461`（账号页懒加载）和 `b55eeb4`（上线步骤与决定）。上文各节里的体积数字和用例数是合并前的。

**冲突**

| 文件 | 解法 |
|---|---|
| `apps/home/e2e/social.spec.ts` | 导入两边合并；`swipe` 只留 `support/pages.ts` 一份（PR 29 新增的用例不用它） |
| `apps/home/package.json` | `marked` 与 `qrcode-generator` 都留 |
| `apps/home/pnpm-lock.yaml` | 取 `main` 的锁文件再 `pnpm install --lockfile-only`；相对 `main` 只多 `marked@18.4.4` |
| `apps/home/src/lib/i18n/{en,zh}.ts` | 两边词条都留 |
| `docs/baseline/arch.md` | 只冲突版本行，记 v1.6（2026-12-28）；正文两边的改动自动合并，都在 |

自动合并的 `home.spec.ts`、`support/pages.ts`、`design.md`、`infra/README.md` 看过，没有互相否定的内容。上线步骤 8 的理由和退回版本的下限已按现状改写。

**发现并修掉的问题**：合并后 `pnpm build` 失败，`/news` 首屏 154067 B，超过 153600 B。账号页改懒加载（design.md D21）后通过：主页 121786 B，`/news` 148193 B。

**命令与结果**（`apps/home`，代码为 `c92e461`）

| 命令 | 结果 |
|---|---|
| `pnpm test` | 46 个文件通过、1 个跳过；1082 条通过、1 条跳过 |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 通过 |
| `pnpm build` | 通过，数字见上 |
| `.sdd/scripts/check.sh` | 27 项通过、0 失败 |
| `lockf … playwright test` news、social、home、account、acceptance、sign-in、two-step，加页眉临时用例 | 149 通过 |

页眉临时用例（跑完已删）：`/` 与 `/news`，中英文，宽 768、800、860、900、960、1024、1060、1100px，根字号 16、20、24、32px，没有元素重叠、页面横向溢出或超出视口。32px、英文、768px 时页眉高 228px（D17 已记）。英文页「没有汉字」的断言（放过公众号名字）在 `home.spec.ts` 通过。

**评审**（未参与的子 Agent，看 `7701d3a`、`c92e461`、`b55eeb4`）：Critical、Important 均无。Minor 两条，都不改：合并提交单独构建超限（下一个提交修掉）；账号页的 `Suspense` 没有 fallback（与协议页、下载页一致）。

**没做**：没推送、没跑 GitHub 全量检查、没运行 AWS 命令；Safari、Firefox、真机仍未验证。

### 第二次合并 main：跟上页眉账号入口（2026-12-28）

合入 `origin/main` `785603be`（PR 30 `update-header-sign-in`，已上线），合并提交 `ebb50f1`，原分支头 `29371aa`。上一节的体积数字和用例数是这次合并前的。

**冲突**

| 文件 | 解法 |
|---|---|
| `apps/home/src/app/Header.test.tsx` | 两边断言都留：早报链接在，账号项按未登录为「登录」；导航顺序为 curryxu、Blog、mysecretary、Daily AI News、Sign in |
| `apps/home/e2e/home.spec.ts` | 两边的项都留：博客、我的秘书、每日 AI 新闻、登录；Tab 停靠数相应加一 |

**合并后跟着改的**

- `home.spec.ts` 里 `main` 新增的账号入口用例（自动合并、没有冲突）按多一项改了顺序和个数。
- `/news` 的页眉现在查一次 `GET /api/auth/session`。`news.spec.ts`、`NewsPage.test.tsx` 改为断言 `/api` 请求只有这一次；改前分别红了 1 条和 9 条。
- delta：`home-page`「顶部导航」改在新版主规格上，只加「每日 AI 新闻」；「地址可直接打开」与主规格逐段对照，只加 `/news` 和一个场景。`daily-news`「早报公开阅读」放行页眉那一次查询（design.md D22，Agent 自定，owner 未看过）。
- 上线步骤的网页退回版本写为 `785603be`。

**命令与结果**（`apps/home`，代码为 `ebb50f1`）

| 命令 | 结果 |
|---|---|
| `pnpm test` | 47 个文件通过、1 个跳过；1098 条通过、1 条跳过 |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 通过 |
| `pnpm build` | 通过；主页首屏 JS 122049 B，`/news` 148455 B（上限 153600 B） |
| `.sdd/scripts/check.sh` | 28 项通过、0 失败 |
| `lockf … playwright test news.spec.ts home.spec.ts account.spec.ts sign-in.spec.ts` | 104 通过 |

**页眉 768–1100px**（临时用例，跑完已删）：`/` 与 `/news`，中英文，登录与未登录，宽 768、800、860、900、960、1024、1060、1100px，根字号 16px 与 32px。全部没有元素重叠、页面横向溢出或超出视口。

- 16px（100%）：全部一行，高 65px。
- 32px（200%）：**会折行**。中文 768px 三行、800–900px 两行、960px 起一行；英文 768–800px 四行、860–900px 三行、960–1060px 两行、1100px 一行。登录与未登录相同。
- 对照（同一构建里藏掉早报一项）：中文各宽度都是一行，英文 768–860px 两行、900px 起一行。所以中文的折行全部、英文的一部分来自本 change 多出的导航项。D17 记过英文 768–800px 四行；这次没有改版式。

**没做**：没推送、没跑 GitHub 全量检查、没运行 AWS 命令；Safari、Firefox、真机未验证；这次没有另派评审。

### 第三次合并 main：跟上视频号等改动（2026-12-28）

合入 `origin/main` `7119adfb`（PR 32：视频号、公众号新图、小红书链接、认证，已上线），合并提交 `0dbed12`，原分支头 `d6ce03f`。没有冲突。

两份 delta 与现在的主规格对照过：`home-page` 的「顶部导航」「地址可直接打开」相对 `openspec/specs/home-page/spec.md` 只多「每日 AI 新闻」、`/news` 和两个场景（「英文导航」「直接打开某一期早报」），仍然对得上；`daily-news` 是新能力，主规格里还没有。

上线步骤的网页退回版本改为 `7119adfb`。

### 早报限时用例在 GitHub 上超时（2026-12-28）

`0dbed12` 的 GitHub `check` 两次都没过（run 52248537262）。第 1 次两条超过 2000 ms（本会话看过日志）；第 2 次一条失败，下表数字由协调者从日志里取。

| 提交 | 单层写法嵌套 | 层层嵌套 | `Markdown.test.tsx` 整个文件 | 同次其他测试文件（和 `d6ce03f` 比的中位数） |
|---|---|---|---|---|
| `2da5794` | 1289 ms | 1100 ms | 5393 ms | 没比 |
| `568b6fb` | 1462 ms | 1221 ms | 6112 ms | 0.93 倍 |
| `29371aa` | 1025 ms | 850 ms | 4371 ms | 0.80 倍 |
| `d6ce03f` | 1400 ms | 1117 ms | 5524 ms | 1 |
| `0dbed12` 第 1 次 | 2480 ms | 2057 ms | 9163 ms | 1.22 倍 |
| `0dbed12` 第 2 次 | 2524 ms | 没超 | 8987 ms | 1.34 倍 |

`d6ce03f` 与 `0dbed12` 之间，`features/daily-news`、锁文件和 vitest 配置一个字没变。本机（8 核）两版交替各跑 5 次（`/tmp` 下的干净 worktree，跑前删 vitest 缓存），30 次全部通过。中位数（ms）：

| 跑法 | 单层写法 `d6ce03f` → `0dbed12` | 层层嵌套 | 整个文件 |
|---|---|---|---|
| 只跑这个文件 | 778 → 810 | 666 → 663 | 2986 → 3072 |
| 整套 | 891 → 957 | 761 → 766 | 3594 → 3780 |
| 整套，`--maxWorkers=3` | 865 → 841 | 732 → 696 | 3229 → 3216 |

结论：本机上 `0dbed12` 没有变慢。跑的时候机器上还有别的任务（1 分钟负载 7 到 87），所以两版交替着跑。GitHub 上这个文件比别的文件慢得多，原因没有查明；没有在 Linux 4 核环境里复现过，按机器快慢不一处理。

**改法**（`4d93230`，只改测试）：

- 两组限时（原 2000 ms、3000 ms）都改为 10000 ms，约为见过最慢的 2524 ms 的四倍；单条超时 30000 ms。
- 扫描量上限另加不看时间的用例：很密的加粗、删除线超过上限时整段按原文显示。
- 长度取到上限的各种写法另外断言单元格不超过 `MAX_CELLS`。

**去掉限制后**（临时改 `Markdown.tsx`，跑完已恢复）：

| 去掉的限制 | 结果 |
|---|---|
| `MAX_SCAN` | 3 条失败：两条新用例（仍出 `<strong>`、`<del>`），层层嵌套的强调 11683 ms > 10000。单层写法 4597 ms、删除线 3362 ms，这两条**仍然通过**，靠新用例拦 |
| `MAX_CELLS`（`table` 里的判断） | 「很多张小表格」2430 ms，单元格 259284 > 2000；「超大表格」测试进程内存耗尽 |
| `MAX_LENGTH` | 「正文超过长度上限时整段按原文显示」失败（9 ms 量级，不靠时间） |

只放宽时间是不够的：单层写法、删除线、小表格退化后都远低于 10 秒。给三条嵌套用例直接断言「按原文显示」也试过，不管用：没有扫描量上限时其中两条仍按原文显示（推测是 `marked` 递归过深抛 `RangeError`）。

**决定（Agent 自定）**：10000 / 30000 ms 两个数；加上面两类不看时间的断言。只涉及测试，没有写进 design.md。

**本机检查**（`apps/home`，代码为 `4d93230`，重命令排队锁内）

| 命令 | 结果 |
|---|---|
| `vitest run` | 47 个文件通过、1 个跳过；1107 条通过、1 条跳过 |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 通过 |
| `pnpm build` | 通过；主页首屏 JS 122208 B，`/news` 148615 B（上限 153600 B） |
| `.sdd/scripts/check.sh` | 29 项通过、0 失败 |

**评审**（未参与的子 Agent，看 `4d93230`）：没有 Critical、Important。一条说明：「恶意输入」几条限时用例拦不住 `MAX_SCAN` 失效，由新用例覆盖。评审按模拟推算单层写法没有 `MAX_SCAN` 时会超过 10 秒，与实测 4597 ms 不符，以实测为准。

**没做**：没推送，GitHub 上还没跑过 `4d93230`；端到端的限时用例没有改；没运行 AWS 命令。

### 第四次合并 main：跟上二维码焦点修复与切换脚本清理（2026-12-29）

合入 `origin/main` `e66684d`（`7119adfb` 之后 20 个提交），合并提交 `47bfa3c`，原分支头 `0b436d4`。没有冲突。

- PR 33（指针关掉二维码后自媒体那一排照常移动）：改了 `home-page` 的「公众号二维码」，本 change 的 delta 没有动它。
- PR 35（清掉切换网站用的旧脚本）：删了 `infra/cutover.sh`、`infra/cleanup-old.sh`，`infra/shared.sh` 只剩 `apply`、`compare`、`lock`，`infra/README.md` 大改。

**核对**

- 合并后的 `infra/README.md` 通读：本分支加的「早报数据」一节和发布一节的两处，与 `main` 的新写法没有矛盾、重复，没有提到已删的脚本。README 没有改。
- `home-page` delta 的「顶部导航」「地址可直接打开」与现在的主规格逐行比对：只多「每日 AI 新闻」、`/news` 和两个场景；主规格这两条没有变。
- 「上线步骤」对照合并后的 `edge.sh`、`release-web.sh`、`rollback-web.sh`、`smoke.sh`、发布工作流和 README 只读走了一遍：命令、参数、文件名仍对得上。改的只有注记：步 1–3 已做完；步 6、7 用的变量仍要靠步 2、3 的命令取；步 8 会连 PR 33 一起发。
- 遗留（PR 35 归档记录里已记为留给本分支等，本次没改代码）：`infra/cfn/edge.yaml` 第 17 行参数说明仍写「切换前为 false」，`infra/tests/test_edge.py` 第 190 行的标题仍引用已移除的需求名「切换可验证可回退」。只是文字，不影响行为。

**命令与结果**（代码为 `47bfa3c`，排队锁内）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run` | 47 个文件通过、1 个跳过；1110 条通过、1 条跳过 |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check` | 通过 |
| `pnpm build` | 通过；主页首屏 JS 122305 B，`/news` 148712 B（上限 153600 B） |
| `make infra-check` | 通过；脚本测试 304 通过、0 失败（actionlint 本机未安装，跳过） |
| `.sdd/scripts/check.sh` | 31 项通过、0 失败 |
| `playwright test news.spec.ts social.spec.ts home.spec.ts` | 103 通过 |
| `playwright test social-focus.spec.ts`（PR 33 新增，Chromium 与 WebKit） | 18 通过 |

**没做**：没推送，全量检查等 GitHub；没运行 AWS 命令；Safari、Firefox、真机未验证；没有另派评审。

GitHub（`4d2ba2e`，2026-12-29）：`check`、`e2e`、`security`（运行 52407467590，重跑 0 次）和 `sdd-check`（运行 52407467544）全部通过。

## Human Acceptance

- **验收人**：owner（curryxu）
- **时间**：2026-12-29 早上
- **依据**：Orca 待办 82（由协调者转述，Agent 没有代做人工验收）：
  - 问（事件 e2451）：「早报内容可以公开吗？同意的话，我现在就合并 PR 27、更新 AWS 上的网站线路、发布网页。」
  - 答（事件 e2464）：「可以，现在就上线」
- **给 owner 看过的**：今天真早报在电脑和手机上的截图、关键代码页。
- **结论**：owner 同意公开早报内容并上线。下面两项还没做。

上线后验收：

- [ ] iPhone 验收清单（见上文「iPhone 验收清单」）
- [ ] 上线后的检查（上线步骤步 7、步 8 的线上检查、步 10 撤下与下一期）
