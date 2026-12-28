# Implementation Plan: add-ai-news-page

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development.

Spec: openspec/changes/add-ai-news-page/
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** curryxu.com 新增公开页面 `/news`，读 aidaily 公开的每日早报。
**Architecture:** CloudFront 增加指向 aidaily 桶 `public/daily/` 的只读源；页面在 `lib/daily-feed` 读 JSON，用 `marked` 切词后自己生成白名单 React 元素。没有新的服务端计算。
**Tech Stack:** React 19、React Router、`marked` 18、CloudFormation、CloudFront Functions、Vitest、Playwright。

## 开工前提（先做完，再开 Task 1）

1. `update-home-profile` 已合进 `main`，本分支已合入新的 `main`。
2. 本 plan 按 `.worktrees/update-home-profile` 在 2026-12-27 做到第 6 步时的代码写成（只读参考）。合入后逐项核对下列文件与接口，**有变化就先改本 plan 再实施**：
   - `apps/home/src/app/{routes.tsx,nav.ts,LocalizedShell.tsx,Header.tsx,Header.test.tsx,RouteError.tsx,routes.test.tsx}`
   - `apps/home/src/lib/i18n/{index.tsx,zh.ts,en.ts}`：`useI18n(): { lang, t, setLang }`
   - `apps/home/src/components/Delayed.tsx`：`<Delayed>`
   - `apps/home/edge/{viewer-request.js,load.ts,edge.test.ts,headers.json}`
   - `apps/home/e2e/support/{site-server.ts,fixtures.ts,pages.ts}`：`startSite({port, api})`、`expectAccessible(page, name)`
   - `apps/home/scripts/check-size.mjs`、`apps/home/src/check-size.test.ts`
   - `infra/cfn/edge.yaml`、`infra/tests/{test_edge.py,release_web_test.sh}`
3. 对比 `.openspec.yaml` 的 `x-baseline-rev` 与 `docs/baseline/` 现状。
4. aidaily 不用等：全部用样例数据实现和测试。

**核对结果（2026-12-27，实施开始前，HEAD c35c537 之上）**

- 上列接口与本 plan 写法一致：`useI18n()`、`<Delayed>`、`LocalizedShell title/variant`、`ShowcaseError title`、`NAV`、viewer-request 的 `PAGES`、`edge.yaml` 的行为与函数、`check-size.mjs`。
- `startSite` 现在是 `{port, api, dist}`；`e2e/support/pages.ts` 多了 `overlaps(page)`（页面上文字与控件两两不重叠），Task 9 用得上。
- `e2e/home.spec.ts` 写死了页眉链接清单与 Tab 顺序，Task 8 原来没列它，已补。
- `edge/load.ts` 的 `evaluate` 固定读 `viewer-request.js`，Task 2 要让它能按文件名读。
- 构建实测：懒加载块按目录命名（`download-*.js`、`legal-*.js`），Task 10 的 `daily-news-*.js` 成立；现在首屏 JS 117939 B，上限 153600 B，`/news` 只剩约 35 KB 余量，其中 `marked` 约 21 KB。
- 页面走 showcase 外壳：`main` 不限宽、无内边距，页面根元素要自己套 `.container`；外壳带站点页脚。
- 基线自 `x-baseline-rev`（7710f7b）以来只有 `update-home-profile` 合入的改动（design.md v1.2 登记大字号、`bg-showcase`、全站中英文、页眉与页脚清单；prod.md v1.1），本 plan 就是照它写的，规划不用改。
- 部署权限：`infra/iam/curryxu-com-deploy.json` 已覆盖 `curryxu-com-*` 函数与响应头策略，不用改。

**与两步验证会话错开**：词条加在 `zh.ts`、`en.ts` 末尾自己的一组，不重排别人的；不改 `src/features/sign-in/`、`src/features/account/`、`src/lib/auth-api/`、`e2e/support/fake-auth/`。

## 检查方式（本 change 的约定）

