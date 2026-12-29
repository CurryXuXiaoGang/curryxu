# Design

## Context

动机见 proposal.md。正文在 `apps/auth/src/legal/content/` 的四份 HTML，版本号取 `LEGAL_VERSION`（现为 `2026-12-29`）。本分支已快进到 `154ec3b`（PR 31，`add-account-language`，V3.3），条款叠在它上面。

## Goals / Non-Goals

**Goals:** 条款与秘书将做的事一致，和 V3.3 一起发。**Non-Goals:** 见 proposal.md；不改 `LEGAL_VERSION`、接口、页面。

## Decisions

「人确认」只指 owner 在待办 105（事件 e2320 的建议、e2322 答「都按建议，开始写」）里同意过的 D1、D2。条款文字与合并上线：2026-12-29 早上，待办 107 事件 e2409 问「这一版条款可以写进隐私政策吗？同意的话，检查通过后我直接合并并上线，不再问你。」，事件 e2424 owner 答「可以，检查通过就直接上线」；问题附的是改后全文四份做成的页面。

- **D1 赶得上就搭 PR 31，赶不上就另发** —— 备选：必定单独发 —— 理由：用户少同意一次 —— 来源：人确认 —— 依据：arch.md §7。
- **D2 使用统计现在默认开、留关闭开关，上架前改成先问** —— 备选：现在就先问 —— 来源：人确认 —— 依据：arch.md §7。
- **D3 单独一个 change、一个 PR，叠在 PR 31 上。PR 31 合并后本分支再合一次 `main`，归档、合并，两个一起 `release-all` 一次；PR 31 不等本 change** —— 备选：并进 PR 31 —— 来源：协调者定 —— 依据：arch.md §8。
- **D4 版本号仍是 V3.3，赶不上才改 V3.4（见 Migration Plan）** —— 备选：直接用 V3.4（多同意一次） —— 来源：协调者定 —— 依据：主规格「正文版本号一致」。
- **D5 只改四份正文、测试、规格增量和 `infra/README.md` 的 V3.3 说明** —— 备选：同时改接口或页面（不需要） —— 来源：协调者定 —— 依据：arch.md §3。
- **D6 正文逐字照协调者给的改后全文，见下节；其中核对后又改的中英文各三处由协调者改定；其后协调者对照秘书代码补全了第一（二）项末段和第一（十四）项（分条写）** —— 备选：Agent 润色 —— 来源：协调者定；改后全文随待办 107 附给 owner，owner 答「可以，检查通过就直接上线」（事件 e2424） —— 依据：arch.md §7。
- **D7 规格只新增两条需求，跨两项的改动（暂存、接收方、主要变化）在两条里各断言自己那部分** —— 备选：改写现有需求 —— 理由：现有需求原文仍成立 —— 来源：Agent 自定（新增两条为协调者定） —— 依据：sdd-standard §3.2。
- **D8 测试按段落、表格行定位，写在 `legal-clauses.test.ts`，沿用现有取段落、取行函数** —— 备选：查全文 —— 来源：协调者定（定位用的标记文字：Agent 自定） —— 依据：arch.md §5。
- **D9 `infra/README.md` 在原 V3.3 段里补上本 change 的名字和 V3.4 备用路线指引** —— 备选：另起一段 —— 来源：Agent 自定 —— 依据：arch.md §8。
- **D10 备用路线里两处「主要变化」的文字由 V3.3 文字删去语言那部分得到；`add-account-language` 的「载明账号里的界面语言」随之 MODIFIED** —— 备选：另写新句子；保留语言那句（不符合「只写这次的内容」） —— 来源：「只写这次」为协调者定，删法与规格处理为 Agent 自定；备用路线的文字 owner 没有看过（待办 107 的答复针对 V3.3 这一版），待 owner 确认 —— 依据：sdd-standard §3.2。
- **D11 整支评审后改了本文件几处说明：基线合规表的导出一行、开关默认值那条风险，改成只写做法；Migration Plan 补上改发布日时要同步改测试里的日期断言。推送前并进原规划提交** —— 备选：另加一个提交（原句仍会随历史公开） —— 来源：Agent 自定 —— 依据：仓库公开，只写做法。
- **D12 核对后改三处，正文不动：备用路线第 5 步英文句子补逗号；三个场景各补一句对用户的承诺及其断言（原始记录不发给我们、关统计/退出/注销时清除、错误信息可能公开）；`infra/README.md` 补「改日期要同步改测试断言」。第一（十四）项五条里其余分句接受不补测试，逐字比对已经够了** —— 备选：逐句全补 —— 来源：协调者定（断言截取的字串：Agent 自定） —— 依据：arch.md §5。

