# Verification

## Implementation Evidence

时间 2027-01-01，代码 commit `5b33d8ec`。G1 未经人逐个阅读（owner 要求中途不停），随 PR 一起看。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth test` | 57 个文件、1494 个用例通过 |
| `pnpm --dir apps/auth lint`（含 prettier）、`typecheck` | 通过 |
| `pnpm --dir apps/home test` | 1444 通过，1 跳过 |
| `pnpm --dir apps/home lint`、`typecheck`、`format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 125324 B，/news 151732 B（上限 153600 B） |
| `make e2e` 逐个：admin / account / home / language / no-links / routing | 25 / 24 / 49 / 9 / 2 / 4 通过 |
| `openspec validate update-owner-console-layout --strict` | 通过 |

没跑：`make check`、完整 `make e2e`（推送后由 GitHub 跑）。没验证：Firefox、WebKit、真机、人工读屏。
已知：`routes.test` 的 `/legal/terms` 英文浏览器用例在实施中失败过一次，单独跑和整套重跑都通过。

### Scenario → 测试

| 需求 | 测试 |
|---|---|
| 会话查询标出站点所有者 | `admin-access.test.ts` 同名 describe |
| 账号页给所有者一个进后台的按钮 | `account.spec.ts`「所有者点进后台」「别人」；`AccountPage.test.tsx`（停用） |
| 后台不进导航与搜索 | `admin.spec.ts`「普通用户的…」「所有者只有账号页那一个」；`AdminPage.test.tsx`（noindex） |
| 后台连不上时如实说明 | `admin.spec.ts`、`AdminPage.test.tsx` |
| 后台和主页用同一个页眉和页脚 | `admin.spec.ts` 同名与「身份确认之前与别人」；`AdminPage.test.tsx` |
| 后台铺满屏幕 | `admin.spec.ts`「后台铺满屏幕」「其他页面的宽度不变」、320px 与 200% 用例 |

### 基线自检

design.md 的 Baseline Compliance 各条：样式测试（只用令牌）、构建体积检查、E2E（320px、200%、键盘、axe、深色）通过；`OwnerGuard` 未改。唯一偏离是后台宽度超过 1200px（owner 要求，已写进设计基线）。

## OpenSpec Verify

时间 2027-01-01 23:38，commit `f498e8bb`（代码同 `5b33d8ec`），新上下文，由没有参与实现的会话核对。

| 维度 | 结果 |
|---|---|
| 完整性 | tasks 4/4；6 条需求都有实现 |
| 正确性 | 6/6 条需求、14 个场景有实现和测试 |
| 一致性 | 按 design D1–D11 实现 |

**CRITICAL**：无。

**WARNING**（1 条）
- 「后台连不上时如实说明」写的是拿不到后台接口的明确回答时 MUST NOT 有页眉。实现只在清单请求（首次打开与刷新）失败时收掉页眉；概况、用户名单、一个用户的请求失败时，身份已经确认，页眉保留，与「统计页一个站出问题」的「整页拿不到」场景和 design D3 一致。属于需求措辞比实现宽。处理：本次不改规格和代码，下次改后台时把措辞限定到清单请求。

**SUGGESTION**（2 条）
- 博客统计没接上时，概况只有三张图表卡；1280px 以上按三列排，右边一列空着。不溢出、不重叠。处理：未改。
- /admin 对别人显示的「页面不存在」比不存在的地址整体低约 12px（`globals.css` 给 `main` 的上下内距）。与 origin/main 逐像素相同，本次没有引入；/admin 本来就按需求返回 200。处理：未改。

### 证据

| 检查 | 结果 |
|---|---|
| `apps/auth` test、lint、typecheck | 57 个文件、1494 个用例通过；lint、typecheck 通过。机器很忙时有一次进程级用例超时，降低占用后整套重跑通过 |
| `apps/home` test、lint、typecheck、format:check、build | 1444 通过、1 跳过；其余通过；首屏 125324 B，/news 151732 B（上限 153600 B） |
| `make e2e E2E_ARGS="e2e/admin.spec.ts e2e/account.spec.ts --timeout=120000"` | 49 通过 |
| 源码还原到 origin/main、保留新测试（在副本里做） | 单元与组件 8 个、登录服务集成 3 个、e2e 9 个用例失败；原分支全部通过 |
| 别人看 /admin（没登录、普通用户，浅色与深色） | 回复到达前正文为空；全程没有页眉、页脚、跳到正文，`<html>` 只有 `lang`；截图与 origin/main 逐像素相同 |
| 中途丢掉会话（切标签、刷新） | 页眉、页脚、`data-page`、`data-wide` 立即撤掉 |
| 其他页面与 origin/main 对比 | 主页、新闻、下载、登录、注册、两份协议、账号页（普通用户），中英文、390/1440/1920 宽，48 张截图与 `<html>` 属性全部相同 |
| 后台版面（假数据） | 320/390/768/1024/1280/1440/1920/2560、深色、根字号 200%、数据很少：无横向溢出、裁字、重叠 |
| 键盘（390 与 1440） | Tab 顺序与画面一致；跳到正文、回到顶部留在原标签、页码和人，没有多出的焦点框 |
| 会话回复与权限 | 不是所有者时原样返回原结果对象，App 请求走匿名分支（读代码）；`OwnerGuard` 未改 |
| 公开内容 | 提交里只有测试用的假邮箱；没有账号编号、本机路径、AWS 账号号码、密钥 |

没验证：Firefox、WebKit、真机、人工读屏、线上环境；`make check` 与完整 `make e2e` 没跑（推送后由 GitHub 跑）。

## Baseline Compliance

| 基线条款 | 结果 |
|---|---|
| arch §3、§5、§6、§7 | 接口经 `lib/auth-api`；测试名含需求或场景名，不 mock 数据库；首屏体积达标；权限仍在服务端 |
| design §2 只用令牌 | 样式测试通过；`container-max-admin` 已登记 |
| design §3、§4 | 大标题与圆角的适用范围写明包含后台；容器 2400px 写明只用于后台 |
| design §6 状态 | 别人看到页面不存在；连不上有说明与重试 |
| design §7、§8 | 320px、200%、键盘、焦点、深色、axe（e2e）通过；断点用 768、1024、1280 |
| design §9 | 后台仍只做中文（原有决定），页眉固定中文 |

偏离：后台宽度超过 1200px（owner 要求，已写进设计基线 §4）。

## OpenSpec Verify（合入 main 后复核）

时间 2027-01-01，commit `4738a440`。归档前 origin/main 多了 `add-site-icon`，已合入本分支：与本次改动没有同名文件，没有冲突，`apps/auth` 未变。账号页博客那一格的图标随 main 换新，不是本次改动。

`apps/home` 的 test（1451 通过、1 跳过）、lint、typecheck、format:check、build（首屏 125322 B，/news 151729 B）通过；`e2e/admin.spec.ts`、`e2e/account.spec.ts`、`e2e/site-icon.spec.ts` 53 通过。CRITICAL：无；上一节的 WARNING 与 SUGGESTION 不变。
