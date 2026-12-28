# Implementation Plan: update-social-links

Spec: openspec/changes/update-social-links/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 首页自媒体一排上线 8 个账号，图标滑到附近才加载，弹窗里的公众号名字不断行。

**Architecture:** 账号只改缺省配置。懒加载由 `SocialRow` 用一个观察整个区块的 `IntersectionObserver` 决定。不断行是把弹窗句子里带引号的名字单独包一层。

## Global Constraints

- 「绿灯 = `make check` 通过。」（arch.md §2）。本 change 的全量检查与端到端在 GitHub 上跑（design.md D15）。
- 本机跑端到端、构建或全量检查一律排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。
- 不改 `apps/home/e2e/support/site-server.ts` 和 `apps/home/e2e/support/fake-auth/`。
- 「测试名包含 Requirement 或 Scenario 的名称。」（arch.md §5）
- 「`strict` 打开；禁止 `any`」「注释只写「为什么」」（arch.md §4）。不加依赖。
- 「组件里**禁止写死**色值、字号、间距、圆角，只能引用令牌。」（docs/baseline/design.md §2.1）
- 链接逐字照抄 specs 的场景；二维码图片原样拷贝，不压缩、不改尺寸。
- 提交用 Conventional Commits：代码 feat / test。
- 推分支和开草稿 PR 已批准；合并和发布要再问 owner。

## Review Focus

1. 观察器一次回调带多条记录、只有其中一条相交：图标应当加载。（Task 3 单元）
2. 减少动态效果时：同样先不加载、接近后加载。（Task 3 单元）
3. 浏览器没有 `IntersectionObserver`：图标直接加载，不能永远空着。（Task 3 单元）
4. 公众号名字含 `$&` 一类字符：原样显示。（Task 2 单元）
5. 一打开这一排就在屏幕里（高屏幕）：不滚动也有图标。（Task 3 端到端）

## Tasks

以下路径省略前缀 `apps/home/`。单元测试命令记作 `UNIT`：`pnpm --dir apps/home exec vitest run src/features/home/social/social.test.tsx`。端到端命令记作 `E2E <文件>`：`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/<文件>"`。

### Task 1: 线上账号与二维码

- OpenSpec tasks: 1.1、1.2、1.3
- Proves: home-page / 线上的自媒体账号 / 两个场景；自媒体入口 / 一个都没配置
- Files:
  - Create: `src/features/home/social/wechat-qr.png`（从仓库根的 `.superpowers/inputs/wechat-qr.png` 拷贝）
  - Modify: `src/features/home/social/config.ts`、`e2e/support/global-setup.ts`、`e2e/support/no-links-dist.ts`
  - Test: `src/features/home/social/social.test.tsx`
- Interfaces: Produces `defaults: SocialConfig`，含 7 个 `{ url }` 和 `wechat: { qr, handle: '小刚AI搭子' }`（`qr` 为 `import` 得到的地址），没有 `reddit`。

- [ ] RED：把「仓库里的缺省配置是空的」换成「线上的自媒体账号 / 八个平台与各自的地址」，`VITE_SOCIAL_FIXTURE` 设为空串后读模块，断言：
  - `socialConfig` 是 `defaults`；
  - 除 `wechat` 外的 `{ id: url }` `toEqual` specs 场景里的 7 个地址（不比较 `handle`）；
  - `defaults.wechat.handle === '小刚AI搭子'`，`defaults.wechat.qr` 非空；
  - `open(defaults)` 后 `listitem` 依次为 抖音、小红书、Facebook、Instagram、Telegram、X、YouTube、微信公众号小刚AI搭子，链接的 `href` 依次等于上述地址。
- [ ] RED：在「公众号二维码」分组加两条：`open(defaults)` 点开弹窗，可访问描述为「用微信扫一扫，或在微信里搜「小刚AI搭子」」；「公众号二维码可扫」读 `wechat-qr.png`，SHA-256 为 `795657b53cb4f041597b1344a2fd0b4f272cdd3075956a66e87d7d76af1e83c6`，IHDR 宽高 720×720。
- [ ] 运行 `UNIT`，预期新用例失败：缺省配置为空、图片文件不存在。
- [ ] GREEN：拷图片，填 `defaults`；`global-setup.ts` 第二次构建传 `'{}'`，两个文件的注释改为「一个都没配置的构建」。
- [ ] Verify：`UNIT` 与 `pnpm --dir apps/home test` 全过；`E2E no-links.spec.ts` 通过；`env -u VITE_SOCIAL_FIXTURE lockf -k -t 3600 /tmp/curryxu-full-check.lock pnpm --dir apps/home build` 后，`cmp apps/home/dist/assets/wechat-qr-*.png .superpowers/inputs/wechat-qr.png` 无输出。
- [ ] Commit：`feat(home): 自媒体入口填上 owner 的账号与公众号二维码`

### Task 2: 名字不断行

- OpenSpec tasks: 3.1、3.2
- Proves: home-page / 弹窗里的公众号名字不断行 / 两个场景
- Files:
  - Modify: `src/features/home/social/WeChatDialog.tsx`、`social.module.css`、`e2e/support/social-fixture.ts`
  - Test: `e2e/social.spec.ts`、`e2e/home.spec.ts`、`src/features/home/social/social.test.tsx`
- Interfaces: Consumes `t.wechatScanOrSearch`（中文用「」、英文用“”包着 `{name}`，文案不改）。Produces 样式类 `.hintName { display: inline-block; }`。

