# add-owner-insights Implementation Plan

> 按任务用 superpowers:subagent-driven-development + test-driven-development 执行；步骤顺序都是：写失败测试 → 确认失败 → 实现 → 通过 → 提交。

Spec: openspec/changes/add-owner-insights/（数据约定：docs/contracts/owner-console.md 第 0、2 节）
Execution: superpowers:subagent-driven-development（禁止 Native / executing-plans）
Standards: docs/sdd/sdd-standard.md、docs/baseline/README.md

**Goal:** 站长在后台看到概况、用户名单和一个用户，范围不超出隐私政策 V3.12「管理页面」一段。

**Architecture:** 登录服务 `admin/` 加三个只读接口，账号数据自己查，统计向两个子站取并按白名单重建；`apps/home` 后台懒加载块里加两个标签、详情页和手写图表。

**Tech Stack:** NestJS 12、TypeORM、Vitest + testcontainers；React 19、React Router 8、Playwright。

**前提：** 分支已合入做完页面的 `add-owner-console` 和最新的 `main`。页面任务改的是它建的 `features/admin`、`lib/admin-api`；名字对不上时以代码为准。

## Global Constraints

- 绿灯 = `make check`（arch §2）；另跑 `make e2e`。
- 日志为结构化 JSON，不记录邮箱、令牌、完整请求体（arch §4）；本功能还不记账号编号和子站回复。
- 所有外部调用必须设置超时（arch §4）：问子站 5 秒，页面问登录服务 15 秒。
- TypeScript strict，禁止 `any`；组件内不散落 `fetch`（arch §4）。SQL 只在 `*.repository.ts`，参数化。
- 首屏 JS ≤ 150 KB gzip（arch §6）；不加任何依赖。
- 颜色、字号、间距只用令牌；320px 无横向滚动；焦点环可见（docs/baseline/design.md §2、§7、§8）。
- 页面只显示政策 V3.12「管理页面」列的内容；后台文案只用简体中文。
- 账号编号不进网址、日志、浏览器存储和 DOM 属性。不改 `docs/contracts/owner-console.md`。
- 仓库公开：测试样例只用 `example.com` 之类的编造数据。

## Review Focus

- 子站日期或钟点越界（`weekday: 0`、`hour: 24`、`2026-13-01`）→ 那块 `unavailable`（Task 3）。
- 昵称、文章标题、插件名、步骤句子里带 `<img onerror>` → 按文字显示（Task 5、6）。
- 慢回复晚到：换范围、翻页、点 A 返回再点 B → 不盖掉新内容，不把 A 显示在 B 下（Task 5、7）。
- 手改片段 `#users/0`、`#users/999`、`#nope` → 第 1 页、空页带回第 1 页的链接、要我做的（Task 5）。
- 别处退出后按后退回到详情 → 重新查询，旧的人不残留（Task 5）。

## Tasks

