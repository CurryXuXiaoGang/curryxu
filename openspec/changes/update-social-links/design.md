# Design

## Context

动机见 proposal.md。链接写在 `apps/home/src/features/home/social/config.ts` 的 `defaults`（现为 `{}`），没配置的平台不显示。图标在 `SocialRow.tsx` 的 `TileContent`：`<picture>` 里一个 `<img>`，抖音、Instagram、X 另有深色版 `<source>`。弹窗说明由带 `{name}` 的中英文句子拼出（`WeChatDialog.tsx`），`.hint` 设了 `overflow-wrap: anywhere`，手机上名字会断成「小 / 刚AI搭子」。这一排用 `transform` 动画横向移动，外层 `overflow-x: clip`；8 个平台时每个方格渲染 4 份。首页改版 D33 批准了暂不懒加载，条件是补链接时加上。

## Goals / Non-Goals

**Goals:** 8 个平台上线；图标按需加载，移动中不空白；弹窗里的公众号名字不断行。

**Non-Goals:** 不改动画和划动；样式与弹窗只为名字不断行而改；不加依赖。

## Decisions

来源三类：「人确认」只指 owner 自己说过或选过的事；「协调者定」；「Agent 自定」。

**G1 批准（2026-12-28）**：协调者附电脑、手机、公众号弹窗三张预览图（名字已不断行）问 owner「首页的自媒体这样做，可以开始写代码、推分支跑检查吗？」，owner 答「可以」（待办 87，问题 e1940，答复 e1960）。逐条写明、记为人确认的只有：

- 8 个平台和各自的账号，小红书用海外版。
- 公众号方格上写「小刚AI搭子」，点开是二维码，并提示可以在微信里搜这个名字。
- 滑到附近才加载图标。
- 推分支、开草稿 PR 跑检查。单独先上线是协调者提的，合并和上线之前会再问 owner。

其他决定保持原来的来源，随方案一起批准。写计划时新增的决定见 D15。