- [ ] 假配置改为 `wechat: { qr: '/fixture-qr.png', handle: '小刚AI搭子' }`，同步断言：
  - `social.spec.ts` 的 `NAMES` 末项和两处 `expectFocusedFullyVisible` 用「微信公众号 小刚AI搭子」；
  - `toHaveAccessibleDescription('用微信扫一扫')` 改为弹窗里 `p` 的 `toHaveText('用微信扫一扫，或在微信里搜「小刚AI搭子」')`；
  - `home.spec.ts` 键盘顺序列表末个平台改为「微信公众号小刚AI搭子」。
- [ ] RED：在 `social.spec.ts`「公众号二维码」里加用例。
  - 「弹窗里的公众号名字不断行 / 窄屏中英文都不断开」：宽 320、375 × 中文、英文（英文先点页眉 `English` 再开弹窗）。用 `Range` 选中 `p` 内从左引号到右引号的文字（不依赖有没有 `span`），`getBoundingClientRect().height <= 2 * 字号`；弹窗 `scrollWidth - clientWidth <= 0`。
  - 「弹窗里的公众号名字不断行 / 字号放大到放不下」：宽 320、根字号 32px，弹窗无横向滚动，`p` 的文字含「小刚AI搭子」。
- [ ] 运行 `E2E social.spec.ts`：预期只有中文、16px 的不断行用例失败（高度为两行）；英文和 32px 本来就过。
- [ ] 单元加一条「公众号二维码 / 说明里带公众号名字：特殊字符原样显示」：`handle: '$&号'`，描述含「$&号」。
- [ ] GREEN：按 `/([「“]\{name\}[」”])/` 把句子拆成三段，中段用函数式 `replace` 填名字，包 `<span className={styles.hintName}>`；没有名字时不变。
- [ ] Verify：`UNIT` 全过（含原有中英文说明用例）；`E2E social.spec.ts`、`E2E home.spec.ts` 通过。
- [ ] Commit：`feat(home): 公众号弹窗里的名字不断行`

### Task 3: 图标按需加载

- OpenSpec tasks: 2.1、2.2
- Proves: home-page / 自媒体图标按需加载 / 三个场景
- Files:
  - Modify: `src/features/home/social/SocialRow.tsx`
  - Test: `src/features/home/social/social.test.tsx`、`e2e/social.spec.ts`、`e2e/home.spec.ts`
- Interfaces: `TileContent({ platform, load }: { platform: VisiblePlatform; load: boolean })`。`load` 为假时 `<img>` 没有 `src`、不渲染 `<source>`。`SocialRow` 里状态一旦为真不再变回；没有 `IntersectionObserver` 时初值为真；观察对象是 `section`，`{ rootMargin: '200px 0px' }`，任一记录相交即为真，卸载时断开。

- [ ] RED（单元，`vi.stubGlobal('IntersectionObserver', …)` 记下回调和选项）：
  - 「自媒体图标按需加载 / 滚近后移动中的方格都有图标」：回调前所有 `img` 无 `src`、没有 `source`，`rootMargin` 为 `200px 0px`；回调 `[{isIntersecting:false},{isIntersecting:true}]` 后 36 个 `img`（`ALL`）都有 `src`，`source` 为 12 个；再回调不相交，仍在。
  - 「自媒体图标按需加载：减少动态效果时也一样」：`stubReducedMotion(true)`，回调前无 `src`，回调后 9 个都有。
  - 「自媒体图标按需加载：没有 IntersectionObserver 时直接加载」：`stubGlobal('IntersectionObserver', undefined)`，`img` 立即有 `src`。
- [ ] RED（端到端，`social.spec.ts`，图标请求指 `/assets/` 下的 `.svg`）：
  - 「离得远时不请求」：375×400 打开，先断言区块顶边 > 600，`networkidle` 后图标请求数为 0。
  - 「滚近后移动中的方格都有图标」：滚到这一排，把动画 `currentTime` 设为半个周期，全部 `img` 的 `naturalWidth > 0`。
  - 「图标取不到」：拦掉图标请求后滚到，链接「抖音」可见且 `href` 不变，页面没有 `alert`。
  - 「打开就在屏幕里」：1280×1600，不滚动，全部 `img` 的 `naturalWidth > 0`。
- [ ] 运行 `UNIT` 与 `E2E social.spec.ts`：预期「回调前无 `src`」和「请求数为 0」失败。
- [ ] GREEN：按 Interfaces 实现。
- [ ] `home.spec.ts`「方格与图标」在检查 `img` 前先把这个区块 `scrollIntoView()`。
- [ ] Verify：`UNIT`、`E2E social.spec.ts`、`E2E home.spec.ts` 通过。
- [ ] Commit：`feat(home): 自媒体图标滑到附近才加载`

### Task 4: GitHub 全量检查

- OpenSpec tasks: 4.1
- Proves: 本 change 全部场景（全量与端到端）
- Files: Create `openspec/changes/update-social-links/verification.md`
- Interfaces: Consumes Task 1–3 的提交。
- 不走 TDD：没有新代码，以 CI 结果为证据。

- [ ] 本机：`pnpm --dir apps/home test`、`typecheck`、`lint`、`format:check` 与 `.sdd/scripts/check.sh` 通过。
- [ ] 推 `feature/update-social-links`，开草稿 PR。不合并、不发布。
- [ ] Verify：`gh pr checks <PR 号> --watch`，`check`、`e2e`、`security` 和 `sdd-check` 的 `check` 全部 pass。失败逐个点名。
- [ ] 把 commit、命令、结果、Scenario → 测试覆盖表写进 `verification.md`，勾选 `tasks.md`；提交 `docs(spec): update-social-links 实施证据` 并推送。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1、1.2、1.3 | Task 1 |
| 3.1、3.2 | Task 2 |
| 2.1、2.2 | Task 3 |
| 4.1 | Task 4 |