- 全量检查（`make check`、`make e2e`）在 GitHub 上跑：每个 Task 过评审并提交后，由协调者推送，再把结果告诉会话。`ci.yml` 只在 `pull_request` 和推 `main` 时触发，所以要有一个**草稿 PR**（不合并）。
- 发推送请求之前本机先跑：本 Task 的 Verify；改了 `infra/` 加 `make infra-check`；改了 `apps/home` 加 `pnpm --dir apps/home exec tsc --noEmit && pnpm --dir apps/home exec eslint . && pnpm --dir apps/home exec prettier --check . && pnpm --dir apps/home build`（含体积检查）。
- 本机确需全量检查，或跑 Playwright（固定端口 3443）时排队：`lockf -k -t 3600 /tmp/curryxu-full-check.lock <命令>`。

## Global Constraints

- arch.md §4：「函数组件加 Hooks」；「禁止 `any`」；「禁止：组件内散落 `fetch`、在渲染路径里改全局状态、未经消毒的 `dangerouslySetInnerHTML`。」注释只写「为什么」。
- arch.md §6：「文章页与 curryxu.com 页面的首屏 JS（gzip，含框架）≤ 150 KB」。
- arch.md §7：「用户与工具产生的内容展示前必须经白名单消毒（BR-5）」；「IAM 按最小权限」；「S3 桶全部私有」；「新增依赖要说明用途、许可证与体积」。
- arch.md §2：「测试**不得访问真实的 AWS 资源、外部服务与 AI**」。
- arch.md §5：「测试名包含 Requirement 或 Scenario 的名称。」
- design.md §5：「正文内链接常驻下划线，颜色用 `accent-text`」；§6「客户端请求超过 1 秒才显示骨架屏」；§7「每页一个 `h1`；标题不跳级」；§8「最小支持宽度 320px：不出现横向滚动条（代码块与表格在自己的容器内滚动）」；§9「日期用 `2026-12-11`」。
- 样式只用 `tokens.css` 的令牌，不写颜色值与像素字号（`no-hardcoded-values.test.ts`）。
- 样例数据用自己编的短早报；**真实早报不进仓库**。测试里的假密码、假令牌要短。

## Tasks

### Task 1: 公开数据契约与基线登记

- OpenSpec tasks: 1.1
- Proves: daily-news / 公开版只含给读者看的内容（契约层）
- Files: Create `docs/contracts/daily-digest.md`；Modify `docs/baseline/prod.md` §3（加行：内容站 `daily-news`「公开阅读每日 AI 早报与往期（`add-ai-news-page`）」）、`docs/baseline/arch.md` §1 CloudFront 行（加一句：`curryxu.com` 的 `/daily/*` 回源到 aidaily 桶的 `public/*`，只读）
- Interfaces: Produces 契约，内容为 design.md D1、D2、D3、D5、D9、D10：路径、两种 JSON（`{"version":1,"dates":[…]}`、`{"version":1,"date","publishedAt","sections":{"rss","github","hackernews","insights"}}`）、缺省与空串含义、写入顺序（先日文件后 index）、`Cache-Control`（index `max-age=60`、日文件 `max-age=300`；本站边缘不缓存，页面以 `cache: 'no-cache'` 读取）、D9 的 6 步与四种情况、词表、撤下与开关、桶策略要求。
- RED: 纯文档，不适用 TDD；替代验证为下面的逐项检查。
- GREEN: 写出文档与两处基线修改。
- Verify: `grep -cE 'max-age=60|max-age=300|publishedAt|输入中|index.json' docs/contracts/daily-digest.md` 非 0 且逐项对照 design 无遗漏。
- Commit: `docs: add daily digest contract`

### Task 2: 边缘：只读源、放行函数与响应头

