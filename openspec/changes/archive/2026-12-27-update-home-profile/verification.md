# Verification: update-home-profile

## Implementation Evidence

记录时间：2026-12-27。代码提交：`89c73fb`（分支 `feature/update-home-profile`）。

### 本机（排在共享锁内，协调会话直接运行，非子代理自述）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run` | 38 个文件、593 通过 |
| `pnpm --dir apps/home exec playwright test` | 131 通过 |
| `pnpm --dir apps/home typecheck` / `lint` / `format:check` | 退出码 0 |
| `pnpm --dir apps/home build` | 首屏 JS 117861 B（上限 153600 B） |
| `pnpm --dir apps/web exec vitest run src/styles` | 33 通过 |
| `bash infra/tests/run.sh`、`make infra-check` | 脚本测试通过 377、失败 0 |
| `cmp` 两份 `tokens.css` | 一致 |
| `openspec validate update-home-profile --strict` | 通过 |

`make check` 整套（含 api、web、镜像检查）本机没有跑。

### GitHub（协调者推到草稿 PR 25 后回报）

| 提交 | 结果 |
|---|---|
| e03a519、ac5626e、ff98db2、8f17527、253fe0a、fcdca05（Task 1–6） | 全部通过 |
| b28f3ca（Task 7） | check、e2e 通过；security 因另一分支历史里的假密码失败 |
| 8c300d3、c84ecf4（Task 8、9，含放行规则 6e7139f） | 全部通过 |
| e268800（Task 10） | check、security 通过；e2e 1 项失败、128 通过（`social.spec.ts`「划过之后点一下仍能打开链接和二维码」，run 52092407061） |
| fd5ad63（终审修改之后） | check、security 通过；e2e 同一项失败、130 通过 |
| 39bed91（代码到 89c73fb） | GitHub 检查全部通过，含划动后点按那一项（协调者回报，[run 52105396215](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52105396215)） |

### 划动后点按丢失（e2e 失败的根因）

原因已在 Linux 上证实：快速横向划动松手时，Chromium 即使在 `touch-action: pan-y` 下也开始惯性滑动，紧接着的一下点按被拿去停住它，页面收到 `pointerdown`、`pointerup`，没有 `click`。不含本站代码的最小页面同样复现，Chromium trace 里有 `FilterTapSuppression`。修复在 89c73fb：认出横向划动后在 `touchmove` 上 `preventDefault()`。e2e 用例没改（仍是划完马上点）。

| 环境（排查子代理的记录，原始日志在 `.superpowers/sdd/plan/fling/`，独立评审抽查一致） | 结果 |
|---|---|
| Linux arm64 容器，Playwright 1.66.1，修复前目标用例 ×10 | 10 失败 |
| 同上，修复后 ×50；整个 social.spec.ts | 50 通过；20 通过 |
| macOS vitest / playwright / typecheck、lint、format、build（本会话下面另行复跑） | 598 / 131 通过 |

没验证：安卓、Windows、iOS 真机；CI 是 x64。

### Scenario → 测试（文件相对 apps/home）

下表的 account-auth 指 `sign-in-pages` 能力。