### 现有四条需求为什么不改

| 需求 | 仍成立的原因 |
|---|---|
| 载明公开 Issue 里的标识 | 客户端错误信息不含账号信息；GitHub 行和保存期限表的「不含邮箱、昵称和用户编号」「不因注销撤回」原句保留，新增内容排在它前面 |
| 载明注销与保存期限 | 使用记录随注销删除，长期保留的按天汇总不含个人标识；备份 7 天、服务日志 14 天等数字没变；注销段落没改 |
| 载明不出售和不跟踪 | 统计是秘书自建的，没有第三方 SDK；只记本产品内操作，不跨应用；不出售的原句没动 |
| 不声称没有的功能 | 清单里的几项（年龄档位、使用时长提醒、AI 内容标识、内容审查、电子发票、评论、日志记回复）新文字都没有声称；「每次用了多久」是记录项，不是时长提醒 |

「载明账号里的界面语言」在 V3.3 路线下也成立：原句「换设备也用它」还在。

### 条款改动

下面是协调者的 `edits.md` 原样照抄（只把标题降了级），脚本核对过：逐条套到 `154ec3b` 的四份正文上，结果与改后全文逐字相同。实施时照它替换，一个字不自己改。

条款对照过的代码版本是秘书仓库 PR 152 的 `cb1735a`（含 149 和 151），条款里的每一项都有对应的事件或代码。这项核对是协调者做的，本仓库的会话没有复核。

#### 隐私政策

##### 1. 第一条（二）末段

原文：

```
手机 App 不使用 Cookie，登录凭证保存在您的设备上。
```

改为：

```
手机 App 不使用 Cookie，登录凭证保存在您的设备上。我的秘书 App 和网页版还会把没来得及发给我们的客户端错误信息（见第（八）项）和使用记录（见第（十四）项）暂存在您的设备上，发出后删除；超过7天仍没发出的，下次打开时删除，不再发送。App 崩溃或没有响应时，还可能在您的设备上保存一份原始记录；以后打开 App 时，取出第（八）项所说的内容，再删除这份原始记录，它不会发给我们。为了不把使用记录算错账号，设备上还会为使用统计保存您的用户编号；App 还会保存各项系统权限上一次的结果，避免重复记录。您关闭「使用数据统计」，或者在我的秘书里退出登录、注销账号时，没发出的使用记录，以及为使用统计保存的用户编号和权限结果，都会从设备上删除。
```

英文原文（Section 1(2), last paragraph）：

```
The mobile app does not use cookies; it keeps the login credential on your device.
```

英文改为：

```
The mobile app does not use cookies; it keeps the login credential on your device. The mysecretary app and web version also keep client error information (see item (8)) and usage records (see item (14)) on your device until they are sent to us, and delete them once sent; anything still unsent after 7 days is deleted the next time you open the app or web version and is not sent. If the app crashes or stops responding, it may also save a raw record on your device; when the app is opened later, it takes out what item (8) describes and then deletes the raw record, which is not sent to us. So that usage records are not added to the wrong account, your user ID is also kept on your device for usage statistics; the app also keeps the last result of each system permission request, to avoid recording it twice. When you turn off "Usage statistics", or log out or delete your account in mysecretary, the unsent usage records, and the user ID and permission results kept for usage statistics, are deleted from your device.
```

##### 2. 第一条（八）限流

原文：

```
登录、注册、发送验证码和重置密码还会按 IP 地址限流
```

改为：