### Task 1: 进入条件与参数
- OpenSpec tasks: 1.1
- Proves: owner-console / 统计接口只给过了两步验证的站点所有者；参数不合格时拒绝
- Files: Modify `apps/auth/src/admin/{admin.controller.ts,admin.module.ts}`、`apps/auth/test/integration/admin-access.test.ts`；Create `apps/auth/src/admin/{params.ts,insights.service.ts}`、`apps/auth/test/unit/admin-params.test.ts`
- Interfaces: `GET overview?days=`、`GET users?page=`、`POST user`（`@HttpCode(200)`）；`parseDays(raw: unknown): 7|30|90|null`（缺省 30）、`parsePage(raw: unknown): number|null`（缺省 1，`/^[1-9]\d{0,5}$/`）、`parseAccountId(raw: unknown): string|null`（`/^[1-9]\d{0,18}$/`）；`null` → 400 `request.invalid`；`InsightsService.overview(days)`、`users(page)`、`user(ownerId, id)` 先返回空对象占位（三个方法的 `ownerId` 参数 Task 3 定），在 `admin.module.ts` 注册，控制器调它
- RED: `admin-access.test.ts` 现有的每一种打不开（没登录、普通用户过没过两步、过期、停用、已退出、坏 Cookie、访问令牌、`X-Client: app`、其他方法、换写法、没配置、子站令牌冒充）改成对四个接口各跑一遍；`POST` 另加：同正文比对不存在的 `POST`（404）；缺 `Origin`、坏 JSON、超大正文是 403、400、413，不能用断言 404 的 `expectMissing`，只逐字比对两边应答（缺 `Origin` 要绕开 harness 默认加的请求头）。所有者未过两步 403；坏参数：别人 404、所有者 400；`days=7&days=30` 400。
- GREEN: 校验写在控制器里、守卫之后。超过 int8 上限的编号按「没有这个账号」404，不进数据库。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/admin-params.test.ts test/integration/admin-access.test.ts` 全过

### Task 2: 账号数据
- OpenSpec tasks: 1.2
- Proves: owner-console / 登录服务只出账号的这几项；最近登录按现存会话算；用户名单每页 50 人
- Files: Create `apps/auth/src/admin/{admin.repository.ts,mask-email.ts,range.ts}`、`apps/auth/src/migrations/1767139200000-users-created-at.ts`、`apps/auth/test/unit/{mask-email,range}.test.ts`、`apps/auth/test/integration/admin-users.test.ts`；Modify `admin/admin.module.ts`（注册 `AdminRepository`）、`entities/user.entity.ts`（`@Index('idx_users_created_at', ['createdAt','id'])`）、`database.ts`、`test/integration/migration.test.ts`
- Interfaces: `maskEmail(email: string): string`；`range(now: Date, days: number): { from: string; to: string; start: Date; end: Date }`（北京日历，到昨天）；`AdminRepository.counts(start, end): Promise<{total:number; new:number}>`、`page(page: number): Promise<{items: AccountRow[]; total: number}>`、`account(id): Promise<AccountRow|null>`、`lastSeen(userIds: string[]): Promise<Map<string, Date>>`；`AccountRow = {id: string; nickname: string|null; email: string; createdAt: Date}`
- RED: 遮法表驱动：spec 四例，加 `ab@`→`a***@`、`abc@`→`a***@`、emoji 按码点、`a@b@example.com`→`a***@example.com`、无 `@`→`***`、`@example.com`→`***@example.com`。范围在北京 00:00 前后各一例。51 个账号两页、同一注册时间按编号倒序、封禁计入、注销后消失；两会话取晚者、无会话 `null`、过期未清的算；`lastSeen([])` 不查库；一页 1 人与 50 人发出的查询条数相同；`SET enable_seqscan=off` 后 `EXPLAIN` 名单用到 `idx_users_created_at`；迁移可回退再执行。
- GREEN: `page` 用 `ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET`；`lastSeen` 为 `max(updated_at) … WHERE user_id = ANY($1::bigint[]) GROUP BY user_id`。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit/mask-email.test.ts test/unit/range.test.ts test/integration/admin-users.test.ts test/integration/migration.test.ts` 全过

### Task 3: 向两站取统计并组装
- OpenSpec tasks: 1.3
- Proves: owner-console / 统计页一个站出问题只影响它那一部分；统计接口只读且取来的不保存；账号编号不进网址日志和浏览器存储
- Files: Modify `admin/{admin.controller.ts,admin.module.ts,insights.service.ts,site-client.ts,http-site-client.ts,todo.service.ts,todo-parse.ts}`、`test/integration/fake-site-client.ts`、`test/unit/site-client.test.ts`；Create `admin/{site-block.service.ts,parse-fields.ts,insights-parse.ts}`、`test/unit/insights-parse.test.ts`、`test/integration/admin-insights.test.ts`
- Interfaces: `SiteClient.post(url: string, token: string, body: unknown): Promise<SiteReply>`；`SiteBlockService.block<T>(ownerId, site, call, parse): Promise<Block<T>>`（从 `TodoService.block` 挪出，两处共用）；`parse-fields.ts` 放现有的 `text/count/flag/instant/list/parser`，`list(value, item, limit = 50)`，另加 `date`。解析出的类型（字段见约定 2.2–2.5）：`SecretaryOverview`、`SecretaryRow`、`SecretaryUser`（`usage: 'off'|'none'|'on'`，仅 `on` 有其余字段）、`BlogOverview`（`since: string|null`）、`BlogRow`、`BlogUser`。响应：overview `{from,to,users,secretary,blog}`；users `{items,page,pageSize:50,total,secretaryStatus,blogStatus}`，每项 `{id,nickname,email,createdAt,lastSeenAt,secretary,blog}`；user `{user,secretary,blog}`
- RED: 地址、方法、正文 `{ids}`/`{id}`、`?days=`、受众正确；`post` 带 `Content-Type`，超时、302、超 1 MB 同 `get`。解析：`off`/`none` 带多余字段只剩 `usage`；上限 `actions` 8、`hours` 168、`commonHours` 3、`steps` 200、`topPosts` 5、`published`/`pending` 50、`daily` 90；`weekday` 1–7、`hour` 0–23、日期合法，否则不合格；步骤句子按 200 字截断。集成：404→`not_ready`、503/超时/坏回复→`unavailable` 且另一块 `ok`；秘书缺一个编号→整块 `unavailable`；博客缺→该行 `blog: null`；空页与不存在的账号不发请求；响应里没有完整邮箱和约定外字段；`POST user` 的 `user.lastSeenAt` 有会话给最晚时间、无会话给 `null`；失败日志恰一行、不含编号邮箱正文；成功不记；`users`、`auth_sessions` 全行前后相同、无 `set-cookie`。
- GREEN: `InsightsService` 换掉 Task 1 的占位，接 `AdminRepository` 和 `SiteBlockService`（后者在模块注册）；`overview`、`users`、`user` 第一个参数是 `ownerId`，控制器传入；`user` 查到账号后调 `lastSeen([id])`。两站 `Promise.all`；名单空时两个状态给 `ok`、不调用。
- Verify: `pnpm --dir apps/auth exec vitest run test/unit test/integration/admin-todo.test.ts test/integration/admin-insights.test.ts` 全过