| Capability / Scenario | 测试 |
|---|---|
| download / 从导航进入下载页 | download.spec「下载入口 / 从导航进入下载页」 |
| download / 收起 | home.spec「下载入口 / 收起」；Header.test「收起」三条 |
| download / 两个去处 | DownloadPage.test「两个去处」 |
| download / 标题字号 | download.spec「下载页内容 / 标题字号」 |
| download / 非 Android 设备 | DownloadPage.test「非 Android 设备」 |
| home / 认证服务不可用时主页照常 | home.spec「认证服务不可用时主页照常」 |
| home / 已登录时内容相同 | home.spec「已登录时内容相同」 |
| home / 直接打开和刷新登录页 | routing.spec「直接打开和刷新登录页」 |
| home / 直接打开下载页 | download.spec「直接打开下载页」 |
| home / 不存在的地址 | routing.spec「不存在的地址」 |
| home / 两种外观的检查 | 见上表前三行 |
| home / 账号页面底色不变 | home.spec「账号页面底色不变」 |
| home / 小屏与键盘 | 见上表 |
| home / 访客看到个人介绍 | HomePage.test「访客看到个人介绍」 |
| home / 跳到关于我 | home.spec「点更多介绍」「直接打开 /#about」 |
| home / 页脚 | Footer.test「页脚（zh-CN/en-US）」；home.spec「键盘顺序与页脚」 |
| home / 满年当月起加一、满年前一天 | years.test 两条；home.spec「按设备日期」 |
| home / 只显示配置了的平台 | social.test「只显示配置了的平台」 |
| home / 一个都没配置 | social.test「一个都没配置」；no-links.spec「自媒体入口 / 一个都没配置」浅、深两条 |
| home / 暂停与继续 | social.spec「暂停与继续」 |
| home / 悬停与键盘 | social.spec「悬停与键盘」三条 |
| home / 触屏划动 | social.spec「触屏划动：」各条；「触屏点一下之后照常移动」 |
| home / 只有两个平台 | social.test「只有两个平台」 |
| home / 打开前已设置、打开后才设置 | social.spec 同名两条 |
| home / 二维码 打开与关闭 | social.spec「打开与关闭」 |
| home / 说明里带名字、没有名字、没有二维码 | social.test 同名三条 |
| home / 最近的文章 空状态 | About.test「空状态」 |
| home / 博客不可用 | home.spec「博客不可用」 |
| home / 关于我 中文内容 | About.test「中文内容」 |
| home / 英文内容与中文对应 | About.test「英文内容与中文对应」；home.spec 整页无汉字 |
| home / 检查发布的照片 | assets.test「检查发布的照片」；home.spec 产物与源文件逐字节相同 |
| home / 原图不公开 | assets.test「原图不公开」；home.spec 扫 dist 与 git ls-files |
| home / 桌面导航 | home.spec「桌面导航」；Header.test |
| home / 手机菜单 | home.spec「手机菜单」 |
| home / 切换并记住 | home.spec「切换并记住」 |
| home / 浏览器禁止本地存储 | i18n.test；home.spec「浏览器禁止本地存储」 |
| home / 区块标题 桌面、手机 | home.spec「首页区块标题字号」 |
| account-auth / 英文浏览器 | sign-in.spec「英文浏览器」 |
| account-auth / 其他中文变体 | sign-in.spec「其他中文变体」 |
| account-auth / 选择优先于浏览器 | LoginPage.test「选择优先于浏览器」；home.spec「/login 输错密码」 |
| account-auth / 填到一半切换 | RegisterPage.test「填到一半切换」三条 |
| account-auth / 协议页面切换 | LegalPage.test「协议页面切换」 |

### 评审

10 个 Task 各有独立评审并通过；整分支终审（ca3fa4e..e268800）结论为「修完可合并」，无 Critical；两条 Important：后退缓存恢复时语言不更新（020bfea 修复，复审通过），合并会触发博客发布（写入 design.md Migration Plan；**verify 时发现这一条不成立**：`deploy.yml` 已停用，Migration Plan 已更正）。

未处理的小项：`tokens.test.ts` 的「令牌都存在」清单未加新令牌；下载页分包加载失败无 e2e；下载页 `ol` 与区域同名；原图检查只扫 jpg/png 且只认原尺寸；英文「教育」未数条数；自媒体恰为 4 或 6 个时超宽屏（约 2200px 以上）每轮末尾露空白；公众号弹窗关闭后一帧内重开被忽略；320px 且根字号 32px 时长平台名在词中折行；另一个已打开的标签页不会跟着换语言。

### 基线自检（对照 design.md 的 Baseline Compliance）