```
登录、注册、发送验证码、重置密码和发送错误信息还会按 IP 地址限流
```

英文原文（Section 1(8), rate limiting）：

```
logging in, registering, sending verification codes, and resetting passwords are also rate-limited by IP address
```

英文改为：

```
logging in, registering, sending verification codes, resetting passwords, and sending error information are also rate-limited by IP address
```

##### 3. 第一条（八）末尾

原文：

```
我的秘书服务出现错误时，错误日志经脱敏后可能被整理成 GitHub 上的公开 Issue，用于修复问题（见第四条）。
```

改为：

```
我的秘书服务出现错误时，错误日志经脱敏后可能被整理成 GitHub 上的公开 Issue，用于修复问题（见第四条）。我的秘书 App 和网页版出现程序错误、崩溃或没有响应时（没有登录时也一样），会把错误类型、出错的代码位置（崩溃或没有响应时，还包括系统记录的当时执行到哪些代码，以及相关程序文件的名称和构建编号）、平台、版本号、所在页面和时间发给我们（以下称客户端错误信息），不含错误提示的原文、您的内容和账号信息；客户端错误信息同样可能被整理成公开 Issue。
```

英文原文（Section 1(8), end）：

```
When the mysecretary service encounters an error, error logs may, after being redacted, be turned into public issues on GitHub to fix the problem (see Section 4).
```

英文改为：

```
When the mysecretary service encounters an error, error logs may, after being redacted, be turned into public issues on GitHub to fix the problem (see Section 4). When the mysecretary app or web version hits a program error, crashes, or stops responding (whether or not you are logged in), it will send us the error type, the location in the code (for crashes and hangs, also the system's record of which code was running at the time and the names and build identifiers of the program files involved), the platform, version number, page, and time ("client error information" below). This does not include the text of the error message, your content, or your account information. Client error information may also be turned into public issues.
```

##### 4. 第一条新增（十四），原（十四）改为（十五）

原文：

```
<p>（十四）我们不收集您的年龄、
```

改为：

```
<p><strong>（十四）使用记录（我的秘书）：为了解哪些功能好用、改进产品，从我的秘书提供「使用数据统计」开关时起，我们记录您用了哪些功能和结果，以及时间、平台、版本号、界面语言、这次使用的会话编号和先后顺序。使用记录里没有您写的任何内容。记录的主要是：</strong></p>
<p>1. 打开和浏览：第一次使用；从哪里打开（图标、提醒或网页），是重新启动还是从后台回来；看了哪些页面和视图；每次用了多久；首次使用时的设置引导做到哪一步；是否允许系统权限；改了哪项设置（不记改成什么）；有没有出错和出错的种类；退出登录。登录前的打开、点提醒和出错，会在您登录后记到您的账号里。</p>
<p>2. 聊天：从哪个输入框发消息、用文字还是语音、消息长短属于哪一档；回复是否成功、用了多久和回复的长短；秘书用了哪些工具（例如查任务、联网搜索）和是否成功；语音输入的结果和时长；有没有朗读回复；复制了哪类文字。</p>
<p>3. 任务和日历：任务的新建、修改、改期、完成或取消完成、删除和撤销；新建、修改和删除是在哪里做的（聊天、页面、插件或每晚自动安排）；任务是年、月、周还是日的；勾选完成时比计划早或晚几天；自动挪了几个逾期任务；看了哪个月的复盘；日历同步的结果和条数。</p>
<p>4. 插件：安装、卸载了哪个官方插件；在插件里做了哪种操作和是否成功；飞书有没有连接成功。自建插件不记名称和您记下的内容，只记它是自建插件；另外记制作时走到哪一步、用途属于哪一类（例如记东西、到点提醒）、有没有设提醒，以及在哪里记了一条。</p>
<p>5. 充值、点数和反馈：从哪里打开充值页；下单、付款和退款的套餐和金额；扣点的数量和用途；有没有因为点数不够没能回复；提交了哪一类意见反馈。</p>
<p><strong>我们用密钥把您的用户编号换成另一个编号再保存；密钥在我们手里，所以仍能对回您的账号，用来查看一个账号的操作顺序，以及在您关闭统计或注销账号时删除记录。我们查看单个账号的使用记录时，查询结果会在服务日志里保留14天，亚马逊云科技的操作记录里可能留有您的用户编号。这个开关默认打开，您可以随时在我的秘书 App 的「我的」页或网页版的「设置」里关闭；关闭后停止记录并删除已有的使用记录，不影响任何功能。发送客户端错误信息（见第（八）项）不受这个开关控制。</strong></p>
<p>（十五）我们不收集您的年龄、
```

