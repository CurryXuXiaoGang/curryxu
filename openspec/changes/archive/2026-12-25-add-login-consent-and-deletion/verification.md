# Verification: add-login-consent-and-deletion

## Implementation Evidence

记录时间：2026-12-25（本机时间）｜最后的代码提交：`95ce908`

### 全量检查（`make check`，在 GitHub 上跑，草稿 PR #15）

推送与查看结果由协调者做；下表来自协调者的通知，本会话没有自己打开这些运行页面。

| 提交 | 覆盖 | 结果 | 运行 |
|---|---|---|---|
| f6817f7 | Task 2、3 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51797501172 |
| 34ea6c5 | Task 4 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51798155239 |
| 4cc9c99 | Task 5、合入 main | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51799021509 |
| 772f683 | Task 6、7 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51800161561 |
| feac5f3 | Task 8、9、10 | 通过 | https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51801771348 |
| cffb44c、95ce908 及其后的文档提交 | 最终评审修复、测试竞态修复 | **还没有结果**（还没有通过） | — |

### 本机检查（提交 `95ce908`）

| 命令 | 退出码 | 摘要 |
|---|---|---|
| `pnpm --dir apps/auth test` | 0 | 34 个文件、528 个测试通过（在提交 95ce908 的内容上跑） |
| `pnpm --dir apps/auth lint` | 0 | ESLint、Prettier 通过 |
| `pnpm --dir apps/auth typecheck` | 0 | `tsc --noEmit` 通过 |
| `pnpm --dir apps/auth build` | 0 | 通过 |
| `openspec validate add-login-consent-and-deletion --strict` | 0 | valid，没有归档提示 |
| `.sdd/scripts/check.sh` | 0 | 13 项通过 |

本机按约定没有跑 `make check`、没有构建镜像。`make e2e` 本机未跑（本 change 无界面）。

在 `cffb44c` 上重跑全量时有 1 个失败：`verification-code.test.ts`「codes 清理失败不影响另外两项」，`purgeExpired` 应调 1 次、实为 2 次（527/528）。这条测试和被测代码来自 `add-login-service`，本 change 原来没有改过。原因：上一条用例手动触发定时任务后，只等到第一步删完就结束，剩下的步骤跑进下一条用例。用一个让残留任务在下一条用例装好监视器后才放行的临时探针复现出同样的失败；改为等整个任务跑完（`95ce908`，只改测试）后，同一探针下 24/24 通过，全量 528/528。

### Scenario → 测试（路径相对 `apps/auth/test/`，测试名包含 Scenario 名或 Requirement 名）

| Requirement | Scenario | 测试文件 |
|---|---|---|
| 网页确认新版协议 | 同意后可以续期、版本号不对、没有有效会话、同意不延长会话 | `integration/terms-agree.test.ts` |
| App 确认新版协议 | 同意后网页也视为已同意、令牌无效、版本号不对、重复同意 | `integration/legal-agree.test.ts`（令牌校验另有 `unit/access-token.test.ts`） |
| 注销账号 | App 注销、秘书网页注销、未同意新版协议也能注销、只删除自己、删除中途失败 | `integration/account-delete.test.ts` |
| 注销需要有效会话 | 只有访问令牌、会话已失效或账号已封禁 | `integration/account-delete.test.ts`（锁内重查另有 `account-delete-concurrency.test.ts`） |
| 注销与并发操作 | 同时注销两次、注销时正在续期、注销时正在登录 | `integration/account-delete-concurrency.test.ts` |
| 注销后重新注册 | 同一邮箱得到新编号、旧凭据无效 | `integration/account-delete.test.ts` |
| 注销通知不丢失 | 立即送达、接口上线前注销的补送到、重定向和超时算失败、重启后继续 | `integration/account-events.test.ts`、`unit/account-event-sender.test.ts` |
| 通知令牌与访问令牌互不通用 | 秘书能校验、事件令牌不能当访问令牌 | `unit/event-token.test.ts`、`integration/legal-agree.test.ts` |
| 通知送达后删除记录 | 送达后不留记录、送达前只留编号 | `integration/account-events.test.ts` |
| 通知长期失败可见 | 超过 1 小时、1 小时内不报 | `unit/stuck-log.test.ts`、`integration/account-events.test.ts` |
| 网页写请求的来源校验 | 博客不能注销账号、重新确认协议只接受自己的地址 | `integration/origin.test.ts`、`unit/origin.test.ts`、`integration/terms-agree.test.ts` |
| 跨域访问只开放给续期、退出与注销 | 注销接口对秘书开放对博客关闭 | `integration/origin.test.ts` |

两条改动需求里原有的 Scenario 仍由 `add-login-service` 的测试覆盖，包含在上面的 528 个里。

