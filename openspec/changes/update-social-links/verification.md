# Verification: update-social-links

## Implementation Evidence

时间 2026-12-28；实现提交 `9a364da`（自 `554abeb`：`6a39fe9`、`317b095`、`3dc3d99`、`edd78f2`、`f806685`、`9a364da`）。草稿 PR 29。

### 本机命令（`9a364da`）

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/home test` | 38 个文件、604 条通过 |
| `pnpm --dir apps/home typecheck`、`lint`、`format:check` | 三条都退出码 0 |
| `.sdd/scripts/check.sh` | 24 项通过、0 项失败 |
| `env -u VITE_SOCIAL_FIXTURE pnpm --dir apps/home build`（`lockf` 排队） | 通过；首屏 JS 118441 B，上限 153600 B |
| `cmp apps/home/dist/assets/wechat-qr-*.png .superpowers/inputs/wechat-qr.png` | 无差异；源码里的图片 SHA-256 为 `795657b5…e83c6` |

端到端在本机只跑了定向文件（实施子代理运行）：`social.spec.ts` 与 `home.spec.ts` 共 67 条通过（`9a364da`）；`no-links.spec.ts` 2 条通过（`6a39fe9`）。`make check` 与全部端到端按 design.md D15 在 GitHub 上跑，本机未跑。

### GitHub 检查（协调者推送并回报）

| 提交 | 结果 |
|---|---|
| `317b095`（Task 1） | 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52179501635 |
| `edd78f2`（Task 2） | 全部通过，没有重跑 |
| `9a364da`（Task 3） | 全部通过，没有重跑：https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52185271761 |

### TDD 与评审

- 每个 Task 先确认测试按预期失败再实现：Task 1 缺省配置为空；Task 2 只有中文、16px 的两条不断行用例失败；Task 3 接近前没有 `src` 与请求数为 0 两处失败。
- 每个 Task 由没参与实现的子代理评审。Task 2 第一次评审指出「字号放大」用例换成 `nowrap` 也能通过，补了 48px 的步骤（`edd78f2`）后复审通过。
- 整分支评审：没有要改的代码问题。

### Scenario → 测试覆盖

| Scenario | 测试 |
|---|---|
| 线上的自媒体账号 / 八个平台与各自的地址 | `social.test.tsx`「线上的自媒体账号 / 八个平台与各自的地址」 |
| 线上的自媒体账号 / 公众号二维码可扫 | `social.test.tsx` 两条「公众号二维码可扫」（图片哈希与尺寸、弹窗说明）；扫码待 owner 真机 |
| 名字不断行 / 窄屏中英文都不断开 | `social.spec.ts` 同名用例（320、375px × 中英文） |
| 名字不断行 / 字号放大到放不下 | `social.spec.ts` 同名用例（根字号 32px 与 48px） |
| 按需加载 / 离得远时不请求 | `social.spec.ts` 同名用例 |
| 按需加载 / 滚近后移动中的方格都有图标 | `social.test.tsx`、`social.spec.ts` 同名用例 |
| 按需加载 / 图标取不到 | `social.spec.ts` 同名用例（只核对「抖音」一个方格） |
| 自媒体入口 / 一个都没配置 | `no-links.spec.ts`「自媒体入口 / 一个都没配置」 |

### 实测：图标按需加载看起来什么样（Chromium）

- 390 宽、高 664 / 750 / 844 时这一排顶边在 625px，打开页面就在 200px 以内，图标**立即加载**，看不出按需加载。符合规格。
- 390×400（这一排在屏幕下方 225px）、图标响应延迟 300ms、直接跳到这一排：3 个图标位空着约 336ms 后补齐。
- 没有 `src` 的 `<img>` 在 Chromium 里会画破图框，打开页面时闪约 2 帧；已按 design.md D16 修掉。
- WebKit 没有安装，iPhone Safari 上的显示、划动、点按没有验证。

### 基线自检

| design.md 条款 | 依据 |
|---|---|
| 图片懒加载、尺寸由样式给定 | 按需加载用例；加载前后图标框都是 36×36 |
| 动效与可访问性不变 | `social.spec.ts`、`home.spec.ts` 原有用例通过；手势代码没有改 |
| 只引用令牌 | 新增样式只有 `display: inline-block` 与 `visibility: hidden` |
| 320px 与放大字号不横向溢出 | 不断行用例 |
| TypeScript strict、不加依赖 | `typecheck` 通过；`package.json` 与锁文件没有改动；新增行没有 `any` |
| 首屏 JS ≤ 150 KB | 构建输出 118441 B |
| 外链与同源图片，CSP 不变 | 链接用例；二维码经 `import` 打包为同源文件 |
| 避开的共用文件 | `src/app/`、`account/`、`sign-in/`、`lib/i18n/`、`site-server.ts`、`fake-auth/`、`pages.ts` 相对 `554abeb` 没有改动 |

### 和规划不一样的地方

- 多了 D16（没有 `src` 的图标隐藏）。
- `About.test.tsx` 与 `home.spec.ts` 的「英文页没有汉字」断言放过公众号名字（Agent 自定）。
- `no-links.spec.ts` 的过期注释一起改了。
- 不断行的端到端用例放在 `social.spec.ts` 末尾单独一组，多了根字号 48px 的步骤。
- `owner-checklist.md` 多了两条：关掉弹窗后这一排还能动；横屏快速滑到这一排。
- 推送和开 PR 由协调者做。
