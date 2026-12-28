# Implementation Plan: add-wechat-channels

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development。步骤用复选框记录进度。

Spec: openspec/changes/add-wechat-channels/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 首页加微信视频号、换公众号二维码图，小红书换国内版链接与英文名 `rednote`。

**Architecture:** 视频号是第二个「按钮 + 二维码弹窗」的平台。`WeChatDialog` 每个二维码平台渲染一个实例，`SocialRow` 记住打开的是哪一个。

**Tech Stack:** React 19、TypeScript、Vite、Vitest + Testing Library、Playwright。

## Global Constraints

- 「绿灯 = `make check` 通过。」（arch.md §2）。本 change 的全量检查与端到端在 GitHub 上跑（design.md D18）。
- 本机跑端到端、构建或全量检查一律排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」（docs/baseline/design.md §2.1）
- 两张图原样拷贝，不压缩、不改尺寸；链接逐字照抄 specs。
- 改动写小：PR 27、31 也改 `e2e/home.spec.ts`，不顺手整理别的行。
- 仓库公开；`.superpowers/inputs/` 里只有两张二维码图进仓库。
- 提交用 Conventional Commits：代码 feat / test。
- 推分支、开草稿 PR；检查全绿后合并并只发网页，owner 已同意（design.md D16）。

## Review Focus

1. 关掉视频号弹窗，焦点回视频号而不是公众号；反过来也一样。（Task 3 单元、端到端）
2. 从循环的重复方格点开视频号，焦点回第一份的视频号方格。（Task 3 单元）
3. 只配置视频号、没配置公众号：只出现一个方格，弹窗正常。（Task 3 单元）
4. 英文界面里 `WeChat` 与 `WeChat Channels` 前缀相同：按名字找方格的断言不能误中两个。（Task 3 端到端）
5. 图标文件名带连字符，请求过滤正则要认得，否则「离得远时不请求」成了空过。（Task 3 端到端）

## Tasks

以下路径省略前缀 `apps/home/`。`UNIT`：`pnpm --dir apps/home exec vitest run src/features/home/social/social.test.tsx`。`E2E <文件>`：`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/<文件>"`。输入图片在仓库根的 `.superpowers/inputs/`。

### Task 1: 公众号换新图

- OpenSpec tasks: 1.1
- Proves: home-page / 线上的自媒体平台 / 公众号二维码可扫
- Files: 覆盖 `src/features/home/social/wechat-qr.png`；Test `src/features/home/social/social.test.tsx`
- Interfaces: 无变化。

- [ ] RED：图片用例改名为「线上的自媒体平台 / 公众号二维码可扫：图片与 owner 给的原图一致，720×720」，哈希期望改为：
  ```ts
  'dad47e6e96cdf3501a75b47a0329504664ebe3882037621e43e6e37b181df216'
  ```
- [ ] 运行 `UNIT`，预期只有这一条失败（哈希不符）。
- [ ] GREEN：`cp .superpowers/inputs/wechat-qr.png apps/home/src/features/home/social/wechat-qr.png`
- [ ] Verify：`UNIT` 全过。
- [ ] Commit：`feat(home): 换公众号二维码图`

### Task 2: 小红书国内版链接与英文名

- OpenSpec tasks: 2.1
- Proves: home-page / 线上的自媒体平台 / 九个平台与各自的地址（链接部分）；自媒体入口 / 英文界面的平台名（`rednote`）
- Files: Modify `src/features/home/social/config.ts`、`platforms.ts`；Test `social.test.tsx`
- Interfaces: 键 `xiaohongshu` 与图标不变。

- [ ] RED：缺省配置用例的 `urls.xiaohongshu` 与英文用例的断言改为：
  ```ts
  xiaohongshu: 'https://www.xiaohongshu.com/user/profile/69168574000000003202bcc3',
  expect(screen.getByRole('link', { name: 'rednote' })).toBeInTheDocument()
  ```
- [ ] 运行 `UNIT`，预期这两个用例失败。
- [ ] GREEN：`defaults.xiaohongshu.url` 换成上面的地址；平台名 `{ zh: '小红书', en: 'rednote' }`。
- [ ] Verify：`UNIT` 全过；`git grep -nE "rednote\.com|'Xiaohongshu'" -- apps/home/src` 无输出。
- [ ] Commit：`feat(home): 小红书换国内版链接，英文名改为 rednote`

### Task 3: 视频号方格与弹窗