英文原文（Section 1, new (14), old (14) becomes (15)）：

```
<p>(14) We do not collect your age,
```

英文改为：

```
<p><strong>(14) Usage records (mysecretary): to learn which features work well and to improve the product, once mysecretary offers the "Usage statistics" switch, we record which features you use and their results, together with the time, platform, version number, interface language, and an identifier and sequence number for that session of use. Usage records contain nothing you have written. They mainly cover:</strong></p>
<p>1. Opening and browsing: your first use; how you opened mysecretary (icon, reminder, or web) and whether it started fresh or came back from the background; which pages and views you looked at; how long you used it each time; which step of the first-time setup guide you reached; whether you allowed a system permission; which setting you changed (not what you changed it to); whether an error occurred and what kind; and logging out. If you open mysecretary, tap a reminder, or hit an error before logging in, that is added to your account's records after you log in.</p>
<p>2. Chat: which input box you sent a message from, whether you used text or voice, and which length range the message falls in; whether the reply succeeded, how long it took, and the length of the reply; which tools the assistant used (for example looking up tasks or searching the web) and whether they succeeded; the result and duration of voice input; whether a reply was read aloud; and what kind of text you copied.</p>
<p>3. Tasks and calendar: tasks being created, edited, rescheduled, marked complete or not complete, deleted, and undone; where a task was created, changed, or deleted (chat, page, plugin, or automatic nightly scheduling); whether a task is for a year, month, week, or day; how many days early or late you marked it complete; how many overdue tasks were moved automatically; which month's review you opened; and the result of a calendar sync and the number of items in it.</p>
<p>4. Plugins: which official plugin you installed or uninstalled; what kind of action you took in a plugin and whether it succeeded; and whether connecting Feishu succeeded. For self-built plugins, we do not record the plugin's name or what you recorded in it, only that it is a self-built plugin; we also record which step of making it you reached, which type it is (for example keeping a log or a timed reminder), whether it has a reminder, and where you recorded an entry.</p>
<p>5. Top-ups, points, and feedback: where you opened the top-up page from; the package and amount of each order, payment, and refund; how many points were charged and for what; whether you did not get a reply because you had too few points; and which category of feedback you submitted.</p>
<p><strong>Before saving, we use a secret key to turn your user ID into a different identifier; because we hold the key, we can still link it back to your account, to look at the order of actions in one account and to delete the records when you turn the statistics off or delete your account. When we look up the usage records of one account, the results stay in our service logs for 14 days, and Amazon Web Services activity records may retain your user ID. The switch is on by default, and you can turn it off at any time on the "Me" page of the mysecretary app or in Settings in the web version; recording then stops and existing usage records are deleted, and no feature is affected. Sending client error information (see item (8)) is not controlled by this switch.</strong></p>
<p>(15) We do not collect your age,
```

##### 5. 第一条（十五）

原文：

```
我们只收集与上述功能直接相关的个人信息。
```

改为：

```
我们只收集与上述功能和用途直接相关的个人信息。
```

英文原文（Section 1(15)）：

```
We only collect personal information directly related to the features above.
```

英文改为：

```
We only collect personal information directly related to the features and purposes above.
```

##### 6. 第二条（三）

原文：

```
（三）安全、运维和客服：账号安全保护、防止滥用和限流、排查和修复故障（包括把脱敏后的错误日志整理成 GitHub 上的公开 Issue）；扫描客服来信里的垃圾邮件和病毒，接收、查看和答复来信。
```

改为：

