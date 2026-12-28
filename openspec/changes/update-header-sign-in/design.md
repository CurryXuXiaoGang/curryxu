# Design

## Context

动机见 proposal.md。页眉由 `apps/home/src/app/Header.tsx` 渲染，导航项在 `nav.ts`；电脑与手机各一套，只渲染当前宽度用的那一套。登录状态用现成的 `lib/auth-api` `session()`（`GET /api/auth/session`，返回 `anonymous`、`active`、`terms_required`）：没有 `cx_refresh` 时不查数据库，该接口不限流。文案 `signIn`、`account` 已有。页面之间都是整页跳转。

## Goals / Non-Goals

**Goals:** 账号入口随登录状态显示；新增代码尽量少，不加依赖。

**Non-Goals:** 不改登录页、账号页和它们的查询；不改 `nav.ts`；不做跨页面缓存或跨标签页同步。

## Decisions

来源三类：「人确认」只指 owner 自己说过或同意过的下列几件（待办 94；2026-12-28 事件 e2083 的做法说明，owner 在 e2088 答「可以，检查通过就直接上线」）；「协调者定」；「Agent 自定」。

- **D1 未登录显示「登录」，去登录页，登录完回首页；已登录显示「账号」，去账号页** —— 备选：保持现状 —— 理由：owner 要求 —— 来源：人确认 —— 依据：prod.md §2。
- **D2 英文为「Sign in」「Account」；curryxu.com 所有页面、电脑和手机菜单一起改，博客与「我的秘书」不动** —— 备选：只改主页 —— 来源：人确认 —— 依据：主规格「顶部导航」。
- **D3 放宽「主页完全不联系登录服务」：只为这两个字问一次；问的那一瞬间空着，问不到显示「登录」，其他内容照常** —— 备选：保持不联系（做不到区分） —— 来源：人确认 —— 依据：prod.md §4 BR-10。
- **D4 登录服务与隐私政策不改，不重新同意协议** —— 备选：改政策 —— 理由：不新增收集和存储 —— 来源：人确认 —— 依据：arch.md §7。
- **D5 检查通过后直接合并并发布网页，不再问 owner** —— 备选：发布前再问 —— 来源：人确认 —— 依据：arch.md §8。
- **D6 「登录」指向 `/login`，不带 `next`** —— 备选：带 `next=https://curryxu.com/` —— 理由：带合法 `next` 时登录页会显示「需要登录后才能访问该页面」；不带时登录完就回首页 —— 来源：协调者定 —— 依据：主规格「登录后的去向」。
- **D7 每次打开页面问一次，浏览器里不记任何东西** —— 备选：记「登录过」先显示再校正 —— 理由：隐私政策只说本地存储记语言等偏好 —— 来源：协调者定 —— 依据：arch.md §7。
- **D8 答复前占位不显示（`visibility: hidden`，键盘与读屏都跳过）；超过 1 秒先显示「登录」** —— 备选：一直空到超时（15 秒） —— 来源：协调者定（「瞬间空着」是人确认，见 D3） —— 依据：docs/baseline/design.md §6「超过 1 秒」。
- **D9 `terms_required` 算已登录** —— 备选：显示「登录」 —— 理由：会话有效，只差同意新协议 —— 来源：协调者定 —— 依据：主规格「账号页与退出」。
- **D10 页眉自己查，不与账号页、登录页共用查询** —— 备选：提到共同的上下文 —— 理由：那两页的行为一个字不改；代价是这两页打开时查两次 —— 来源：协调者定 —— 依据：arch.md §3。
- **D11 `nav.ts` 不改；`Header.tsx` 对 `label === 'account'` 这一项换成 `AccountLink`，查询放在新的 `app/useAccountEntry.ts`** —— 备选：给 `NavItem` 加一种类型 —— 理由：改动最小，少和 PR 27 撞 —— 来源：Agent 自定 —— 依据：arch.md §3。
- **D12 状态放在 `Header`，电脑与手机两套共用；切换语言、跨过 768px 不重查；请求固定 `lang: 'zh'`** —— 备选：随语言重建客户端 —— 理由：`Accept-Language` 只影响错误提示文字，页眉不显示它 —— 来源：Agent 自定 —— 依据：arch.md §4。
- **D13 占位宽度取两个词里较宽的：另一个词作为隐藏的 `::after`（`content: attr(data-other)`）叠在同一格** —— 备选：写死 `min-width`；再放一个隐藏的真实元素（`textContent` 会变成「登录账号」） —— 理由：中英文、放大字号都不用量尺寸 —— 来源：Agent 自定 —— 依据：docs/baseline/design.md §2.1。
- **D14 从后退缓存回来时重新问；答复前保留原文字，1 秒没答复显示「登录」** —— 备选：先清空再问 —— 理由：清空会让刚点过、恢复后仍带焦点的链接丢掉焦点，页眉也会闪一下；代价是退出后按返回时旧文字最多留 1 秒，点了账号页也会要求登录 —— 来源：Agent 自定 —— 依据：docs/baseline/design.md §7。
- **D15 页面不重新加载的登录不更新页眉**：需要重新确认协议（或带 `mfa=1`）时，在 `/login` 输完密码后页面不跳转，页眉仍是「登录」，下一次整页打开时变「账号」 —— 备选：登录页通知页眉 —— 理由：要改登录页；点这个「登录」仍回到确认页，没有坏处 —— 来源：Agent 自定 —— 依据：D10。
- **D16 只发网页（`release-web`），退回用 `rollback-web` 换回 `d09e67e1`** —— 备选：`release-all` —— 理由：登录服务没改 —— 来源：协调者定 —— 依据：arch.md §8。
- **D17 上线后看的清单放 `owner-checklist.md`** —— 备选：只写在 verification.md —— 来源：协调者定 —— 依据：sdd-standard §3.6。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 = `make check`，端到端 `make e2e` | 合并前两者通过，记入 verification.md | 否 |
| arch.md §3 `apps/home` 分层，接口经 `lib/auth-api/` | 页眉经 `session()`，组件里不写 `fetch` | 否 |
| arch.md §4 TypeScript / React | `strict`，无 `any`，不加依赖 | 否 |
| arch.md §5 测试分层与可追溯 | 见 Test Strategy | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 只增一个小 hook 和组件，`session()` 客户端已在首屏；构建时记录前后体积 | 否 |
| arch.md §7 账号与隐私 | 不存浏览器数据；不渲染昵称邮箱；CSP `connect-src 'self'` 不变 | 否 |
| arch.md §8 发布与回滚 | D16 | 否 |
| arch.md §3 接口约定「带登录态的响应不可共享缓存」 | 登录服务 `/api` 已带 `no-store`，CDN 不缓存 | 否 |
| docs/baseline/design.md §2 令牌 | 新样式只有排版属性，没有色值、字号、间距 | 否 |
| docs/baseline/design.md §5 顶部导航「账号」入口 | 已登录仍是「账号」，未登录改「登录」（D1） | 否 |
| docs/baseline/design.md §6 加载超过 1 秒才显示状态 | 1 秒内空着，之后显示「登录」（不用骨架屏） | 否 |
| docs/baseline/design.md §7、§8 可访问性与 320px | D8、D13；沿用现有链接样式与焦点环 | 否 |
| docs/baseline/design.md §9 文案 | 用现有 `signIn`、`account` | 否 |
| prod.md §8 AC-3 外部服务失败 | 显示「登录」，不提示、不设重试按钮；刷新即重试（D3） | 否 |
| prod.md §8 AC-6 错误状态 | 同上；没有空状态 | 否 |
| prod.md §8 AC-1、AC-2、AC-4、AC-5 | 页眉不显示内容或个人数据，不是受保护功能，无费用上限问题 | 不适用 |