- OpenSpec tasks: 1.2（`/daily/*` 部分）、1.3、1.4
- Proves: daily-news / 早报数据不可当网页打开 / 其他文件名；公开范围限于公开副本 / 读不到原始早报、直接访问存储；更新与撤下的生效时间；网页发布不影响早报 / 回退网页、只发早报
- Files: Create `apps/home/edge/daily-request.js`、`apps/home/edge/daily-headers.json`；Modify `apps/home/edge/{load.ts,edge.test.ts}`（`load.ts` 的 `evaluate` 改为带文件名参数）、`infra/cfn/edge.yaml`、`infra/tests/{test_edge.py,release_web_test.sh}`、`infra/README.md`
- Interfaces: Produces `loadDailyRequest(): Handler`（load.ts）；`daily-headers.json` 是「头名 → 值」对象（Task 9 的假站点读它）。
- RED:
  - edge.test.ts「早报数据不可当网页打开 / 其他文件名」：`/daily/index.json`、`/daily/2026-12-27.json` 原样放行；`/daily/x.html`、`/daily/x.js`、`/daily/a/index.json`、`/daily/2026-1-1.json`、`/daily/index.json/`、`/daily/%2e%2e/config/config.json`、`/daily/..%2fnews-data%2fa.json`、`/daily/index%2ejson`、`/daily/` 均 `statusCode 404`，响应带 `x-content-type-options: nosniff`。
  - test_edge.py：行为列表为 `["/api/*", "/daily/*"]`（改 `api_behavior()` 为按 PathPattern 取）；`/daily/*` 只 `GET, HEAD`、`redirect-to-https`；`CachePolicyId` 是 CachingDisabled（`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`），无 `OriginRequestPolicyId`、无 `ForwardedValues`（查询串、Cookie、请求头不转发给源）；源 `OriginPath == "/public"`、用现有 OAC、`DomainName == {"Fn::Sub": "ai-daily-${AWS::AccountId}-${AWS::Region}.s3.${AWS::Region}.amazonaws.com"}`；模板里没有 `AWS::CloudFront::CachePolicy` 资源；响应头策略还原后等于 `daily-headers.json` 且全部 `Override: true`；内联函数与 `daily-request.js` 逐字节一致、名字 `curryxu-com-daily-paths`。
  - release_web_test.sh「网页发布不影响早报」：发布与回退的日志中每个 `s3 cp` 的 `s3://` 目标都是 `$_BUCKET`，且不含 `ai-daily-`。这一条对现有脚本应当直接通过：临时在断言里换一个错误桶名确认它会失败，再改回。
- GREEN:
  - `daily-request.js`：`handler(event)`，`/^\/daily\/(index|\d{4}-\d{2}-\d{2})\.json$/` 命中返回 `request`，否则 404（`content-type: text/plain; charset=utf-8`、nosniff、CSP 同下）。
  - `daily-headers.json`：`Content-Security-Policy: default-src 'none'; sandbox; frame-ancestors 'none'`、`X-Content-Type-Options: nosniff`、`Content-Disposition: attachment`、`Strict-Transport-Security: max-age=31536000`、`X-Frame-Options: DENY`、`Referrer-Policy: strict-origin-when-cross-origin`。
  - `edge.yaml`：`DailyFunction`、`DailyHeadersPolicy`（名 `curryxu-com-daily`，`Content-Disposition` 用 `CustomHeadersConfig`）、源 `daily`、行为 `/daily/*`（`CachePolicyId` 用 CachingDisabled 的固定 ID）。不加模板参数。部署策略 `infra/iam/` 不改。
  - `infra/README.md` 写明：aidaily 的桶策略要传本站分发 ID，换分发后要一起更新。
- Verify: `pnpm --dir apps/home exec vitest run edge/edge.test.ts` 与 `make infra-check` 通过。
- Commit: `feat(infra): serve daily digest files from the aidaily bucket`

### Task 3: 读取与校验早报数据

- OpenSpec tasks: 2.1
- Proves: daily-news / 加载与读取失败 / 内容无法识别；更新与撤下的生效时间 / 数据文件没带缓存头
- Files: Create `apps/home/src/lib/daily-feed/{index.ts,index.test.ts}`
- Interfaces: Produces
  - `type SectionKey = 'rss' | 'github' | 'hackernews' | 'insights'`
  - `type Digest = { date: string; sections: Partial<Record<SectionKey, string>> }`
  - `loadIndex(signal?: AbortSignal): Promise<string[]>`（去重、从新到旧）
  - `loadDigest(date: string, signal?: AbortSignal): Promise<Digest | null>`（403、404 返回 `null`）
  - `todayInShanghai(now: Date): string`
  - 其余失败一律 reject。