- **D1 7 个链接照抄进 `defaults`；公众号填 `handle: '小刚AI搭子'`，其他平台不填账号名** —— 备选：从链接里猜账号名 —— 理由：方格多一行公众号名字，弹窗写「用微信扫一扫，或在微信里搜「小刚AI搭子」」 —— 来源：链接与公众号名字是人确认（owner 2026-12-27 待办 87；2026-12-28 事件 e1932）；其他平台不填是协调者定 —— 依据：prod.md §1。
- **D2 小红书用海外版 `rednote.com` 地址** —— 备选：换成国内版域名 —— 理由：owner 选定 —— 来源：人确认（事件 e1932） —— 依据：prod.md §4 BR-10。
- **D3 Reddit 只是不配置** —— 备选：删代码与图标 —— 理由：没配置就不显示 —— 来源：人确认（owner「reddit不要了」） —— 依据：主规格「自媒体入口」。
- **D4 二维码原样拷到 `social/wechat-qr.png`，经 `import` 引用** —— 备选：放 `public/` —— 理由：`assetsInlineLimit: 0` 下得到带哈希的同源文件，换图不受缓存影响 —— 来源：不压缩、不改尺寸是协调者定，存放位置 Agent 自定 —— 依据：arch.md §1。
- **D5 懒加载按整排判断：用 `IntersectionObserver` 看整个区块（`rootMargin: 200px 0px`），接近前不给 `<img>` 的 `src`，也不渲染深色版 `<source>`；接近后一次给全，之后不撤；没有 `IntersectionObserver` 时直接加载** —— 备选：① 每个 `<img>` 加 `loading="lazy"`：是否「快要看到」由各浏览器按图判断，横向移动且被裁掉的方格可能移进来才开始请求，Safari 与 Chromium 的表现本规划没有实测；② 不做 —— 理由：区块本身不横向移动，判断只看竖直距离，两个浏览器一致；重复方格共用同样的文件，一次给全只有十来个小 SVG（合计约 17 KB 以内），移进来时已经在 —— 来源：滑到附近才加载是人确认（事件 e1960；做懒加载本身另见首页改版 D33），做法 Agent 自定 —— 依据：docs/baseline/design.md §5。
- **D6 提前量 200px** —— 备选：0（滚到时容易先空一下）、一整屏（手机上等于打开就加载） —— 来源：Agent 自定 —— 依据：同上。
- **D7 主规格只新增三条需求，「自媒体入口」「公众号二维码」不改；账号地址写进场景** —— 备选：规格只写「有 8 个平台」 —— 理由：验收要能判定。代价：以后换链接要改规格；补账号名不用 —— 来源：Agent 自定 —— 依据：sdd-standard §3.2。
- **D8 缺省配置的测试核对平台集合、各链接逐字相等、二维码非空和公众号名字；其他平台有没有账号名不核对** —— 备选：整个对象 `toEqual` —— 理由：以后补名字只改配置就行 —— 来源：协调者定 —— 依据：arch.md §5。
- **D9 端到端的无链接构建改传 `{}`，`global-setup.ts` 与 `no-links-dist.ts` 的注释一起改** —— 备选：删掉这份构建 —— 理由：「一个都没配置」仍要证明 —— 来源：传 `{}` 是协调者定；改第二处注释为 Agent 自定 —— 依据：arch.md §4 通用。
- **D10 合并后单独发布网页（`release-web`），不发登录服务；赶在两步验证的分支合进 `main` 之前** —— 备选：等它们一起 `release-all` —— 理由：发布版本必须是 `main` 当前提交，晚了会把那几个分支的网页改动一起带上，只能和登录服务一起上线 —— 来源：协调者定 —— 依据：arch.md §8。
- **D11 owner 的真机验收清单放 `owner-checklist.md`** —— 备选：只写在 verification.md —— 来源：协调者定 —— 依据：sdd-standard §3.6。
- **D12 弹窗里的公众号名字不断行** —— 备选：保持现状 —— 理由：手机上会断成「小 / 刚AI搭子」 —— 来源：协调者定，owner 在预览图里看过 —— 依据：docs/baseline/design.md §8。
- **D13 做法：把句子里「引号 + 名字 + 引号」单独包一个 `display: inline-block` 的 `span`** —— 备选：`white-space: nowrap`（字号放大后会横向溢出）；缩小说明字号或加宽弹窗（换个名字或语言又会断） —— 理由：放得下就整体换到下一行，只有整行都放不下时才在内部换行，两条要求都满足；文字内容不变。注意 Playwright 计算可访问描述时会在 `inline-block` 两侧加空格，端到端改用 `toHaveText` 核对句子。协调者 2026-12-28 在 Chromium 实测：中英文，视口宽 320、360、390、430、768，根字号 16 与 32，`inline-block` 都是一行、不溢出；现状中文在根字号 16 时都断成两行，中文根字号 32 和英文不断，所以「先失败」的用例用中文、根字号 16 —— 来源：Agent 自定 —— 依据：docs/baseline/design.md §7、§8。
- **D14 端到端假配置的公众号也填「小刚AI搭子」** —— 备选：另做一份构建 —— 理由：真实页面上才能量是否断行；「没有配置名字」仍由组件测试证明。方格的可访问名称随之改变，`social.spec.ts`、`home.spec.ts` 的相应断言一起改 —— 来源：Agent 自定 —— 依据：arch.md §5。
- **D15 全量检查与全部端到端在 GitHub 上跑（草稿 PR 的 `ci`），本机只跑定向用例和主页的单元检查；本机的端到端、构建用 `lockf` 排队** —— 备选：本机跑 `make check` —— 理由：这台电脑上还有别的会话在写代码 —— 来源：协调者定 —— 依据：arch.md §2、§8。
- **D16 图标还没给地址时用 `visibility: hidden` 藏起来，位置照留** —— 备选：保持现状；给一张占位图 —— 理由：实施时在 Chromium 实测，没有 `src` 的 `<img>` 即使 `alt=""` 也会画出破图框，手机打开首页时闪约两帧。这是 Non-Goals「样式只为名字不断行而改」之外的一处样式改动 —— 来源：Agent 自定（依据协调者任务说明「懒加载不能让图标闪一下或者空着」） —— 依据：docs/baseline/design.md §5。
- **D17 英文界面里公众号名字照写中文「小刚AI搭子」；主规格「英文内容与中文对应」相应改为「除语言切换按钮「中文」和公众号名字外没有汉字」** —— 备选：英文界面换成译名或拼音，或不显示名字 —— 理由：那是账号名，访客要靠它在微信里搜到。D7 的「只新增三条需求」由本条补充：另改这一个场景 —— 来源：协调者定，合并前请 owner 确认 —— 依据：主规格「关于我」「公众号二维码」。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| docs/baseline/design.md §5 图片有 `alt`、写明宽高、首屏以下懒加载 | 图标仍是装饰图，尺寸由样式给定；D5 补上懒加载；二维码打开弹窗时才请求 | 否。D33 里「自媒体图标」这处偏离到此结束 |
| docs/baseline/design.md §1、§7 动效与可访问性 | 动画、暂停、键盘、减少动态效果都不改 | 否 |
| docs/baseline/design.md §2 令牌 | 只加 `display: inline-block`（D13）与 `visibility: hidden`（D16），没有色值、字号、间距 | 否 |
| docs/baseline/design.md §8 最小宽度 320px | D13：320px 与放大字号下弹窗不横向溢出 | 否 |
| arch.md §2 绿灯 = `make check`，端到端 `make e2e` | `make check` 与 `make e2e` 由 GitHub 在草稿 PR 上跑（D15），结果记入 verification.md | 否 |
| arch.md §4 TypeScript / React | `strict`，不加依赖 | 否 |
| arch.md §5 测试分层与可追溯 | 见 Test Strategy | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 只增几行代码；`apps/home` 构建时自动检查 | 否 |
| arch.md §7 隐私、不引第三方脚本 | 只是外链（`rel="noopener"`）和同源图片，CSP 不变 | 否 |
| arch.md §8 发布与回滚 | 手动触发 `release-web`；回退用 `rollback-web` | 否 |
| prod.md §8 AC-6 空状态与错误状态 | 空状态由现有场景「一个都没配置」证明；错误状态为「图标取不到」 | 否 |
| prod.md §8 AC-1 至 AC-5 | 不涉及草稿、他人数据、登录、外部服务调用、费用和个人数据 | 不适用 |

