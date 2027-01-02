# 站长后台的数据约定

2027-01-01 第 1 版；2027-01-02 改 1.3 的提供时间和后台页面名称（`update-owner-console-overview`，字段不变）。curryxu（登录服务和主页）、mysecretary、blog 三个项目照这份做，各自写自己的接口。由 curryxu 仓库维护；要改先在 curryxu 的 change 里改，再通知另外两边。

- 第一部分「待处理的事」（后台「总览」页）：change `add-owner-console`。
- 第二部分「统计」：change `add-owner-insights`（以后另开，等隐私政策新版上线）。博客的「每天阅读总数」必须等新版政策上线以后才能开始记，政策上线后越早越好，见第二部分 2.6。

## 0. 共同规则

### 0.1 谁调谁

浏览器只和 `https://curryxu.com` 说话。登录服务向两个子站的服务器要数据，合起来给页面。子站只给自己的数据，不跨库读。登录服务不保存这些数据，不写进日志。

| 站 | 接口前缀（从公网经各站现有的转发到达后端） | 受众 `aud` |
|---|---|---|
| 秘书 | `https://mysecretary.curryxu.com/api/internal/owner/` | `mysecretary-owner` |
| 博客 | `https://blog.curryxu.com/api/v1/internal/owner/` | `blog-owner` |

### 0.2 页面接口（登录服务）

- 路径在 `/api/auth/admin/` 下，只认网页会话 `cx_refresh`。不续期、不写也不清 Cookie，不开跨域。带 `X-Client: app` 的请求按没登录。
- 三条都满足才给数据：会话有效、本会话通过了两步验证、账号编号等于配置里的站长编号。
- 站长的账号、本会话没过两步验证：403 `{"statusCode":403,"message":"请求格式不正确","mfaRequired":true}`（`message` 页面不用，按 `mfaRequired` 判断）。
- 其余一切情况（没登录、别人、没配置站长）：404，状态码和正文与不存在的接口相同。
- 账号编号不进网址。看一个人用 `POST`。响应一律 `Cache-Control: no-store`。
- `POST` 和别的网页写请求一样要带 `Origin: https://curryxu.com`。

### 0.3 问子站的令牌

登录服务用签访问令牌的同一把私钥签（RS256，头里带 `kid`，公钥在 `https://curryxu.com/api/auth/jwks.json`），放在 `Authorization: Bearer`。

| 声明 | 值 |
|---|---|
| `iss` | `https://curryxu.com` |
| `aud` | 见 0.1，每个站不同 |
| `type` | `owner.query` |
| `sub` | 站长的账号编号（字符串） |
| `iat`、`exp` | 有效 60 秒 |

子站 MUST 依次检查：签名（只接受 RS256）、`iss`、`aud` 等于自己的、`exp` 存在且没过（时钟误差最多 30 秒）、`type` 等于 `owner.query`、`sub` 是**自己配置的**站长（博客：等于 `AUTHOR_ACCOUNT_ID`；秘书：在审核人名单里，见下）。

| 情况 | 子站回答 |
|---|---|
| 没有令牌、签名、`iss`、`aud`、`exp`、`type` 任一不对 | 401 |
| `sub` 不是自己配置的站长，或自己没配置站长 | 403 |
| 取不到公钥 | 503 |
| 都对 | 200 |

不读 Cookie，不认访问令牌（`aud=curryxu`）和注销通知令牌。普通接口和注销通知接口 MUST 拒绝这两种受众（现有实现按受众校验，已经满足，各站补一条测试）。不记录请求头和响应内容。响应带 `Cache-Control: no-store`。

自己配置的站长是谁：

- 秘书：账号在现有的插件审核人名单 `plugin_market.reviewer_user_ids` 里（不新增配置项；令牌只有登录服务能签，只会签给它自己配置的站长一个人）。
- 博客：现有的 `AUTHOR_ACCOUNT_ID`。

### 0.4 调用方怎么调

- 每个站单独超时 5 秒，两个站同时问。不跟随重定向。不转发用户的 Cookie 和请求头，只带上面的令牌和 `Accept-Language: zh-CN`。
- 页面接口里每个站的那一块带 `status`：

