# Verification: add-wechat-channels

## Implementation Evidence

时间：2026-12-28。代码最后一个提交 `1eb716d`，本机结果在 `5651b56`（其后只有文档）上取得。本机只跑定向检查（design.md D18），全量检查与整套端到端在 GitHub 上跑。

### 本机

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 44 个文件、830 条通过 |
| `pnpm --dir apps/home typecheck` / `lint` / `format:check` | 通过 |
| `pnpm --dir apps/home build` | 通过；首屏 JS 127612 B，上限 153600 B（改动前 `b5e0a9a` 为 127456 B，多 156 B） |
| `make e2e E2E_APP=home E2E_ARGS="e2e/social.spec.ts e2e/home.spec.ts"` | 82 条通过 |
| `openspec validate add-wechat-channels --strict` | 通过（认证清单并入后） |

端到端、构建和单元测试用 `lockf -k -t 3600 /tmp/curryxu-full-check.lock` 排队。

### TDD

每个 Task 先看到失败再实现：公众号图哈希 1 条失败；小红书链接与英文名 2 条失败；视频号端到端 16 条、单元 7 条失败；认证清单 2 条失败（条数 8 对 9）。认证清单的「紧挨着」断言没有单独见过失败（先停在条数断言上），评审按代码确认放错位置会失败。

### 评审

每个 Task 由没参与实现的子 Agent 评审，之后整个分支再评审一次。

- Task 3：视频号缺 375px 不断行用例（规格点名，plan 只写了 320），`aabb4b1` 补上并复审通过。
- 整个分支：视频号图标与 owner 原图不像（plan 给的路径像「∞」），`1eb716d` 重画并复审通过。
- 留着没改的小项：`social.test.tsx` 里「英文界面的平台名」新用例只查两个微信按钮（`rednote` 与顺序由相邻用例覆盖）；只配视频号的用例断言绕弯、没打开弹窗；`social.module.css`、`About.test.tsx`、`home.spec.ts` 里几处注释只提公众号；CSP 端到端只打开公众号弹窗。

### 和规划不一样的地方

- 图标路径与线宽按 owner 原图重画，不用 plan 里的路径；圆、颜色、`viewBox` 不变。
- `e2e/home.spec.ts` 图标颜色断言放宽到接受 `fill="none"` 加十六进制 `stroke`。
- 不断行端到端多了视频号 375px。
- 中途并入认证清单一项（design.md D19、D20，tasks 5.1）。

### Scenario → 测试

| Scenario | 测试 |
|---|---|
| 自媒体入口 / 只显示配置了的平台、一个都没配置 | `social.test.tsx` 同名；`no-links.spec.ts` |
| 自媒体入口 / 英文界面的平台名 | `social.test.tsx`「英文界面的平台名」两处 |
| 公众号二维码 / 打开与关闭、说明里带名字、没有名字、没有二维码 | `social.test.tsx`、`social.spec.ts` 同名 |
| 公众号二维码 / 视频号的弹窗 | `social.test.tsx`、`social.spec.ts` 同名 |
| 线上的自媒体平台 / 九个平台与各自的地址 | `social.test.tsx` 同名 |
| 线上的自媒体平台 / 两个二维码可扫 | `social.test.tsx` 核对 SHA-256 与 720×720；扫码见 Human Acceptance |
| 弹窗里的公众号名字不断行 / 两个场景 | `social.spec.ts`：两个弹窗 320px、375px 中英文，及放大字号 |
| 关于我 / 中文内容、英文内容与中文对应 | `About.test.tsx` |

### 基线自检（按 design.md 的 Baseline Compliance）

| 条款 | 依据 | 结论 |
|---|---|---|
| design.md §1、§7 动效与可访问性 | 端到端的键盘、减少动态效果、axe 用例通过 | 符合 |
| design.md §2 令牌 | 样式表未改 | 符合 |
| design.md §5 图片 | 「图标按需加载」端到端通过 | 符合 |
| design.md §8 320px | 不断行与不溢出用例通过 | 符合 |
| design.md §9 文案 | 新文案中英文成对 | 符合 |
| arch.md §2 绿灯 | 本机定向检查通过；`make check` 见下方 GitHub | 待 GitHub |
| arch.md §4 TypeScript / React | `typecheck`、`lint` 通过；没加依赖 | 符合 |
| arch.md §6 首屏 JS | 127612 B ≤ 153600 B | 符合 |
| arch.md §7 隐私 | 同源图片；两张 PNG 只有图像数据块 | 符合 |
| arch.md §8 发布与回滚 | 尚未发布 | 不适用 |

### 页面截图

`.superpowers/screenshots/`（不进 git）：390 与 1280，中英文。`row-*` 与 `row-end-*`（这一排的开头与末尾，浅深色）、`dialog-channels-*`、`dialog-wechat-*`（中文浅深、英文浅色）、`certs-*`、`icon-compare.png`。图标为 36×36，与相邻图标一致。手机上英文 `WeChat Channels` 折成两行，没有溢出。

### GitHub

待推送后补。

## Human Acceptance

待上线后按 `owner-checklist.md`。
