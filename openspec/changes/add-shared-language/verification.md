# Verification: add-shared-language

## Implementation Evidence

时间：2026-12-29。代码最后一次改动在 `123ebce`，推送到 GitHub 的最后一个代码提交是 `cba2a1c`；之后的提交只改文档（`docs/contracts/login.md` 两句、勾选 5.1、本文件）。

### 开工

- owner 同意规划与条款原句：待办 116，问题 e2709、回答 e2713；第一条（十一）一句另经 e2737、e2739 同意（记入 design.md）。
- 合 `origin/main`（`67fb57f`，含 PR 37）后核对 plan.md 的文件与命令，都对得上，plan 未改。

### GitHub 上的全量检查与端到端（草稿 PR 38，协调者推送并回报）

| 提交 | 运行号 | check / e2e / security | 结果 |
|---|---|---|---|
| `00df331`（Task 1–5） | 52488804362 | 216s / 380s / 22s | 第一次通过 |
| `84e7080`（Task 6、7） | 52494374106 | 220s / 381s / 18s | 第一次通过 |
| `5a0b07d`（Task 8、9） | 52497833535 | 217s / 394s / 16s | 第一次通过 |
| `cba2a1c`（终审修复） | 52499303692 | 230s / 374s / 22s | 第一次通过 |

### 测试条数（改前 → 改后）

| 范围 | 改前 | 改后 |
|---|---|---|
| 登录服务 vitest | 912 | 995 |
| 主页 vitest | 1258 过 1 跳过 | 1280 过 1 跳过 |
| 主页 e2e | 268 | 270 |

unittest 192、node 52、脚本测试 304（三次回报相同的有 `00df331`、`5a0b07d`、`cba2a1c`）。登录服务改前取自本机 `vitest list`；主页改前取自 `00df331` 的运行（此时主页还没改）。

### 本机（`cba2a1c`）

| 命令 | 结果 |
|---|---|
| `openspec validate add-shared-language --strict` | valid |
| `.sdd/scripts/check.sh` | 36 passed, 0 failed |
| 两个应用的 `tsc --noEmit`、`eslint`、`prettier --check` | 通过 |
| `pnpm --dir apps/auth build`、`pnpm --dir apps/home build` | 通过 |
| `pnpm --dir apps/auth exec vitest run`（`123ebce`） | 995/995，46 个文件 |
| `git diff origin/main -- infra/smoke.sh infra/cfn .github` | 无改动 |

本机没跑 `make check` 和整套端到端，以 GitHub 为准。

### 首屏 JS（gzip，上限 153600 B）

| 页面 | 改前（`67fb57f`） | 改后 |
|---|---|---|
| 首屏 | 124389 B | 124497 B（+108） |
| `/news` | 150796 B | 150904 B（+108） |

### 端到端用例有效性（`晚到的续期不盖过退出 / 续期还在路上时退出`，Chromium）

- 只删掉 `client.ts` 里 `leave` 的 `renewal?.abort()` 后重新构建：该用例失败在 `expect(await accessCookies()).toEqual([])`，收到被写回的 `cx_access`；其余 8 条通过。恢复后 `client.ts` 无差异。这一条证明用例有效。
- 换回改动前的 `client.ts` 也失败，但停在等续期请求上（旧代码点语言不续期），没走到 Cookie 断言，不作为证据。

### 条款正文

- 四份与 owner 同意的定稿逐字相同（`cmp`），SHA-256：`privacy.zh` `cb10e647…`、`privacy.en` `71d42428…`、`terms.zh` `151002cd…`、`terms.en` `25766821…`。
- design.md 的 30 处改文套到改前正文上，与定稿逐字相同。

### 迁移与旧版共存

`migration.test.ts` 在迁移后的表上执行旧版的注册 INSERT 和只写 `language` 的 UPDATE，都不报错；语句与 `67fb57f` 的代码实际发出的 SQL 一致（评审独立核对）。

### 评审