### 评审

- 10 个 Task 各做了一次任务评审（Task 1 只有合并与核对，没有代码评审）。
- 整分支最终评审（`e4c680b..feac5f3`）：没有 Critical；1 条 Important（注销与在途发码的风险没写进 design，已补）；小项一轮修完（`cffb44c`），复审全部确认。
- `95ce908`（只改一条测试）没有再做独立评审。

### 基线自检（对照分支起点 `e4c680b`）

| 条款 | 检查 | 结果 |
|---|---|---|
| SQL 只在 `*.repository.ts` | 在 `apps/auth/src` 搜 `.query(`、`createQueryBuilder`，排除 repository 与迁移 | 无命中 |
| 禁止 `any` | 在 `.ts` 里搜 `: any`、`as any`、`<any>` | 无命中 |
| 不改已应用的迁移、无新依赖 | `git diff --name-only` 看迁移、`package.json`、锁文件 | 只新增 `1766707200000-account-events.ts` |
| 不改 arch.md；约定只改一处 | `git diff --stat/--numstat` | `docs/baseline` 无改动；`login.md` 1 增 1 删 |
| 个人数据操作核对 `user_id` | 最终评审逐条看过 | 只有发件箱扫描领取不带（已批准）；删验证码按邮箱（该表没有用户编号） |
| 日志不含敏感信息 | 测试与最终评审 | 卡住日志逐字段挑选；发送失败只记状态码或错误代码 |
| 外部调用设超时 | `unit/account-event-sender.test.ts` | 5 秒 |

### 待办与注意

- 之后按协调者要求合入了 `origin/main`（`5b4e817`，含 `add-home-site`），合并提交 `44a5c4e`，无冲突。基线的变化都来自已归档的 `add-home-site`，不影响本 change 的设计，`x-baseline-rev` 更新为 `82cad19`。合并后本机重跑：`apps/auth` 34 个文件、528 个测试通过，typecheck、lint、`validate --strict`、`check.sh`（14 项）通过。上面的基线自检是合并前对照 `e4c680b` 做的。GitHub 全量检查还没有结果。
- 约定 §3 的改动要通知 mysecretary 和 blog。

## OpenSpec Verify

### 2026-12-25 23:27（+0800）｜提交 `2b473f7`（代码同 `44a5c4e`）｜新上下文：是（未参与实施）

结论：CRITICAL 0、WARNING 2、SUGGESTION 2。建议两条 WARNING 处理后合并。

| 维度 | 状态 |
|---|---|
| 完整性 | 11/11 任务；12 条 ADDED/MODIFIED 需求都有实现；1 条改名已核对 |
| 正确性 | 39 个 Scenario 都有对应测试；一处规格窄例外（W1），一处原子性缺测试（W2） |
| 一致性 | 实现与 design.md 的决定一致 |

全量检查（GitHub，提交 `44a5c4e`）：check、e2e、security 全部通过，https://github.com/CurryXuXiaoGang/curryxu/actions/runs/51803660728 。`2b473f7` 只多改了两个文档文件。上文“GitHub 全量检查还没有结果”已过时。

#### CRITICAL

无。

#### WARNING

- **W1 注销与在途发码并发时，库里会留下该邮箱**。位置：`apps/auth/src/codes/verification-code.service.ts:80-82`（先发信、后落库），对照 specs `spec.md:160`“登录库里 MUST NOT 再有该用户编号、邮箱或昵称”。触发：对已注册邮箱请求 `reset_password` 验证码，发信未返回时注销。实测（落库用触发器拖 1.5 秒）：注销 200、发码 200、通知送达后 `auth_verification_codes` 仍有 1 行该邮箱。后果：邮箱多留不满 48 小时，之后由每日清理删除。design.md:109 记了这个例外，但标的是 Agent 自定，规格没有改，也没有 owner 批准记录。建议：二选一。请 owner 批准并用 `/openspec-update-change` 把例外写进规格；或者在落库时发现“发码时账号存在、现在已不在”就不写（与账号行 `FOR SHARE` 放在同一事务）。处理结论：不改代码，改规格（协调者 2026-12-25）。`spec.md`「通知送达后删除记录」写明例外并补场景「注销时有在途的发码请求」；测试在 `account-events.test.ts`，用 `gate.ts` 把发码拦在落库前。design.md 风险项同步改，例外已批准（owner 2026-12-25）。
- **W2 “删账号与记通知要么都发生要么都不发生”只测了一半**。位置：`apps/auth/test/integration/account-delete.test.ts:183`（只注入“插事件失败”）；实现 `apps/auth/src/auth/account-deletion.repository.ts:34`。触发：把 `manager.insert(AccountEvent` 改成事务外的 `this.dataSource.manager.insert`，account-delete、并发、account-events 三个文件 40 条测试全部通过。后果：将来这样改坏，提交失败时会给一个仍然存在的账号发注销通知，秘书随即清掉该用户数据。当前代码是对的。建议：加一条“提交时失败”的用例（`users` 上的 `DEFERRABLE INITIALLY DEFERRED` 删除触发器抛错，断言 500、账号仍在、`account_events` 为空）；本次用临时用例确认过，原代码通过、改坏后失败。处理结论：已修。`account-delete.test.ts` 增加「注销通知不丢失：提交时失败，账号还在、不记通知」。

