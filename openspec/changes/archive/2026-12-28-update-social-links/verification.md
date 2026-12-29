# Verification: update-social-links

## Implementation Evidence

时间 2026-12-28；实现提交 `9a364da`（自 `554abeb`：`6a39fe9`、`317b095`、`3dc3d99`、`edd78f2`、`f806685`、`9a364da`）。草稿 PR 29。

### 本机命令（`9a364da`）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 38 个文件、604 条通过 |
| `pnpm --dir apps/home typecheck`、`lint`、`format:check` | 三条都退出码 0 |
| `.sdd/scripts/check.sh` | 24 项通过、0 项失败 |
| `env -u VITE_SOCIAL_FIXTURE pnpm --dir apps/home build`（`lockf` 排队） | 通过；首屏 JS 118441 B，上限 153600 B |
| `cmp apps/home/dist/assets/wechat-qr-*.png .superpowers/inputs/wechat-qr.png` | 无差异；源码里的图片 SHA-256 为 `795657b5…e83c6` |

端到端在本机只跑了定向文件（实施子代理运行）：`social.spec.ts` 与 `home.spec.ts` 共 67 条通过（`9a364da`）；`no-links.spec.ts` 2 条通过（`6a39fe9`）。`make check` 与全部端到端按 design.md D15 在 GitHub 上跑，本机未跑。

### GitHub 检查（协调者推送并回报）

| 提交 | 结果 |
|---|---|
| `317b095`（Task 1） | 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52179501635 |
| `edd78f2`（Task 2） | 全部通过，没有重跑 |
| `9a364da`（Task 3） | 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52185271761 |
| `b9111eb`（verify 问题修复后） | 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52189894620 |

### TDD 与评审

- 每个 Task 先确认测试按预期失败再实现：Task 1 缺省配置为空；Task 2 只有中文、16px 的两条不断行用例失败；Task 3 接近前没有 `src` 与请求数为 0 两处失败。
- 每个 Task 由没参与实现的子代理评审。Task 2 第一次评审指出「字号放大」用例换成 `nowrap` 也能通过，补了 48px 的步骤（`edd78f2`）后复审通过。
- 整分支评审：没有要改的代码问题。

### Scenario → 测试覆盖

| Scenario | 测试 |
|---|---|
| 线上的自媒体账号 / 八个平台与各自的地址 | `social.test.tsx`「线上的自媒体账号 / 八个平台与各自的地址」 |
| 线上的自媒体账号 / 公众号二维码可扫 | `social.test.tsx` 两条「公众号二维码可扫」（图片哈希与尺寸、弹窗说明）；扫码待 owner 真机 |
| 名字不断行 / 窄屏中英文都不断开 | `social.spec.ts` 同名用例（320、375px × 中英文） |
| 名字不断行 / 字号放大到放不下 | `social.spec.ts` 同名用例（根字号 32px 与 48px） |
| 按需加载 / 离得远时不请求 | `social.spec.ts` 同名用例 |
| 按需加载 / 滚近后移动中的方格都有图标 | `social.test.tsx`、`social.spec.ts` 同名用例 |
| 按需加载 / 图标取不到 | `social.spec.ts` 同名用例（只核对「抖音」一个方格） |
| 自媒体入口 / 一个都没配置 | `no-links.spec.ts`「自媒体入口 / 一个都没配置」 |

### 实测：图标按需加载看起来什么样（Chromium）

- 390 宽、高 664 / 750 / 844 时这一排顶边在 625px，打开页面就在 200px 以内，图标**立即加载**，看不出按需加载。符合规格。
- 390×400（这一排在屏幕下方 225px）、图标响应延迟 300ms、直接跳到这一排：3 个图标位空着约 336ms 后补齐。
- 没有 `src` 的 `<img>` 在 Chromium 里会画破图框，打开页面时闪约 2 帧；已按 design.md D16 修掉。
- WebKit 没有安装，iPhone Safari 上的显示、划动、点按没有验证。

### 基线自检

| design.md 条款 | 依据 |
|---|---|
| 图片懒加载、尺寸由样式给定 | 按需加载用例；加载前后图标框都是 36×36 |
| 动效与可访问性不变 | `social.spec.ts`、`home.spec.ts` 原有用例通过；手势代码没有改 |
| 只引用令牌 | 新增样式只有 `display: inline-block` 与 `visibility: hidden` |
| 320px 与放大字号不横向溢出 | 不断行用例 |
| TypeScript strict、不加依赖 | `typecheck` 通过；`package.json` 与锁文件没有改动；新增行没有 `any` |
| 首屏 JS ≤ 150 KB | 构建输出 118441 B |
| 外链与同源图片，CSP 不变 | 链接用例；二维码经 `import` 打包为同源文件 |
| 避开的共用文件 | `src/app/`、`account/`、`sign-in/`、`lib/i18n/`、`site-server.ts`、`fake-auth/`、`pages.ts` 相对 `554abeb` 没有改动 |