- RED：`fetch` 用 `vi.stubGlobal`。断言：请求 `/daily/index.json`、`/daily/<date>.json`，选项含 `credentials: 'omit'`、`cache: 'no-cache'`；index 的 403、500、HTML 正文、`version: 2`、`dates` 含非 `YYYY-MM-DD` 串都 reject；日文件 403/404 得 `null`；500、`sections.rss` 为数字、缺 `publishedAt`、`date` 与请求不符 reject；空串部分被省略；假时钟过 15000 ms 未返回则 reject；`todayInShanghai(new Date('2026-12-27T15:59:59Z')) === '2026-12-27'`、`16:00:00Z` 得 `'2026-12-28'`。
- GREEN：手写类型守卫；超时用 `AbortController` + `setTimeout(…, 15000)`，并转发传入的 `signal`；日期用 `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' })`。
- Verify: `pnpm --dir apps/home exec vitest run src/lib/daily-feed` 全部通过。
- Commit: `feat(home): daily digest feed client`

### Task 4: 白名单 Markdown 渲染器

- OpenSpec tasks: 2.2
- Proves: daily-news / 早报按不可信内容显示（三个 Scenario 的单元层）
- Files: Create `apps/home/src/features/daily-news/{Markdown.tsx,Markdown.module.css,Markdown.test.tsx,samples.test.tsx}`；Modify `apps/home/package.json`、`pnpm-lock.yaml`
- Interfaces: Produces `Markdown({ source }: { source: string }): ReactNode`。
- 依赖：`pnpm --dir apps/home add marked@^18`（GFM 切词；MIT；零依赖；gzip 约 21 KB，只在懒加载块）。
- RED（Markdown.test.tsx）：
  - `<session id>` 与 `<script>alert(1)</script>` 文字可见，容器里没有 `script` 元素。
  - `[a](javascript:alert(1))`、`[b](http://x.test)`、相对链接 `[c](/login)`：只有文字，没有 `a`；`[d](https://x.test/p)` 有 `target="_blank"`、`rel="noopener noreferrer"`。
  - `![替代](https://x.test/i.png)` 只出现「替代」，没有 `img`。
  - GFM 表格生成 `table`；6 列表格包在 `role="region"`、`tabindex="0"` 的容器里；3 列的不包。
  - `#`、`##`、`###` 都是 `h3`，`####` 是 `h4`。
  - `::: note`、`[注]: 不是链接定义的话`、脚注写法 `[^1]` 的文字都可见。
  - 段内换行生成 `br`。
- GREEN：`marked.lexer(source)`，**不传选项对象**（会丢掉 GFM）；按 `token.type` 递归成 React 元素：`heading paragraph text list list_item blockquote table hr code space strong em del codespan br link image escape`；`html`、`def` 和认不出的类型输出 `token.raw` 文字。链接仅当 `new URL(href).protocol === 'https:'`（不给 base）。样式：正文 `text-lg`、`leading-reading`、`overflow-wrap: break-word`；链接常驻下划线、`accent-text`；不超过 3 列的表不设最小宽度、单元格折行，仅第一列 `overflow-wrap: anywhere`；更宽的表在容器内 `overflow-x: auto`；`pre` 横向滚动。`jsx-a11y/no-noninteractive-tabindex` 对可滚动区域要就地关闭并写明原因。
- samples.test.tsx（「样本早报全文不丢字」）：`const dir = process.env.AIDAILY_SAMPLES`，`it.skipIf(!dir)`。对目录里每个 `.md`：去掉 YAML 头；按 `<!-- SECTION:x BEGIN/END -->` 取各段；从原文删去 HTML 注释、链接地址 `](…)` 的括号部分、有序列表序号、代码围栏语言名；剩下的每个 `/[\p{L}\p{N}]+/gu` 片段都必须出现在渲染结果的 `textContent` 里。仓库里不放样本。
- Verify:
  - `pnpm --dir apps/home exec vitest run src/features/daily-news` 通过（samples 显示 skipped）。
  - 本机：`AIDAILY_SAMPLES=/Users/cxu160/aidaily-samples pnpm --dir apps/home exec vitest run src/features/daily-news/samples.test.tsx`，5 份全部通过；样本只读，输出摘要写进 verification.md，不抄正文。
- Commit: `feat(home): whitelist markdown renderer for digests`

### Task 5: /news 页面、路由与页面地址