#### SUGGESTION

- S1 `apps/home/src/features/account/DeleteAccountPanel.tsx:73-85`：注销已执行但响应丢失时，页面提示“注销失败”，再点得 401 后跳到登录页，看不到“账号已注销”。可考虑在这条路径上改提示。符合 design D10，不丢数据。处理结论：不改。只有注销已执行、响应却丢了才会出现，不丢数据，符合 D10。
- S2 `docs/baseline/arch.md` §3 的登录服务目录清单没有新增的 `account-events/`，下次修订基线时补上。处理结论：已修，清单加上 `account-events/`；design.md D15 同步改。

#### 改坏代码验证（改完即还原，未提交）

| 改动 | 结果 |
|---|---|
| 去掉注销事务的 `FOR UPDATE` | 发现（“同时注销两次”失败） |
| 事件插入移到事务外 | **没有发现**（W2） |
| 发送器改为跟随重定向 | 发现 |
| 访问令牌不校验受众 | 发现（2 条失败） |
| 注销来源名单放行博客 | 发现（5 条失败） |

本机另跑 `pnpm --dir apps/auth exec vitest run`：34 个文件、528 个测试通过。

#### 主页与真实登录服务联调（上线前提）

提交 `2b473f7`（代码同 `44a5c4e`）。**结果：通过。**

环境：`apps/home` 与 `apps/auth` 的本机构建产物；`e2e/support/site-server.ts` 起 HTTPS 假站点；临时 `postgres:16.16` 容器（用后删除）；无头 Chromium。与线上的差别：CloudFront 用本机代理代替（补回源密钥和 `X-Forwarded-For`），登录服务用 `APP_ENV=local`、假发信、数据库不走 TLS，秘书和博客页面是占位页。

| 场景 | 结果 |
|---|---|
| 旧 `terms_version` 登录出现确认；同意后跳到 `next`（本站账号页、秘书站各一次）；刷新与重开登录页不再出现 | 通过 |
| 未同意时退出：两个 Cookie 都清掉，会话删除，版本不变 | 通过 |
| 账号页注销：点入口不发请求；确认后回主页并显示提示；两个 Cookie 清掉；账号、会话、验证码为 0；旁人不受影响 | 通过 |
| 同一邮箱经注册页重新注册，编号 10003 → 10005（新编号） | 通过 |
| 同意、同意后的续期、协议页退出、注销：500、502、请求未到服务端即断线，提示正确，再点成功 | 通过 |
| 浏览器离线时同意、注销；提交时数据库出错（500，全部回滚，Cookie 保留） | 通过 |
| 已执行但响应丢失：同意再点成功；注销见 S1 | 通过（S1） |
| 博客页对注销接口发请求得 403；秘书页发请求得 200 且 Cookie 清掉 | 通过 |

#### 与秘书接收端核对

接收端：mysecretary `origin/split-login-service` `5306676`。控制器和 `TokenVerifier` 原样编译运行，清除服务是替身（清除逻辑本身没有跑），公钥取自真实登录服务。

| 项 | 本仓库 | 秘书 | 结论 |
|---|---|---|---|
| 地址与方法 | `POST {秘书地址}/api/internal/account-events` | 全局前缀 `api` + `internal/account-events` | 一致 |
| 请求头与请求体 | `Authorization: Bearer`，`content-length: 0` | 只读该头，`@Public()` | 一致 |
| 算法与 `kid` | RS256，带 `kid`，在 JWKS 里 | 只收 RS256，按 `kid` 取公钥 | 一致 |
| `iss` / `aud` | `AUTH_SITE_ORIGIN`（线上 `https://curryxu.com`）/ `mysecretary-events` | 默认 `https://curryxu.com` / 同 | 一致 |
| 有效期 | 300 秒，每次重签 | 校验 `exp`，容差 30 秒 | 一致 |
| 字段 | `sub`（字符串）、`jti`、`type=account.deleted` | `type`、`jti`、`sub` 匹配 `^\d{1,18}$` | 一致 |
| 状态码 | 只有 2xx 算送达；302、401、403、404、410、429、500、503、连不上都保留重试 | 成功 200；401、503、500 | 一致 |