### 和规划不一样的地方

- 多了 D16（没有 `src` 的图标隐藏）。
- `About.test.tsx` 与 `home.spec.ts` 的「英文页没有汉字」断言放过公众号名字（Agent 自定）。
- `no-links.spec.ts` 的过期注释一起改了。
- 不断行的端到端用例放在 `social.spec.ts` 末尾单独一组，多了根字号 48px 的步骤。
- `owner-checklist.md` 多了两条：关掉弹窗后这一排还能动；横屏快速滑到这一排。
- 推送和开 PR 由协调者做。

## OpenSpec Verify

- 时间：2026-12-28 07:25 CST
- commit：`a09e0ce`（实现 `9a364da`，之后只有文档）
- 上下文：**新上下文，没有参与实现**
- 范围：只核对本 change 自己的改动

### 总表

| 维度 | 结果 |
|---|---|
| Completeness | 任务 8/8；ADDED 需求 3/3 有实现 |
| Correctness | 场景 7/7 有测试；其中 2 条证明得不完整（W2、S2）；扫码部分待上线后验收 |
| Coherence | D1–D9、D11–D16 与代码一致（D10 是发布步骤，尚未执行）；1 处与主规格冲突且没有记进 design.md（W1） |

CRITICAL 0 条，WARNING 2 条，SUGGESTION 3 条。没有发现安全问题。`openspec validate update-social-links --strict` 通过。

### WARNING

**W1　英文页出现汉字，与主规格现有场景冲突，且没有经过批准**
- 位置：主规格 `openspec/specs/home-page/spec.md:188`（「英文内容与中文对应」：英文界面除「中文」外没有汉字）；`apps/home/src/features/home/social/config.ts` 的 `handle`。
- 重现：切到英文打开 /，公众号方格显示「小刚AI搭子」，弹窗说明里也有。
- 现状：本 change 的 delta 只有 ADDED，没有修改这条场景。`About.test.tsx` 与 `home.spec.ts` 的断言改成放过这个名字，只在本文件「和规划不一样的地方」记为 Agent 自定，design.md 的 Decisions 与 G1 记录里都没有（CLAUDE.md 硬性规则 9）。
- 影响：页面表现本身合理（账号名照原样显示，delta 的「名字不断行」也要求英文界面显示它）；问题是归档后主规格会自相矛盾。owner 是否看过英文界面：没有证实。
- 建议：delta 加 MODIFIED「关于我」，把该场景改成「除语言切换按钮和公众号名字外没有汉字」；design.md 补一条 Decision 并取得批准。**合并（归档）前改。**
- 处理结论：已改，提交 `9fe3f7b`。delta 加 MODIFIED「关于我」，design.md 补 D17（写下时是协调者定；owner 已在 e1994 确认，见 Human Acceptance）。

**W2　没有测试能发现配置里换错了二维码图片**
- 位置：`social.test.tsx`。「八个平台与各自的地址」只断言 `wechat.qr` 非空；「公众号二维码可扫」的哈希测试直接读磁盘上的 `wechat-qr.png`，不经过配置。
- 重现：在仓库外的副本里把 `config.ts` 的导入改成 `'../portrait.jpg'`，`social.test.tsx` 35 条全部通过。
- 影响：现在的产物是对的（见下文「线上构建产物」）。以后换错图，访客扫不出公众号而测试不报。
- 建议：加一条断言，让 `defaults.wechat.qr` 指向 `wechat-qr`。建议合并前顺手补；不补也不影响这次发布的内容。
- 处理结论：已改，提交 `45fb5ab`。断言 `defaults.wechat.qr` 就是 `./wechat-qr.png`；把配置换成 `portrait.jpg` 时该用例失败（1 失败、34 通过），恢复后 35 条通过。

### SUGGESTION

