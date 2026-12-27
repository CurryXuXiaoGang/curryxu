## Context

- `apps/home` 是 Vite 静态站。`/` 固定中文；账号与协议页按浏览器语言；页眉只有站名。
- `apps/home` 与 `apps/web` 的 `tokens.css` 现在逐字节相同，`apps/home` 有测试守着；两边的令牌测试都禁止出现 `text-3xl`、`text-4xl`。
- CloudFront Function 有页面白名单，并在 `infra/cfn/edge.yaml` 内联了一份（测试比对逐字一致）。CSP 为 `img-src 'self'`、`connect-src 'self'`。
- `/api` 行为用 AllViewer 回源策略，`Accept-Language` 会到达登录服务；登录服务按它决定提示、协议和邮件的语言。
- 隐私政策已写明「网页还会用浏览器本地存储记住界面语言等偏好」，不用改。
- 固定下载地址 2026-12-27 实测返回 200，63,000,743 字节。
- 样图只是示意；样图里的「每日 AI 新闻」入口本 change 不做。

## Goals / Non-Goals

**Goals**：proposal 所列四项；导航以后加一项只改一处数据。
**Non-Goals**：读博客接口、AI 新闻、其他两个站的语言、SSR。

## Decisions

来源：「人确认」指 owner 或任务书给定。owner 2026-12-27 批准开始写代码（待办 78，事件 e1708：「可以，开始写」），其余「Agent 自定」的决定随方案一起批准。写计划时新增的决定另行注明。

