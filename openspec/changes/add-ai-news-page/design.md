# Design

## Context

动机见 proposal.md。现状（2026-12-27 查看代码所得，未对线上执行任何 AWS 命令）：

- curryxu.com：CloudFront + 私有 S3 桶，桶策略只放行 `site/*`；CSP 为 `connect-src 'self'`、`img-src 'self'`；页面地址登记在 viewer-request 函数的 `PAGES`，`edge.yaml` 内联同一份。登录接口 `/api/*` 同域。发布与回退只用 `s3 cp`，没有 `sync --delete` 或 `s3 rm`。
- 导航、中英文、页面外壳、新令牌在 `update-home-profile`（未合入）。本 change 以它为基线。
- aidaily：ECS 定时任务，早报由 `_run_morning_push` 拼四段（`<!-- SECTION:x -->`）加 YAML 头，写到自己的桶 `news-data/`（8 天过期）。该桶四项公共访问全部阻止、SSE-S3、没有桶策略，由管理员手动部署的 `ai-daily-ci` 栈管理；任务角色在自动部署的 app 栈。
- 早报是大模型写的，写法会变。样本里有 `<session id>` 这类像标签的文字、表格、给作者看的说明。

## Goals / Non-Goals

**Goals**：公开读早报；外部内容进不了登录域名的执行环境；两个项目各自发布。
**Non-Goals**：同 proposal.md；另外不做服务端渲染、不新增任何服务端计算。

## Decisions

来源「人确认」指 owner 或任务书给定；「Agent 自定」随方案一起批准。

**批准记录**：owner 2026-12-27（待办 82，事件 e1752）对「『每日 AI 新闻』可以按这个方案做吗?」答复「可以，按这个做」。问时附样图（电脑、手机截图与整页 html），逐条写明、记为「人确认」的只有：

- 样子照样图；地址 curryxu.com/news，不登录就能看。
- aidaily 生成早报后几分钟内自动出现，公开前没有人看。
- 写给他自己看的话先去掉（例：「今日跳过说明」）；没取到评论的新闻不显示讨论总结。
- 往期从 aidaily 改好那天开始攒，一直保留；可以用一条命令撤下。
- 每月多花不到 0.1 美元。
- 「前一天」改「上一期 / 下一期」；开头注明「内容由 AI 生成，请以原文为准」；来源数量写「300 多个」。
- 一处偏离：网页直接读文件，不走统一的公开接口（arch.md §3）。
- 先后：aidaily 部分由它的 bot 另写方案给他看；网站这边等首页改版合并后开始写代码，分支推到 GitHub 跑检查，不合并、不发布；上线那天由他运行几条 AWS 命令。

**D1 CloudFront 直接读 aidaily 桶里的公开目录 `public/daily/`** —— 来源（Agent 自定，随方案一起批准）—— 依据 arch.md §7 最小权限。

| | A：aidaily 写进本站桶 | B：CloudFront 读 aidaily 桶（选） |
|---|---|---|
| 跨项目写权限 | aidaily 能写登录站点的桶（限前缀） | 没有。aidaily 只写自己的桶 |
| 本站桶重建或清理 | 早报一起丢 | 不受影响 |
| 读权限 | 不变 | 分发多一个只读 `public/*` 的授权 |
| 要改的栈 | 本站边缘栈 + aidaily app 栈 | 本站边缘栈 + aidaily app 栈与 ci 栈 |

做法：
- `ai-daily-ci` 栈给桶加策略：主体 `cloudfront.amazonaws.com`，动作只有 `s3:GetObject`，资源只有 `public/*`，条件 `AWS:SourceArn` 等于本站分发。不给 `ListBucket`。公共访问阻止保持全开。
- 本站分发加一个源（OAC，`OriginPath: /public`）和缓存行为 `/daily/*`。桶名按 `ai-daily-<账号>-<区域>` 拼出，仓库里不写账号号。
- 读不到配置、原文的三层保证：桶策略只到 `public/*`；源路径固定 `/public`；函数只放行两种文件名（D2）。