```
（三）安全、运维、客服和改进产品：账号安全保护、防止滥用和限流、排查和修复故障（包括把脱敏后的错误日志和客户端错误信息整理成 GitHub 上的公开 Issue）；扫描客服来信里的垃圾邮件和病毒，接收、查看和答复来信；分析功能的使用情况来改进产品。
```

英文原文（Section 2(3)）：

```
(3) Security, operations, and support: protecting account security, preventing abuse and rate limiting, and diagnosing and fixing faults (including turning redacted error logs into public issues on GitHub); scanning support emails for spam and viruses, and receiving, reading, and answering them.
```

英文改为：

```
(3) Security, operations, support, and product improvement: protecting account security, preventing abuse and rate limiting, and diagnosing and fixing faults (including turning redacted error logs and client error information into public issues on GitHub); scanning support emails for spam and viruses, and receiving, reading, and answering them; and analyzing how features are used to improve the product.
```

##### 7. 第二条（四）

原文：

```
连接第三方账号、向第三方 AI 提供内容）。
```

改为：

```
连接第三方账号、向第三方 AI 提供内容、记录我的秘书的使用情况）。
```

英文原文（Section 2(4)）：

```
connecting third-party accounts, and providing content to third-party AI).
```

英文改为：

```
connecting third-party accounts, providing content to third-party AI, and recording how you use mysecretary).
```

##### 8. 第三条（二）

原文：

```
意见反馈和脱敏后的错误日志会发布到位于美国的 GitHub 的公开仓库；
```

改为：

```
意见反馈、脱敏后的错误日志和客户端错误信息会发布到位于美国的 GitHub 的公开仓库；
```

英文原文（Section 3(2)）：

```
feedback and redacted error logs are published to public repositories on GitHub in the United States;
```

英文改为：

```
feedback, redacted error logs, and client error information are published to public repositories on GitHub in the United States;
```

##### 9. 第三条（三）表格新增一行

原文：

```
意见反馈记录、夜间排期运行记录</td><td>保存到您注销账号，注销时一并清除</td></tr>
```

改为：

```
意见反馈记录、夜间排期运行记录</td><td>保存到您注销账号，注销时一并清除</td></tr>
<tr><td>使用记录（我的秘书）</td><td>超过180天后在每天一次的清理中删除；关闭「使用数据统计」或注销账号时删除；删除后最长可能在备份中再保留7天。按天汇总、不含任何个人标识的统计数字长期保留</td></tr>
```

英文原文（Section 3(3), new row）：

```
feedback records, nightly scheduling run records</td><td>Kept until you delete your account and cleared together at deletion</td></tr>
```

英文改为：

```
feedback records, nightly scheduling run records</td><td>Kept until you delete your account and cleared together at deletion</td></tr>
<tr><td>Usage records (mysecretary)</td><td>Removed by a daily cleanup once more than 180 days old; deleted when you turn off "Usage statistics" or delete your account; backups may keep deleted data for up to another 7 days. Daily totals that contain no personal identifier are kept long term</td></tr>
```

##### 10. 第三条（三）服务日志那一行

原文：

```
<tr><td>服务日志</td><td>14天</td></tr>
```

改为：

```
<tr><td>服务日志（含客户端错误信息）</td><td>14天</td></tr>
```

英文原文（Section 3(3), service logs row）：

```
<tr><td>Service logs</td><td>14 days</td></tr>
```

英文改为：

```
<tr><td>Service logs (including client error information)</td><td>14 days</td></tr>
```

##### 11. 第四条（一）亚马逊云科技

原文：

```
两步验证数据、日志；
```

改为：

```
两步验证数据、日志、使用记录和客户端错误信息；
```

英文原文（Section 4(1), Amazon Web Services）：

```
two-step verification data, logs;
```

英文改为：

```
two-step verification data, logs, usage records, and client error information;
```

##### 12. 第四条（一）GitHub 目的

原文：

```
发布意见反馈和脱敏后的错误日志，用于修复问题
```

改为：

```
发布意见反馈、脱敏后的错误日志和客户端错误信息，用于修复问题
```

英文原文（Section 4(1), GitHub purpose）：

