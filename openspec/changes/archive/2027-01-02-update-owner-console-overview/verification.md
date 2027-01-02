# Verification

## Implementation Evidence

时间 2027-01-02，代码 commit `f070c7ae`，基线与约定 commit `ccaf6797`。G1 未经人逐个阅读（owner 要求中途不停），随 PR 一起看。按派工要求本会话自己实施，没开子代理（design D13）。

| 命令 | 结果 |
|---|---|
| 实现前的后台组件测试 | 49 个失败、63 个通过（失败在缺新页面） |
| 实现前的 `tokens.test.ts` | 4 个失败（缺 `border-warm` 与对比度组合） |
| `pnpm --dir apps/home test` | 59 个文件通过、1 个跳过；1476 通过、1 跳过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 125431 B，/news 151838 B（上限 153600 B） |
| `make e2e E2E_ARGS="e2e/admin.spec.ts e2e/account.spec.ts e2e/site-icon.spec.ts"` | 56 通过 |
| `openspec validate update-owner-console-overview --strict` | 通过 |

没跑：`make check`、完整 `make e2e`（推送后由 GitHub 跑）。没验证：Firefox、WebKit、真机、人工读屏、线上环境。
TDD 的例外：组件和样式测试先写先看红；E2E 是实现以后改和补的，没有看过它们在旧实现上失败。

### Scenario → 测试

组件测试在 `apps/home/src/features/admin/`，E2E 是 `apps/home/e2e/admin.spec.ts`。

| 需求 | 测试 |
|---|---|
| 总览的大标题直接说结论 | `AdminPage.test.tsx` 同名 describe |
| 总览里两个站各占一块 | `AdminPage.test.tsx` 同名 describe |
| 没有数的图合成说明卡 | `OverviewView.test.tsx` 同名 describe；E2E「各种缺法每一行都排满」 |
| 总览列出等待处理的事 | `AdminPage.test.tsx` 同名 describe 与「在用户页看件数」 |
| 处理事项在原站完成 | `AdminPage.test.tsx` 同名 describe |
| 一个站出问题只影响它那一块 | `AdminPage.test.tsx` 同名 describe |
| 后台连不上时如实说明 | `AdminPage.test.tsx` 同名；`OverviewView.test.tsx`「整页拿不到」；E2E 同名 |
| 后台分两个标签 | `AdminPage.test.tsx` 同名；`OverviewView.test.tsx`「统计先发现退出」；E2E「主页下载的脚本里没有后台和图表的代码」 |
| 总览给出全体数字 | `OverviewView.test.tsx` 同名；E2E「总览不等统计」 |
| 博客每天阅读从开始记的那天画起 | `OverviewView.test.tsx` 同名 |
| 图表在数据很少时照样看得懂 | `OverviewView.test.tsx`「没有人用过」；`charts/charts.test.tsx`（一天与全 0） |
| 统计页一个站出问题只影响它那一部分 | `OverviewView.test.tsx` 同名；`UsersView.test.tsx`（一个人的页面） |
| 用户页列出每个人的概要 | `UsersView.test.tsx`；E2E 320px |
| 后台铺满屏幕 | E2E「后台铺满屏幕」、320px、200% |

### 基线自检

design.md 的 Baseline Compliance 各条：样式测试（只用令牌、对比度）、构建体积检查、E2E（320px、200%、键盘、焦点、axe、深色、手机 44px）通过；接口、登录服务、页眉页脚未改。

### 截图

13 张，在 `.superpowers/shots/`（不提交，假数据），与样图图 2 到图 5 对过。

## 评审后的修改

时间 2027-01-02，代码 commit `7c7bf584`。协调会话看过代码和截图后提了四处：底部说明的 `.box` 样式删丢了（另有一个样式表里没有的 `.usage`）、两块的空说明不在同一高度、手机上日期从中间断开、一站或两站没读到时的标题措辞。