| 子站回答 | `status` | 页面显示 |
|---|---|---|
| 200 且字段合格 | `ok` | 数据 |
| 404（接口还没上线） | `not_ready` | 「还没接上」 |
| 其他状态码、超时、连不上、回复不合格 | `unavailable` | 「读不出来」和「重试」 |

- 一个站不是 `ok` 不影响另一个站和登录服务自己的数据。`status` 不是 `ok` 时没有别的字段。
- 失败只记事件名 `owner_query_failed`、站名、状态码或错误名。
- 回复超过 1 MB 按 `unavailable`。列表超过本约定的上限时，登录服务截到上限。文字超过 200 个字符的截断。

### 0.5 时间、测试账号

- 时刻一律 ISO 8601 UTC 字符串（如 `2027-01-01T03:04:05Z`），页面按北京时间显示。
- 按天的字段一律是北京时间（`Asia/Shanghai`）的日历日期 `YYYY-MM-DD`，按天、按小时的统计也按北京时间分。
- 秘书的测试账户（编号 0，`is_test`）在任何数字、名单和列表里都不算。登录服务和博客没有测试账号。站长自己算一个用户。

## 第一部分：待处理的事

### 1.1 页面接口 `GET /api/auth/admin/todo`

没有请求参数。200：

```json
{
  "secretary": { "status": "ok", "plugins": [], "pluginsTotal": 0, "reports": [], "reportsTotal": 0 },
  "blog": { "status": "ok", "posts": [], "postsTotal": 0, "profiles": [], "profilesTotal": 0 }
}
```

两块的字段就是下面两个子站接口的字段，外加 `status`。

### 1.2 秘书 `GET /api/internal/owner/todo`

| 字段 | 内容 |
|---|---|
| `plugins` | 等审核的插件，最多 50 条，提交早的在前。每条 `name`、`authorName`（作者填的作者名，可为 `null`）、`submittedAt`、`isUpdate`（市场里现在上架着上一版时为 `true`；下架以后重新送审的是 `false`） |
| `pluginsTotal` | 等审核的总数 |
| `reports` | 有人反映问题、还没清掉的插件，最多 50 条，最近一条反映晚的在前。每条 `name`、`count`、`latestAt` |
| `reportsTotal` | 这样的插件总数 |

口径和现在的审核页一致。测试账户反映的问题不算（见 0.5），所以可能比审核页少。不给账号编号、插件编号、反映的内容和反映人。

页面上的去处都是 `https://mysecretary.curryxu.com/plugin/market-review`。

### 1.3 博客 `GET /api/v1/internal/owner/todo`

**博客后台（`add-blog-admin`）第一期上线就提供这个接口**，不用等三个 change 全部上线（下面链接指向的页面由后台那个 change 建）；在此之前一律 404，页面显示「还没接上」。笔名部分在 `add-profile-review` 上线以前为空（`profiles` 为 `[]`、`profilesTotal` 为 `0`）。

| 字段 | 内容 |
|---|---|
| `posts` | 等待审核的文章，最多 50 条，提交早的在前。每条 `id`（这次提交的编号）、`title`、`penName`、`submittedAt`、`isUpdate`（改的是公开过的文章） |
| `postsTotal` | 总数 |
| `profiles` | 单独等审核的笔名与简介修改（公开过文章的作者），最多 50 条，早的在前。每条 `penName`（现在公开的）、`proposedPenName`（和现在相同表示只改了简介）、`submittedAt` |
| `profilesTotal` | 总数 |
| `commentsTotal` | 可选。评论审核上线后给：等站长处理的评论条数。没上线时不带这个字段 |

口径与博客后台「待审核」一致。不给账号编号、邮箱、正文、简介。

页面上的去处：

- 文章：`https://blog.curryxu.com/write/admin/review?id=<id>`。`id` 只能含字母、数字和连字符，不合格的按回复不合格处理。
- 笔名与简介：`https://blog.curryxu.com/write/admin`
- 评论：`https://blog.curryxu.com/write/comments`

网址由页面按固定模板拼，子站不给网址。

## 第二部分：统计

公共：`days` 只能是 7、30、90，缺省 30，其他值 400。范围是**到昨天为止**的 N 个北京日历日（`from`、`to` 都含）。

### 2.1 页面接口