- **D1 放开三条旧规定** —— 主页可放个人信息；自媒体这一排可自动滚动（带暂停按钮）；网站支持中英文 —— 来源（人确认）：协调者告知 owner 要改掉「主页不放个人信息」和「不用自动播放的动效」两条、选定方案就当他同意，他随后选了方案 B；2026-12-27 e1708 又按逐条写明的三条规定批准开工 —— 依据：偏离 docs/baseline/design.md §1「克制」、§7「动效」与 prod.md §1「不做多语言」，在同一分支改基线。
- **D2 账号与协议页面共用同一页眉** —— 备选：保留只有站名的简页眉 —— 理由：语言切换在这些页面本来就要有，提示与验证码邮件跟着同一语言；design.md §1「一致」。代价：登录页多了几个可点走的链接 —— 来源（人确认，e1708）。
- **D3 页脚** —— 版权、用户协议、隐私政策、回到顶部，用在主页与下载页。比样图多一个「回到顶部」（人确认，e1708）；不放订阅链接（本站没有订阅源）—— Agent 自定，随方案一起批准。
- **D4 令牌** —— 两份 `tokens.css` 同步新增：颜色 `bg-showcase`（浅 #FFFFFF / 深 #0F1011）；字号 `text-hero`（5.25rem）、`text-hero-phone`（2.625rem）、`text-page-title`（3.5rem）、`text-page-title-phone`（2.25rem）、`text-section-phone`（1.625rem），`-phone` 用于视口 < 768px。备选：用 `text-3xl`（测试禁止）；取消两份一致的测试；在组件里写字号（违反 §1「一致」）。理由：保留单一真源；现有页面不引用新令牌，外观不变。颜色令牌要同时登记进两份令牌测试的颜色清单，否则「深色块只改颜色令牌」会失败 —— 与样图一致为人确认，令牌名与做法 Agent 自定，随方案一起批准。
- **D5 照样图取色、圆角与下载页标题** —— 主页与下载页的底色（含页眉、页脚、展开的菜单）用 `bg-showcase`，方格与面板用 `surface-warm`、圆角 `radius-lg`；下载页 h1 用 `text-page-title`；登录、账号、协议、404 页的底色与页眉不变。同一个页眉组件按页面换底色。新颜色与现有 `surface`（浅）、`bg`（深）同值，§2.4 的对比度结论照用。—— 来源（人确认：按样图）。字重用 600（样图 700）—— Agent 自定，随方案一起批准。
- **D5a 区块标题与间距** —— 首页区块标题桌面用 `text-2xl`（32px，样图 34px，Agent 自定，随方案一起批准）；手机用 `text-section-phone`（26px，同样图）；区块间距用 `section-y-*`（Agent 自定，随方案一起批准）。
- **D6 语言状态** —— 一个全站的 provider 取代现在的两套；`localStorage` 键 `lang`，读写异常按「没选过」处理。备选：Cookie（能让 404 页跟随选择，但多一个要在隐私政策列明的 Cookie）。404 页因此仍按浏览器语言 —— Agent 自定，随方案一起批准。
- **D7 认证请求带所选语言** —— 客户端在 `/api` 请求上设 `Accept-Language`。备选：改登录服务收参数（要改接口约定）。现有客户端已按传入语言设这个头，只需传所选语言。切换时清掉已显示的提示（服务端返回的和按旧语言存下的），保留输入；协议页重新取正文。页面与邮件跟随所选语言为人确认（e1708），做法 Agent 自定，随方案一起批准。
- **D8 内容与配置** —— 中英文案放 `features/home` 内的类型化模块（英文缺键即编译失败），不进账号页字典；自媒体链接、账号名、二维码放单独一个配置文件，全部留空上线也可以 —— 区块标题、按钮、页脚等 `home-content.json` 里没有的字，取自中英文样图 —— 认证八项全部有效、全放（人确认，e1708）。配置为任务书给定，位置与补字来源 Agent 自定，随方案一起批准。
- **D9 滚动实现** —— 纯 CSS 动画加一组状态类；每半段把列表重复 ceil(12/n) 份，只有第一份可读可聚焦，其余 `aria-hidden` 且 `tabindex=-1`（仍可鼠标点击，故不用 `inert`）；平台 < 4 个时静止；速度每个方格约 5 秒；键盘聚焦时取消位移并改为可横向滚动；减少动态效果时只渲染一份。暂停状态不记忆。不引轮播库 —— 平台少于 4 个不滚动（人确认，e1708）；速度、不记忆为 Agent 自定，随方案一起批准；停法为人确认。
- **D10 图标与图片** —— 图标复制自 Simple Icons（https://github.com/simple-icons/simple-icons ，CC0-1.0；2026-12-27 实测九个文件都在，抖音用 TikTok 图标），来源与许可证写进图标目录的 README；商标权仍归各平台。X、TikTok 等深色图标另备浅色版。图片经 Vite 引入得到带哈希文件名；**`assetsInlineLimit` 设为 0**，否则小图内联成 `data:` 被 CSP 拦掉 —— Agent 自定，随方案一起批准。品牌图标自带的颜色与渐变是图片内容，不是页面样式。
- **D11 照片** —— 一次性裁成 624×624（208px 的 3 倍），从 Display P3 转 sRGB，去掉全部元数据，只提交成品；测试读文件字节守住。应用图标同样处理 —— Agent 自定，随方案一起批准。
- **D12 测试用的链接配置** —— 端到端构建时用 `VITE_SOCIAL_FIXTURE` 注入假链接；`infra/release-web.sh` 构建前清掉它，并有脚本测试。备选：配置改为运行时拉 JSON（多一个请求和闪动） —— Agent 自定，随方案一起批准。
- **D13 导航** —— 导航项是一个数组；「下载」与手机菜单用展开按钮（不用 `role=menu`），折叠断点 768px —— Agent 自定，随方案一起批准。
- **D14 能力划分** —— 页眉与语言并入 `home-page`，下载单列 `app-download` 并加进 prod.md §3 —— Agent 自定，随方案一起批准。
- **D15 合并顺序（建议）** —— 本 change 先于 `add-two-step-verification` 合入：本 change 重做页眉、路由和语言状态，对方只是在上面加页面与词条。若本 change 迟迟不能过 G1，则对方先合，本 change 合入 main 后按最新的 `sign-in-pages` 重写 delta —— Agent 自定，随方案一起批准。

