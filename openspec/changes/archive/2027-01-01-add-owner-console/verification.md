# Verification: add-owner-console

## Implementation Evidence

时间：2027-01-01。代码头：`93cce87`。

提交：`e64bbad`（Task 1）、`7090aba`（Task 2）、`0b9bed2`（Task 3）、`ce63ec7`（Task 4）、`1e7f424`（Task 5）、`93cce87`（Task 6）。

### 命令与结果

每个 Task 都先看到新测试失败，再写实现。

| 命令 | 在哪个状态跑的 | 结果 |
|---|---|---|
| apps/auth `vitest run --maxWorkers=2`（全套） | Task 3 完成时（之后 apps/auth 没再改） | 51 个文件，1236/1236 通过 |
| apps/home `vitest run --maxWorkers=2`（全套） | Task 5，修类型错误之前 | 1349 通过、1 跳过 |
| apps/home `vitest run src/features/admin src/lib/admin-api` | Task 5 修类型错误之后 | 36/36 通过 |
| apps/home `vitest run e2e/support`（假登录服务） | Task 6 | 117/117 通过 |
| apps/home `tsc -b`、`eslint`（auth、home）、`prettier` | 各 Task | 通过 |
| `make build`（含体积检查） | Task 5 | 通过；后台页单独一块，gzip 3.61 kB |
| `make infra-check` | Task 5 | 通过：194 个 Python 用例（跳过 1）、shell 测试、镜像主机名健康检查；本机没装 actionlint，那一步跳过 |
| `playwright test e2e/admin.spec.ts` | Task 6，复用已有构建产物 | 10/10 通过 |
| `openspec validate add-owner-console --strict` | Task 6 | valid |
| `make check`、`make e2e`（整套） | GitHub，草稿 PR #51 | 通过，见下一节（本机没跑，D22） |

### GitHub 整套检查

草稿 PR #51，头 `93cce87` 合到 `main` 的 `6bb0ed2`（已含隐私政策 V3.12）上跑，四项全过：

| 检查 | 结果 | 用时 |
|---|---|---|
| ci / check（`make check`） | 通过 | 3 分 7 秒 |
| ci / e2e（`make e2e`） | 通过 | 9 分 55 秒 |
| ci / security | 通过 | 19 秒 |
| sdd-check / check | 通过 | 11 秒 |

之后本分支合入同一个 `main`（`404d948`），和 GitHub 测过的内容相比只多了本文件。合入以后没有重跑 /openspec-verify-change：带进来的只有协议正文、协议测试、部署手册和另一个 change 的归档，没有碰后台的代码。

### Scenario → 测试

`access`、`todo`、`token`、`client`、`parse` 指 apps/auth 的 `admin-access`、`admin-todo`、`owner-token`、`site-client`、`todo-parse`；`page` 指 `AdminPage.test.tsx`；`e2e` 指 `admin.spec.ts`。

| Scenario | 测试 |
|---|---|
| 没登录与普通用户（接口） | access「没登录」「过了两步验证的普通用户」等 |
| 所有者没过两步验证 | access「403 只说要两步验证」 |
| 所有者 | access「200，两块都在，no-store」 |
| 没有配置 | access「没有配置：登录照常」；config「没配时照常启动」 |
| 配置写错 | config「写错时拒绝启动，只报变量名」 |
| 没登录与普通用户（页面） | page「浏览器 zh-CN」；e2e「别人打开…没登录／普通用户」 |
| 回复很慢 | page、e2e「回复到达前正文为空」 |
| 本次登录没过 | page「需要两步验证」；e2e「输对验证码回到后台」 |
| 账号还没开启 | e2e「没开启两步验证的所有者」 |
| 登录服务故障、重试成功 | page「503…重试成功」；e2e 同名 |
| 导航里没有 | e2e「主页与账号页没有指向后台的链接」 |
| 不收录 | page「打开有 noindex，离开后没有」 |
| 有事要做、没有要处理的事、超过一页 | page 同名用例 |
| 去审核、处理完回来、评论功能还没有 | page「每条的链接」「点刷新」「评论功能还没有」；e2e「只用键盘打开」 |
| 秘书超时 | client「超时」；todo「那一块读不出来」；page「读不出来」 |
| 博客审核还没上线 | todo「没提供接口是 not_ready」；page「还没接上」 |
| 受众不对与过期、主体不对、当访问令牌用 | token；access「问子站的令牌不能当本站的任何令牌用」 |
| 成功取数、子站出错 | todo「成功时什么都不记」「只记事件名、站名和原因」 |
| 320px、键盘与无障碍检查 | e2e「320px（light／dark）」 |
| 直接打开后台地址 | edge.test「页面路径改写：/admin」；e2e 状态码 200 |