每个 Task 由没参与的子 Agent 评审；Task 7、8、9 各有一轮修复后复审通过。整分支终审没有 Critical 或 Important；一波修复（`123ebce`、`cba2a1c`）复审通过。

终审列出、没有改的 Minor：`signed-in.test.ts` 一处重复断言；`language/sync` 少超大 `ifRev`、错误签名、认证前已封禁三条用例；认证三行重复；`access-token.test.ts` 一处类型断言；「连点两次后 `cx_access` 是 `zh`」只在请求中止信号这一层证明。

### Scenario → 测试

| Requirement | Scenario | 测试 |
|---|---|---|
| auth-service / 查询是否已登录和账号语言 | 已登录与要同意协议 | `auth/test/integration/signed-in.test.ts:69` |
| auth-service / 查询是否已登录和账号语言 | 没有会话或会话失效 | `auth/test/integration/signed-in.test.ts:80` |
| auth-service / 登录状态查询不留下作用 | 失效的 Cookie 保留 | `auth/test/integration/signed-in.test.ts:141` |
| auth-service / 登录状态查询不留下作用 | 查询不续命 | `auth/test/integration/signed-in.test.ts:158` |
| auth-service / 凭访问令牌保存账号语言 | 直接写与条件写 | `auth/test/integration/language-sync.test.ts:79` |
| auth-service / 凭访问令牌保存账号语言 | 按顺序拒绝 | `auth/test/integration/language-sync.test.ts:144` |
| auth-service / 账号语言的更新计数 | 已有语言的账号 | `auth/test/integration/migration.test.ts:275` |
| auth-service / 账号语言的更新计数 | 两个接口和同样的值 | `auth/test/integration/language-sync.test.ts:245` |
| auth-service / 访问令牌带账号语言 | 记过语言 | `auth/test/unit/access-token.test.ts:119`、`auth/test/integration/language.test.ts:303` |
| auth-service / 访问令牌带账号语言 | 没记过语言 | `auth/test/unit/access-token.test.ts:123`、`auth/test/integration/language.test.ts:280` |
| auth-service / 网页保存账号语言 | 保存成功 | `auth/test/integration/language.test.ts:83` |
| auth-service / 网页保存账号语言 | 不认识的值 | `auth/test/integration/language.test.ts:120` |
| auth-service / 网页保存账号语言 | 没有会话或协议过期 | `auth/test/integration/language.test.ts:129` |
| auth-service / 网页保存账号语言 | 从博客保存 | `auth/test/integration/language.test.ts:151` |
| auth-service / 网页写请求的来源校验 | 子站可续期但不能登录 | `auth/test/integration/origin.test.ts:75`、`auth/test/unit/origin.test.ts:51` |
| auth-service / 网页写请求的来源校验 | 缺失或名单外的来源 | `auth/test/integration/origin.test.ts:82` |
| auth-service / 网页写请求的来源校验 | 名单随配置变化 | `auth/test/integration/origin.test.ts:126` |
| auth-service / 网页写请求的来源校验 | App 不带 Origin | `auth/test/integration/origin.test.ts:133` |
| auth-service / 网页写请求的来源校验 | 博客不能注销账号 | `auth/test/integration/origin.test.ts:137` |
| auth-service / 网页写请求的来源校验 | 重新确认协议只接受自己的地址 | `auth/test/integration/terms-agree.test.ts:216` |
| auth-service / 网页写请求的来源校验 | 网页改昵称只接受自己的地址 | `auth/test/integration/nickname.test.ts:225` |
| auth-service / 网页写请求的来源校验 | 秘书地址和其他网站不能保存语言 | `auth/test/integration/language.test.ts:174` |
| auth-service / 跨域访问只开放给列明的接口 | 秘书站的预检 | `auth/test/integration/origin.test.ts:180` |
| auth-service / 跨域访问只开放给列明的接口 | 其他接口与名单外来源 | `auth/test/integration/origin.test.ts:205` |
| auth-service / 跨域访问只开放给列明的接口 | 注销接口对秘书开放对博客关闭 | `auth/test/integration/origin.test.ts:168` |
| auth-service / 跨域访问只开放给列明的接口 | 博客的两个语言相关接口 | `auth/test/integration/origin.test.ts:159`、`auth/test/integration/signed-in.test.ts:175` |
| auth-service / 跨域访问只开放给列明的接口 | 秘书地址读不到登录状态 | `auth/test/integration/signed-in.test.ts:198` |
| home-page / 保存语言后换新访问令牌 | 保存成功后续期 | `home/e2e/language.spec.ts:67`、`home/src/app/AccountLanguage.test.tsx:205` |
| home-page / 保存语言后换新访问令牌 | 不续期的情况 | `home/src/lib/auth-api/client.test.ts:454` |
| home-page / 保存语言后换新访问令牌 | 连点两次 | `home/src/lib/auth-api/client.test.ts:463` |
| home-page / 晚到的续期不盖过退出 | 续期还在路上时退出 | `home/e2e/language.spec.ts:75` |
| home-page / 晚到的续期不盖过退出 | 改昵称后马上注销 | `home/src/lib/auth-api/client.test.ts:497`、`home/src/lib/auth-api/client.test.ts:444`（两条合起来证明：改昵称走同一续期；注销中止它。没有单条「改昵称后注销」的用例） |
| home-page / 晚到的续期不盖过退出 | 保存成功晚于退出开始 | `home/src/lib/auth-api/client.test.ts:507` |
| home-page / 主页不需要登录 | 认证服务不可用时主页照常 | `home/e2e/home.spec.ts:303` |
| home-page / 主页不需要登录 | 已登录时内容相同 | `home/e2e/home.spec.ts:325` |
| legal-documents / 载明本次更新的主要变化 | 隐私政策 V3.4 | `auth/test/unit/legal-clauses.test.ts:425` |
| legal-documents / 载明本次更新的主要变化 | 用户协议 V3.4 | `auth/test/unit/legal-clauses.test.ts:439` |
| legal-documents / 载明账号语言的保存和共用 | 账号信息里列出 | `auth/test/unit/legal-content.test.ts:80` |
| legal-documents / 载明账号语言的保存和共用 | 共用范围和起始时间 | `auth/test/unit/legal-content.test.ts:87` |
| legal-documents / 载明账号语言的保存和共用 | 设备、日志和发给对话服务的内容 | `auth/test/unit/legal-content.test.ts:115` |
| legal-documents / 载明接收方与所在地 | 接收方表完整 | `auth/test/unit/legal-clauses.test.ts:99` |
| legal-documents / 载明接收方与所在地 | Tavily 的说明完整 | `auth/test/unit/legal-clauses.test.ts:154` |
| legal-documents / 载明接收方与所在地 | 发送内容里的界面语言和构建信息 | `auth/test/unit/legal-clauses.test.ts:178` |
| legal-documents / 载明两个登录 Cookie | Cookie 表完整 | `auth/test/unit/legal-clauses.test.ts:506` |
| legal-documents / 载明两个登录 Cookie | 时长与实际一致 | `auth/test/integration/legal.test.ts:93` |
| legal-documents / 载明两个登录 Cookie | Cookie 里的内容和接收时机 | `auth/test/unit/legal-clauses.test.ts:537` |
| legal-documents / 载明注销与保存期限 | 注销说明 | `auth/test/unit/legal-clauses.test.ts:560` |
| legal-documents / 载明注销与保存期限 | 注销通知里的用户编号 | `auth/test/unit/legal-clauses.test.ts:612` |
| legal-documents / 载明注销与保存期限 | 注销后保留的设置 | `auth/test/unit/legal-clauses.test.ts:626` |
| legal-documents / 载明注销与保存期限 | 会话、发信记录、每日卡片和排期记录 | `auth/test/unit/legal-clauses.test.ts:656` |
| legal-documents / 载明注销与保存期限 | 保存期限数字 | `auth/test/unit/legal-clauses.test.ts:686` |
| legal-documents / 载明注销与保存期限 | 日志和操作记录里的用户编号 | `auth/test/unit/legal-clauses.test.ts:636` |
| legal-documents / 载明博客的数据处理 | 博客说明 | `auth/test/unit/legal-clauses.test.ts:817` |
| legal-documents / 载明博客的数据处理 | 不隐瞒访问日志和 Cookie | `auth/test/unit/legal-clauses.test.ts:831` |
| legal-documents / 载明博客的数据处理 | 写作后台读取登录标记 | `auth/test/unit/legal-clauses.test.ts:840` |
| legal-documents / 载明博客的数据处理 | 询问登录状态和语言 | `auth/test/unit/legal-clauses.test.ts:865` |
| legal-documents / 载明博客的数据处理 | Cookie 里的标记 | `auth/test/unit/legal-clauses.test.ts:886` |
| legal-documents / 载明博客的数据处理 | 语言 Cookie | `auth/test/unit/legal-clauses.test.ts:430` |
| legal-documents / 载明客户端错误信息 | 发送的内容和不含的内容 | `auth/test/unit/legal-clauses.test.ts:1266` |
| legal-documents / 载明客户端错误信息 | 暂存与限流 | `auth/test/unit/legal-clauses.test.ts:1288` |
| legal-documents / 载明客户端错误信息 | 公开和接收方 | `auth/test/unit/legal-clauses.test.ts:1316` |
| legal-documents / 载明客户端错误信息 | 保存期限和主要变化 | `auth/test/unit/legal-clauses.test.ts:1331` |
| legal-documents / 载明使用记录 | 记什么和怎么关 | `auth/test/unit/legal-clauses.test.ts:1341` |
| legal-documents / 载明使用记录 | 查询单个账号留下的记录 | `auth/test/unit/legal-clauses.test.ts:1399` |
| legal-documents / 载明使用记录 | 暂存和保存期限 | `auth/test/unit/legal-clauses.test.ts:1409` |
| legal-documents / 载明使用记录 | 用途、依据、权利和接收方 | `auth/test/unit/legal-clauses.test.ts:1441` |