- **D16 检查与发布** —— 分支推到 GitHub 跑检查，不合并、不发布，上线前再问 owner —— 来源（人确认，e1708）。
- **D17 旧语言的请求回复** —— 切换语言时还在路上的请求，其旧语言提示丢弃不显示 —— Agent 自定（写计划时新增，owner 未看过）。
- **D18 平台链接与图标** —— 链接在新标签页打开，只接受 https 地址 —— Agent 自定（写计划时新增，owner 未看过）。图标照样图：Instagram 用四色渐变（#FEC564、#F5593D、#D42B7B、#6A45D6），抖音用青 #25F4EE 与红 #FE2C55 错位叠主体（主体浅色下深、深色下白），X 主体同样随外观，其他平台用各自品牌色 —— 来源（人确认：按样图）。渐变在 SVG 图片里，是图片内容，不违反「零渐变」（D10）。
- **D19 深色下的 Instagram 图标** —— 深色外观把渐变的紫色一端从 #6A45D6 调亮为 #8A6BE8：原色对 #232427 约 2.5:1，达不到「深色下每个平台图标 ≥ 3:1」；浅色照样图不变。备选：放宽该场景 —— Agent 自定（实施时新增，owner 未看过）。
- **D20 二维码弹窗写公众号名字** —— 配置里有账号名时说明为「用微信扫一扫，或在微信里搜「<名字>」」（英文 Scan with WeChat, or search for “<名字>” in WeChat），没有时为「用微信扫一扫」（Scan with WeChat）。理由：用手机看网页的人扫不了自己的屏幕 —— 来源（协调者定，owner 未看过）。
- **D21 新标题行的行高** —— design.md 基线 §3 新增的三行标题用 `leading-tight`（1.2） —— Agent 自定（实施时新增，owner 未看过）。
- **D22 切换语言时保留什么** —— 按键名存的提示（已发送验证码、退出或注销失败、协议已更新）换成新语言继续显示；服务端文字一律丢弃，切走再切回也不复活旧请求的回复；账号页不重新查会话。新词条英文 `Links`（入口）。—— Agent 自定（实施时新增，owner 未看过）。

### 以后怎么接「最近的文章」（本次只记录）

本次改版仍不请求博客，只显示「文章即将上线」。下面是博客公开读接口（blog 仓库的 `add-post-reading`，owner 尚未审）现在这一版的记录。

1. 状态：**以博客上线时的接口为准**。
2. 请求：打开首页时由浏览器请求 `GET https://blog.curryxu.com/api/v1/posts?page_size=3`。地址不带结尾斜杠，`credentials` 用 `omit`，不加任何自定义请求头（否则触发预检而失败）；D7 给本站 `/api` 请求加的 `Accept-Language` 不用在这个请求上。
3. 返回：`{items:[{slug,title,summary,coverImageUrl,url,publishedAt,updatedAt,readingMinutes}],page,pageSize,total}`。`url` 是完整网址，直接当链接；`coverImageUrl` 这一期都是 `null`；时间是 UTC，按 `Asia/Shanghai` 展示；没有文章时 `items` 是空数组。
4. 缓存：响应是 `no-cache` 加 ETag，文章下线后首页下次打开就没有了；结果不另外存到浏览器里。
5. CSP：`connect-src` 加 `https://blog.curryxu.com`，三处同步：`headers.json`、`viewer-request.js`、`edge.yaml`。`img-src` 等博客有封面图时再加。
6. 本地联调：博客侧设 `CORS_ALLOW_ORIGIN=http://localhost:5174`，主页请求 `http://localhost:8000/api/v1/posts?page_size=3`。
7. 显示：超过 1 秒显示骨架屏；失败就地提示加重试；没有文章时沿用现在的占位。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| design.md §1「克制」、§7「不自动播放」 | 仅这一排滚动，可暂停、悬停与聚焦即停、尊重减少动态效果 | **偏离**，D1；改基线 |
| design.md §1「每屏一个主要动作」 | 首屏只有「更多介绍」是主按钮；下载页只有下载按钮 | 否 |
| design.md §2.1–§2.4 令牌与对比度 | 只用令牌；新增一个颜色、五个字号令牌并登记 | **改基线**，D4 |
| design.md §3 字号与字重 | 字重 600；按 D5、D5a | 改基线：加首页大标题、下载页标题两行；首页区块标题用 `text-2xl`，手机 26px |
| design.md §4 容器 1200px、零阴影渐变 | 正文在容器内 | **偏离**：滚动条通栏（样图如此），Agent 自定 |
| design.md §4 圆角 | 首页与下载页的方格、面板用 `radius-lg` | **改基线**：§4 现写 `radius-lg` 用于对话框，加上这一用途 |
| design.md §5 顶部导航、页脚 | 项目为博客、我的秘书、下载、账号、语言 | **改基线**：§5 现列的是博客的导航项；页脚见 D3 |
| design.md §6、prod.md AC-6 | 文章占位、自媒体全空不显示；下载页无异步状态；404 不变 | 否 |
| design.md §7 可访问性、§8 响应式 | 见各 Scenario；对话框与菜单可键盘操作 | 否（自动播放见上） |
| design.md §9 文案 | 「安装包」等照 owner 文案 | **改基线**：§9 语言一句 |
| prod.md §1 与「已确认的默认值」不做多语言 | — | **偏离并改基线**（owner 要求全站切换） |
| prod.md §3 能力地图 | 登记 `app-download`，改 `home-page` 说明 | 改基线 |
| prod.md BR-9 | 不收集访客数据；公开的是 owner 本人资料 | 否 |
| prod.md BR-10 | GitHub 下载是普通链接 | 否；AC-3 不适用（本站不调用它，失败由浏览器呈现） |
| prod.md AC-1、AC-2、AC-4、AC-5 | 不展示文章，无登录功能、成本与个人数据 | 不适用 |
| arch.md §1、§3 栈与分层 | Vite + React Router，`app / features / components / lib / styles` | 否 |
| arch.md §2、§5 绿灯与测试分层 | 见 Test Strategy | 否；axe 一行写的是 `apps/web/e2e/`，本站照现状放 `apps/home/e2e/` |
| arch.md §4 | strict、无 `any`、无新的 `dangerouslySetInnerHTML` | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 构建检查；下载页按需加载 | 否 |
| arch.md §7 隐私与依赖 | 无第三方脚本、无新依赖；图标许可见 D10 | 否 |
| arch.md §8 发布 | owner 手动发布；见 Migration Plan | 否 |