先看红：类名测试缺 `.box`、`.usage`；两块说明上边差 28px；390px 和 320px 下日期被拆开；三个标题用例找不到新标题。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run src/features/admin src/styles` | 9 个文件、150 个用例通过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 125431 B，/news 151840 B（上限 153600 B） |
| `make e2e E2E_ARGS="e2e/admin.spec.ts"` | 30 通过 |
| `openspec validate update-owner-console-overview --strict` | 通过 |

只跑了和改动有关的测试：没重跑整套单元测试、account 与 site-icon 的 E2E。

新增测试：`src/styles/class-names.test.ts`（后台和图表组件用到的类名都在样式表里）；E2E「两个站的空块…两块一样高」「手机上清单里的日期和时分不拆开」。

截图重拍了 1440-overview-blog-not-ready、1440-overview-secretary-unavailable、390-overview-some、1440-users、1440-user（另有 390 与深色的 blog-not-ready 两张，因为标题变了）。

## OpenSpec Verify

时间 2027-01-02，代码 commit `4d7f85b0`，新上下文（没有参与实现）。结论：CRITICAL 0、WARNING 2、SUGGESTION 6。

| 维度 | 结果 |
|---|---|
| Completeness | 任务 4/4；ADDED 3、MODIFIED 11 条需求都找到实现；RENAMED 3 条行为都在 |
| Correctness | 各场景有实现和测试；状态组合逐一实际打开过 |
| Coherence | design D1–D12、D16 与代码一致 |

### CRITICAL

无。

### WARNING

1. 清单条目和 owner 同意的图不一样：类型标签写「插件上架 / 博客文章 / 博客笔名」（图里是「新插件 / 新文章 / 修改 / 笔名」），新旧写进后面一句；时间带年份、写「提交」（图里是「01-02 09:12 送审」）；标签底色按 D6 改过。手机和放大字号时这一句多折一行，比图差一点。D6 只记了底色。处理：交协调者决定。已改（`4a91cf93`）：标签和后半句照图 3、图 5，今年的时间不写年份；标签底色仍按 D6。
2. 手机上五个「看表格」只有 24px 高（390px 实测），不到 44px。`charts.module.css` 本次没改，是原有的；E2E 的 44px 断言没有包含 `summary`。处理：交协调者决定。已改（`4a91cf93`）：宽度小于 768px 时 `summary` 至少 44px 高，E2E 的 44px 断言加上了 `summary`。

### SUGGESTION

1. 字号放大到 200%、宽 1024px 时四张数字卡排成 3+1，第二行右边空出一大块。各种缺数组合都一样，和缺数无关，`.kpis` 的写法是原有的。
2. 点「重试」仍然失败时画面和焦点都不变，读屏听不到任何结果。
3. 有站没读到时，用户页的「总览 N」不说明少算了一个站；两个站都没读到时没有角标，和没事时一样（符合规格）。
4. 后退到更早的一条详情历史记录时，显示的是最后点开的那个人（页眉写着是谁）。origin/main 就是这样。
5. 别人打开 /admin 的「页面不存在」和边缘生成的 404 页版式不同（标题位置不一样）；文字、链接、标题、`<html>` 属性和看上去的底色一样。origin/main 一样，本次没有引入。
6. 规格名「统计页一个站出问题……」里的「统计页」已经没有了；秘书没接上或读不出来时仍给两个链接，场景只写了「两站都接上」。

### 和同意的图逐项对照

| 项 | 结果 |
|---|---|
| 标题、小字、切换和刷新的位置、两块各半、图标、状态、件数、链接 | 一样 |
| 使用情况、说明卡、用户页、手机的上下顺序 | 一样 |
| 清单条目 | 见 WARNING 1 |
| 博客清单下多一句「评论开放以后也列在这里」，有事时两块因此高一些 | 规格要求，差别很小 |
| 「刷新」和切换项左右内边距比图窄（刷新约 64px，图里约 80px） | 略有差别，不影响使用 |
| 还没接上、读不出来的样子 | 图里没画；实现各有图标、结论和说明 |

### 跑过的命令

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 60 个文件通过、1 个跳过；1489 通过、1 跳过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check`、`build` | 通过；首屏 125431 B，/news 151840 B（上限 153600 B） |
| `make e2e E2E_ARGS="e2e/admin.spec.ts"` | 30 通过 |
| 实现文件还原到 origin/main 后跑单元测试 | 52 个失败、1437 通过 |
| 同上，跑 admin E2E | 16 个失败、14 通过；恢复后工作区干净 |
| 临时 Playwright 脚本（假数据，用完已删） | 见下 |

