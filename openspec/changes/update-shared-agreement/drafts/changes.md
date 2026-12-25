# 协议改动说明（对比秘书现行 V2.2，版本 2026-12-23）

## 主要变化

1. 协议改归 curryxu.com，主页、我的秘书、博客三个站共用一份；一个账号三站通用。
2. 新写明登录用的两个 Cookie：叫什么、干什么、发给哪些站、存多久。
3. 补上飞书笔记：我们存飞书授权、把笔记写进用户自己的飞书，查到的笔记会发给 DeepSeek。
4. 补上自建插件：记的内容可能有体重、睡眠这类健康信息，插件信息和相关记录会发给 DeepSeek，试写时填的内容也会发。
5. 注销现在清三个站的个人数据；时区、作息这类设置会留在一条认不出是谁的记录里，订单匿名保留。
6. 改正一处说错的话：公开到 GitHub 的错误信息可能带内部用户编号，现在那份说不带。
7. 如实写出两件原来没写的事：助手说办好了其实没办时，日志会记下回复开头 40 个字；任务会记录最初日期、延期次数和完成时间，夜间排期也有运行记录。
8. 博客目前不收集个人数据，但访问日志照常记录。
9. 补全了各类数据存多久，包括登录会话和发验证码的时间记录。
10. 和秘书切换同一天发布，版本号和生效日期用那天的日期；老账号要重新同意一次。

## 对照说明

新版本号在草稿里暂写 `2026-12-25`（正文显示 V3.0），中英文四份共用；发布时换成秘书切换当天的日期（来源：协调者），在那之前登录页显示的是秘书现在这份。下面只列有变化的条款；没列的按原文保留，只把指代整个服务的「本软件」改成「本服务」或「我的秘书」。

出处缩写：
- `秘:` 指 mysecretary `origin/main` `b7684e3` 的 `backend/src/`
- `约定§n` 指 `docs/contracts/login.md`（add-login-service worktree，第 3 版）
- `拆分:` 指秘书的 `split-login-service` change
- 本次按秘书核对结果改的部分，代码以 `origin/main` `e34f599` 为准（它和 `b7684e3` 在后端与告警代码上没有差别）
- `登录:` 指 `add-login-service` change（还没有代码，只有规划）

## 一、发布前提

草稿写的是**切换之后**的行为。下面四项上线前不能发布：`add-login-service`、`add-login-consent-and-deletion`、`add-home-site`、秘书的 `split-login-service`。博客的 `update-login-to-curryxu-com` 也要先上线，否则第（十一）项「博客不需要登录」不成立。

## 二、隐私政策