现有规格的冲突：`home-page`「主页内容与入口」「地址可直接打开」「外观与小屏可访问」、`sign-in-pages`「页面语言跟随浏览器」已写 delta。`site-shell` 管的是博客外壳，不改；`curryxu-com-deployment` 的要求不变。

## Risks / Trade-offs

- 页面内容靠脚本渲染，搜索引擎未必收录完整；不做 SSR（arch.md §1）。
- 经历与认证是公开事实声明，过期认证会误导读者 → 见 Open Questions。
- 安装包大小「约 60 MB」写死在文案里，版本变化后可能不准；固定地址依赖对方仓库的发布都带同名文件，且仓库公开。
- `fetch` 设 `Accept-Language` 在个别旧浏览器可能被忽略 → 端到端检查实际请求头。
- change 偏大（三个能力、15 条任务，卡在 sdd-standard §2 上限）；如果 plan 超过 10 个 Task，先拆出下载页。

## Migration Plan

1. 照常合并；owner 更新 curryxu.com 边缘栈（函数白名单加 `/download`），再手动发布静态页。顺序不能反，否则 `/download` 404；先更新边缘栈只会让 `/download` 暂时显示主页外壳。
2. 回滚：静态页按版本回滚即可；边缘栈多一个白名单项无害。
3. 没有 URL 删改，无需 301。

## Test Strategy

| 层 | 证明的 Scenario |
|---|---|
| Vitest 单元 | 年限两个边界；语言判定与存储异常；配置过滤与顺序 |
| Vitest 组件 | 个人介绍、页脚、占位、关于我两种语言；自媒体显示规则、重复份的属性；二维码弹窗；导航与下载展开；下载页两个链接；切换语言时保留输入、清提示、协议重取；登录请求头 |
| 边缘与令牌测试 | `/download` 改写、白名单与路由一致；两份 `tokens.css` 一致、新令牌取值；照片与图标无元数据 |
| infra 脚本测试 | 发布构建不带 `VITE_SOCIAL_FIXTURE` |
| Playwright（含 axe） | 地址状态码；两种外观与图标对比；320px 与 200% 字号；暂停、悬停、键盘、减少动态效果（这几项 jsdom 证明不了）；手机菜单；切换并记住；不发 `/api` 与博客请求 |

绿灯：`make check`；端到端：`make e2e E2E_APP=home`。

## Open Questions

- 各平台链接、账号名、公众号二维码图片（owner）。不影响开工：没给的不显示。
- arch.md §6 的性能分、LCP 等无本站的自动检查（基线未接 Lighthouse CI）。
