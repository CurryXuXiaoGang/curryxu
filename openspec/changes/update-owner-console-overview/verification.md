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