| 接口 | 请求 | 响应 |
|---|---|---|
| `GET /api/auth/admin/overview?days=` | | `from`、`to`、`users`：`{total, new}`，`secretary`、`blog`（2.2、2.5） |
| `GET /api/auth/admin/users?page=` | `page` 从 1 起，每页 50 | `items`、`page`、`pageSize`、`total`、`secretaryStatus`、`blogStatus` |
| `POST /api/auth/admin/user` | `{"id": "<账号编号>"}` | `user`、`secretary`、`blog`（2.4、2.5）。没有这个账号 404 |

登录服务自己出的字段：

- `users.total`：现在的账号总数（含封禁，注销的已删除）。`users.new`：注册时间落在范围内的账号数。
- `items` 按注册时间从新到旧。每条 `id`、`nickname`（可为 `null`，页面写「没填昵称」）、`email`（**在服务端遮好**）、`createdAt`、`lastSeenAt`、`secretary`、`blog`（2.3、2.5，该站不是 `ok` 时为 `null`）。
- `user`：`id`、`nickname`、`email`（遮好）、`createdAt`、`lastSeenAt`。
- 邮箱遮法：`@` 前的部分长 n 个字符，保留前 ⌊n/2⌋ 个，后面固定写 `***`（不透露长度）；`@` 和域名照写。例：`abcdef@example.com` → `abc***@example.com`，`a@example.com` → `***@example.com`。
- `lastSeenAt`（页面写「最近登录」）：这个账号现存会话里最晚一次建立或续期的时间。退出、重置密码、过期的会话会删掉，**没有会话时是 `null`，页面写「查不到」**（不是从没登录过）。不加新列。

账号编号只出现在请求体和响应体里，页面不放进网址。

### 2.2 秘书 `GET /api/internal/owner/overview?days=`

| 字段 | 内容与口径 |
|---|---|
| `activeYesterday`、`active7d` | 昨天、近 7 天有使用的人数。口径同 `deploy/lib/stats.sh` 的 `active`（每日汇总的 `_active`、`_active_7d`，只算有会话的事件） |
| `retention7d` | `{kept, cohort}`：范围内首次出现、且已经过了第 7 天的人数 `cohort`，其中第 7 天又来的 `kept`。口径同 `retention`（`_new`、`_kept_7d`）。「新用户」指首次使用，不是注册 |
| `daily` | `[{date, users}]`，范围内每天一条，没人是 0。同 `_active` |
| `actions` | `[{label, users}]`，范围内做过这件事的**人数**，从多到少，最多 8 条，只给人数大于 0 的。取自原始使用记录。种类见 2.7 |
| `hours` | `[{weekday, hour, users}]`，`weekday` 1 到 7（周一起），`hour` 0 到 23，范围内在这个星期几的这个钟点用过的人数，只给大于 0 的格子，最多 168 条。只算有会话的事件 |

关掉使用统计的人，关掉时原始记录已删，不会出现在新算的数里；以前算进每日汇总的人数不会回头减。

实现提示：现有 `stats.sh` 的 `hours` 模板只按小时分、没有星期，不能直接复用。

### 2.3 秘书 `POST /api/internal/owner/users`

请求 `{"ids": ["…"]}`，1 到 50 个。回 `{"users": {"<id>": …}}`，请求里的每个编号一项：

| 情况 | 值 |
|---|---|
| 关掉了使用统计 | `{"usage": "off"}`，**不带任何别的字段** |
| 秘书里没有这个账号或没有任何记录 | `{"usage": "none"}` |
| 有记录 | `{"usage": "on", "activeDays": 20, "messages": 64}`，近 30 天（含今天）有使用的天数、发出的消息条数 |

没配置 `analytics.subject_key`（算不出单个账号）时整个接口回 503。

### 2.4 秘书 `POST /api/internal/owner/user`

请求 `{"id": "…"}`。关掉了使用统计只回 `{"usage": "off"}`；没有记录回 `{"usage": "none"}`；否则 `{"usage": "on", …}`：