- OpenSpec tasks: 3.1、3.2、3.3
- Proves: 公众号二维码 / 全部场景；线上的自媒体平台 / 九个平台与各自的地址、视频号二维码可扫；自媒体入口 / 英文界面的平台名；弹窗里的公众号名字不断行 / 两个场景；关于我 / 英文内容与中文对应
- Files:
  - Create: `src/features/home/social/wechat-channels.png`、`icons/wechat-channels.svg`
  - Modify: `src/features/home/social/{platforms.ts,config.ts,SocialRow.tsx,WeChatDialog.tsx}`、`icons/README.md`、`src/lib/i18n/{zh,en}.ts`、`e2e/support/social-fixture.ts`
  - Test: `social.test.tsx`、`e2e/social.spec.ts`、`e2e/home.spec.ts`
- Interfaces:
  - `PLATFORMS['wechat-channels']`：名称 `{ zh: '微信视频号', en: 'WeChat Channels' }`，排在 `youtube` 之后、`wechat` 之前。
  - `SocialConfig`：`'wechat-channels'` 与 `wechat` 同形 `{ qr: string; handle?: string }`，两者都不在链接平台的 `Record` 里。
  - `WeChatDialog` props：`{ title: string; qr: string; alt: string; handle?: string; open: boolean; onClose: () => void }`。
  - 文案：删 `wechatTitle`；加 `wechatChannelsQrAlt`（「视频号二维码」/ `WeChat Channels QR code`）。

- [ ] 端到端 RED：
  - `social-fixture.ts`：删 `reddit`，加下面一项；注释改为「与线上是同样九个平台」。
    ```ts
    'wechat-channels': { qr: '/fixture-channels.png', handle: '小刚AI搭子' },
    ```
  - `social.spec.ts`：`NAMES` 删 `'Reddit'`，公众号前加 `'微信视频号 小刚AI搭子'`；`ICON` 正则分支加 `wechat-channels`；两处 `page.route` 改为 `**/fixture-*.png`。
  - 「图标取不到」：两个二维码项都从 `links` 排除；两个按钮回车后弹窗含名字，再按 Esc 并等弹窗隐藏（模态弹窗开着时下一个方格聚焦不了）。
  - 新用例「公众号二维码 / 视频号的弹窗」（`expectMoving` 后从暂停按钮按 8 次 Tab 到视频号方格，回车）：
    ```ts
    const popup = page.getByRole('dialog', { name: '微信视频号' })
    await expect(popup.locator('p')).toHaveText('用微信扫一扫，或在微信里搜「小刚AI搭子」')
    // img「视频号二维码」naturalWidth > 0；expectAccessible(page, '视频号弹窗')；按 Esc
    await expect(popup).toBeHidden()
    await expectFocusedFullyVisible(page, '微信视频号 小刚AI搭子')
    ```
  - 「名字不断行」：窄屏加视频号 320px 中、英两例；「字号放大到放不下」对两个平台各跑一遍。方格定位：`/^微信视频号/`、`/^WeChat Channels/`；英文公众号改为 `/^WeChat(?! Channels)/`。
  - `home.spec.ts` 键盘顺序列表：删 `'Reddit'`，公众号前加 `'微信视频号小刚AI搭子'`。
- [ ] 运行 `E2E social.spec.ts`，预期涉及视频号方格的用例失败（找不到）。
- [ ] 单元 RED（`ALL` 不改）：
  - 缺省配置用例改名「线上的自媒体平台 / 九个平台与各自的地址」，两个二维码项都从链接比较里排除，并加：
    ```ts
    expect(channels?.handle).toBe('小刚AI搭子')
    expect(channels?.qr).toBe((await import('./wechat-channels.png')).default)
    // listitem 文字在 '微信公众号小刚AI搭子' 之前多一项 '微信视频号小刚AI搭子'
    ```
  - 图片与弹窗：
    ```ts
    // 线上的自媒体平台 / 视频号二维码可扫
    // wechat-channels.png 的 SHA-256 与 [720, 720]
    'b60cf37e50e58951bbdfdd03ed0be5329f480219d84094311816dc4ec333e866'
    // open(defaults) 点开视频号
    expect(screen.getByRole('dialog', { name: '微信视频号' })).toHaveAccessibleDescription(
      '用微信扫一扫，或在微信里搜「小刚AI搭子」',
    )
    ```
    ```ts
    // 公众号二维码 / 视频号的弹窗
    const BOTH: SocialConfig = { wechat: { qr: '/qr.png' }, 'wechat-channels': { qr: '/c.png' } }
    // 点「微信视频号」：dialog 名「微信视频号」，img「视频号二维码」src '/c.png'；
    // 关闭后焦点在视频号按钮；再开关公众号，焦点在公众号按钮
    // 用 { ...ALL, 'wechat-channels': { qr: '/c.png' } }：点最后一个重复的视频号方格，
    // 关闭后焦点在第一份视频号方格
    // 只配 'wechat-channels'：一个按钮、一个 dialog；qr: '' 时两者都没有
    ```
  - 英文界面（缺省配置）：有按钮 `/^WeChat Channels/` 和 `/^WeChat(?! Channels)/`。
  - 图标：文件数 12 改 13；对比度循环的配置带上视频号。
