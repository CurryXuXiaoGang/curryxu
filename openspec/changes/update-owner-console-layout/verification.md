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