- **S1　图标请求失败时，方格里画出破图框。** 重现：线上构建产物，页面打开时这一排还在远处，拦掉图标请求后滚到它（Chromium，中英文都有）。平台名、链接正常，没有错误提示，规格场景的文字满足。组件原来就这样写，但这次上线后访客才第一次能看到这一排。影响图标取不到的访客；iPhone Safari 上的样子没有证实。处理结论：这次不改：平台名和链接都在，只在图标取不到时出现。
- **S2　「图标取不到」的用例只核对第一个方格**，且只要求失败数大于 0；场景写的是「每个方格」。本次手工核对了 8 个方格的名称都在。处理结论：已改，提交 `45fb5ab`。端到端的假配置是 9 个方格（含 Reddit），逐个核对名称可见、链接打开对应地址、公众号打开弹窗，失败请求数须为 9；让公众号按钮打不开时用例失败，恢复后通过。
- **S3　Migration Plan 缺三个操作细节**：没写怎么查当前版本号；没写工作流必填的 `url`（`https://curryxu.com`）；没写静态页已发布之后线上检查才变红时怎么判断（线上检查还查登录和博客，可能因与本次无关的原因失败）。处理结论：已改，提交 `9fe3f7b`、`9ae5b85`。查版本号的命令实际跑过，输出「版本 89d225e6 已发布」。同一次发出的 `/login`、`/download`、404 页和 http 重定向归为「和首页有关」，红了就退回。

### 修复记录

修复由核对的会话做，另派子 Agent 评审。上面的总表与下面两张表记的是 `a09e0ce` 上核对时的状态，W2、S2、W1 的现状以各条的处理结论为准。

- 提交：`45fb5ab`（测试）、`9fe3f7b`（delta spec 与 design.md）、`9ae5b85`（评审后的措辞）。产品代码没有改。
- 本机检查（`9fe3f7b`）：`pnpm --dir apps/home test` 38 个文件、604 条通过；`lint`、`format:check`、`typecheck` 退出码 0；`social.spec.ts` 与 `home.spec.ts` 67 条通过（`lockf` 排队）；`.sdd/scripts/check.sh` 24 项通过；`openspec validate update-social-links --strict` 通过（`9ae5b85` 上复跑过）。
- 子 Agent 评审 `c96a6f3..9fe3f7b`：没有 Critical、Important；2 条 Minor（线上检查项名称没写全），已在 `9ae5b85` 改掉。复审结论：可以合并。
- GitHub 检查：写下时尚未推送；推送后 `b9111eb` 全部通过，见上面「GitHub 检查」。

### Scenario → 测试

| Scenario | 测试 | 结论 |
|---|---|---|
| 八个平台与各自的地址 | `social.test.tsx` 同名用例 | 证明了顺序、7 个地址逐字、名字、没有 Reddit。加一个 reddit 配置，用例会失败 |
| 公众号二维码可扫 | `social.test.tsx` 两条 | 图片内容与尺寸、弹窗说明有证明；「弹窗里就是这张图」没有（W2）；扫码待上线后验收 |
| 窄屏中英文都不断开 | `social.spec.ts`，320/375 × 中英 | 量的是引号到引号的实际高度，不超过两倍字号即一行；测到了 |
| 字号放大到放不下 | `social.spec.ts`，32 与 48px | 量位置和横向溢出；测到了 |
| 离得远时不请求 | `social.spec.ts` | 零请求，且滚近后同一过滤条件认出 9 个，不是空过 |
| 滚近后移动中的方格都有图标 | 单元 + 端到端 | 拨动画半圈后全部 `<img>` 画出。改 `rootMargin`、让深色 `<source>` 提前渲染，单元用例都会失败 |
| 图标取不到 | `social.spec.ts` | 只核对一个方格（S2） |

### 线上构建产物

`env -u VITE_SOCIAL_FIXTURE pnpm --dir apps/home build`（`lockf` 排队）通过，首屏 JS 118441 B。

- `dist/assets/*.js` 里的外部账号链接正好 7 个，逐字等于规格；公众号名字出现 1 处。
- `example.com`、`fixture`、`@example`、`VITE_SOCIAL` 都是 0 处。
- 二维码 `wechat-qr-BttnDBrI.png`：720×720，SHA-256 `795657b5…e83c6`，与源码、owner 原图一致；PNG 只有 IHDR、IDAT、IEND，没有元数据。
- `reddit` 只出现在平台表和图标文件里（D3 的预期）。
- 用仓库的假站点（带线上安全响应头）起这份产物：中英文都是 8 个方格、顺序正确、没有 Reddit，弹窗加载的是这张二维码。

### 浏览器实测（线上构建产物，Chromium，中英文各一遍）

脚本是临时的，放在仓库外，没有提交。页面上的接口回 503（假站点没接登录服务），与本 change 无关。

