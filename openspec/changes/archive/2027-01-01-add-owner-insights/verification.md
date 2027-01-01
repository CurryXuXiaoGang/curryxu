# Verification: add-owner-insights

## Implementation Evidence

时间：2027-01-01。代码头：`c278ee5`（已合入服务端分支 `62ccf4f` 和 `main` 的 `1bc2e7d`，两次合并都没有冲突）。

提交：Task 1 `f91dec7`、Task 2 `c59e058`、Task 3 `62ccf4f`（另一个会话）；Task 4 `ac2672e`、Task 6 `39612a4`、Task 5 `3022cc6`、Task 7 `37940a7`、Task 8 `7b13a39`；之后的修正 `6e4636a`、`1a6d070`、`abc0f6a`、`c278ee5`。Task 6 排在 Task 5 前面：用户页要用横条图。

### 先失败再实现（Task 4 到 8）

| Task | 写实现前的结果 |
|---|---|
| 4 | `vitest run src/styles`：4 失败、21 通过（缺 heat 令牌） |
| 6 | `vitest run src/features/admin/charts`：两个文件因模块不存在失败 |
| 5 | `src/lib/admin-api` 与两个页面用例：37 失败、15 通过 |
| 7 | 概况与名单用例：15 失败、19 通过 |
| 8 | `playwright test admin.spec.ts`：新增 5 条因假服务没有 `setStats` 失败，原有 10 条通过 |

Task 1 到 3 的失败记录在另一个会话，本会话没有看到。

### 在 `c278ee5` 上跑的

| 命令 | 结果 |
|---|---|
| apps/home `vitest run src/features/admin src/lib src/styles e2e/support --maxWorkers=2` | 18 个文件，465/465 通过 |
| apps/auth `vitest run admin owner mask-email insights-parse site-client todo-parse range migration --maxWorkers=2`（真实 PostgreSQL） | 12 个文件，355/355 通过 |
| apps/home `eslint .`、`tsc --noEmit`、`prettier --check .` | 通过 |
| `playwright test admin.spec.ts --project=chromium`（含构建与体积检查） | 16/16 通过；首屏 JS 125046 B，上限 153600 B；后台单独一块，gzip 10.91 kB |
| `openspec validate add-owner-insights --strict` | valid |

之后的 `ebe2cbc` 只改了一句说明和样例步骤：先看到两条用例失败，改后同一组页面用例 465/465、`admin.spec.ts` 16/16、lint 与类型检查通过。

整套 `make check`、`make e2e` 没在本机跑，见下一节。

### GitHub 整套检查

头 `c93a59fb`：四项检查全部通过，包括整套 `make check` 和 `make e2e`（协调者报告，本会话没有看运行记录）。tasks.md 4.2 据此勾选。

### 之后的修正：200% 字号

`ce483a83` 加了 `admin.spec.ts`「浏览器字号放大到 200%」（根字号 32px、宽 390px；概况、名单、一个用户三页不横向滚动、文字不被裁掉）。改样式前失败：一个用户页横向多出 23px，「每日 AI 新闻，另外 2 个插件」被裁。原因是说明列表的值一栏 `min-width: 12rem`，改为 `min(100%, 12rem)`。改后这一条通过，320px 与长昵称用例仍通过，lint、类型检查、prettier 通过。本机只跑了这些；这个提交没有经过 GitHub 整套检查。

### 途中发现并修掉的

- 键盘端到端用例 20 次失败 5 次：名单还没出来就按 Tab，焦点跑出页面。改成先等名单出来，之后 20/20。
- 机器忙时页面用例的第一条超时：后台页是懒加载的，用例里先载入模块。
- 假登录服务没配样例时，概况回的是待处理清单的字段；一个用户回 200 带错误正文。改成和服务端一致。

### 假登录服务与服务端逐字段核对

对照 `insights-parse.ts`、`insights.service.ts`：用临时用例把 `e2e/support/admin-stats.ts` 的样例过一遍服务端的解析器，解析结果与样例逐字段相等；页面接口外层的键名单独比对相等（1/1 通过，用例核对完删除，没有提交）。没有发现和约定不一致的字段。

### Scenario → 测试

`access`、`insights`、`users` 指 apps/auth 的 `admin-access`、`admin-insights`、`admin-users`；`list`、`one`、`ov`、`charts` 指 `UsersView`、`UserView`、`OverviewView`、`charts` 的用例；`e2e` 指 `admin.spec.ts`。