| 条款 | 改了什么 | 为什么 | 出处 |
|---|---|---|---|
| 抬头 | 加版本号一行；去掉重复的双标题 | 版本号要能自动核对 | 约定§9 |
| 引言 | 适用范围从「我的秘书」改为 curryxu.com、我的秘书、博客三个产品，加产品表 | owner 定三站共用 | 任务；约定§1 |
| 一（一）账号 | 一个账号三站通用、登录数据由 curryxu.com 保存；补注册与改密时间、失败次数与锁定、账号状态、协议同意记录、会话记录、发信时间记录 | 现行只写邮箱、密码摘要、昵称 | 约定§5、§12；登录: design D4、D17 |
| 一（一）验证码 | 「24 小时后删除」改为「超过 24 小时后在每天一次的清理中删除」 | 代码是每天 3 点清一次，实际最长接近 48 小时 | 秘: `auth/verification-code.service.ts`（`RETENTION_MS`、`@Cron`）；登录: design D17「每日清理」 |
| 一（二）Cookie（新） | 两个 Cookie 的名称、用途、发给哪些站、保存多久；浏览器本地存储；App 不用 Cookie | 任务要求 | 约定§4、§6、§7；秘书网页 `web/src/i18n.ts` |
| 一（三）设置 | 补预置头像；昵称写明只改它在我的秘书里的显示 | 头像是现有字段；切换后两边昵称各存一份 | 秘: `users/entities/user.entity.ts`；拆分: alignment A13 |
| 一（四）内容 | 补回复里的卡片、任务的初定日期、延期次数、完成时间 | 现行没写 | 秘: `tasks/entities/task.entity.ts`、`tasks/task-history.ts` |
| 一（八）日志 | 补「回复声称办好但没办时记下回复开头最多 40 个字」；错误日志公开一句限定为我的秘书 | 现行没写，代码确实记 | 秘: `chat/llm.service.ts` 的 `this.logger.warn(... text.slice(0, 40) ...)` |
| 一（十）插件 | 卡片留在聊天记录；部分插件只对部分账号开放 | 卸载不删聊天记录 | 秘: `plugins/plugin-chat.bridge.ts`；`feishu-notes.provider.ts` `isAvailableTo` |
| 一（十）1 AI 新闻 | 内容不变 | — | 秘: `plugins/ai-news/` |
| 一（十）2 目标计划（新） | 任务带计划编号、起始阶段、开始日期、练习；卸载后任务保留 | 现行没写 | 秘: `task.entity.ts` `planId` 等；`goal-plan.provider.ts` `onUninstall` 为空 |
| 一（十）3 飞书笔记（新） | 保存什么、申请什么权限、写进用户飞书什么、哪些发给 DeepSeek、断开与卸载删什么 | 任务要求 | 秘: `plugins/entities/plugin-connection.entity.ts`、`token-crypto.ts`、`plugin-connection.service.ts`、`feishu-notes/{feishu.client,feishu.config,feishu-notes.provider,feishu-notes.targets}.ts`、`plugin-installations.service.ts` |
| 一（十）4 自建插件（新） | 保存插件定义、记录、每日卡片；健康信息；发给 DeepSeek 的内容；卸载保留定义 | 任务要求 | 秘: `plugins/recipes/{recipe.provider,recipe-model,recipe-records.service,user-plugins.service}.ts`、三个实体 |
| 一（十一）博客（新） | 博客不收集个人数据；访问日志照记；登录时浏览器会带 cx_access | 任务要求；后两句是为了不说过头 | 约定§6、§13；博客 `update-login-to-curryxu-com` |
| 二（一） | 补三站登录、插件返回内容发给 DeepSeek、读写飞书和自建插件 | 同上 | 秘: `chat/llm.service.ts`、`plugin-chat.bridge.ts` |
| 二（四） | 同意事项补「连接第三方账号」 | 飞书 | 秘: `plugin_connections.consented_at` |
| 三（一）（二） | 补登录数据在新加坡、飞书笔记在用户自己账号、飞书与内容分发节点的跨境 | 新接收方；curryxu.com 经 CloudFront | 约定§1、§11；秘: `feishu.config.ts` 默认 `open.feishu.cn` |
| 三（三）保存期限表 | 账号、会话、飞书、自建插件各加行；订单改写「匿名保留」 | 数据拆到两个库 | 约定§5、§10；秘: `users/account-purge.service.ts` |
| 三（三）（四）错误 Issue 与用户编号 | 反馈 Issue 不含邮箱、昵称、用户编号；错误 Issue 不含邮箱，但可能带内部用户编号；四（一）GitHub 行同改 | **现行协议写的是不含，和实际不符。** 协调者已建议秘书把编号也脱敏掉，它合并之后再改回「不含」 | 秘: `chat/chat.controller.ts`、`chat/chat.service.ts`、`chat/llm.service.ts`、`batch-compute/batch-compute.service.ts` 的错误日志；`deploy/lambda/error-triage/redact.mjs` 没有对应规则 |
| 四（一）GitHub 行 | 反馈字段补「反馈编号」 | 漏写 | 秘: `deploy/lambda/error-triage/github.mjs` `buildFeedbackIssue` |
| 一（十）4、四（一）DeepSeek 行 | 装着自建插件时，名称、简介、记录项目、本事说明随每次聊天发给 DeepSeek；编辑时试写也发送、结果不保存 | 原来只写了「让它处理时」 | 秘: `plugins/plugin-chat.bridge.ts`、`recipes/recipe.provider.ts`、`recipes/user-plugins.service.ts` `tryWrite` |
| 三（三）账号资料行、三（四）、协议第十条（二） | 注销后时区、语言、作息等设置随不含身份信息的记录保留 | 注销只清昵称、秘书名字、头像、习惯文字 | 秘: `users/account-purge.service.ts`；拆分: design D1 |
| 三（三）自建插件行 | 每日卡片内容只随卸载、删除插件或注销删除 | 每日卡片没有单条删除 | 秘: `recipes/recipe-records.service.ts` `clear` |
| 一（四）、三（三）聊天任务行 | 补夜间排期运行记录 | 漏写 | 秘: `batch-compute/entities/batch-compute-log.entity.ts` |
| 三（三）会话行、发信时间记录行（新） | 失效会话每天清理；发信时间记录超过 24 小时后清理 | 协调者定 | 会话清理：协调者（`add-login-service` 现在的规划里还没写）；发信记录：登录: design D17 |
| 四（一）飞书行（英文） | 主体写 Beijing Feishu Technology Co., Ltd. | 协调者定 | 协调者：苹果 App Store 中国区飞书页面的供应商名（我没有自行打开核对）。中文名称没查到，中文版保留原写法 |
| 三（四）注销（新） | 停用账号、清三站数据、秘书收到通知后清、重试到成功、订单匿名保留、备份最长 7 天 | 任务要求 | 约定§10；拆分: `auth/account-events`；RDS 备份 7 天（线上只读核对） |
| 三（五） | 补飞书令牌加密保存 | — | 秘: `token-crypto.ts` |
| 四（一）接收方表 | AWS 行补内容分发与插件数据；DeepSeek 行补新闻之外的笔记和自建插件内容；新增飞书行 | 同上 | 同上 |
| 五（八）自助 | 注销入口改为 curryxu.com 账号页、App、网页版；加找回密码、断开飞书、卸载与删除插件 | 账号页面迁走 | 约定§1、§10；拆分: alignment A9 |
| 六 | 「不得注册和使用本软件」改为「不得注册账号，也不得使用我的秘书」 | 博客公开阅读，无法限制访问者年龄 | prod.md §2 |
| 七 | 重新确认方式写明网页和 App；更新「主要变化」，旧版本的变化说明不再重复，版本日期列表保留在第九条 | 三站共用后旧说明对新读者无意义 | 约定§9 |
| 九 | 「App 界面中使用的语言」改为「您同意时界面所使用语言」 | 网页也能注册 | 约定§9 |