图标该出现时：

| 情况 | 结果 |
|---|---|
| 超高屏（800×1800）一打开就看得到 | 32 个图标位全部画出 |
| 一下跳到页底再跳回（图标延迟 300ms） | 跳到页底时不请求；跳回后 50ms 空着，850ms 时全部画出。空档是网络时间 |
| 滚轮连续快滚到底 | 途中经过这一排，已加载 |
| 打开 `/#about`、点「更多介绍」 | 直接越过这一排，不请求；往回滚到它时全部画出。页面上没有直接跳到这一排的链接 |
| Tab 走过来 | 8 个方格依次聚焦，都完整可见且有图标；Shift+Tab 正常 |
| 站内返回、从博客站整页返回 | 回来后图标都在（没有逐帧量返回瞬间） |
| 加载前后切换深浅色 | 远处切换不请求；加载后抖音、Instagram、X 随外观换版；初次加载只请求当前外观的那一版 |
| 320px、根字号 32 与 48 | 图标都在，页面与弹窗无横向溢出；弹窗高时竖向滚动 |
| 减少动态效果 | 8 个方格静止、没有暂停按钮；滚到前不加载，滚到后全部画出 |
| 没有 `IntersectionObserver` | 打开即加载，无报错 |
| 图标全部失败 | 名称和链接在，没有错误提示；有破图框（S1） |

原来的动作：

| 动作 | 结果 |
|---|---|
| 自动向左移动、鼠标悬停 | 移动；悬停时停 |
| 暂停与继续（点击、键盘回车） | 正常 |
| 触屏左右划动（模拟触摸事件），连划 25 次 | 跟手移动约 ±226px，划后停住，图标都在 |
| 划完马上点一个链接方格 | 一次就打开（YouTube 新标签页） |
| 竖向划动 | 页面照常滚动 |
| 触屏点公众号、关弹窗、点继续 | 弹窗开合正常，之后继续移动 |
| 键盘开弹窗，Esc 与关闭按钮 | 都能关，焦点回到公众号方格 |

### D16 的判断

合理。只作用于还没有 `src` 的 `<img>`，位置照占（加载前后都是 36×36），图标是装饰图，读屏没有变化；直接加载的路径不受影响。它超出了 Non-Goals，owner 没看过，但看到的效果只是「不闪破图框」。副作用没有发现；它管不到「请求失败」的情况（S1）。

### 上线与退回（只读核对，没有运行）

- 线上网页当前版本 `89d225e6`（`curryxu-com-release` 运行 52116770856，2026-12-27，日志「版本 89d225e6 已发布」），也是现在的远端 `main`。合并前没有别的东西进 `main` 的话，这次发布只多出本 change。
- 两步验证分支还没合进 `main`。
- `release-web`：`check-version.sh` 要求版本是远端 `main` 当前提交；先跑 `make check`；`release-web.sh` 清掉 `VITE_SOCIAL_FIXTURE` 后构建，先传 assets，`index.html` 最后传，再失效缓存。
- 访客看到的：失效完成前是旧页面（没有这一段），之后是新页面；旧资源不删，开着的旧页面不会坏。
- 退回：`rollback-web`，`version=89d225e6`，`url=https://curryxu.com`。`releases/89d225e6/` 由上次发布写入（按脚本推断，没有查 S3）。
- 结论：按 Migration Plan 能走通，缺的细节见 S3。

### 和任务说明不一致之处

开始核对时 `a09e0ce` 的 `check`、`e2e` 还是 pending，07:21 该次运行完成，复查时 `check`、`e2e`、`security`、`sdd-check` 全部通过。

### 待上线后验收

iPhone Safari 上的显示、划动、点按，微信扫码（浅色与深色）和搜索公众号名字：按 `owner-checklist.md` 由 owner 做。WebKit 没有验证。

## Baseline Compliance