- OpenSpec tasks: 2.3、1.2（`/news` 部分）
- Proves: daily-news / 早报公开阅读 / 访客阅读；早报内容与版式（三个 Scenario）；页面语言（两个 Scenario）；home-page / 地址可直接打开（边缘层）
- Files: Create `apps/home/src/features/daily-news/{index.ts,NewsPage.tsx,NewsPage.module.css,NewsPage.test.tsx,content.ts,fixtures.ts}`；Modify `src/app/{routes.tsx,routes.test.tsx}`、`src/lib/i18n/{zh.ts,en.ts}`（`dailyNews`：「每日 AI 新闻」/“Daily AI News”，加在文件末尾自己的一组，带一行注释）、`apps/home/edge/{viewer-request.js,edge.test.ts}`、`infra/cfn/edge.yaml`（整段重抄 PageFunction）
- Interfaces:
  - Consumes: `loadIndex`、`loadDigest`、`Digest`、`Markdown`。
  - Produces: `NewsPage`（从 `features/daily-news` 导出，`routes.tsx` 懒加载）；`fixtures.ts` 导出 `INDEX`（`{version:1,dates:['2026-12-27','2026-12-26']}`）与 `DAYS: Record<string, unknown>`（按契约的日文件）。
- fixtures 内容（自己编，短）：12-27 四部分齐全，含「其他值得看」、一条无「讨论总结」和一条有的 HN、`<session id>`、`<script>alert(1)</script>`、javascript 与 http 链接、外部图片、`::: note`、3 列与 6 列表格、一个 80 字符无空格长串；12-26 没有 `hackernews`。
- 文字（content.ts）：
  | | zh | en |
  |---|---|---|
  | 说明 | 每天从 300 多个来源里，用 AI 挑出最值得看的几条。 | Every day, AI picks the few most worth reading from more than 300 sources. |
  | AI 标识 | 内容由 AI 生成，请以原文为准。 | AI-generated content. Check the original sources. |
  | 部分 | 重点新闻 / GitHub 趋势 / Hacker News 热议 / 今日洞察 | Top stories / GitHub trending / Hacker News / Insights |
  | 页末 | 基于开源项目 AI Daily。 | Built on the open-source project AI Daily. |
- RED：组件测试按路由渲染：一个 h1；说明、日期 `2026-12-27`、AI 标识按文档顺序排在首个 h2 之前；四个 h2 顺序正确各一次；页末链接 `https://github.com/YeeKal/ai-daily`；12-26 页面没有「Hacker News 热议」；无讨论总结的条目下不出现「讨论」二字；英文下 h1、标题 `Daily AI News - curryxu`、正文容器 `textContent` 与中文时相同且 `lang="zh-CN"`。edge.test 的 `PATHS` 加 `/news`。routes.test 标题表加 `['/news', '每日 AI 新闻', 'Daily AI News']`。
- GREEN：路由 `/news` 用 `LocalizedShell title="dailyNews" variant="showcase"`、`Suspense` 懒加载（写法同 `DownloadPage`）、`errorElement` 用 `ShowcaseError title="dailyNews"`；页面根元素套 `.container`；`content.ts` 用 `Record<Lang, Content>`（同 `features/download/content.ts`）；页面取 `?date=`，没有则取 `loadIndex()[0]`。字号：h1 `text-page-title`(-phone)，说明与日期 `text-xl`，h2 `text-2xl`（手机 `text-section-phone`），条目标题 `text-xl`，次要说明 `text-sm`；栏最宽 `55rem`。此 Task 只做成功路径。
- Verify: `pnpm --dir apps/home exec vitest run src edge` 与 `make infra-check` 通过。
- Commit: `feat(home): daily AI news page`

### Task 6: 加载、失败重试与空列表