### 基线自检

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch.md §2 绿灯与端到端 | 上面四次 GitHub 运行 | 符合 |
| arch.md §3 分层、迁移向前兼容 | SQL 只在 `user.repository.ts` 和迁移里；只加带默认值的列；旧版写法用例 | 符合 |
| arch.md §4 编码与日志 | 没加依赖；保存语言日志只有事件名和账号编号（`language-sync.test.ts`） | 符合 |
| arch.md §5 测试 | 上表；接口测试用真实 PostgreSQL | 符合 |
| arch.md §6 首屏 JS | 见上 | 符合 |
| arch.md §7 账号、隐私与 CORS | 只认本人会话或令牌；跨域按一张表放行，不用 `*` | 符合（基线原句已按 owner 同意的改法修改） |
| arch.md §8 发布与回滚 | `infra/README.md` V3.4 段 | 符合 |
| design.md 基线 | 界面与文案未改 | 符合 |
| prod.md 业务规则 | 只本人可读写；只存语言和次数，随账号删除 | 符合 |

### 和规划不一样的地方

- 约定在 D23 的两句上又补了「退出或注销开始以后才保存成功的，不再续期」和「不自动写适用于所有站」（协调者要求）。
- Task 1 另加旧版写法用例；Task 7 另做「只去掉中止」的变异。
- design.md 增加 D21（退出途中发起的保存不续期）、D22（秘书 `language/sync` 成功后按返回计数存语言）、D23（约定补网页续期与已选语言的判断），都是 Agent 自定。
- 第一条（十一）一句按 owner 新同意的改；增量规格里指段落的措辞改准。
- 退回旧版时秘书服务器调 `language/sync` 得 403（原写 404），已改正。
- `apps/auth/README.md` 顺带去掉过时的版本号和发布顺序。

## OpenSpec Verify

## Baseline Compliance

## Human Acceptance