| 条款 | 依据 | 结论 |
|---|---|---|
| 仅自媒体一排自动移动（design 基线 §1、§7，偏离 D1） | social.spec 暂停、悬停、键盘、减少动态效果各条 | 符合，基线已改 |
| 新令牌与对比度（§2） | 两份 tokens 测试；`cmp` 一致 | 符合 |
| 无写死色值与 px 字号 | `no-hardcoded-values.test.ts`（在 593 内） | 符合 |
| 字重 400/600、圆角、导航与页脚（§3–§5） | 样式测试、e2e 计算样式、基线已改 | 符合 |
| 滚动条通栏（§4 容器，偏离） | design.md 已记，Agent 自定 | 待评审确认 |
| 可访问性与 320px（§7、§8） | e2e axe、320px 与 200% 字号用例 | 符合（iPhone Safari 未测） |
| 无新依赖 | `git diff ca3fa4e HEAD` 对 package.json、锁文件无改动 | 符合 |
| CSP 不变 | `edge/headers.json` 无改动；e2e 监听 CSP 违规 | 符合 |
| 无 `any`、无新 `dangerouslySetInnerHTML` | 对 `apps/home/src` 新增行 grep 无命中 | 符合 |
| 首屏 JS ≤ 150 KB | 构建检查 117861 B | 符合 |
| 原图与 `.superpowers/` 不进 git | `git ls-files .superpowers` 为 0；assets 测试 | 符合 |
| 类型检查、lint、构建 | 上表 | 通过 |

## Human Acceptance

2026-12-27 owner 看过真实页面的截图（c84ecf4）并同意（待办 78，事件 e1789；范围见 design.md D32）。iPhone 上的项目上线后再验收：

- [ ] iPhone Safari：横向划动自媒体一排，跟手、不跳位、按钮变「继续」；没有惯性是否可接受；屏幕左缘划动不与返回手势打架——部分已验收（待办 92）：划动跟手。**还没看过**：按钮变「继续」、没有惯性是否可接受、屏幕左缘划动与返回手势
- [ ] 安卓真机：快速划一下自媒体那一排后马上点，第一下就打开；很短的轻弹后再点也一样——没有问过
- [ ] iPhone Safari：竖向划动页面照常滚动；点按方格打开链接或二维码，关掉二维码后这一排位置不变——部分已验收（待办 92）：划完马上点方格第一下就打开。**还没看过**：竖向划动页面滚动、关掉二维码后位置不变
- [ ] iPhone Safari：点「继续」从停住处接着移动；切换语言后按后退，页面是新语言——还没有在 iPhone 上看过
- [x] 拿到真实二维码后：深色下能扫——随 `update-social-links` 验收问过（待办 87），整体回「都正常」
- [ ] 线上 `/download` 返回 200，安装包能下载——打开安装包没有问过

2026-12-27 合并与上线的同意（待办 78，事件 e1805）。协调者问：「看过关键代码了，同意合并并上线吗?」owner 答：「同意」。

- 给他看的是协调者摘的一页代码，不是整个 PR。直接展开的：`infra/cfn/edge.yaml`、`infra/release-web.sh`、`infra/smoke.sh` 的全部改动，以及 `social/config.ts` 的链接配置、`years.ts`、下载地址、`i18n/detect.ts` 的语言选择。折叠起来的：手指划动、划动后点按的修复、`nav.ts`。
- 同意的范围：归档、合并 PR 25、更新 curryxu.com 的 CloudFront 配置、发布网页。不含登录服务。
- 当时的代码 `2e9a4cc`，GitHub 检查全部通过（[run 52112993154](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52112993154)，协调者回报）。
- 上面的 iPhone 等项目仍是「上线后验收」，未勾。