- [ ] 运行 `UNIT`，预期新断言失败。
- [ ] GREEN：
  - `cp .superpowers/inputs/wechat-channels.png apps/home/src/features/home/social/`；`defaults` 加 `'wechat-channels': { qr, handle: '小刚AI搭子' }`。
  - `visiblePlatforms` 对两个二维码键走同一分支。
  - `SocialRow`：状态记打开中的 `PlatformId | undefined`；按 id 记第一份方格的 ref；每个有 `qr` 的平台渲染一个 `WeChatDialog`，`title={platform.name[lang]}`；关闭时清状态并对该 ref `focus({ preventScroll: true })`。
  - `icons/wechat-channels.svg`：`viewBox="-1 -1 26 26" width="36" height="36"`，内容两个元素：
    ```svg
    <circle cx="12" cy="12" r="12" fill="#FF9708"/>
    <path d="M12 12.4C10.3 9.3 8.6 6.6 7 6.6C5.5 6.6 4.9 8.9 5.2 11.8C5.5 14.8 6.4 17 7.7 17C9.1 17 10.6 15 12 12.4C13.4 15 14.9 17 16.3 17C17.6 17 18.5 14.8 18.8 11.8C19.1 8.9 18.5 6.6 17 6.6C15.4 6.6 13.7 9.3 12 12.4Z" fill="none" stroke="#FFFFFF" stroke-width="1.9" stroke-linejoin="round"/>
    ```
  - `icons/README.md` 加一段：`wechat-channels.svg` 不来自 Simple Icons（其中没有视频号），是 2026-12-28 照 owner 提供的图样在本仓库自绘，不适用上面的 CC0；图形商标归腾讯，只用来指向 owner 的视频号。
- [ ] Verify：`UNIT`、`pnpm --dir apps/home test`、`pnpm --dir apps/home typecheck`、`pnpm --dir apps/home lint`、`pnpm --dir apps/home format:check` 全过；`E2E social.spec.ts`、`E2E home.spec.ts` 通过。
- [ ] Commit：`feat(home): 自媒体入口加微信视频号`

### Task 3b: 认证清单加 Azure AI 工程师（实施中途并入）

- OpenSpec tasks: 5.1
- Proves: home-page / 关于我 / 中文内容、英文内容与中文对应
- Files: Modify `src/features/home/content.ts`；Test `src/features/home/About.test.tsx`
- Interfaces: 无变化。

- [ ] RED：认证条数 8 改 9，中英文各断言新条目紧挨在 Azure 数据基础之前。
- [ ] GREEN：中文「Azure AI 工程师（助理级）」，英文 `Azure AI Engineer Associate`，不写年份。
- [ ] Verify：`pnpm --dir apps/home exec vitest run src/features/home/About.test.tsx` 全过。
- [ ] Commit：`feat(home): 认证清单加 Azure AI 工程师`

### Task 4: 整体检查

- OpenSpec tasks: 4.1
- Proves: 全部场景在全量检查下仍成立
- Files: Create `openspec/changes/add-wechat-channels/verification.md`
- Interfaces: 无。只做验证，不写代码，所以没有 RED。

- [ ] 推 `feature/add-wechat-channels`，开草稿 PR。
- [ ] Verify：`gh pr checks` 里 `check`、`e2e`、`security`、`sdd-check` 全部 pass；命令、结果和 commit 记入 verification.md。合并与发布按 design.md 的 Migration Plan，在 verify 和归档之后做。
- [ ] Commit：`docs(spec): 记录 add-wechat-channels 的实现证据`

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | Task 1 |
| 2.1 | Task 2 |
| 3.1 | Task 3 |
| 3.2 | Task 3 |
| 3.3 | Task 3 |
| 4.1 | Task 4 |
| 5.1 | Task 3b |