**D2 数据只能当数据读**（A、B 都需要，因为内容都从 curryxu.com 这个来源发出）—— 来源（Agent 自定，随方案一起批准）：
- `/daily/*` 单独的响应头策略，全部覆盖源站：`Content-Security-Policy: default-src 'none'; sandbox; frame-ancestors 'none'`、`X-Content-Type-Options: nosniff`、`Content-Disposition: attachment`，加现有的 HSTS、X-Frame-Options、Referrer-Policy。直接打开只会下载；即使浏览器仍呈现，也没有脚本、没有本站来源、不能提交表单。
- 单独的 viewer-request 函数：只放行 `^/daily/(index|\d{4}-\d{2}-\d{2})\.json$`，其余 404。源文件放 `apps/home/edge/`，`edge.yaml` 内联，测试比对一致（沿用现有做法）。
- 行为只允许 GET、HEAD，边缘不缓存（D5）。页面请求用 `credentials: 'omit'`、`cache: 'no-cache'`。
- IAM 没法限制上传内容的类型，所以防线放在 CloudFront，不依赖 aidaily 上传时写对。

**D3 公开格式是 JSON，四段正文仍是 Markdown** —— 备选：整份结构化 JSON（要求模型输出 JSON 或解析它多变的写法，一变就丢字）；原样放 Markdown 文件（浏览器要解析 YAML 和分段标记，且会带出标题、导语等不用的字段）—— 来源（Agent 自定，随方案一起批准）。

```
public/daily/index.json        {"version":1,"dates":["2026-12-27","2026-12-26"]}   按日期从新到旧
public/daily/2026-12-27.json   {"version":1,"date":"2026-12-27","publishedAt":"<ISO 8601>",
                                "sections":{"rss":"…","github":"…","hackernews":"…","insights":"…"}}
```

- 缺省或空串的部分页面不显示。每段在按 D9 删完内部说明之后，去掉第一个 `## ` 标题（部分标题由页面给，才能跟随语言；样本里 Hacker News 段的标题排在数据说明后面）和 HTML 注释。
- `version` 不是 1、字段类型不对、JSON 解析失败一律按读取失败处理。
- 契约写进 `docs/contracts/daily-digest.md`，两个仓库以它为准。

**D4 只用 `marked` 切词，页面自己把词元拼成 React 元素** —— 来源（Agent 自定，随方案一起批准）—— 依据 arch.md §4、§6、§7。
- 依赖：`marked` 18（用途：GFM 切词；MIT；零依赖；实测打包 gzip 21 KB），只在 `/news` 的懒加载块里。
- 备选 `react-markdown` + `remark-gfm`（MIT，99 个包，实测约 50 KB）：首页改版现有首屏 111.7 KB，加上后约 162 KB，超过 150 KB。自写解析器：大模型写法多变，自写的更容易丢字。`marked` + DOMPurify + `innerHTML`：要用 `dangerouslySetInnerHTML`，不做。
- 规则：只生成白名单元素（标题、段落、列表、引用、表格、强调、删除线、行内与块代码、分隔线、链接、换行；段内换行照样换行显示）；`html` 词元和认不出的词元按原始文字输出；链接仅当地址能解析为 `https:` 时生成 `<a target="_blank" rel="noopener noreferrer">`，否则只输出链接文字；图片只输出替代文字。
- 切词用默认选项：给 `lexer` 传选项对象会替换掉默认值，GFM 表格随之失效（做样图时实测）。
- 正文里任何级别的标题降到 h3（`####` 及以下为 h4），保证页面只有一个 h1、不跳级。

