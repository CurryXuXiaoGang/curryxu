# Verification: update-account-page

## Implementation Evidence

时间：2026-12-28 06:53 +0800。代码 commit：`cfecfb2`（分支 `feature/update-account-page`）。之后的提交只加本文件。

### 命令与结果（本机，在 `cfecfb2` 上运行）

| 命令 | 结果 |
|---|---|
| `make check` | 退出码 0。登录服务 43 个测试文件、872 项通过；主页 43 个测试文件、801 项通过；`apps/web` 59 个文件、721 项通过；`apps/api` pytest 77 项、ruff、mypy 通过；infra-check 通过（Python 186 项，跳过 1；node 52 项；脚本测试 0 失败）；首屏 JS 126724 B（上限 153600 B） |
| `make e2e E2E_APP=home` | 退出码 0，154 项通过（只有 Chromium） |
| `openspec validate update-account-page --strict` | 通过。另有两条 INFO：归档前要先归档 `add-two-step-verification`（两处 MODIFIED 依赖它，见 design.md D27） |

`make check` 里 actionlint 本机未安装，跳过。

### GitHub 全量检查（草稿 PR #28，结果由协调者转告）

- `80aff8b`：全部通过，没有重跑。
- `cfecfb2`：全部通过，没有重跑。
- 之前推送的提交（Task 1–10 及其间的修复，到 `9d4b1e2`）也都通过。

### 评审

10 个 Task 各由未参与实现的子 Agent 评审，问题修完复审通过；整体终审没有 Critical / Important 代码问题，终审后的修复和两步验证文字改动也经过复审。最后一次措辞改动 `cfecfb2` 是协调者逐字指定的，协调者看过，没有另派评审。

### Scenario → 测试

按测试文件里出现的场景名（同时出现需求名的优先）生成，列出的是带该名字的文件。