- 2026-12-27 21:31（北京时间）合并 PR 25（合并提交 `89d225e6`）。21:34 更新 CloudFront，只有页面函数变了，多放行 `/download`。21:43 发布网页，版本 `89d225e6`，发布工作流 `52116770856` 的线上检查全部通过。登录服务没有发布。
- owner 用 iPhone 看过线上页面，在待办 78（事件 e1835）答「都正常」。请他看的是六步：首页、更多介绍和回到顶部、切换语言并重开、下载页、登录页填到一半切换语言再登录、深色模式。他是整体回答的，没有逐步写。
- 自媒体划动、二维码和安卓真机没有验收：链接还没有填，那一排不出现。以后补链接时再做，记在待办 87。
- 2026-12-28 补记：链接已补上并发布，上面和自媒体有关的几项由 `update-social-links` 的验收接着做（见那个 change 的 verification.md）。安卓上快速划动、打开安装包两项没有问过。上面这次 12 月 27 日的回答（问题 e1826，回答 e1835）只覆盖那六步。
- 2026-12-28 再补记：owner 2026-12-28 用 iPhone Safari 补看（待办 92，问题 e2070，回答 e2075），对 4 处整体回「都正常」。和本清单有关的是首页自媒体那一排划动跟手、划完马上点一个方格第一下就打开。
- 协调者没有亲自打开过线上页面（那台电脑连不上 curryxu.com），核对的是线上入口文件名和本机用同一版本构建出来的一致。

## OpenSpec Verify

时间：2026-12-27 20:42 +0800。commit：`f4ced58`（代码到 `89c73fb`）。**新上下文，没有参与实现**，没有用子代理。只改了文档。

### 本次复跑（排在共享锁内）

| 命令（`apps/home`，另注明的除外） | 结果 |
|---|---|
| `pnpm exec vitest run` | 38 个文件、598 通过 |
| `pnpm exec playwright test` | 131 通过 |
| `pnpm typecheck`、`lint`、`format:check` | 通过 |
| `vite build`（不带任何 `VITE_*`，输出到缓存目录）+ `scripts/check-size.mjs` | 首屏 JS 118052 B（上限 153600 B）；产物里 `example.com`、`fixture-qr` 0 处 |
| `apps/web`：`vitest run src/styles` | 33 通过 |
| `bash infra/tests/run.sh` | 通过 377、失败 0 |
| `openspec validate update-home-profile --strict` | 通过 |

`make check` 整套本机没跑；PR 25 上 `39bed91` 的检查全部通过（`gh pr view 25` 核对）。

### Summary

| Dimension | Status |
|---|---|
| Completeness | 15/15 任务；ADDED / MODIFIED 18 条 requirement 都有实现；1 条 REMOVED 已确认去掉（「只有中文、不出现个人经历」）；1 条 RENAMED 行为保留 |
| Correctness | 47 个 Scenario 都有对应测试，46 个测的就是它说的事，1 个只证明了一半（W2） |
| Coherence | design.md 的决定抽查无违背；基线见下节 |

### CRITICAL

无。

### WARNING