**D5 日期列表由 `index.json` 给出，长期保留** —— 备选：CloudFront 列目录（要给 `ListBucket`，返回 XML）；前端按日期逐个试（缺期多一次失败请求）—— 来源（Agent 自定，随方案一起批准）。
- aidaily 发布时先写当日文件，再按公开目录里实有的文件重写 `index.json`（丢了能自愈）。
- `public/` 不设过期。一天约 20–30 KB，一年约 11 MB。
- 边缘不缓存：`/daily/*` 用 AWS 托管的 CachingDisabled（`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`，`/api/*` 已在用），不挂 OriginRequestPolicy，查询串、Cookie、请求头都不转发给源。新发布、重发、撤下几乎马上生效，不依赖上传方写对缓存头。来源（Agent 自定，协调者评审决定；**owner 已批准**：2026-12-27，待办 82，事件 e1763，答复「可以 | 只限早报数据」，批准范围只限早报数据不进缓存）：自建缓存策略要扩大部署权限，能不扩大就不扩大。备选：自建缓存策略（默认 60 秒、最长 300 秒）。aidaily 上传时仍带 `Cache-Control`（index `max-age=60`，日文件 `max-age=300`）。
- 代价：每次打开页面回源读两个小文件；缓存关闭时 CloudFront 不压缩，日文件按约 20–30 KB 原样传输。个人站访问量下费用仍在每月 0.1 美元以内，访问量大了再加缓存。源的 403、404 按 CloudFront 默认的错误缓存时间最多留 10 秒。
- 页面用 `cache: 'no-cache'` 读取，免得浏览器自己缓存。
- 不回填历史：aidaily 的改动先于页面上线合入，上线时已攒下几天。上线前的旧早报带内部说明，不补。

**D6 页面地址 `/news`，某一期用 `/news?date=YYYY-MM-DD`** —— 备选：`/news/2026-12-27`（函数白名单要做模式匹配，与路由一致性测试变复杂）—— 来源（Agent 自定，随方案一起批准）。查询串不参与缓存键，函数看不到它，白名单只加 `/news` 一项。

**D7 各种情况** —— 来源（Agent 自定，随方案一起批准）：

| 情况 | 显示 |
|---|---|
| 当天还没发布 | 最新一期，上方注明「今天的早报还没发布」（按 Asia/Shanghai 判断当天） |
| 某天没有 | 翻页跳过；日期列表没有该天；直接访问显示「这一天没有早报」与最新一期链接 |
| 一天两份 | 晚报不公开；早报重跑覆盖同一文件，以最后一次为准 |
| 加载 | 超过 1 秒显示占位（design.md §6，复用 `Delayed`） |
| 读取失败 | 「早报没有读取到」+「重试」；日期列表已读到时仍可翻别的期 |
| 某部分为空 | 连标题不显示 |
| 没有评论 | 那条新闻没有讨论总结一节，页面不补提示（D9） |

翻页按钮叫「上一期 / 下一期」而不是样图的「前一天」，因为会跳过缺期。日期按 design.md §9 显示为 2026-12-27，不用样图的「12 月 27 日」。

**D8 页面结构与样式** —— 来源：版式照样图（人确认），其余 Agent 自定，随方案一起批准。
- `features/daily-news`（懒加载）、`lib/daily-feed`（读取与校验，组件里不散写 `fetch`）。外壳用 `showcase`。`NAV` 加一项。
- 字号：h1 用 `text-page-title`(-phone)，说明与日期 `text-xl`，部分标题 `text-2xl`（手机 `text-section-phone`），条目标题 `text-xl`，正文 `text-lg`，行高 `leading-reading`，次要说明 `text-sm`。不新增令牌。正文栏最宽 55rem（样图 928px 减两侧边距）。链接用 `accent-text` 常驻下划线。不超过 3 列的表格不设最小宽度，单元格折行（只有第一列可在词中间折，数字不拆开）；更宽的表格在自己的容器里横向滚动，容器可用键盘聚焦。
- 说明文字照样图：「每天从 300 多个来源里，用 AI 挑出最值得看的几条。」（英文 “Every day, AI picks the few most worth reading from more than 300 sources.”；aidaily 健康记录 12-24 至 12-27 每天 370 个订阅源，来源：人确认）AI 标识放在日期下面：「内容由 AI 生成，请以原文为准。」（英文 “AI-generated content. Check the original sources.”），页面很长，放页末多数人看不到；页末只留「基于开源项目 AI Daily。」（英文 “Built on the open-source project AI Daily.”）。来源：人确认。「AI Daily」链到上游 https://github.com/YeeKal/ai-daily（MIT）。
- 不显示早报 YAML 里的标题、导语、要点（任务书列的内容里没有它们）。