| 能力 | Requirement | Scenario | 测试文件 |
|---|---|---|---|
| auth-service | 网页修改昵称 | 改昵称成功 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 同名再存一次 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 不合规的昵称 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 没有会话或协议过期 | `auth/integration/nickname.test.ts` |
| auth-service | 网页修改昵称 | 只改本人 | `auth/integration/nickname.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 秘书代本人修改 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 秘书提交相同的昵称 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 条件不满足时不写 | `auth/integration/nickname-sync.test.ts` |
| auth-service | 凭访问令牌修改昵称 | 令牌无效或只带 Cookie | `auth/integration/nickname-sync.test.ts` |
| auth-service | 访问令牌带昵称修改次数 | 从未改过 | `auth/integration/migration.test.ts`、`auth/integration/session.test.ts`、`auth/unit/access-token.test.ts` |
| auth-service | 访问令牌带昵称修改次数 | 改过之后续期 | `auth/integration/session.test.ts`、`auth/unit/access-token.test.ts` |
| auth-service | 会话状态带账号页资料 | 改过密码的账号 | `auth/integration/session.test.ts` |
| auth-service | 会话状态带账号页资料 | 从未改过密码 | `auth/integration/session.test.ts` |
| auth-service | 会话状态带账号页资料 | 未登录 | `auth/integration/session.test.ts` |
| auth-service | 验证码试错次数限制 | 第 11 次 | `auth/integration/totp-login.test.ts` |
| auth-service | 验证码试错次数限制 | 重置密码后恢复 | `auth/integration/totp-login.test.ts` |
| auth-service | 网页写请求的来源校验 | 子站可续期但不能登录 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 缺失或名单外的来源 | `auth/integration/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 名单随配置变化 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | App 不带 Origin | `auth/integration/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 博客不能注销账号 | `auth/integration/origin.test.ts`、`auth/unit/origin.test.ts` |
| auth-service | 网页写请求的来源校验 | 重新确认协议只接受自己的地址 | `auth/integration/terms-agree.test.ts` |
| auth-service | 网页写请求的来源校验 | 网页改昵称只接受自己的地址 | `auth/integration/nickname.test.ts` |
| legal-documents | 载明昵称两处共用 | 两处修改 | `auth/unit/legal-clauses.test.ts` |
| legal-documents | 载明昵称两处共用 | 修改次数与旧说法 | `auth/unit/legal-clauses.test.ts` |
| legal-documents | 载明设置两步验证时的输错次数 | 设置或使用两步验证 | `auth/unit/legal-clauses.test.ts` |
| sign-in-pages | 账号页名片 | 中文昵称 | `home/features/account/AccountPage.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页名片 | 表情开头 | `home/features/account/AccountPage.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页名片 | 没有昵称 | `home/features/account/AccountPage.test.tsx`、`home/features/account/NicknameEditor.test.tsx`、`home/features/account/profile.test.ts` |
| sign-in-pages | 账号页修改昵称 | 保存成功 | `home/e2e/account.spec.ts`、`home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 账号页修改昵称 | 不合格或取消 | `home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页修改昵称 | 保存失败 | `home/features/account/NicknameEditor.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 账号页修改昵称 | 会话已失效 | `home/e2e/support/fake-auth/server.test.ts`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页的站点入口 | 去两个站 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的站点入口 | 只用键盘 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页的登录和安全 | 改过与没改过 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的登录和安全 | 恢复码未确认时 | `home/features/account/NicknameEditor.test.tsx`、`home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页的登录和安全 | 确认保存后恢复 | `home/features/account/NicknameEditor.test.tsx`、`home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页的协议状态 | 已同意当前版本 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页的协议状态 | 需要重新确认 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页缺少数据时的显示 | 旧版认证服务 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx`、`home/features/account/NicknameEditor.test.tsx` |
| sign-in-pages | 账号页缺少数据时的显示 | 读取超过 1 秒 | `home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页布局与可访问性 | 电脑与手机 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页布局与可访问性 | 小屏与无障碍 | `home/e2e/account.spec.ts` |
| sign-in-pages | 恢复码步骤说明关闭时还要用一个 | 看到说明 | `home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 两步登录 | `home/e2e/support/fake-auth/server.test.ts`、`home/e2e/two-step.spec.ts`、`home/features/sign-in/LoginPage.test.tsx`、`home/lib/auth-api/client.test.ts` |
| sign-in-pages | 登录时输入验证码 | 验证码错误 | `home/e2e/support/fake-auth/server.test.ts`、`home/e2e/two-step.spec.ts`、`home/features/account/TwoStepPanel.test.tsx`、`home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 英文界面 | `home/e2e/two-step.spec.ts`、`home/features/account/TwoStepPanel.test.tsx`、`home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 验证码这一步的求助说明 | `home/features/sign-in/LoginPage.test.tsx` |
| sign-in-pages | 登录时输入验证码 | 账号页关闭步骤不显示 | `home/features/account/TwoStepPanel.test.tsx` |
| sign-in-pages | 账号页与退出 | 未登录访问账号页 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页与退出 | 从账号页修改密码 | `home/e2e/account.spec.ts` |
| sign-in-pages | 账号页与退出 | 退出登录 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |
| sign-in-pages | 账号页与退出 | 状态查询失败 | `home/e2e/account.spec.ts`、`home/features/account/AccountPage.test.tsx` |

### 基线自检

对照 design.md 的「Baseline Compliance」表：实现和表里写的一致。不加依赖；SQL 只在 repository；迁移只加可空或带默认值的列；首屏 JS 在上限内。唯一偏离是站点方格用 `radius-lg`（D18，已批准 e1861）。完整核对留给 verify 阶段。

### 没有验证到的

- iPhone Safari：没有 WebKit 测试。键盘弹出、中文输入法（含拼音未上屏时点「保存」）、长按停用链接，要靠 owner 真机验收（`acceptance.md`）。
- 上线脚本和 README 的步骤没有实际跑过。
- 已知未改：保存昵称时若返回协议过期（403），只显示一般的保存失败；保存成功后的状态刷新不等待结果。

## Human Acceptance

2026-12-28 owner 看过并同意上线（待办 88，问题在事件 e1989/e1990，回答在事件 e1992，协调者转达）。协调者问：「账号页和两步验证做成这样可以吗？可以的话，哪天上线？」owner 答：「可以，现在就上线」。`add-two-step-verification` 和 `update-account-page` 两个 change 都算。

- 给他看的：六张真实页面截图（电脑和手机的默认样子、改昵称、恢复码没保存时、登录填验证码时的求助说明、协议有更新）；聊天里另有一页成品图（十张，含深色和英文）和两页关键代码摘录（账号页五段、两步验证五段，各另有两段折叠）。给他看的是协调者摘的代码，不是整个 PR。
- 问题正文里逐条写明、因此算他看过的：
  - 和样图不一样的地方：按钮高一点；没有页脚；改昵称时原来的名字还显示在上面，保存成功才换（`update-account-page` D26）。
  - 恢复码没点「我已保存」之前，账号页的链接、改昵称、退出和注销都点不了；顶部菜单没有拦（`update-account-page` D22）。
  - 协议更新后还没同意时，网页上不能改昵称，在秘书里还能改（`update-account-page` D16、D28 第一条）。
  - 有人来信说验证器和恢复码都没有了，先用他的注册邮箱确认是本人，再替他清除（`update-account-page` D27）。
- 同意的范围：合并两个 PR（PR 26、PR 28）、当天按 `infra/README.md`「账号页改版这次的上线顺序」发布网页和登录服务。秘书的 PR 由秘书那边另外问他。
- 其余标着「owner 未看过」的决定（`update-account-page` 的 D20、D23、D24、D25 等，本 change 里同样标注的也是）没有逐条问，保持原样。
- 实施结果：分支 `39cf5e6` 的 GitHub 检查全部通过，没有重跑（[run 52190433711](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52190433711)）；`b032b82` 也全部通过（[run 52189125282](https://github.com/CurryXuXiaoGang/curryxu/actions/runs/52189125282)）。

`acceptance.md` 里的全部项目列为「上线后验收」。2026-12-28 的记录：

- PR 26、PR 28 合并为 `d09e67e1`（与检查过的 `c8fc080` 内容相同）。秘书 PR #138（`588406b3`）08:09 部署；网页 08:34 发布（run 52194755438）；登录服务 08:56 发布（run 52197178286）。两次线上检查都全部通过。
- 发登录服务前 owner 记好了两个昵称（事件 e2018）。
- 问（待办 88，问题 e2028）：9 条，包括重新同意协议、首次对齐、两个方向改昵称、中文输入法、版式、中英文、注销说明。答（09:18，事件 e2039）：「都正常」。是整体回答，没有逐条写结果。
- 问的是「用 iPhone 试」，owner 只回「都正常」；他 09:21 说 iPhone 不在手上，所以这次实际用的是哪台手机**没有核实**。只有 iPhone Safari 能证明的项目不打勾。
- 后来补看：owner 2026-12-28 用 iPhone Safari 补看（待办 92，问题 e2070，回答 e2075），对 4 处整体回「都正常」。4 处是：首页自媒体那一排划动跟手、划完马上点一个方格第一下就打开；账号页点「修改昵称」键盘弹出、页面没有放大，中文输入法按回车选字没有提前保存；登录时「验证码」框是数字键盘，点「改用恢复码」变成字母键盘；这几页没有左右晃动，文字不重叠。下面各行按这 4 处更新。
- 协调者查登录服务日志：09:13 到 09:15 有三次 `nickname_changed`，没有报错。日志证明改昵称请求成功过，不证明另一边跟着变。
- 拼音没上屏就点「保存」会存下什么：问了，owner 没有写。
- 旧版 App（不更新）那一条没有记录到单独问过。

打勾表示问过、owner 整体回「都正常」；两步验证的依据见 `add-two-step-verification` 的 verification.md：

- [x] 发登录服务之前记下两个昵称；之后同意协议和首次对齐（「发登录服务之前」「先做」两节）
- [ ] 昵称一起变（含旧版 App）——两个方向问过，回「都正常」；旧版 App 一条没有单独问到，整行不打勾
- [x] 两步验证（含旧版 App 拼接写法）——在安卓手机上做的
- [ ] iPhone Safari——部分已验收（iPhone 补看，待办 92）：键盘弹出且页面没有放大、回车选字不提前保存、没有左右晃动和文字重叠。**还没看过**：拼音没上屏时点「保存」存下的是什么；`acceptance.md` 这一节的其余项目也不在那 4 处里

## OpenSpec Verify

- 时间：2026-12-28 07:10 +0800
- commit：`6d3ca48`（代码头 `cfecfb2`，之后只有文档提交）
- 上下文：**新上下文，没有参与实现**
- 范围：本 change 自己的改动和与两步验证接在一起的地方（`c9a765c..HEAD`）。两步验证本身和秘书仓库不重做。

### 总评

| 维度 | 结果 |
|---|---|
| Completeness | 任务 10/10；三份 delta spec 的需求都有实现 |
| Correctness | Scenario 54/54 有自动化测试（auth-service 23、legal-documents 3、sign-in-pages 28）；一个子句没有断言（S5） |
| Coherence | 实现与 design.md 的决定一致；D6、D7 里秘书那一侧本次没有核对 |

**CRITICAL 0，WARNING 1，SUGGESTION 8。** 没有发现能改到别人账号、或改到昵称和次数以外数据的路径，没有需要单独报告的安全问题。

两步验证核对里已知的一条，按 owner 的决定处理（D27，已实现并有测试）。

### 本次运行的命令

| 命令 | 结果 |
|---|---|
| `apps/auth`：`pnpm test` | 43 个文件、872 项通过 |
| `apps/home`：`pnpm test` | 43 个文件、801 项通过 |
| `make e2e E2E_APP=home`（排队锁内） | 原有 154 项全部通过。同一次还跑了临时探测用例（写法错误失败过，改正后单独重跑），探测文件已删 |
| 两个应用的 `lint`、`typecheck`，主页 `format:check` | 通过 |
| `openspec validate update-account-page --strict` | 通过（两条归档顺序 INFO，见 D27） |
| 首屏 JS（构建输出） | 不超过 126872 B，上限 153600 B |

### Scenario 核对

逐条读了测试的断言，不只对名字。54 个场景名都能在测试文件里找到，断言对应场景说的事。唯一缺口见 S5。

### 改昵称两个接口的攻击性探测（临时集成测试，真实 PostgreSQL，跑完已删）

| 试法 | 结果 |
|---|---|
| 网页接口：名单外、`null`、博客、秘书的来源，或不带 `Origin` | 403，没写 |
| 带 `X-Client: app` 冒充 App（配 Cookie，或把刷新令牌放请求体） | 401，没写 |
| 只带 `cx_access`，或只带 Bearer | 401，没写 |
| 协议没同意 | 网页接口 403；同步接口 200（S3） |
| 请求体多带别人编号、`email`、`status`、`nicknameRev` | 只改本人昵称和次数 |
| 超大请求体、数组、对象 | 413 或 400 |
| 同步接口：`alg: none`、用公钥做 HS256、换 `sub` 沿用旧签名、同 `kid` 的假私钥、刷新令牌当访问令牌、小写 `bearer`、令牌放查询串或请求体 | 全部 401 |
| 过期 29 秒 / 32 秒 | 200（30 秒时钟容差内）/ 401 |
| 账号已封禁、已注销 | 两个接口都 401 |
| 退出后 | 网页接口 401；访问令牌在有效期内仍能改昵称（design.md Risks 已写明令牌 15 分钟有效） |
| `ifRev` 为字符串、布尔、数组、对象、超过 2^53 | 400；超过当前次数的整数返回 `applied: false` |
| 昵称含控制字符、换行、只有空格或 BOM、超过 20 个码点 | 400 |
| 只由零宽空格等不可见字符组成；含反向文字控制符 | 200（S1） |
| 网页代码 `<b>x</b>` | 页面按文字显示 |
| 日志 | 15 行，只有 `nickname_changed` 事件和账号编号；没有昵称、令牌、邮箱 |

### 「一起变」逐行对照

| design.md 的情况 | 代码与测试 | 结论 |
|---|---|---|
| 账号页改 | 保存后更新名片并续期一次（组件、端到端）。续期失败时秘书网页要等旧 `cx_access` 过期 | 本仓库部分成立；秘书网页和 App 待上线后验收 |
| 秘书改 | 同步接口集成测试 | 登录服务部分成立 |
| 先后改 | 每次写入次数加 1 | 成立 |
| 同时改 | 一条 `UPDATE` 里加一；网页并发、同步接口 `ifRev: 0` 并发各有测试 | 成立 |
| 秘书改时连不上 / 写成但回复丢了 | 秘书仓库的事 | 本次没有核对（协调者已对过约定） |
| 账号页改时秘书连不上 | 登录服务不调秘书 | 成立 |
| 旧令牌带旧昵称 | 续期从库里重取；忽略旧次数由秘书做 | 本仓库部分成立 |
| 旧版 App、测试账户 | 秘书仓库的事 | 没有核对 |
| 表外：网页写成功但回复丢了 | 页面显示「保存失败」、名片仍是旧名，实际已保存 | S4 |

### 恢复码没保存时

| 情形 | 结果 |
|---|---|
| 正在保存昵称，之后回 401（恢复码已显示或还在生成） | 不跳走（组件测试两条） |
| 退出、注销与开启两步验证交错 | 互相停用，读代码和组件测试未见能同时进行的路径 |
| 会话中途失效 | 页面没有轮询，账号页里只有用户操作会发现失效 |
| 切换语言 | 恢复码保留（组件测试） |
| 账号内容里的链接和按钮 | 全部停用，外观变灰（样式与 `codes-unsaved` 截图） |
| 页眉页脚 | 不拦，已定（D22） |
| 按返回键 | 电脑浏览器弹确认；选离开后再回来，恢复码没了，面板只显示「已开启，恢复码还剩 10 个」（Chromium 实测）。iPhone 没有这个确认（`TwoStepPanel.tsx` 注释）。见 W1 |

### 上线前后版本错开

- 网页新、登录服务旧：`main` 上的会话接口只回编号、邮箱、昵称；名片、两个站、修改密码、协议链接、退出和注销可用，日期、改昵称、两步验证不显示；登录页不会出现验证码框。端到端「旧版认证服务」覆盖。
- 退回登录服务：重新打开账号页同上；退回前已打开的页面保存昵称会显示「保存失败」。

### 隐私政策与版本日期

五处改动中英文逐条对照代码，说法与实现一致，两种语言意思相同。「设置或使用两步验证时输错计数」与 `totp.service.ts` 的 `reject`、`limited` 一致。`main` 上 `LEGAL_VERSION` 为 `2026-12-27`，两步验证未进 `main`，所以直接在 V3.2 正文上改、不另开版本成立（线上实际版本没有查）。`legal.service.ts` 的注释只说「换文案必须改版本号」，手册另要求「等于实际发布日期」，两者不冲突。

### 版式

临时探测：登录页验证码步骤、账号页（默认、编辑）、下载页，中英文、320px、根字号 100% / 150% / 200%，都没有横向溢出；求助邮箱的点按区域没有盖住「改用恢复码」和「登录」按钮。下载页图标正常显示。

### CRITICAL

无。

### WARNING

- **W1 验收清单没提醒会丢恢复码的另外几种操作**（`acceptance.md`「两步验证」第 4 步）。它只说不要点页面顶部菜单。iPhone 上边缘右滑返回、下拉刷新同样会离开且不弹确认；第 4 步还要切到备忘录再切回来，Safari 是否会因此重载页面**没有证实**。回来后页面不提示恢复码没存过。影响：owner 照清单做时可能丢掉这组恢复码；验证器还在，用「重新生成恢复码」可以补救，但清单没有写。建议：合并前在第 4 步补这几种操作和补救办法。
  - **处理**：已改 `acceptance.md`：补右滑返回、下拉刷新，写明复制到备忘录的顺序和「重新生成恢复码」的补救（`776c6c7`）。

### SUGGESTION

- **S1** 只由零宽空格、方向标记、韩文填充符等组成的昵称能保存，账号页名字和头像都是空白（`profile-name.ts`）。只影响本人。规则与注册相同（D8）。
  - **处理**：这次不改代码，记入 design.md D28（`776c6c7`）。
- **S2** 把很多表情用零宽连接符串成一个字素时，头像里的字撑出圆框，页面出现横向滚动（390px 下多出 85px）。只影响本人，正常输入遇不到。
  - **处理**：已修：头像加 `overflow: hidden`，端到端用例先失败后通过，320px、390px 不横向滚动（`8b2266c`；`bf30b48` 只改断言说明）。见 D29。
- **S3** 没同意当前协议的账号，网页不让改昵称，但经 `/api/auth/nickname/sync`（秘书、App）可以改。`docs/contracts/login.md` §3.2 写明「不看协议版本」，design.md 的 Decisions 没有记，owner 没有看过。建议补记。
  - **处理**：不改代码，记入 design.md D28，标「Agent 自定，owner 未看过」（`776c6c7`）。
- **S4** 网页改昵称写成功但回复丢失或超时，页面显示「保存失败」和旧名，实际已改（`NicknameEditor.tsx`）。再保存一次无害；刷新可见新名。
  - **处理**：不改代码，记入 design.md D28（`776c6c7`）。
- **S5** 场景「恢复码未确认时」的「看上去不可点」没有自动化断言；样式存在，截图符合。
  - **处理**：已补端到端断言：五个链接在恢复码未保存时光标和颜色变为停用样式，点「我已保存」后复原（`8b2266c`；`bf30b48` 去掉多余的种子账号）。临时删掉方格、协议链接、按钮三处停用样式，用例各失败一次，样式已还原。
- **S6** `acceptance.md`「iPhone Safari」一节会把昵称改成试输入法的内容，没有写验完改回记下的原名。
  - **处理**：已在 `acceptance.md` 单列一条改回昵称（`776c6c7`）。
- **S7** 手册没写：上线途中 `release-auth` 拖到第二天或失败后改天重试时，`LEGAL_VERSION` 怎么办。手册同时要求日期等于发布日、期间 `main` 不合并别的改动。
  - **处理**：已在 `infra/README.md` 写明改天再发的做法和 `main` 冻结的唯一例外（`776c6c7`）。
- **S8** 手册的退回一节没写重新发布的顺序：若网页也退过，且已有账号开启两步验证，`release-all` 先发登录服务，中间几分钟这些账号在网页上登不进去。建议写明先发网页。
  - **处理**：已在 `infra/README.md` 退回一节写明重新发布顺序（`776c6c7`）。

### 没有验证到的

iPhone Safari（含中文输入法）、手机 App、秘书一侧的行为：**待上线后验收**。手册和脚本里的命令只读了代码，没有运行。没有查线上环境。和样图的差别（D26）owner 还没看过真页面，待上线后验收。

### 处理与复查（2026-12-28）

上面的总评和命令是 `6d3ca48` 当时的结果。**修复由核对的会话做，另派子 Agent 评审**（子 Agent 没有参与修改）。

- 评审 `f012edf..776c6c7`：Critical 0、Important 0、Minor 2（S5 用例里多余的 `seedUser`、S2 用例的断言说明不准）。两条在 `bf30b48` 改掉。
- 复审 `776c6c7..bf30b48`：没有剩余问题。
- `apps/home`：`pnpm test` 43 个文件、801 项通过（`776c6c7` 提交前）；`bf30b48` 提交前 `lint`、`typecheck`、`format:check` 通过。
- 端到端 `account.spec.ts`、`two-step.spec.ts`（排队锁内，`bf30b48` 提交前）：34 项通过。写 S2 用例时多跑过一次主页全部端到端：原有 154 项通过，新用例按预期失败。
- 全量检查由 GitHub 跑，这里没有跑。隐私政策正文和界面文案没有改。

## Baseline Compliance

| 条款 | 证据 | 结论 |
|---|---|---|
| arch.md §1 技术栈、依赖 | `c9a765c..HEAD` 没有改任何 `package.json` 或锁文件 | 符合 |
| arch.md §3 分层与 SQL | 新增 SQL 只在 `user.repository.ts`，参数化；controller 只做解析和转发 | 符合 |
| arch.md §3 前端引用规则 | 账号页经 `features/sign-in` 的 `index.ts` 引用 `validateNickname`；接口调用经 `lib/auth-api` | 符合 |
| arch.md §3 迁移与契约 | 加带默认值的列，迁移可回退（集成测试）；只加接口和字段；`login.md` 已更新 | 符合 |
| arch.md §3 个人数据登记 | 只在 `users` 加列，随账号行删除 | 符合（无导出流程是现状） |
| arch.md §4 编码与日志 | lint、typecheck 通过；探测日志里没有昵称、令牌、邮箱 | 符合 |
| arch.md §5 测试分层与可追溯 | 真实 PostgreSQL；54 个场景名都在测试里；越权场景「只改本人」 | 符合 |
| arch.md §6 首屏 JS | 126872 B 以内 | 符合 |
| arch.md §7 权限、CORS、输入 | 只认本人会话或令牌；不开新跨域；React 按文字显示昵称 | 符合 |
| arch.md §8 回滚 | 新列保留，不回滚迁移；手册写明顺序 | 符合（见 S7、S8） |
| design.md §2 令牌 | 账号页样式无写死色值；`rem` 字面量只用于布局宽度 | 符合 |
| design.md §4 圆角 | 站点方格用 `radius-lg`；基线已补账号页 | 偏离已批准（D18，e1861） |
| design.md §5 单一主要按钮、链接 | 各状态最多一个主要按钮；协议链接和邮箱链接有下划线（停用时去掉） | 符合 |
| design.md §6 状态 | 超过 1 秒骨架屏、就地重试、注销二次确认、保存中/已保存/失败 | 符合 |
| design.md §7 可访问性 | axe 0 项 serious/critical（端到端）；焦点与标题层级有测试；保存结果经 live region | 符合（异常昵称见 S1） |
| design.md §8 响应式 | 320px 无横向滚动（端到端与本次探测） | 符合（人为构造的昵称见 S2） |
| design.md §9 文案 | 日期 `YYYY-MM-DD`；无感叹号和表情；中英文齐全 | 符合 |
| design.md §10 放大 200% | 本次探测无横向溢出，截图无重叠 | 符合 |
| prod.md BR-4、BR-9 | 日期按 Asia/Shanghai；只记账号编号 | 符合 |
| prod.md §8 AC-1、AC-2、AC-3、AC-6 | 只回本人数据；未登录跳登录页；失败保留输入可重试；没有昵称、读取失败有场景 | 符合 |

没有未经批准的基线偏离。