- **W1 公开页面列了一项按 AWS 规则已经过期的认证。** `apps/home/src/features/home/content.ts` 中英文的「AWS 大数据（专项）/ AWS Big Data – Specialty」。AWS 在 2020-04 把这门考试改名为 Data Analytics – Specialty，之后考过的人拿新名字；认证有效期 3 年。所以叫旧名字的证书最晚 2023-04 失效（[改名公告](https://aws.amazon.com/blogs/big-data/highlight-the-breadth-of-your-data-and-analytics-technical-expertise-with-new-aws-certification-beta/)、[有效期](https://aws.amazon.com/blogs/training-and-certification/aws-certification-retirements-and-launches/)）。D8 记着 owner 确认过「认证八项全部有效」，与此对不上。影响 owner 本人的可信度。处理：把这一事实告诉 owner，由他决定保留、标注年份或删掉；他决定保留则不用改。其他七项的取得年份和有效期**没有证实**。
- **W2 「只有两个平台」里的「静止」没有测试。** `social.test.tsx`「只有两个平台」只断言各出现一次、没有暂停按钮；jsdom 不跑动画，端到端没有少于 4 个平台的用例。代码现在是对的（动画只挂在 `.loop .track`，少于 4 个时用 `.still`）。重现缺口：给 `.still .track` 加上动画，全部测试仍通过（按代码推断，没实际改代码试）。影响：以后回归发现不了。可不在合并前修。

### SUGGESTION

- **S1** 大数据平台一条，中文「异地的开发团队」，英文写成 onshore / offshore，读起来像跨国团队，比中文说得多。整理稿原文如此。
- **S2** 中文「Scrum Master」，英文「Certified Scrum Master」。后者是一个特定机构的证书名，请 owner 确认证书全称。
- **S3** 下载页「过期没做完的事，夜里自动挪到后面」比 App 实际简化：发布版只挪最近 7 天内的，方案练习不挪（mysecretary `backend/src/batch-compute/overdue-reschedule.ts`，tag 对应提交 `64f85aa6`）。
- **S4** 没有测试守着的小处：主页「不出现电话、住址、证件号」（本次人工读过全部文字，没有）；配置了链接时「自媒体在最近的文章之前」的顺序；英文「教育」条数；`tokens.test.ts` 的「令牌都存在」清单没加新令牌。
- **S5** 基线小偏差两处，见下节。
- **S6** `docs/baseline/arch.md` §8 仍写「合并到 main 后构建镜像……发布到生产」，`deploy.yml` 停用后已不是事实。改基线另开 PR。
- **S7** PR 25 标题还带「（进行中）」，Evidence 写着「做完后补」；另带了一处与本功能无关的 `.gitleaks.toml` 放行（另一分支的假密码），合并前在 PR 说明里写上。
- **S8** 下面「Human Acceptance」里划动和二维码那几项，首次上线做不了（链接全空，没有那一排），要等填了链接以后。

此前记录的未处理小项（超宽屏 4 或 6 个平台露空白、320px 放大字号时长平台名词中折行、另一个标签页不跟着换语言等）仍在，没有逐项复现。

### 另外几项核对

- **公开文字**：`content.ts`、下载页文字与 `.superpowers/inputs/home-content.json` 逐字比对 110 条，0 处不同；区块标题等与样图一致。没有客户名、公司名、内部项目名、邮箱、电话。图标 9 个与 Simple Icons 上游路径一致，图标说明属实。安装包地址今天实测 200、63,099,115 字节（「约 60 MB」成立）；发布说明写 Android 8.0 及以上。
- **账号与协议页**：语言状态、后退缓存、进行中请求的处理读过 diff；原有端到端全部通过。改掉的旧断言都对应本次有意改变的行为。没发现原有行为被弄坏。
- **安全**：`edge/headers.json`、`package.json`、锁文件无改动，`edge.yaml` 只加 `/download`；新标签页外链带 `rel="noopener"`（同页跳转的链接不需要）；产物没有第三方资源请求；照片只有 JFIF 段，历史里只提交过 624×624 这一版；`release-web.sh` 清空 `VITE_SOCIAL_FIXTURE`，有脚本测试。
- **上线与退回**：顺序（先 `edge.sh`，后 `release-web`）正确。中间状态：`/download` 返回 200，内容是旧页面的 React Router 默认英文出错页，没有链接指向它，其他页面不变；发布工作流先跑 `make check`，这个状态大约持续十几分钟（上一次发布作业 11 分钟）。反过来做则 `/download` 是 404，且发布后的线上检查失败。

### 没有证实

iPhone Safari、安卓真机、桌面 Safari 与 Firefox；性能分与 LCP；「我的秘书」网页版在 iPhone 上能否正常用；线上 edge 栈除本次改动外是否与 `main` 一致；S3 里 `releases/ce66e0b5/` 是否还在（没有运行 AWS 命令）。

### 上线步骤（改 AWS 或 GitHub 的每一步，Agent 执行前都要先问 owner）

1. owner 决定 W1。要改文字就先改、重新检查。
2. Agent：在本 worktree 运行 `/openspec-archive-change update-home-profile`。
3. 【GitHub】`git push origin feature/update-home-profile`（`f4ced58` 及之后的提交还没推），再 `gh pr checks 25 --watch`。
4. 【GitHub】owner 同意后：`gh pr ready 25`，`gh pr merge 25 --merge`。合并不发布。
5. 在主检出：`git switch main && git pull --ff-only origin main`。
6. 【curryxu】（IAM 用户，owner 或经同意的 Agent）：
   ```bash
   export AWS_PROFILE=<本机里 curryxu 用户的 profile 名>
   aws sts get-caller-identity --region ap-southeast-1 --query Arn --output text   # 应以 user/curryxu 结尾
   bucket="$(aws cloudformation describe-stacks --region ap-southeast-1 --stack-name curryxu-com-edge --query "Stacks[0].Outputs[?OutputKey=='WebBucketName'].OutputValue | [0]" --output text)"
   aws s3 ls "s3://$bucket/releases/ce66e0b5/"   # 只读；确认退回用的版本还在
   infra/edge.sh                                 # 应打印 AttachDomain=true 和「部署完成」
   ```
7. 【GitHub】紧接着发布静态页（AWS 侧由工作流用 OIDC 角色 `curryxu-com-ci`）。用 `release-web`，**不要用 `release-all`**（会把登录服务一起发出去）：
   ```bash
   git fetch origin
   git rev-parse --short=8 origin/main
   gh workflow run curryxu-com-release.yml --ref main -f action=release-web -f version=<上一行的输出> -f url=https://curryxu.com
   gh run list --workflow curryxu-com-release.yml --limit 1
   gh run watch <上一行的 run id> --exit-status
   ```
8. 工作流末尾自动跑 `infra/smoke.sh`，应有「通过 /download 页面」和「线上检查全部通过」。一分钟内不要重跑。
9. 退回（需要时）：
   ```bash
   gh workflow run curryxu-com-release.yml --ref main -f action=rollback-web -f version=ce66e0b5 -f url=https://curryxu.com
   ```
   `ce66e0b5` 是最后一次成功发布静态页的版本（run 51879496694）。edge 栈多一个 `/download` 不用退。

### 上线后 owner 在 iPhone 上的验收（待上线后验收）

用手机流量（公司网络可能打不开），Safari。

1. 打开 https://curryxu.com：有照片和「你好，我是 Curry」，没有「在这些平台找到我」，页面不能左右拖动。
2. 点「更多介绍」，应跳到「关于我」；滑到底点「回到顶部」。
3. 点右上角「English」，整页变英文；关掉标签页重新打开，仍是英文。再切回「中文」。
4. 点右上角菜单按钮，应有博客、我的秘书、账号，以及「下载」下的「我的秘书」；点最后这个，进下载页。
5. 下载页点「打开网页版」，登录后说一句「明天下午三点开会」，看能不能用。
6. 回 curryxu.com，菜单里进「账号」（未登录会到登录页；已登录可先退出）。邮箱填一半时切换语言，已填内容应还在；再登录一次。
7. 打开首页，菜单进「账号」页，在那里切换语言，然后用左缘右滑返回：首页应是新语言。
8. 手机改为深色模式，看首页和下载页，文字和按钮都看得清。

填了自媒体链接并再发布一次之后再做：横向划动那一排（跟手、不跳位、按钮变「继续」，没有惯性能否接受，左缘不与返回手势打架）；竖向划动页面照常滚；点方格能打开；公众号二维码在深色下能扫。安卓真机项目见下面「Human Acceptance」。

### 处理结论（2026-12-27，verify 之后；改代码的会话就是做 verify 的会话）

- **W1 已处理**：owner 在待办 78 事件 e1799 答「留着，注明年份」，并在对话里说「2019年拿的」。中文改为「AWS 大数据（专项，2019 年）」，英文改为「AWS Big Data – Specialty (2019)」（`8db03e4`）；其他七项不动。`.superpowers/inputs/home-content.json`（不进 git）同步。design.md D8 已按事实改写。
- **W2 已处理**：`social.test.tsx`「只有两个平台」补上静止断言（这一排套 `.still`，样式表里只有 `.loop` 之下的规则声明动画），不另外构建站点（`8db03e4`）。临时给 `.still .track` 加动画，2 个和 3 个平台两条都失败；临时把外层固定成 `.loop`，同样两条失败；改回后通过。
- **S1、S2 不改**：onshore / offshore 与 Certified Scrum Master 是 owner 英文简历里的原话（协调者回报）。
- **S5 已批准**：见 design.md D33。
- **S6**：另开 PR 改 arch.md §8。**S7**：PR 25 的标题和说明由协调者改。

| 命令（`apps/home`，排在共享锁内，代码 `8db03e4` 的内容） | 结果 |
|---|---|
| 改文字前 `vitest run About.test.tsx social.test.tsx` | 「中文内容」「英文内容与中文对应」2 条按预期失败（找不到带年份的文字） |
| `pnpm exec vitest run` | 38 个文件、598 通过 |
| `pnpm typecheck`、`lint`、`format:check` | 退出码 0 |
| `pnpm exec playwright test home.spec.ts no-links.spec.ts` | 40 通过（其余端到端本次没跑，交给 GitHub） |

独立评审（没参与本次改动的子代理，看 `8db03e4` 与文档改动，复跑两个测试文件 32 通过）：0 CRITICAL；1 WARNING（arch §5 那一行没同步 W2 的结论，已改）；2 SUGGESTION（去掉一处遗留加粗，已改；静止断言理论上可被 `.loop .still .track` 绕过，两个类由三元表达式互斥，且测试断言外层没有 `.loop`，不处理）。

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| design §1、§7 不自动播放 | `social.spec` 暂停、悬停、键盘、减少动态效果；基线 §1、§7 已写例外（D1） | 偏离已批准 |
| design §2 令牌、不写死值 | 两份 `tokens.test.ts`、`no-hardcoded-values.test.ts` 通过；新颜色已登记，与 `surface` / `bg` 同值 | 符合 |
| design §2.5 深浅色跟随系统 | 端到端两种外观；无手动开关 | 符合 |
| design §3 字重 400 / 600、rem | grep 全部 CSS 无其他字重；字号端到端断言 | 符合 |
| design §4 零阴影渐变 | grep 无 `box-shadow`、`gradient(`；Instagram 渐变在图标图片里（D18） | 符合 |
| design §4 容器 1200px | 滚动那一排通栏。G1 批准的 design.md（`42cfef8`）已列此项，D32 owner 看过页面 | 偏离已批准（此前记「待评审确认」，按此结清） |
| design §4 圆角 | 方格、面板、弹窗用 `radius-lg`；页眉「下载」展开框也用 `radius-lg`，基线未列这一用途 | 偏离已批准（D33，e1799，只限展开框） |
| design §5 页眉、页脚、链接、按钮 | 组件与端到端；每屏一个主按钮；基线已改导航项 | 符合 |
| design §5 图片：alt、宽高、首屏以下懒加载 | alt 齐全；尺寸由属性或 CSS 给定；自媒体图标没有 `loading="lazy"`（手机上可能在首屏以下） | 偏离已批准（D33，e1799，只限自媒体图标；补链接时改） |
| design §6、prod AC-6 空与错误状态 | 文章占位、无链接整段不显示、`ShowcaseError` | 符合（下载页分包加载失败无端到端） |
| design §7、§8 可访问性、320px、200% | axe、320px 根字号 16 / 32、焦点环、单一 h1、标题不跳级 | 符合（Chromium；iPhone Safari 待验收） |
| design §9 文案 | 读过全部文字：无感叹号、表情；中英数字间有空格 | 符合 |
| arch §4 编码 | typecheck、lint 通过；新增行无 `any`、`dangerouslySetInnerHTML`、`console.` | 符合 |
| arch §5 每个 Scenario 有测试 | 见上；W2 已在 `8db03e4` 补上。axe 放在 `apps/home/e2e/` 已在 design.md 说明 | 符合 |
| arch §6 首屏 JS ≤ 150 KB | 118052 B | 符合；Lighthouse 未测 |
| arch §7 隐私与依赖 | 无新依赖、无第三方脚本；`localStorage` 语言偏好隐私政策已写 | 符合 |
| arch §8 发布 | curryxu.com 只手动发布 | 符合 |
| prod §1 不做多语言 | 基线 §1 已修订 | 偏离已批准 |
| prod BR-9、BR-10 | 不收集访客数据；GitHub 下载是普通链接 | 符合 |