| 条款 | 结论 | 证据 |
|---|---|---|
| docs/baseline/design.md §2 令牌 | 符合 | 新增样式只有 `display`、`visibility`，没有写死的色值、字号、间距 |
| docs/baseline/design.md §2.5 深浅色 | 符合 | 深浅色切换实测 |
| docs/baseline/design.md §5 图片 | 符合 | 图标 `alt=""`、尺寸由 CSS 给定、首屏以下懒加载；二维码有 `alt`，打开弹窗才渲染 |
| docs/baseline/design.md §1、§7 动效与键盘 | 符合 | 减少动态效果、暂停、悬停、Tab 实测 |
| docs/baseline/design.md §7 axe | 符合（依据 CI） | `home.spec.ts` 查 `/`、`social.spec.ts` 查二维码弹窗，`a09e0ce` 的 `e2e` 通过 |
| docs/baseline/design.md §8 320px | 符合 | 根字号 32、48 时页面与弹窗无横向溢出 |
| docs/baseline/design.md §9 文案 | 符合 | 本 change 没有新增界面文案；公众号名字是 owner 给的账号名 |
| arch.md §2 绿灯与端到端 | 符合（依据 CI） | `a09e0ce` 四项检查通过；本机另跑 `social.test.tsx`、`About.test.tsx` 38 条通过 |
| arch.md §4 TypeScript / React | 符合 | 没有 `any`，不加依赖，注释写原因 |
| arch.md §5 测试分层与可追溯 | 部分 | 7 个场景都有带场景名的测试；两处不完整（W2、S2） |
| arch.md §6 首屏 JS ≤ 150 KB | 符合 | 118441 B |
| arch.md §7 隐私与安全 | 符合 | 外链 `rel="noopener"`，图片同源，不引第三方脚本；公开的是 owner 本人账号 |
| arch.md §8 发布与回滚 | 符合 | 见「上线与退回」 |
| prod.md §8 AC-6 | 符合 | 一个都没配置、图标取不到 |

没有发现未批准的基线偏离。核对时未批准的规格偏离有一处：W1，已改并经 owner 确认（e1994）。

## Human Acceptance

- 问题（待办 87，事件 e1986）：「首页自媒体可以合并并上线吗？英文版也写「小刚AI搭子」。」附三张真实页面截图：电脑一排、手机上的公众号方格、手机上的二维码弹窗。正文写明：英文版首页也写「小刚AI搭子」；同意以后合并、发布网页、检查线上，只多出这一排，不对就退回。
- 回答（事件 e1994）：「可以，合并并上线」。
- 同意的范围：归档、合并 PR 29、发布网页。不含登录服务。
- 关键代码是在 owner 同意之后才发给 owner 看的。
- 以上由协调者转述。

### 上线后验收

2026-12-28：

- PR 29 合并为 `95a1c351`，08:22 发布网页，线上检查全部通过（run 52193378013）。
- 问（待办 87，问题 e2012）：7 项手机检查，覆盖 `owner-checklist.md` 的全部项目。答（08:26，事件 e2020）：「都正常」。是整体回答，没有逐条写结果。
- 问的是「用 iPhone 试」，owner 只回「都正常」；他 09:21 说 iPhone 不在手上，所以这次实际用的是哪台手机**没有核实**。只有 iPhone Safari 能证明的项目不打勾。
- 后来补看：owner 2026-12-28 用 iPhone Safari 补看（待办 92，问题 e2070，回答 e2075），对 4 处整体回「都正常」。4 处是：首页自媒体那一排划动跟手、划完马上点一个方格第一下就打开；账号页点「修改昵称」键盘弹出、页面没有放大，中文输入法按回车选字没有提前保存；登录时「验证码」框是数字键盘，点「改用恢复码」变成字母键盘；这几页没有左右晃动，文字不重叠。下面各行按这 4 处更新。
- 协调者从线上存储读过：7 个链接、公众号名字、二维码 SHA-256 与规格一致。这证明发上去的内容对，不证明手机上的显示和操作。

下面是 `owner-checklist.md` 的全部项目。打勾表示问过、owner 整体回「都正常」：

- [ ] 刚滑到时图标都在；看它转一圈，没有空着图标的方格——还没有在 iPhone 上看过
- [x] 这一排有 8 个平台，没有 Reddit
- [x] 抖音：打开的是你本人的主页
- [x] 小红书：打开的是你本人的主页
- [x] Facebook：打开的是你本人的主页
- [x] Instagram：打开的是你本人的主页
- [x] Telegram：打开的是你本人的主页
- [x] X：打开的是你本人的主页
- [x] YouTube：打开的是你本人的频道
- [x] 手指划动这一排，划完马上点一个方格，能打开——已验收（iPhone 补看，待办 92）
- [x] 点「微信公众号」，用另一台手机扫，能进公众号
- [ ] 关掉二维码弹窗后，这一排还在动、还能划——还没有在 iPhone 上看过
- [ ] 手机横过来，重新打开页面，快速滑到这一排：没有一直空着的图标——还没有在 iPhone 上看过
- [x] 手机切到深色模式，再扫一次
- [x] 在微信里搜「小刚AI搭子」，能找到你的公众号