### 基线自检

按 design.md 的 Baseline Compliance 表逐条看过，偏离只有已批准的 D10、D13、D14；整套检查在 GitHub 上通过。

## OpenSpec Verify

### 2027-01-01，commit `93cce87`，新上下文只读子代理

报告里把「新上下文」填成了「否」；实际是新派的子代理，只读，没有跑构建和整套测试。

结论：CRITICAL 0，WARNING 0，SUGGESTION 1。任务 15/16（只差 4.3），需求与 Scenario 都找到实现和测试。

| 级别 | 内容 | 处理 |
|---|---|---|
| SUGGESTION | 处理链接不含账号编号只靠精确网址断言保证，没有单独的否定断言 | 不改：每条链接都按全文比对，多出任何参数都会失败；接口回复里也没有账号编号 |

## 代码评审

2027-01-01，commit `93cce87`，另一个新上下文只读子代理评审整个 diff（D20）。结论：严重 0，一般 0，轻微 2，注记 1。

| 级别 | 内容 | 处理 |
|---|---|---|
| 轻微 | 后台接口没有限流 | 不改：加了限流，别人在这里会收到 429，而不存在的接口不会，等于暴露接口存在，违反规格 |
| 轻微 | 笔名修改条目用下标做列表 key | 不改：条目是纯展示、没有内部状态 |
| 注记 | 200 字截断按 Unicode 码点算，代码没注明 | 不改：行为与约定一致，有用例 |

报告里「不跟随重定向没有专门测试」不对：client「301／302／307／308 不跟随」覆盖了。评审没逐行看端到端用例和样式表。

## Baseline Compliance

verify 子代理按 arch.md 与 design.md 逐项核对。

| 基线条款 | 证据 | 结论 |
|---|---|---|
| arch §2、§5 整套检查 | GitHub 上 make check、make e2e 通过（PR #51） | 符合 |
| arch §3 分层、适配层、接口约定、个人数据 | `apps/auth/src/admin/`、`features/admin`、`lib/admin-api`；不改表 | 符合 |
| arch §4 配置与日志 | 启动时校验，只报变量名 | 符合 |
| arch §6 首屏体积 | make build 体积检查通过 | 符合 |
| arch §7 权限与跨域 | 服务端守卫；不开跨域 | 符合 |
| arch §8、§10 回滚与影响 | design.md Migration Plan；不加依赖、不改 IAM | 符合 |
| prod §8 验收约束 | 只有所有者能看；分块失败与空状态 | 符合 |
| prod §1、design §9 语言 | 只做中文 | 偏离 D10，owner 已批准 |
| design §2.1 令牌 | admin.module.css 只用令牌 | 符合 |
| design §5 主按钮 | 每条一个 | 偏离 D13，owner 已批准 |
| design §6 加载状态 | 确认身份前空白 | 偏离 D14，owner 已批准 |
| design §7、§8 无障碍与响应式 | e2e/admin.spec.ts 10/10 | 符合 |

## Human Acceptance

待 owner 上线后验收。手机宽和电脑宽截图在 `.superpowers/shots/`（编的数据，不进仓库）。