真实发送器发出的通知得到 200，秘书清除的编号正确，事件行删除。秘书验签器交叉校验：事件令牌只通过事件受众，访问令牌只通过访问受众。

#### 安全与故障检查（真实进程与 PostgreSQL）

- 进程在提交前被杀：账号和会话都在，没有事件。提交后、发送途中被杀：重启后约 60 秒（租期）补发，`jti` 不变。2xx 后删行失败并被杀：重启后重发一次再删行。没有发现通知丢失。
- 退避 30、60、120、240、480、960、1920、3000 秒；第 21 次失败仍保留。通知各自独立，乱序无影响。
- 40 轮“两次注销、登录、续期、退出、重置密码、确认协议”同时发起：没有 5xx、重复删除、半删或残留会话。
- 只有访问令牌（请求体、Bearer、Cookie）不能注销；事件令牌不能调 `legal/agree`、续期或注销。
- 名单外来源（含博客、`null`、缺失、路径变体）全部 403；带 `X-Client: app` 不读 Cookie。
- `version` 传旧值、未来值、空串、非字符串等 10 种，两个接口都是 400 且版本不变。未同意时网页续期 401；App 续期 200，是约定 §9 的规定。
- 日志（除本机假发信）与通知里没有邮箱、昵称、令牌、私钥或对方响应内容。

#### 已有证据核对

- 表中 5 个 GitHub 运行的提交号与“通过”属实；528 个测试属实；Scenario → 测试表与代码相符。
- 基线自检复查属实：repository 外无 SQL、无 `any`、只新增一个迁移、无新依赖；`82cad19` 之后基线无变化。
- 实施阶段的任务评审和终审、`cffb44c` 上那次失败与探针，本次没有可查的产物，未核实。

## Baseline Compliance

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch §1 技术栈、无新依赖 | `package.json` 与锁文件无改动 | 符合（Node 栈的偏离 owner 2026-12-25 批准） |
| arch §2 `make check` | 上面的 GitHub 运行 | 通过 |
| arch §3 分层、SQL 只在 repository | 搜索无命中 | 符合 |
| arch §3 个人数据操作核对 `user_id` | 逐个读过 repository；不带的只有四个批准的例外；验证码表按邮箱（基线不适用此规则） | 符合 |
| arch §3 新个人数据表登记 | `account_events` 属注销流程、送达即删；导出不做（owner 2026-12-25） | 符合 |
| arch §3、§6 任务经 SQS、重试 3 次 | design D1 | 偏离，已批准（owner 2026-12-25） |
| arch §3 表约定与迁移 | 迁移测试；只加表 | 符合（`user_id` 有索引、无外键） |
| arch §3 目录清单 | 新增 `account-events/` | 见 S2 |
| arch §4 超时、脱敏日志 | 发送 5 秒超时；上面的日志检查 | 符合 |
| arch §5 测试 | 真实 PostgreSQL；有隔离用例；测试名含 Scenario 或 Requirement | 符合（缺口见 W2） |
| arch §7 CORS | 只放行约定 §7 的站点，返回具体来源 | 偏离，前一 change 已批准 |
| arch §8 告警 | 顶层 `event` 字段 | 供部署 change 使用 |
| prod BR-8、BR-9 | 登录数据立即删除；通知只带用户编号；D5、D11 已批准（2026-12-25） | 符合，窄例外见 W1 |
| docs/baseline/design.md | 本 change 无界面 | 不适用 |

没有发现未经批准也未注明的基线偏离。

### 处理结果验证（2026-12-25，在上一节结论提交 `8c9330e` 之上，原会话，不是新上下文）

只改了测试、规格、design.md、arch.md 和本文件，没有改实现代码。

| 检查 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/integration/account-delete.test.ts test/integration/account-events.test.ts` | 2 个文件、31 个测试通过 |
| 同上，把事件插入临时移到事务外 | 只有「提交时失败」那条失败（30 通过、1 失败），已还原 |
| 同上，临时去掉每日清理里删验证码的一步 | 只有「在途的发码请求」那条失败（30 通过、1 失败），已还原 |
| `pnpm --dir apps/auth exec tsc --noEmit`、`pnpm --dir apps/auth lint` | 通过 |
| `openspec validate add-login-consent-and-deletion --strict`、`.sdd/scripts/check.sh` | valid；14 项通过 |

本次没有跑全量测试；GitHub 全量检查要等推送后。

## Human Acceptance

- G2（2026-12-25）：owner 同意归档并合并，原话是「可以，你来合并」（经协调者转达）。OpenSpec Verify 的两条 WARNING 都已处理，见「处理结果验证」。
