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
