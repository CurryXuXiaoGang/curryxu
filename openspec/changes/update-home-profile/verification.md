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

10 个 Task 各有独立评审并通过；整分支终审（ca3fa4e..e268800）结论为「修完可合并」，无 Critical；两条 Important：后退缓存恢复时语言不更新（020bfea 修复，复审通过），合并会触发博客发布（写入 design.md Migration Plan）。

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

2026-12-27 owner 看过 c84ecf4 的截图并同意（待办 78，事件 e1789；范围见 design.md D32）。上线后仍需人工验收：

- [ ] iPhone Safari：横向划动自媒体一排，跟手、不跳位、按钮变「继续」；没有惯性是否可接受；屏幕左缘划动不与返回手势打架
- [ ] 安卓真机：快速划一下自媒体那一排后马上点，第一下就打开；很短的轻弹后再点也一样
- [ ] iPhone Safari：竖向划动页面照常滚动；点按方格打开链接或二维码，关掉二维码后这一排位置不变
- [ ] iPhone Safari：点「继续」从停住处接着移动；切换语言后按后退，页面是新语言
- [ ] 拿到真实二维码后：深色下能扫
- [ ] 线上 `/download` 返回 200，安装包能下载