| 字段 | 内容 |
|---|---|
| `actions` | `[{label, count}]` 近 30 天各件事的**次数**，从多到少，最多 8 条，种类见 2.7 |
| `commonHours` | 近 30 天用得最多的钟点，最多 3 个（0 到 23） |
| `platforms` | `{android, ios, web}`，近 30 天各平台的会话数 |
| `inputs` | `{text, voice}`，近 30 天两种方式发出的消息数 |
| `daysPerWeek` | 近 30 天有使用的天数 × 7 ÷ 30，四舍五入 |
| `plugins` | `{builtin: [名字], others: n}`：现在装着的内置插件的名字；自建和市场插件只给个数，**不给名字** |
| `steps` | `[{at, text}]` 近 7 天（含今天）的使用记录，新的在前，最多 200 条 |
| `stepsTruncated` | 超过 200 条时为 `true` |

`text` 是秘书拼好的中文句子，**不给事件名和原始字段**。句子里只有下面表里的固定词和数量，不含聊天内容、任务名字、笔记、自建或市场插件的名字。

### 2.5 博客

`GET /api/v1/internal/owner/overview?days=`：

| 字段 | 内容 |
|---|---|
| `daily` | `[{date, views}]`，范围内从 `since` 起每天一条，没人读是 0 |
| `since` | 每天总数开始记的日期；范围早于它的日子不给 |
| `views` | `daily` 之和 |
| `topPosts` | `[{title, views}]` 最多 5 篇公开中的文章，按**累计**阅读量从多到少（博客没有每篇每天的数，页面写明「累计」） |

阅读量功能没开启时回 404。

`POST /api/v1/internal/owner/users`，请求 `{"ids": […]}`（1 到 50），回 `{"users": {"<id>": {"publishedPosts": 2, "likesAndFavorites": 5}}}`：公开中的文章数；点赞记录数加收藏记录数。不说点赞、收藏了哪一篇。

`POST /api/v1/internal/owner/user`，请求 `{"id": "…"}`：

| 字段 | 内容 |
|---|---|
| `penName` | 公开的笔名，没有为 `null` |
| `publishedPosts`、`likesAndFavorites` | 同上 |
| `published` | `[{at}]` 公开中文章的首次发布时间，新的在前，最多 50 条 |
| `pending` | `[{at}]` 现在等待审核的提交时间（通过后博客不保留提交时间，过去的查不到） |

**站长自己的账号**：博客里站长的内容不带账号编号。收到的 `id` 是配置的站长编号时，按站长的内容算。

不给阅读记录：看不到谁读了哪篇文章。

### 2.6 博客新增「全站每天阅读总数」

一天一行：北京日期、当天次数。和每篇的阅读总数在同一次计数里一起加（同样的去重、跳过爬虫和开关），不记是谁、哪一篇。现行隐私政策写的是「数据库里只有每篇文章的阅读总数」，所以**新版政策上线以后才能开始记**，政策上线后越早越好。从开始记的那天起算，不回填。长期保留。

### 2.7 秘书的「事情」和句子

`actions` 的种类（`label` 就是括号前的字）：聊天（`message_sent`）、语音输入（`message_sent` 且语音）、勾掉任务（`task_completion_toggled` 且完成）、看日历（`calendar_viewed`）、看复盘（`review_viewed`）、用插件（`plugin_action`、插件类 `tool_used`）。

`steps` 的句子。`{}` 里只填本表列出的固定词或数字；字段缺失或不认识时省掉那一部分。

