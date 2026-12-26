# Verification

## Implementation Evidence

### 本机检查（2026-12-26，代码提交 12c29a2）

经 `lockf -k -t 3600 /tmp/curryxu-full-check.lock` 排队运行，主会话执行：

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run` | 退出 0，36 个文件、660 条通过 |
| `pnpm --dir apps/home exec vitest run src/features/legal` | 退出 0，3 个文件、62 条通过 |
| `pnpm --dir apps/auth lint`、`typecheck` | 退出 0 |
| `docker build -t curryxu-auth:local apps/auth`、`make auth-image-check` | 退出 0 |
| `make infra-check` | 退出 0（actionlint 未安装，跳过） |
| `openspec validate update-privacy-support-mail --strict` | 退出 0 |
| 四份正文与 `drafts/` 逐个 `cmp` | 均无差异 |

`make check` 全量未在本机跑，推送后看 GitHub。

合入最新 main（`67506de`，含 PR #20）并改完手册（`0abcade`）后再跑 `make infra-check`：退出 0，Python 139 条（跳过 1），actionlint 未安装跳过。之后的提交只改本 change 的记录。

### 独立评审（新上下文子代理，范围 `c1564dd..67506de`，结论 With fixes）

- 正文与 owner 看过的草稿（`e6e77d3`）相比，只有两份隐私政策的 QQ 邮箱保存期限一格不同；用户协议完全一致。
- 改动处中英文意思一致。
- 同意过 `2026-12-26` 的账号在网页被要求重新同意一次；App 续期不受影响。`LEGAL_VERSION` 上线后再改日期，会让用户再同意一次。
- Important：手册清理步骤会漏掉通知、直接来信、草稿箱和自建夹。已在 `0abcade` 修正，限定范围复审 Approved。
- 未修：早先清理已删掉转发信时，之后直接发到 QQ 邮箱的后续来信可能查不到。

### Scenario 与测试

| Scenario | 测试 |
|---|---|
| 载明客服来信的处理（四个场景） | `apps/auth/test/unit/legal-clauses.test.ts` |
| 接收方表完整（含腾讯） | 同上 |
| 正文版本号一致、版本号晚于上一版 | `apps/auth/test/unit/legal-content.test.ts` |
| 同意过 2026-12-26 的账号重新同意、App 续期不受影响 | `apps/auth/test/integration/terms-agree.test.ts` |
| QQ 邮箱每年清理 | `infra/tests/test_readme.py` |

### 基线自检

与 design.md 的 Baseline Compliance 一致，没有新增偏离。


### 收信事实复核

复核时间 2026-12-26，HEAD `e6e72b9`。`infra/mail/index.js` 与 `infra/cfn/mail.yaml` 相对 `origin/main` 无差异（最后改动 `6c5c8f6`）。只做静态阅读，未查线上资源，未运行代码。

文件简称：`js` = `infra/mail/index.js`，`yaml` = `infra/cfn/mail.yaml`，`sh` = `infra/mail.sh`，`README` = `infra/README.md`。标「仓库外」的事实来自 owner 或协调方，仓库里无法核实：转发地址是腾讯运营的 QQ 邮箱；owner 用它回信；QQ 里的副本在处理完后 1 年内删除。中英文逐条对照过，下表各行两种语言含义一致。

| 正文说法 | 依据（文件:行） | 结论 |
|---|---|---|
| 不注册账号也可以向 support@curryxu.com 发信（隐私一（十二）） | yaml:217-218；js:4,16,268 | 属实（`support+标签@` 同样接收） |
| 收到邮箱地址、发件人名字、主题、正文、附件，以及发送时间、收件人、抄送等邮件头 | yaml:219-222（整封原信写入 S3） | 属实 |
| 亚马逊云科技在新加坡接收 | yaml:237；`infra/lib/common.sh`:4 | 属实 |
| 做垃圾邮件和病毒扫描后保存 | yaml:216,219-222 | 属实（扫描未通过的信也保存） |
| 通过检查的信转发到 QQ 邮箱，由腾讯在中国境内处理 | js:277-334；yaml:176；QQ 与腾讯为仓库外事实 | 属实（发不出去的情形由下文「少数信……」一句说明） |
| 扫描未通过或没有结论的信不转发 | js:276-280 | 属实（含 GRAY、处理失败、结论缺失） |
| 未通过发件域校验且发件域要求拒收的信不转发 | js:282 | 属实（仅 DMARC FAIL 且策略为 reject） |
| 退信不转发 | js:283-284 | 基本属实：按信封发件人为空、`mailer-daemon`、`postmaster` 判断；用其他信封地址的退信会转发 |
| 能识别出的退信和自动回复不转发 | js:257-258,283-284 | 属实（识别依据：信封发件人为空、`mailer-daemon`、`postmaster`，或 `Auto-Submitted: auto-replied` 头）。来自本链路地址或带转发标记的信也不转发（js:256-259），不涉及用户 |
| 超过每小时转发上限的信不转发 | js:304-308,384-389；yaml:179 | 属实（任意 60 分钟 20 封，通知也占名额） |
| 过大或无法原样转发的信，通常只向 QQ 邮箱发一封含发件人、主题和大小的通知 | js:231-249,298,310,317-330；yaml:180 | 属实（通知另含原信在 S3 的位置；超限流、扫描扣下等情形没有通知，所以写「通常」） |
| 少数信因为发送失败或超过上限，可能既没有转发也没有通知，原信仍按 30 天保存 | js:288,304-308,311-330；yaml:39-43,189 | 属实 |
| 没有转发的信，我们需要时会从服务器取出查看，看完即删除取出的副本 | README「查看没转发成的信」 | 属实（限 30 天内；删除靠人按手册执行） |
| 处理来信的日志只含邮件编号、判定结果、原因代号、错误类型和运行信息 | js:265-266,275,323,342-346,430 | 属实 |
| 日志不含邮箱地址、主题和正文 | js:265-266,342-346 | 属实（错误消息不进日志，只留错误名） |
| 服务日志保存 14 天（保存期限表） | yaml:89 | 属实 |
| 原信（含没有转发的）收到后30天自动删除 | yaml:39-43（无版本控制，删栈保留桶与规则：yaml:23-24） | 属实（S3 生命周期按天执行，实际删除可能晚约一天） |
| 防重复记录只有邮件编号和处理状态 | js:362,368,379；yaml:71-83 | 属实。同表另有一条限流记录，只含发送时间戳和版本号（js:389），正文未列，不含个人信息 |
| 防重复记录 30 天后过期，过期后通常几天内删除 | js:11,354,357；yaml:81-83 | 属实（从最后一次写入起算；删除时延为 DynamoDB 的 TTL 行为）。扫描、发件域、信封退信扣下的信不写记录（js:276-284） |
| QQ 邮箱副本（含直接回到该邮箱的后续来信）和回信处理完后 1 年内删除（含已发送、已删除） | README「每年清一次 QQ 邮箱」 | 流程与承诺一致（「客服」文件夹记下地址，再搜遍所有邮件夹）；靠人工执行，实际删除为仓库外事实 |
| 服务器副本在新加坡；QQ 里的信、直接回到该邮箱的后续来信和回信由腾讯在中国境内处理和保存（三（一）；协议六（四）未提后续来信） | yaml:21-38,237；仓库外事实 | 属实；后续来信不经过新加坡服务器；协议写「也会转发」未带例外条件，按隐私政策一（十二）理解 |
| 来信会转发到 QQ 邮箱，属跨境传输（三（二）） | js:420-426 | 属实（未带例外条件，属于多披露） |
| 电子邮件收发途中是否加密还取决于对方的邮件服务商 | yaml:91-94,213-225（收信未设 `TlsPolicy`，发信配置集未要求 TLS） | 属实 |
| 服务器上的客服来信原信加密存储 | yaml:35-38 | 属实（SSE-S3） |
| 亚马逊云科技接收、扫描、保存和转发来信，涉及邮箱地址、发件人名字、主题、正文和附件，位于新加坡 | yaml:206-225；js:420-427 | 属实（邮件头其他信息见隐私政策一（十二）） |
| 腾讯收取转发来的来信：发件人名字和邮箱地址、发送时间、主题、正文和附件，以及我们回信的内容 | js:200-228 | 属实（转发信另带会话引用头 `In-Reply-To`、`References`） |
| 用个人 QQ 邮箱回信，对方会看到该地址 | js:204（回复地址为原发件人）；README:564-567；仓库外事实 | 属实 |
| 注销账号不删除来信；来信不与账号关联 | js:263-335（处理过程不读账号数据）；yaml:130-157（函数权限只有日志、来信桶、状态表和发信） | 属实（原信仍按 30 天规则删除） |

### 不符项

复核时（`e6e72b9`）的发现，以下保留原文。发布前已按协调方要求改准正文（上表为改后结论），改后的正文等 owner 同意：M1、M3 加了例外句和「通常」；M2 改为「能识别出的」；M4 补错误类型和运行信息；M5 正文补「看完即删除取出的副本」（保存期限表未加行）；M6 腾讯行补发送时间。另在存储地点和保存期限表补了直接发到 QQ 邮箱的后续来信。

- **M1（中）发信失败的几种情形正文没有写。** 通过检查的信在以下情况既可能到不了 QQ 邮箱，也没有通知：发送超时或 5xx（认领保留，重试时只记 `unconfirmed`，不再发，js:316-322,288）；SES 限流、S3 或 DynamoDB 出错且 2 次重试用完（js:311-314,321；yaml:189）；通知本身也发不出（js:326-330）；SES 接受后异步拒发或 QQ 邮箱退信（只触发告警，yaml:302-354）。原信仍在 S3 保存 30 天并有告警，没有多收集或多传输数据。
- **M2（低）少数自动回复仍会转发。** 信封发件人为空、`mailer-daemon`、`postmaster` 的信一律扣下（js:283-284）；只有信封发件人是普通地址、且没有 `Auto-Submitted: auto-replied` 头（含只标 `auto-generated`）的自动回复会转发到 QQ 邮箱（js:257-258）。
- **M3（低）过大的信不一定有通知。** 超限流时过大的信也不发通知（js:304-308 在 309 之前）；扫描未通过等扣下情形同样优先。超过 SES 自身收信上限的信会被直接退回（仓库外的 AWS 服务限制，本次未核对文档）。
- **M4（低）日志字段比「只含」多。** `failed` 与 `rejected` 带错误类型名（js:323,342）；函数抛错时运行时另写错误名与堆栈、请求编号、耗时等（js:344-346）。都不含邮箱地址、主题和正文。
- **M5（低）取信查看会在本机产生临时副本。** 手册要求下载到运营者电脑的临时目录，看完移到废纸篓并清倒（README:621-635）。保存期限表和「存储地点」没有提这份副本；运营者电脑所在地为仓库外事实。
- **M6（低）腾讯行和亚马逊行的数据列没列全邮件头。** 转发信还带发送时间和会话引用头（js:223）；亚马逊保存整封原信，含收件人、抄送等。第一条（十二）对亚马逊侧已说明，腾讯侧的发送时间没有写到。

## 发布前改准的实现证据（2026-12-26）

先写测试，改正文前运行：`legal-clauses.test.ts` 4 条失败、101 条通过；`infra/tests/test_readme.py` 1 条失败（缺「客服」文件夹）。改后经 `lockf -k -t 3600 /tmp/curryxu-full-check.lock` 排队运行：

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run` | 36 个文件、664 条通过（首跑 1 条旧断言缺「通常」，改断言后通过） |
| `pnpm --dir apps/home exec vitest run src/features/legal` | 3 个文件、62 条通过 |
| `pnpm --dir apps/auth lint`、`typecheck` | 通过 |
| `docker build -t curryxu-auth:local apps/auth`、`make auth-image-check` | 通过 |
| `make infra-check` | 通过（actionlint 未安装，跳过） |
| `openspec validate update-privacy-support-mail --strict` | valid |
| 四份正文与 `drafts/` 逐个 `cmp` | 均无差异 |