**D9 不公开的内容在 aidaily 按数据和结构去掉，字词匹配只作最后一道；网页不做删除** —— 备选：只靠改提示词（大模型不保证照做）；只靠词表（拿分块早报试过会漏：12-18、12-22 的换了说法，12-23 的「原文争点」在说明删掉后会被当成评论区观点）—— 来源（人确认：按数据和结构去掉；具体规则 Agent 自定，随方案一起批准；四种情况是 owner 看过样图之后补的细节，同为 Agent 自定）—— 依据 BR-5。

生成时的提示词要求不写未入选项目、缺了什么、偏好与规则；某条没有评论时不写「讨论总结」和「HN 关注点」。提示词之外，aidaily 生成公开版时用代码处理（有测试），输入是四段 Markdown 和 Hacker News 每条的 `enrich_story` 结果：

1. **有没有拿到**，逐条判断。评论：`top_comments` 非空。正文：`link_content` 非空，且不是拦截页（如要求启用 JavaScript、人机验证；12-20 第三条为样本，特征清单由 aidaily 定）。有无评论时有时无（12-22 有一条是真实评论），不能按整份早报判断。
2. **对号**：按段内的 `item?id=`；没带的按「原文」链接，再按标题，都要求唯一。对不上的按「有正文、没评论」处理。
3. **按四种情况处理**：
   - 评论和正文都没有：整条由代码按数据重写，只有标题、分数与评论数、原文链接、讨论页链接。
   - 有评论、没正文（如没写正文的 Ask HN）：只保留标题、分数行、「讨论总结」和链接行，其余去掉。
   - 有正文、没评论：只保留标题、分数行、「内容总结」小节（去掉其中的「HN 关注点」项及子项）和链接行，其余整节去掉。
   - 都有：整条保留。
   中间两种用保留清单，而不是认要删的小节名，模型换了小节名也漏不出去。四种处理完都还要过第 6 条词表。
4. **Hacker News 段**第一条新闻之前，除标题外的文字去掉。
5. **GitHub 段**最后一个项目之后的文字去掉（分隔线之后；没有分隔线时，从第一个不属于项目模板字段的段落起）。「今日跳过说明」在这里。
6. **最后过词表**。各段都用：`top_comments`、`link_content`、`跳过说明`、任一条偏好原文。只在 Hacker News 段用：`数据说明`、`本批`、`本次输入`、`输入未`、`输入中`（别的段用这些常见词会误删新闻）。命中的段落、列表项、引用块整块删；删完只剩小节标题的连标题删。

记录每条规则删了几处。只影响公开版，Discord 版不变。协调者用同样 9 份试过按此思路的处理（评论有无为手工标注）：26 节无评论的讨论总结全部去掉，唯一有真实评论的一节保留；剩 3 行缺数据的话都在没拿到正文的新闻里，由第 3 条的保留范围去掉。

**D10 撤下与开关** —— aidaily 提供按日期撤下公开版的命令和关闭公开发布的配置项 —— 内容自动发布、没人先看，必须能撤 —— 来源（Agent 自定，随方案一起批准）。

**D11 能力命名 `daily-news`，归内容站，访客可读** —— prod.md §5 把「AI 资讯」列作需登录的工具示例；这里是公开内容页，按 BR-6 显式声明访客可用 —— 来源（人确认不登录可看；命名 Agent 自定，随方案一起批准）。在 prod.md §3 登记。