| Scenario | 测试 |
|---|---|
| 别人、所有者没过两步验证、别人带坏参数 | access |
| 遮邮箱 | apps/auth `mask-email` |
| 不给别的 | insights「响应里没有完整邮箱和约定外的字段」 |
| 注册人数 | users「总数含封禁」；insights「范围到昨天」 |
| 两个会话、没有会话 | users、insights「最近登录」；list「每一列」 |
| 第二页、超出范围的页 | users「每页 50 人」；insights「超出范围的页」 |
| 看一个人 | list「编号只在请求正文里」；e2e「只用键盘」 |
| 刷新详情 | list「带着详情标记但内存里没有编号」；e2e「刷新停在原页」 |
| 子站出错时的日志、调用前后 | insights「只读，不保存，不记录」 |
| 关掉统计的人多给了字段、页面收到多余字段 | insights「只留 usage」；one「接口多给了字段」 |
| 坏参数、账号已注销 | access「所有者…400」；insights「没有这个账号」；list「账号已经注销」 |
| 博客没接上、秘书超时、整页拿不到、一个人页面上一个站出错 | insights、`site-client`；list、one、ov 的出错用例 |
| 刷新停在原处、别处退出后切标签 | list「后台分三个标签」 |
| 主页不下载后台代码 | e2e「主页下载的脚本里没有后台和图表的代码」 |
| 换范围、连点、没有可算留存的人 | ov 同名用例 |
| 中途开始、今天刚开始 | ov「博客每天阅读从开始记的那天画起」 |
| 没有人用过、一天与全 0 | ov「没有人用过」；charts「只有一天且为 0」 |
| 键盘看格子图、展开表格 | charts；e2e「只用键盘」 |
| 名单、320px | list「每一列」；e2e「320px」「长昵称」 |
| 有记录、记录太多、后退 | one、list 同名用例；e2e「只用键盘」 |
| 名单与详情（已关闭） | list「每一列」；one「关掉使用统计」 |

## OpenSpec Verify

### 2027-01-01，commit `c93a59f`，新上下文只读子代理

按 openspec-verify-change 核对，没有跑构建和测试。结论：CRITICAL 1，WARNING 0，SUGGESTION 1。任务 10/11，14 条需求都找到实现，Scenario 都有对应测试。（归档时更正：delta 里实际是 16 条需求，报告少数了 2 条；代码评审另行覆盖了整个 diff。）

| 级别 | 内容 | 处理 |
|---|---|---|
| CRITICAL | tasks.md 4.2（`make check`、`make e2e`）未勾 | 已解决：GitHub 上 `c93a59fb` 四项全过，已勾 |
| SUGGESTION | 浏览器字号放大到 200% 没有自动化用例（design.md §10） | 已改：`ce483a83` 补用例，并修掉一处横向溢出 |

追记（归档前，本会话，不是重新运行 verify）：上表唯一的 CRITICAL 是 4.2 未勾，现已解决，未解决的 CRITICAL 为 0。核对之后改过的代码只有 200% 字号那一处样式和它的用例。

## 代码评审

2027-01-01，commit `c93a59f`，另一个新上下文只读子代理评审整个 diff，分两轮（第一轮漏看的图表、样式与测试文件在第二轮补看；`apps/auth/src/database.ts` 和 `e2e/support/admin-stats.ts` 没有单独打开）。结论：严重 0，一般 0，轻微 1，其余是注记。

| 级别 | 内容 | 处理 |
|---|---|---|
| 轻微 | 页码最大认 999999，很大的页码会让数据库白扫一段索引 | 不改：只有所有者能调，账号是百级；上限在 `apps/auth`，不在本任务可改范围 |
| 注记 | 概况数字是否放大靠「值里有没有数字」判断 | 不改：现有文案都不含数字 |
| 注记 | 时间按 `sv-SE` 输出的固定位置截取 | 不改：用例按完整字符串断言 |
| 注记 | 名单的总数和当页不在同一事务 | 不改：统计页可以接受 |
| 注记 | 链接下划线的样式检查不解析嵌套的 at-rule | 不改：现有样式没有这种写法 |

其余注记是确认做法正确。

## Baseline Compliance

核对子代理按 arch.md 与 design.md 逐项看代码；命令结果取自上面的实施证据，子代理没有重跑。

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch §2 整套检查 | GitHub 上 `c93a59fb` 四项全过 | 符合 |
| arch §3 分层、SQL 位置、个人数据按编号查 | `admin.repository.ts` | 符合 |
| arch §3 分页 `page` 与 `page_size` | 只有 `page`，固定 50 | 偏离 D14，协调者决定 |
| arch §4 日志 | `site-block.service.ts` 只记事件名、站名、原因 | 符合 |
| arch §6 首屏体积 | 125046 B，上限 153600 B | 符合 |
| arch §7 权限 | `OwnerGuard` | 符合 |
| arch §8 迁移向前兼容 | 只加索引 | 符合 |
| prod §4 BR-7 | 站长看他人使用情况 | 偏离 D15，协调者决定，待告诉 owner |
| prod BR-9 | 网址片段和日志里没有编号、邮箱 | 符合 |
| design §2.2、§2.4 令牌与对比度 | `tokens.css`、`tokens.test.ts` | 符合 |
| design §5 分页是链接 | `UsersView.tsx` | 符合 |
| design §6 加载占位 | `Delayed` | 符合 |
| design §7、§8 键盘、axe、320px | `admin.spec.ts` | 符合 |
| design §9 文案与日期 | `text.ts`、`format.ts` | 符合 |
| design §10 200% 字号 | `admin.spec.ts` 用例 | 符合（修正后） |

## Human Acceptance

待 owner 上线后验收。截图在 `.superpowers/shots/`（编的数据，不进仓库）：要我做的、概况、用户、一个人各一张手机宽和电脑宽，深色概况一张，数据很少的概况一张。