`make check` 全量未在本机跑。

### 独立评审（新上下文子代理，只看 `d68c8ba`，结论 With fixes）

- 正文与 `index.js`、`mail.yaml` 一致；中英文意思一致；其他段落和用户协议无矛盾。
- Important「看完即删除取出的副本」是对人工操作的承诺，不是系统行为：保留（协调方任务指定，手册本来就要求删），提请 owner 确认。
- Minor 手册漏移的直接来信可能搜不到：已在清理第 1 步补半句。仍靠人认出这类信。
- Minor 通知不带发送时间，腾讯行的「发送时间」只对转发信成立：不改，表里列的是可能涉及的数据。

## OpenSpec Verify

时间：2026-12-26；commit：05e8be3（已合入 main `393da05`）加本次记录提交里的 `design.md`、`tasks.md`、`infra/README.md` 改动。新上下文：是（执行者未参与实施；先对照规格、草稿和代码下结论，之后才读上面的证据）。

| 维度 | 结果 |
|---|---|
| Completeness | 任务 7/7（3.2 为 owner 2026-12-26 22:50 批准）；需求 3 条（新增 1、修改 2）均有实现；delta 未丢主规格场景 |
| Correctness | 3/3；场景均有对应测试。正文与 `index.js`、`mail.yaml` 一致；四份正文与 `drafts/` 逐个 `diff` 无差异；中英文意思一致 |
| Coherence | 遵循 D1 至 D23 |