- OpenSpec tasks: 2.4
- Proves: daily-news / 加载与读取失败 / 读取慢、失败后重试、内容无法识别；缺期与当天未发布 / 一期都没有
- Files: Modify `NewsPage.tsx`、`NewsPage.module.css`、`NewsPage.test.tsx`、`content.ts`
- Interfaces: 文字键：加载中「加载中…」/“Loading…”；失败「早报没有读取到」/“Couldn't load the digest.”；重试用 `t.retry`；空「还没有早报」/“No digests yet.”
- RED：假时钟：999 ms 无占位、1000 ms 有 `role="status"`、数据到后消失；日文件第一次 500、点「重试」后显示；index 返回 `{}` 显示失败文字且页眉仍在；`dates: []` 显示空文字；某日失败时，已读到的日期列表仍可选别的期（此项在 Task 7 补断言）。
- GREEN：占位用 `<Delayed>`；失败块 `role="alert"`，重试只重读失败的那一步。
- Verify: `pnpm --dir apps/home exec vitest run src/features/daily-news` 通过。
- Commit: `feat(home): loading, retry and empty states for news`

### Task 7: 往期、缺期与当天未发布

- OpenSpec tasks: 3.1
- Proves: daily-news / 翻看往期（三个 Scenario）；缺期与当天未发布 / 当天还没有、指定日期没有早报；页面语言 / 阅读中切换语言；更新与撤下的生效时间 / 撤下一期
- Files: Create `apps/home/src/features/daily-news/DateBar.tsx`；Modify `NewsPage.tsx`、`NewsPage.test.tsx`、`content.ts`
- Interfaces: `DateBar({ dates, current }: { dates: string[]; current: string })`。文字：上一期/Previous issue、下一期/Next issue、往期/Past issues、「今天的早报还没发布」/“Today's digest isn't out yet.”、「这一天没有早报」/“There is no digest for this date.”、查看最新一期/Read the latest issue。
- RED：
  - 上一期是指向 `?date=2026-12-26` 的链接；点后内容换；`router.navigate(-1)` 回到 12-27。
  - 最早一期：「上一期」不是链接且 `aria-disabled="true"`，「下一期」是链接。
  - 下拉里每个日期一项，选择后地址带该日期。
  - 系统时间 `2026-12-27T23:00:00Z`（北京 12-28 07:00）：无 `date` 参数时显示「今天的早报还没发布」和 12-27；带 `?date=2026-12-27` 时不显示。
  - `?date=2026-12-19`、`?date=abc`、日期在列表里但日文件 403：「这一天没有早报」和指向 `/news` 的链接，且不请求列表外的日文件。
  - 切换语言仍停在 `?date=2026-12-26`。
  - 「快速连点」：12-26 的响应晚于随后 12-25 的响应返回时，页面显示 12-25（换日期时 abort 上一次读取，且不显示上一期正文配新日期）。
- GREEN：`useSearchParams`；翻页用 `Link`，下拉 `onChange` 时 `setSearchParams`。
- Verify: `pnpm --dir apps/home exec vitest run src/features/daily-news` 通过。
- Commit: `feat(home): browse past digests`

### Task 8: 导航加「每日 AI 新闻」

- OpenSpec tasks: 3.2
- Proves: home-page / 顶部导航（三个 Scenario）
- Files: Modify `src/app/{nav.ts,Header.test.tsx}`、`apps/home/e2e/home.spec.ts`、`docs/baseline/design.md` §5 顶部导航行
- Interfaces: `NAV` 在 `secretary` 之后插入 `{ kind: 'link', label: 'dailyNews', href: '/news' }`。
- RED：桌面有链接「每日 AI 新闻」→ `/news`；英文为 “Daily AI News”；手机菜单链接顺序 `[origins.blog, origins.secretary, '/news', '/account', '/download']`。
- e2e/home.spec.ts 跟着改：`ENTRIES` / `ENTRIES_EN` 加新项；手机菜单链接清单；1280px 的 Tab 顺序（`tabThrough(page, 22)` 变 23）；320px 菜单内的 Tab 顺序（4 变 5）。其余断言不放宽。
- GREEN：加一项；design.md §5 改为「curryxu.com：站名、博客、我的秘书、每日 AI 新闻、下载、账号、语言」，博客原有描述保留。
- Verify: `pnpm --dir apps/home exec vitest run src/app` 通过；`pnpm --dir apps/home build` 后 `lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/home.spec.ts"` 通过（含 `overlaps`：多一项后 768px 起的页眉不重叠、不横向滚动）。
- Commit: `feat(home): link daily news in the header`

### Task 9: 假站点与端到端用例