临时脚本查过：两个站四种情况的 16 种组合加评论数两种；8 种缺数组合在 320 到 2560px 八个宽度、根字号 16px 和 32px（除 SUGGESTION 1 外没有横向滚动、出界、重叠、空列）；深色；键盘从头到尾；四个接口分别回 404 和 403，以及旧回复后到；连点刷新和范围、后退、从别的页面后退回来、重试后的焦点；网址、历史记录和浏览器存储里没有账号编号；主页、新闻、下载、登录、注册、协议、隐私、账号页和 origin/main 的构建逐像素比，只有个别像素差 1/255（同一份构建跑两次也有）。

没有验证：Firefox、WebKit、真机、人工读屏、浏览器自带的缩放（用根字号代替）、线上环境、`make check` 和完整 `make e2e`、account 与 site-icon 的 E2E。博客仓库只看到 main 还没有这个接口、规划里笔名部分先为空，没有联调。

## Baseline Compliance

| 基线条款 | 核对 | 结果 |
|---|---|---|
| arch §3、§5 分层与测试 | 接口仍经 `lib/admin-api`；单元测试、lint、类型检查、格式 | 符合 |
| arch §6 首屏预算、后台懒加载 | 构建检查；E2E「主页下载的脚本里没有后台和图表的代码」 | 符合 |
| arch §7 权限在服务端 | 改动只在 `apps/home` 和文档 | 符合 |
| design §2 只用令牌、对比度 | 样式测试；`border-warm` 已登记 | 符合 |
| design §3、§4、§5 字号、圆角、分段切换 | 对照代码 | 一致 |
| design §7、§8 键盘、焦点、320px、200%、深色、axe | E2E 和临时脚本 | 符合，例外见 SUGGESTION 1、2 |
| design §8 手机上点击目标 44px | 390px 实测 | `summary` 例外，见 WARNING 2 |
| 数据约定 §1.3 与字段 | 看 diff | 只改文字，字段没变 |
| 公开内容 | 查新增行和提交信息 | 没有账号编号、本机路径、账号号码、真实邮箱、密钥 |

## 核对后照图的修改

时间 2027-01-02，代码 commit `4a91cf93`。协调会话要求照 owner 同意的图改：清单条目的写法、手机上「看表格」的高度、电脑上「刷新」的左右内边距（`space-6`）。

先看红：清单的 4 个组件用例失败（旧写法）；E2E 的 44px 用例列出五个「看表格」。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home exec vitest run src/features/admin src/styles` | 9 个文件、152 个用例通过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 125432 B，/news 151841 B（上限 153600 B） |
| `make e2e E2E_ARGS="e2e/admin.spec.ts"` | 30 通过 |

只跑了和改动有关的测试：没重跑整套单元测试、account 与 site-icon 的 E2E。本节的改动没有再做独立核对。

截图重拍了 1440-overview-some、1440-dark-overview-some、390-overview-some、1440-overview-blog-not-ready-with-items（浏览器时间固定在 2027-01-02），与图 3、图 5 并排看过：清单条目文字一致；仍有的差别是标签底色（D6）和规格要求的「评论开放以后也列在这里」。