| 事件 | 句子 |
|---|---|
| `app_open` | 打开了 App（{点图标 / 从任务提醒进来 / 从插件提醒进来}）；网页：打开了网页版 |
| `screen_view` | 看了「{首页 / 聊天 / 日历 / 设置 / 任务 / 复盘 / 插件 / 充值 / 反馈 / 协议 / 登录注册}」页；认不出的页写「看了一个页面」 |
| `app_error` | 程序出了一次错 |
| `account_first_seen` | 第一次使用 |
| `onboarding_step` | 做了一步初始设置（{完成 / 跳过}） |
| `permission_result` | {允许 / 没允许}了{日历 / 通知 / 麦克风}权限 |
| `signed_out` | 退出登录 |
| `setting_changed` | 改了一项设置 |
| `message_sent` | 发了一条消息（{打字 / 语音}，{1 到 20 / 21 到 100 / 101 到 500} 个字） |
| `reply_finished` | 秘书回复{成功 / 失败} |
| `reply_blocked` | 点数不够，秘书没有回复 |
| `tool_used` | 秘书{查了任务 / 新建了任务 / 改了任务 / 删了任务 / 拆分了任务 / 撤销了改动 / 同步了日历 / 记了一个习惯 / 上网搜索 / 拟了计划 / 排了计划 / 用了插件}（{成功 / 失败}） |
| `voice_input` | 用语音输入（{填进去了 / 取消了 / 失败}） |
| `reply_spoken` | 听了一次朗读 |
| `text_copied` | 复制了一段文字 |
| `task_created` | 新建了 1 个任务 |
| `task_changed` | {改期 / 修改}了 1 个任务 |
| `task_completion_toggled` | {勾掉 / 取消勾选}了 1 个任务（比计划{早 n 天 / 晚 n 天}） |
| `task_deleted` | 删了 1 个任务 |
| `change_undone` | 撤销了一次改动 |
| `overdue_moved` | 把 {n} 个过期任务挪后 |
| `calendar_viewed` | 看了日历（{按月 / 按天}） |
| `calendar_synced` | 同步日历{成功 / 失败} |
| `reminder_opened` | 点开了{任务 / 插件}提醒 |
| `review_viewed` | 看了复盘 |
| `plugin_installed`、`plugin_uninstalled` | {装了 / 卸了}{内置插件名 / 一个插件} |
| `plugin_action` | 在{内置插件名 / 一个插件}里做了一个操作 |
| `plugin_builder_step` | 做自建插件走了一步 |
| `plugin_created` | 做好了一个自建插件 |
| `plugin_record_added` | 在插件里记了一条 |
| `account_connection` | 连接外部账号{成功 / 没成功} |
| `billing_viewed` | 看了充值页 |
| `order_created`、`order_paid`、`order_refunded` | {下了一个充值订单 / 充值成功 / 订单退款} |
| `feedback_submitted` | 提交了一条反馈 |
| 表里没有的事件 | 做了一个新的操作 |

`app_background`、`credits_charged` 不是用户做的事，不列。

## 第三部分：新存什么、给谁看什么、保存多久

起草隐私政策用，只写事实。

### 新存的

| 哪里 | 存什么 | 保存多久 | 随哪个 change |
|---|---|---|---|
| 部署配置 | 站长的账号编号 | 一直，直到改配置 | `add-owner-console` |
| 博客数据库 | 每天全站阅读总数（日期、次数），不含任何人的信息 | 长期 | 新版政策上线后，博客接本约定时 |

登录服务和秘书不为后台新增存储。登录服务转给页面的数据只在这一次请求里经过，不落库、不进日志。

### 给谁看什么（只有站长一个人，且要过两步验证）

| 看到什么 | 从哪里来 |
|---|---|
| 等审核的文章标题、作者笔名、提交时间；笔名修改前后；等审核和被反映问题的插件名、作者名、时间、次数 | 博客、秘书现有的审核数据 |
| 注册人数；每个人的昵称、遮住一半的邮箱（域名完整可见）、注册时间、最近登录时间 | 登录服务 |
| 每个人近 30 天用秘书的天数和消息条数、常做的事和次数、常用钟点、平台、打字和语音各多少条、每周天数、装了哪些内置插件和另外几个 | 秘书的使用记录和插件安装记录 |
| 每个人近 7 天的每一步操作（时间加一句话） | 秘书的使用记录 |
| 全体的活跃人数、留存、常做的事、使用时段 | 秘书的使用记录和每日汇总 |
| 每个人公开文章数、点赞和收藏的次数、发布时间、待审提交时间；全站每天阅读次数、累计读得最多的文章 | 博客 |

看单个人时，秘书用密钥把账号编号换成使用记录里的编号来查（和现在运维查单个账号同一种办法）。

**不给看**：聊天内容、任务名字、笔记、插件里记的内容；自建和市场插件的名字（审核页里审核它们时除外）；谁读了哪篇文章；点赞、收藏了哪一篇；完整邮箱、密码。关掉「使用数据统计」的人，秘书那部分只显示「已关闭」。

### 保存多久（被后台读到的现有数据）

| 数据 | 现在的期限 |
|---|---|
| 秘书使用记录 | 180 天；关掉开关或注销时删除。按天汇总（不含个人标识）长期 |
| 登录会话 | 30 天不用即过期；退出时删除 |
| 账号（昵称、邮箱、注册时间） | 到注销 |
| 访问日志（含 IP 和网址，后台的网址里没有账号编号） | 30 天 |