## Risks / Trade-offs

- [快速滑到这一排且网络慢时，图标晚一点出现] → 提前 200px 请求，文件很小；平台名一直在。
- [自动化只跑 Chromium，iPhone Safari 没有覆盖] → owner 按清单真机试。
- [平台以后改地址或账号，链接失效] → 改配置再发布；上线后 owner 逐个点开。
- [二维码原图在不入库的 `.superpowers/inputs/`，清掉 worktree 就没了] → 实施第一步就拷进源码目录并核对 SHA-256 `795657b53cb4f041597b1344a2fd0b4f272cdd3075956a66e87d7d76af1e83c6`。

## Migration Plan

没有接口、数据和本站 URL 变化。

1. 合并前记下线上网页的当前版本号。版本号在最近一次发过或退回过网页的 `curryxu-com-release` 运行日志里（线上检查失败的运行也要算）：

   ```bash
   for id in $(gh run list --workflow curryxu-com-release.yml --limit 30 --json databaseId --jq '.[].databaseId'); do
     gh run view "$id" --log | grep -E $'\t(发布静态页|回滚静态页)\t' |
       grep -oE '版本 [0-9a-f]{8} 已发布|静态页已回到版本 [0-9a-f]{8}' && break
   done
   ```
2. 合并后、两步验证的分支合进 `main` 之前，经 owner 同意，手动触发 `curryxu-com-release` 的 `release-web`（`version` 取 `main` 当前提交前 8 位，`url` 填 `https://curryxu.com`）。
3. 退回：触发 `rollback-web`，`version` 填第 1 步记下的版本，`url` 填 `https://curryxu.com`。

日志里已经出现「版本 … 已发布」、之后的线上检查才变红时，网页已经换掉了。先看是哪几项「失败」：

- 和首页无关的（登录与博客：`jwks 公钥`、`/api/legal/version`、`/api/auth/session 未登录`、登录与续期各项、直连负载均衡两项、`https://blog.curryxu.com/healthz`）：记下来告诉协调者，不退回。
- 和首页有关的（`/ 页面`、`/ 入口每次回源确认`、`/assets/…`），以及同一次发出的其他静态页（`/login 页面`、`/download 页面`、`/no-such-page 页面`、`http://curryxu.com/login 重定向到 HTTPS`）：按第 3 步退回。

如果两步验证的分支先合进了 `main`，停下来告诉协调者，不单独发布。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| 线上账号 / 八个平台与各自的地址 | 前端单元与组件 | `social.test.tsx`：不带 `VITE_SOCIAL_FIXTURE` 读缺省配置，核对 8 个地址逐字相等、二维码非空、公众号名字、没有 Reddit；用它渲染，核对顺序、`href`、方格上的名字和弹窗那句话 |
| 线上账号 / 公众号二维码可扫 | 单元 + 人工 | 单元核对图片的 SHA-256 与 720×720；扫码由 owner 真机（清单） |
| 名字不断行 / 窄屏中英文都不断开 | 端到端 | `social.spec.ts`：320、375px 下中英文各开一次弹窗，名字所在 `span` 高度为一行，弹窗无横向滚动 |
| 名字不断行 / 字号放大到放不下 | 端到端 | 320px、根字号 32px：弹窗无横向滚动，名字文字完整 |
| 按需加载 / 离得远时不请求 | 端到端 | `social.spec.ts`：375×400 打开，记录请求 |
| 按需加载 / 滚近后移动中的方格都有图标 | 单元 + 端到端 | 单元用假的 `IntersectionObserver` 核对接近前没有 `src` 和 `<source>`、接近后都有；端到端滚到后拨动画半圈，全部 `<img>` 的 `naturalWidth` > 0 |
| 按需加载 / 图标取不到 | 端到端 | 拦掉图标请求，方格名称与链接仍在 |
| 关于我 / 英文内容与中文对应 | 单元 + 端到端 | `About.test.tsx` 与 `home.spec.ts`：英文界面除公众号名字和「中文」按钮外没有汉字 |
| 现有场景（方格与图标、一个都没配置等） | 端到端 | `home.spec.ts` 的图标用例先滚到这一排；无链接构建改传 `{}` |

构建产物另查一次：不带测试变量构建，`dist/assets/wechat-qr-*.png` 与源图逐字节相同。

## Open Questions

无。