## 三、用户协议

| 条款 | 改了什么 | 为什么 | 出处 |
|---|---|---|---|
| 引言、第一条 | 缔约范围改为三站；定义改为 curryxu.com、我的秘书、博客、用户（含访问者）；删去「本服务」的功能清单定义（并入第四条） | 三站共用 | 任务 |
| 第二条 | 年龄限制针对注册账号和使用我的秘书 | 同隐私政策第六条 | prod.md §2 |
| 第三条 | （一）新增一账号三站、两个 Cookie；（二）补昵称 | 任务要求 | 约定§3、§6 |
| 第四条 | 服务清单加主页、博客；插件加目标计划、飞书笔记、自建插件；新增（五）飞书、（六）自建插件非医疗建议 | 现行只举了每日AI新闻；健康记录需要免责 | 秘: `plugins/` |
| 第五条 | 标题注明「我的秘书」；规则不变 | 点数只在秘书里有 | — |
| 第六条 | （一）补账号和插件数据；（二）DeepSeek 同意范围加笔记和自建插件内容；（三）新增飞书授权；（六）敏感信息举例加热量、睡眠、体重 | 单独同意要覆盖实际发出的内容 | 同隐私政策 |
| 第七条 | 违法内容包含自建插件里写的提示词和内容 | 新的用户输入入口 | 秘: `recipe-package.ts` |
| 第九条（三） | 第三方原因补飞书 | 新接收方 | — |
| 第十条（二） | 注销改写为三站清除、通知重试、匿名保留、备份 7 天、飞书与 GitHub 内容不删 | 任务要求 | 约定§10 |
| 第十一条 | 重新确认方式；主要变化改为 V3.0 | 同上 | 约定§9 |
| 第十二条 | 标题和「本软件」限定为我的秘书 App | 应用商店只和 App 有关 | — |

## 四、没有改的运营者信息

运营者仍是个人开发者徐小刚（英文 Xiaogang Xu），邮箱 support@curryxu.com，点数、退款、法律适用、管辖法院原文不变。

## 五、已定事项（owner 2026-12-25 同意草稿）

1. **飞书的主体名称**：中文版写「飞书（open.feishu.cn）」「中国境内」，英文版带公司英文名。飞书官网的隐私政策页打不开，没有查到中文全称。
2. **博客文章的著作权**：这次不写。
3. **导出数据**：系统没有导出功能，沿用现行「发邮件申请」，人工办理。
4. **更正昵称**：登录服务没有改昵称接口，靠发邮件办理。
5. **子域名**：cx_access 会发给 curryxu.com 的所有子域名。协议写「三个站」，以后新增子域名要同步改。
6. **测试账户**：秘书的运营者自用功能，不写进协议。

## 六、核对中发现的代码问题（本 change 不改）

- 英文界面下连接飞书，建出来的多维表格仍叫「我的秘书笔记」（`feishu.client.ts` 写死），插件说明却写 "My Secretary Notes"。英文草稿没有写表名。
- 日志记回复片段：建议秘书直接去掉 `text.slice(0, 40)`，然后删掉协议里那一句。