- CRITICAL：0 条。
- WARNING：0 条。
- SUGGESTION：1 条。退回上一版镜像时，网页上已同意 `2026-12-27` 版的账号会被要求同意旧版，同意版本和时间被覆盖（`auth.service.ts` 按版本号相等判断，`user.repository.ts` 只存一份），重新发布后再同意一次。处理：不改代码，写进 design.md Migration Plan 和运维手册。

重新同意：网页登录、续期、会话查询对版本号不等的账号返回 `terms_required`；App 续期不看版本（`auth.controller.ts` 传 `!app`）。

本次检查（经 `lockf` 排队）：

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth lint`、`exec tsc --noEmit`、`build` | 退出 0 |
| `pnpm --dir apps/auth exec vitest run` | 退出 0，36 个文件、664 条通过 |
| `make infra-check` | 退出 0（脚本测试通过 282、失败 0；actionlint 未安装，跳过） |
| `openspec validate update-privacy-support-mail --strict` | valid |

`make check` 全量未在本机跑，看 GitHub。

**G2：通过**（2026-12-26）：CRITICAL 0、WARNING 0，Baseline Compliance 无未批准的偏离。

## Baseline Compliance

| 基线条款 | 结论 |
|---|---|
| arch.md §5 测试 | 符合：条款单元测试和重新同意集成测试 |
| arch.md §7 个人数据 | 符合：只改披露 |
| prod.md BR-8、§8 AC-5 | 偏离已批准：没有自助导出删除，按协议第五条发邮件办理 |
| prod.md BR-9 | 符合：收信日志不含邮箱、主题、正文 |
| docs/baseline/design.md §9 文案 | 偏离已记录：中英文间空格沿用上一版 |