```
Publishing feedback and redacted error logs to fix problems
```

英文改为：

```
Publishing feedback, redacted error logs, and client error information to fix problems
```

##### 13. 第四条（一）GitHub 数据

原文：

```
脱敏后的错误信息；不含邮箱、昵称和用户编号
```

改为：

```
脱敏后的错误信息；客户端错误信息（错误类型、代码位置、平台、版本号、页面和时间）；不含邮箱、昵称和用户编号
```

英文原文（Section 4(1), GitHub data）：

```
redacted error information; no email, nickname, or user ID
```

英文改为：

```
redacted error information; client error information (error type, code location, platform, version number, page, and time); no email, nickname, or user ID
```

##### 14. 第四条（二）

原文：

```
服务出现错误时，错误日志经脱敏后也可能被整理成公开 Issue。
```

改为：

```
服务出现错误时，错误日志经脱敏后也可能被整理成公开 Issue；客户端错误信息也一样（包含哪些内容见第一条第（八）项）。
```

英文原文（Section 4(2)）：

```
When the service encounters an error, error logs may also, after being redacted, be turned into public issues.
```

英文改为：

```
When the service encounters an error, error logs may also, after being redacted, be turned into public issues; the same applies to client error information (see Section 1(8) for what it contains).
```

##### 15. 第五条（八）

原文：

```
可以断开飞书连接、卸载插件、删除自建插件；
```

改为：

```
可以断开飞书连接、卸载插件、删除自建插件；可以关闭使用数据统计（见第一条第（十四）项）；
```

英文原文（Section 5(8)）：

```
disconnect Feishu, uninstall plugins, and delete self-built plugins;
```

英文改为：

```
disconnect Feishu, uninstall plugins, and delete self-built plugins; turn off usage statistics (see Section 1(14));
```

##### 16. 第七条 本次更新

原文：

```
登录后在网页上选的界面语言会记在账号里，换设备也用它。
```

改为：

```
登录后在网页上选的界面语言会记在账号里，换设备也用它；我的秘书将记录功能的使用情况（默认打开，可以关闭）；我的秘书 App 和网页版出错时，会把错误信息发给我们。
```

英文原文（Section 7, this update）：

```
is now saved to your account and used on your other devices.
```

英文改为：

```
is now saved to your account and used on your other devices; mysecretary will record how its features are used (on by default, and you can turn it off); and when the mysecretary app or web version hits an error, it will send us error information.
```

#### 用户协议

##### 1. 第十一条 本次更新

原文：

```
《隐私政策》补充记录登录后在网页上选的界面语言。
```

改为：

```
《隐私政策》补充记录登录后在网页上选的界面语言、我的秘书的使用记录和客户端错误信息。
```

英文原文（Section 11, this update）：

```
the Privacy Policy now covers the interface language you choose on the web pages while logged in.
```

英文改为：

```
the Privacy Policy now covers the interface language you choose on the web pages while logged in, mysecretary usage records, and client error information.
```

## Baseline Compliance

| 基线条款 | 本设计如何满足 | 是否偏离及理由 |
|---|---|---|
| arch.md §2 绿灯 `make check`、端到端 `make e2e` | 实施后、合并前两者在 GitHub 上通过，记入 verification.md；本机只跑登录服务的单元测试、lint、类型检查和格式检查 | 否 |
| arch.md §3 分层与接口 | 只改静态正文 | 否 |
| arch.md §4 编码 | 测试无 `any`、不加依赖 | 否 |
| arch.md §5 测试分层与可追溯 | 登录服务单元；`describe` 名带需求与场景名 | 否 |
| arch.md §6 NFR | 不涉及代码路径 | 不适用 |
| arch.md §7 账号与隐私 | 收集前先在政策里载明 | 否 |
| arch.md §8 发布与回滚 | D3、Migration Plan | 否 |
| docs/baseline/design.md | 不改界面，协议页样式不变 | 不适用 |
| prod.md BR-8、AC-5 | 删除：关开关或注销。导出：按隐私政策五（四）提出请求 | 否。本 change 不改导出方式 |
| prod.md AC-1 至 AC-4、AC-6 | 只改协议文字，没有新功能、接口或页面 | 不适用 |