### Task 4: heat 令牌
- OpenSpec tasks: 3.1
- Proves: owner-console / 图表不靠颜色和鼠标也能读到数值
- Files: Modify `apps/home/src/styles/{tokens.css,tokens.test.ts}`、`docs/baseline/design.md`（§2.2、取值表、§2.4 各加一行）
- Interfaces: `--heat-1`…`--heat-4`（取值见 design.md D9）
- RED: 令牌齐全；两种外观下 `heat-1` 对 `bg`、`surface`、`surface-warm`、`bg-showcase` ≥ 2，四档对 `surface` 的对比单调递增。
- GREEN: 照 D9 取值。
- Verify: `pnpm --dir apps/home exec vitest run src/styles` 全过

### Task 5: 标签与用户名单、详情
- OpenSpec tasks: 2.1、2.2、2.3
- Proves: owner-console / 后台分三个标签；用户页列出每个人的概要；一个用户页给出习惯和操作记录；关掉使用统计的人秘书部分只写已关闭；参数不合格时拒绝（账号已注销）
- Files: Modify `apps/home/src/lib/admin-api/{client.ts,types.ts,client.test.ts}`、`features/admin/{AdminPage.tsx,text.ts,admin.module.css,AdminPage.test.tsx}`；Create `features/admin/{UsersView.tsx,UserView.tsx,BlockState.tsx,useAdminQuery.ts,UsersView.test.tsx,UserView.test.tsx}`
- Interfaces: `overview(days)`、`users(page)`、`user(id)`，返回 `{kind:'ok'; data} | {kind:'not_found'|'mfa_required'|'unreachable'}`；`user` 用 `POST`、JSON 正文 `{id}`。`useAdminQuery(load, key)`：只认最后一次请求，超过 1 秒才给 `loading`。`BlockState({status, onRetry})`：「还没接上」/「读不出来」+「重试」
- RED: 标签链接带 `aria-current`；片段与页码决定视图；404/403 清掉数据；`secretaryStatus: 'unavailable'` 时表上方一处「读不出来」加「重试」、秘书栏各格写「读不出来」，`blogStatus: 'not_ready'` 时写「还没接上」无「重试」；详情里一块 `unavailable` 另一块照常；名单与详情接口 500 时「暂时打不开」加「重试」；名单各列、「没填昵称」「查不到」「已关闭」「没有使用记录」、总人数、上一页下一页是链接、表格外框可聚焦；点人后 `location`、`history.state`、两种 storage、DOM 属性里没有编号，焦点到标题；后退回原页并把焦点还给那一行；带详情标记但内存没有编号时显示名单；详情各项与「只列最近 200 步」；`usage:'off'` 加多余字段仍只有「已关闭」；查人 404 后名单 ok → 「这个账号已经不在了」，名单也 404 → 页面不存在；Review Focus 第 2–5 条。
- GREEN: 人名是按钮不是链接；进详情 `navigate(同一地址, { state: { detail: true } })`；日期按北京时间 `YYYY-MM-DD`，步骤时间 `HH:mm`；固定文案照 spec。
- Verify: `pnpm --dir apps/home exec vitest run src/features/admin src/lib/admin-api` 全过