**D12 依赖 `update-home-profile`** —— 它合入 main 后本 change 才开工；`home-page` 的 MODIFIED 按它的 delta 写，它归档后要按主规格重新核对 —— 来源（人确认）。

**D13 写 plan 时补充的决定**（2026-12-27，批准之后做出）—— 来源（Agent 自定；协调者已看过，owner 未看过）：
- 源没有 `ListBucket`，缺文件时返回 403：页面把某日文件的 403、404 当作「这一天没有早报」，日期列表的任何非 200 当作读取失败。
- 读取超过 15 秒按失败处理。某日文件里的 `date` 与请求的日期不一致按无法识别处理。
- 英文界面文字见 plan.md Task 5、6、7。

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §1 CloudFront 静态页来自私有桶、`/api` 回源 ALB | 加第三个源：另一项目桶的 `public/*` | **改基线**：§1 表格记一句（D1） |
| arch.md §1 CloudFront 缓存公开内容、遵循源站 `Cache-Control` | `/daily/*` 不缓存（D5） | **偏离**：不扩大部署权限；访问量小（已批准：owner 2026-12-27，待办 82，事件 e1763，只限早报数据） |
| arch.md §1、§3 前端栈与分层 | Vite + React Router；`features / lib / components` | 否 |
| arch.md §2、§5 绿灯与测试分层 | 见 Test Strategy，不访问真实 AWS | 否 |
| arch.md §3 接口约定（公开读接口在 `/api/v1/`） | `/daily/*` 是静态数据文件，不是接口；契约另写文档 | **偏离**：没有后端进程，走 `/api` 要新增服务 |
| arch.md §3 集成适配层（`core`） | 适用于后端；前端的读取集中在 `lib/daily-feed` | 否 |
| arch.md §4 禁止组件散落 fetch、`dangerouslySetInnerHTML` | D4、D8 | 否 |
| arch.md §6 首屏 JS ≤ 150 KB | 懒加载；`/news` 合计预计约 137 KB，构建检查加查该页 | 否 |
| arch.md §7 最小权限、桶私有、依赖说明 | D1、D2、D4 | 否 |
| arch.md §7 输入白名单 | 元素与链接协议白名单（D4） | 否 |
| arch.md §8 发布与告警 | owner 手动发布；发布失败告警在 aidaily | 否 |
| design.md §2、§4 令牌、阅读栏 42rem | 只用现有令牌；栏宽 55rem | 否（42rem 限文章正文；本页按样图） |
| design.md §5 顶部导航、链接 | 加一项；链接常驻下划线 | **改基线**：§5 导航项清单 |
| design.md §6、§7、§8 状态、可访问性、响应式 | 见 spec 各 Scenario；正文 `lang="zh-CN"` | 否 |
| design.md §9 文案、日期格式 | 日期 `2026-12-27` | 否 |
| prod.md §1 不做多语言（`update-home-profile` 改写中） | 界面双语，早报正文只有中文 | 否（任务书确认） |
| prod.md §3 能力地图 | 登记 `daily-news` | 改基线 |
| prod.md BR-5 消毒 | D4 | 否 |
| prod.md BR-6 | 显式声明访客可读（D11） | 否 |
| prod.md BR-9 | 不收集访客数据 | 否 |
| prod.md BR-10 外部集成 | S3 授权读取；失败只影响本页 | 否 |
| prod.md BR-11、BR-12、AC-4 | 访问本页不触发任何 AI 调用，费用在 aidaily 现有任务里 | 不适用 |
| prod.md AC-1 | 只读得到公开副本（spec「公开范围限于公开副本」） | 否 |
| prod.md AC-2、AC-5 | 无登录功能、无个人数据 | 不适用 |
| prod.md AC-3、AC-6 | 缺期、空、失败、重试的 Scenario | 否 |
| prod.md 遗留事项「AI 生成内容标识」 | 日期下显著注明由 AI 生成（D8） | 基线未定义；处理依据见 Open Questions |