- OpenSpec tasks: 4.1、4.2
- Proves: daily-news / 早报公开阅读 / 认证服务不可用；早报数据不可当网页打开 / 被写入了网页内容；早报按不可信内容显示（浏览器层）；翻看往期 / 上一期与浏览器后退；home-page / 地址可直接打开 / 直接打开某一期早报
- Files: Create `apps/home/e2e/news.spec.ts`；Modify `e2e/support/{site-server.ts,site-server.test.ts}`
- Interfaces: Consumes `loadDailyRequest`、`daily-headers.json`、`INDEX`、`DAYS`。假站点对 `/daily/*`：先过函数，再按 fixtures 返回 JSON 并带 `daily-headers.json` 的头；缺文件 403。另放一个 `/daily/2026-12-20.json`：`content-type: text/html`，内容含 `<script>`，不在 `INDEX` 里。
- RED：
  - site-server.test：`/daily/index.json` 带上述 6 个头；`/daily/x.html` 404；缺日 403。
  - news.spec：`/news?date=2026-12-27` 打开与刷新都是 200；全程没有 `/api/` 请求和本站以外的请求、没有弹窗；上一期 → 后退；`page.route` 让 `/api/**` 返回 500 时早报照常；直接访问 `2026-12-20.json` 触发 `download` 事件且脚本未执行；`/news` 中英、两种外观、320px（根字号 16px 与 32px）`expectAccessible` 通过；6 列表格容器可 Tab 到达并横向滚动；视口 768px 中英页眉无横向滚动条。
- GREEN：扩 `startSite`。768px 页眉另用 `overlaps(page)` 查重叠。用例失败时改实现，不放宽断言。
- Verify: `pnpm --dir apps/home exec vitest run e2e/support` 通过；`lockf -k -t 3600 /tmp/curryxu-full-check.lock make e2e E2E_APP=home E2E_ARGS="e2e/news.spec.ts"` 通过；全部 e2e 看 GitHub。
- Commit: `test(home): end-to-end coverage for daily news`

### Task 10: 体积检查覆盖 /news

- OpenSpec tasks: 4.3
- Proves: daily-news / 早报内容与版式（arch.md §6 体积）
- Files: Modify `apps/home/scripts/check-size.mjs`、`apps/home/src/check-size.test.ts`
- Interfaces: 脚本输出两处合计：「首屏 JS 合计 … B」与「/news 首屏 JS 合计 … B」；任一超过 `150 * 1024` 退出 1。
- RED：测试的假 dist 加 `assets/daily-news-x.js`（`import"./shared.js"` 静态引用）；断言两行合计；入口在限内而加上懒加载块超限时退出 1；找不到 `daily-news-*.js` 时退出 1；`import("./lazy.js")` 动态引用不计。
- GREEN：`/news` 合计 = 首屏文件 + `assets/daily-news-*.js` + 它按 `from"./x.js"` / `import"./x.js"` 递归引用的块（去重）。不用 Vite manifest（会随 dist 上传）。
- Verify: `pnpm --dir apps/home exec vitest run src/check-size.test.ts` 与 `pnpm --dir apps/home build` 通过，两行合计都 ≤ 153600。
- Commit: `test(home): include the news chunk in the size budget`

## Review Focus

1. 快速连点「上一期」：慢响应不能盖住后点的那期（Task 7「快速连点」）。
2. 请求一直不返回：15 秒后给出失败与重试，不停在占位（Task 3）。
3. 模型写出 `[注]: …` 这类行：Markdown 会当链接定义吞掉，必须仍可见（Task 4）。
4. 很长的无空格串在 320px：页面不能出现横向滚动条（Task 5 样例、Task 9）。
5. 768px 时导航多了一项、英文更长：页眉不能挤出屏幕（Task 9）。

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 2（`/daily/*`）、5（`/news`） |
| 1.3 | 2 |
| 1.4 | 2 |
| 2.1 | 3 |
| 2.2 | 4 |
| 2.3 | 5 |
| 2.4 | 6 |
| 3.1 | 7 |
| 3.2 | 8 |
| 4.1 | 9 |
| 4.2 | 9 |
| 4.3 | 10 |

公开版内容规则（D9）和「同一天重发」的写入端在 aidaily 仓库实现与测试（tasks.md Workflow follow-up）。