## Risks / Trade-offs

- [每次打开页面多一个请求，主页也会打到登录服务] → 未登录不查数据库；并发远低于 arch.md §6 的假设。
- [现有端到端让 `session` 只失败或只改写一次，会被页眉先用掉，有的会假通过] → 这几处改为两次（见 plan.md Task 3）。
- [带着失效 `cx_refresh` 打开主页时，登录服务会顺带清掉两个 Cookie] → 现在打开账号页、登录页也是如此，不改。
- [查询比页面内容慢时，「登录」和「账号」出现得晚] → 1 秒后兜底。
- [Playwright 或读屏把隐藏的 `::after` 读进链接名] → 端到端按精确名称断言；读进去就改用 `aria-hidden` 元素并改相关文字断言。
- [PR 27 也改页眉与「顶部导航」需求] → 本 change 先上线，由那个分支合。

## Migration Plan

没有接口、数据和本站 URL 变化。

1. 发布前确认线上网页版本是 `d09e67e1`（查最近一次 `curryxu-com-release` 日志，命令见归档 `2026-12-28-update-social-links/design.md`）；不是，或 PR 27 已先合进 `main`，停下来告诉协调者。
2. 合并后手动触发 `curryxu-com-release` 的 `release-web`（`version` 取 `main` 当前提交前 8 位，`url` 填 `https://curryxu.com`）。
3. 退回：`rollback-web`，`version` 填 `d09e67e1`。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| 页眉的账号入口 / 未登录时点登录 | 端到端 | `home.spec.ts`：点「登录」，登录后回首页见「账号」 |
| 页眉的账号入口 / 已登录时显示账号 | 单元 + 端到端 | `AccountEntry.test.tsx`；端到端三个地址 |
| 页眉的账号入口 / 需要重新确认协议算已登录 | 单元 | 假 `fetch` 返回 `terms_required` |
| 页眉的账号入口 / 英文界面与手机菜单 | 单元 + 端到端 | 两种状态展开菜单 |
| 页眉的账号入口 / 查询失败显示登录 | 单元 | 500、网络错误两种 |
| 查询登录状态期间 / 答复前空着且不跳动 | 单元 + 端到端 | 单元查可访问名称；端到端延迟答复，量前后位置 |
| 查询登录状态期间 / 超过一秒先显示登录 | 单元 | 假时钟 999 ms 与 1000 ms |
| 查询登录状态期间 / 切换语言与改变宽度不再查询 | 单元 | 数 `fetch` 次数 |
| 从后退缓存回来 / 两个场景 | 单元 | 派发 `persisted` 的 `pageshow` |
| 主页不需要登录 / 两个场景 | 端到端 | `home.spec.ts` 改写 |
| 顶部导航 / 两个场景 | 单元 + 端到端 | `Header.test.tsx`、`home.spec.ts` |

## Open Questions

无。