## Risks / Trade-offs

- [开关的默认值以后改变（D2）] → 改时同步更新条款。
- [条款先于功能上线，（八）项「会把……发给我们」当时还没发生] → 多说不少说；（十四）项写了「从提供开关时起」。
- [秘书实现与条款不符] → 秘书 change 的验证阶段对照本条款。
- [V3.3 当天没发出去] → 见下。

## Migration Plan

没有接口、数据、URL 变化。顺序：owner 确认条款 → 实施 → 没参与的会话独立核对 → PR 31 合进 `main` → 本分支合 `main` → 归档（在 `add-account-language` 之后）→ 合并 → `release-all`。发布前确认 `LEGAL_VERSION` 等于当天。两个都还没发而日期过了：改 `LEGAL_VERSION`，并同步改 `legal-content.test.ts` 里的日期断言，仍是 V3.3。退回用 `rollback-auth`；已同意新版的网页账号会被要求同意旧版。

### 备用路线：PR 31 已单独发布，改成 V3.4

记 P = PR 31 实际发布日，D = 本次发布日。D 必须晚于 P（P 为 2026-12-29 时最早 2026-12-30）。

1. `LEGAL_VERSION` 改为 D。
2. 四份正文里所有「（V3.3）」「(V3.3)」改为 V3.4（标题下的版本行、本次更新、页脚；隐私政策另有附则生效句）。
3. 隐私政策九节历史版本，在 V3.2 前补上 V3.3（日期按 P 写）：中文「此前版本为2026年12月29日生效的V3.3、2026年12月28日生效的V3.2、……」，英文 `the previous versions are V3.3 effective December 29, 2026, V3.2 effective December 28, 2026, …`（示例按 P = 2026-12-29）。
4. 隐私政策七、本次更新整段换成：
   - `本次更新（V3.4）的主要变化：我的秘书将记录功能的使用情况（默认打开，可以关闭）；我的秘书 App 和网页版出错时，会把错误信息发给我们。`
   - `Main changes in this update (V3.4): mysecretary will record how its features are used (on by default, and you can turn it off); and when the mysecretary app or web version hits an error, it will send us error information.`
5. 用户协议十一、本次更新整段换成：
   - `本次更新（V3.4）的主要变化：本协议内容没有变化；《隐私政策》补充记录我的秘书的使用记录和客户端错误信息。`
   - `Main changes in this update (V3.4): this agreement itself is unchanged; the Privacy Policy now covers mysecretary usage records, and client error information.`
6. `legal-content.test.ts`：两处 `V3.3` 改 `V3.4`，日期断言改为 D；删掉「载明账号里的界面语言」下的「主要变化里说明」，改成规格里的新场景。
7. 本 change 的规格增量加 `## MODIFIED Requirements`「载明账号里的界面语言」：正文删去「并在本次更新的主要变化里说明换设备也用它」，删场景「主要变化里说明」，保留「账号信息里列出」并补场景「历史版本列出 V3.3」（隐私政策附则中文含「生效的V3.3」，英文含 `V3.3 effective`），同时加对应测试。需 `add-account-language` 先归档。
8. `infra/README.md` 的版本说明改为 V3.4 与 D。

用户协议、隐私政策会各重新同意一次（V3.3 一次，V3.4 一次）。

## Test Strategy

| Scenario | 测试层 | 证明方式 |
|---|---|---|
| 载明客户端错误信息（四个场景） | 登录服务单元 | `legal-clauses.test.ts` 按段落、行断言，中英文 |
| 载明使用记录（四个场景） | 登录服务单元 | 同上 |
| 现有需求（版本号、结构、不声称没有的功能等） | 登录服务单元 | 现有用例不改，须全过 |

## Open Questions

- 条款文字与能否检查通过后直接合并上线：已答复（待办 107 事件 e2424「可以，检查通过就直接上线」）。
- D10 备用路线的文字：待 owner 确认（只在走 V3.4 时用到）。