现有规格：`curryxu-com-deployment` 的要求不变（新源不改安全头、发布、回滚行为）；`site-shell` 管博客外壳，不改。

## Risks / Trade-offs

- [AI 写的关于公司与个人的说法未经审核就公开] → 页面注明；可按日撤下（D10）。
- [对不上号的新闻一律不显示讨论，可能丢掉真实评论] → 接受；宁可少显示。
- [模型没按模板写，结构规则认错边界] → 保留清单与对号失败都偏向少显示；记录删除数量。
- [偏好被改写后出现在正文，字符串匹配抓不到] → 生成时提示词禁止；残余风险告知 owner。
- [发布时误删正常段落（如新闻本身提到 `top_comments`）] → 只删该块，记录数量；只影响公开版。
- [aidaily 停发，页面停在旧的一期] → 页面写明日期并注明当天未发布。
- [换掉分发（ID 变化）后读不到] → 桶策略参数要一起更新，写进两边的运维文档。
- [正文靠脚本渲染，搜索引擎收录有限] → 本期不处理。

## Migration Plan

顺序（本站分支推到 GitHub 跑检查，上线前不合并、不发布）：
1. `update-home-profile` 合入 main。
2. aidaily 出 PR 并合入（自动部署 app 栈，任务角色获得 `public/daily/*` 写权限）。
3. owner 手动部署 `ai-daily-ci` 栈，传本站分发 ID（桶策略）。
4. aidaily 开启公开发布，开始攒数据；owner 看一两期公开版文件。
5. 本站合入；owner 运行 `infra/edge.sh`（新源、行为、函数、响应头、`PAGES` 加 `/news`），再发布静态页。

回退：静态页按版本回滚，早报数据不在本站桶，不受影响；边缘栈多出的行为无害；要停止公开，关 aidaily 开关并删公开目录，或撤掉桶策略（本页显示读取失败）。

费用：S3 存储与请求、CloudFront 流量按个人站访问量估算每月不足 0.1 美元；不新增常驻资源。

## Test Strategy

| 层 | 证明的 Scenario |
|---|---|
| Vitest 单元（`lib/daily-feed`、渲染器） | 数据校验与无法识别；标签与脚本；非 https 链接与图片；没见过的写法；当天判定（北京时间边界） |
| Vitest 组件 | 早报公开阅读、内容与版式、页面语言、翻看往期、缺期、加载与失败重试、导航两项 |
| 边缘测试（`apps/home/edge`） | 其他文件名 404、编码与 `..` 路径、`PAGES` 与路由一致、直接打开某一期 |
| 模板测试（`infra/tests`） | 新源只读、`OriginPath`、响应头策略、缓存关闭（CachingDisabled、无 OriginRequestPolicy）、只允许 GET/HEAD、内联函数一致 |
| 脚本测试（`infra/tests`） | 网页发布与回退只写本站桶 |
| Playwright（含 axe） | 320px 宽表格、两种外观、键盘、`/news` 状态码与刷新、浏览器后退、不发 `/api` 与外部请求 |
| 体积检查 | `/news` 首屏 JS ≤ 150 KB |
| aidaily 仓库 pytest | 公开版只含给读者看的内容（样本含 12-18、12-20、12-22、12-23）、同一天重发、撤下后的索引 |
| 上线后人工验收 | 响应头与附件下载、读不到原始早报、匿名访问存储 403、5 分钟内生效、撤下 |

绿灯：`make check`；端到端：`make e2e E2E_APP=home`。

## Open Questions

- 无未决项。AI 标识已处理（来源：协调者查证后要求）：《人工智能生成合成内容标识办法》第十条要求发布生成内容的人主动声明，第四条允许标在文本起始、末尾或中间；本页在开头声明。个人网站是否在适用范围内不确定，照做无害。配套强制性国标 GB 45438-2025 的全文没有看到，故用「AI」加「生成」的直白写法。