### Task 6: 图表
- OpenSpec tasks: 3.2
- Proves: owner-console / 图表在数据很少时照样看得懂；图表不靠颜色和鼠标也能读到数值
- Files: Create `features/admin/charts/{LineChart.tsx,BarList.tsx,HeatMap.tsx,DataTable.tsx,scale.ts,charts.module.css,charts.test.tsx,scale.test.ts}`
- Interfaces: `niceMax(max: number): number`（≥1 的整数，取 1/2/5×10^k）；`heatLevel(n, max): 0|1|2|3|4`（`ceil(n*4/max)`）；`LineChart({title, points:{date,value}[], unit})`、`BarList({title, rows:{label,value}[], unit})`、`HeatMap({title, cells:{weekday,hour,users}[]})`，空数组各给一句话
- RED: `niceMax(0)=1`；`heatLevel(0,1)=0`、`(1,1)=4`；一个点、全 0 不出现 `NaN`；折线左右键与 Home/End、格子图四个方向键，读数行写「MM 月 DD 日：N 人」「周一 8 点：N 人」且 `aria-live`；指针按下同一读数；表格数值与输入一致；图例写各档区间；`no-hardcoded-values.test.ts` 过。
- GREEN: 折线 SVG `preserveAspectRatio="none"` 加 `vector-effect="non-scaling-stroke"`，文字放在 SVG 外不随图缩放；点用圆头零长线段；尺寸经 React `style` 设（现有内容安全策略允许）。
- Verify: `pnpm --dir apps/home exec vitest run src/features/admin/charts src/styles` 全过

### Task 7: 概况页
- OpenSpec tasks: 3.3
- Proves: owner-console / 概况页给出全体数字；博客每天阅读从开始记的那天画起
- Files: Create `features/admin/{OverviewView.tsx,OverviewView.test.tsx}`；Modify `AdminPage.tsx`、`text.ts`、`admin.module.css`
- Interfaces: Consumes Task 5 的 `overview`、`useAdminQuery`、`BlockState` 和 Task 6 的三个图
- RED: 缺省 30，三个范围按钮 `aria-pressed`；四个数字和五张图的标题；`cohort 0`→「还没有数」；子站非 `ok` 时数字位置写状态、不写 0；`since` 晚于 `from`→「YYYY-MM-DD 开始记」且阅读总数注「从 … 起」；`daily` 空或 `since` 为 `null`→「还没有可以画的一天」与「还没有数」；`topPosts` 标题含「累计」；连点范围只认最后一次。
- GREEN: 固定文案：「注册用户」「秘书昨天在用」「秘书第 7 天还在用」「这 N 天第一次用的人」「博客阅读」「秘书：每天多少人用」「博客：每天多少次阅读」「秘书：大家最常做什么（人数）」「博客：读得最多的文章（累计阅读）」「秘书：大家几点在用」。
- Verify: `pnpm --dir apps/home exec vitest run src/features/admin` 全过；`make build` 体积检查通过

### Task 8: 端到端
- OpenSpec tasks: 4.1、4.2
- Proves: owner-console / 后台分三个标签；用户页列出每个人的概要（320px）
- Files: Modify `apps/home/e2e/support/fake-auth/{server.ts,state.ts}`、`apps/home/e2e/admin.spec.ts`
- RED: 三页可达；320px 无横向滚动（含 90 天、长昵称、长邮箱域名）；只用键盘走完标签、范围、图、表、点人、返回；浅深两色 axe 0 项 serious/critical；主页加载的脚本里没有「大家几点在用」。
- GREEN: 假服务按场景回约定里的样例。
- Verify: `make check` 与 `make e2e` 全过

## Coverage: tasks.md → Plan Task

| tasks.md | Plan Task |
|---|---|
| 1.1 | 1 |
| 1.2 | 2 |
| 1.3 | 3 |
| 2.1、2.2、2.3 | 5 |
| 3.1 | 4 |
| 3.2 | 6 |
| 3.3 | 7 |
| 4.1、4.2 | 8 |
