# Verification: update-privacy-blog-search

## Implementation Evidence

2026-12-30，基于 commit 7539659 上的本次改动。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文前） | 退出码 1，17 failed / 185 passed：新增和改过的断言失败 |
| `pnpm --dir apps/auth exec vitest run test/unit/legal`（改正文后） | 退出码 0，2 个文件，202 passed |
| 四份正文与改后全文 `cmp` | 退出码 0 |
| `pnpm --dir apps/auth lint`（`eslint . && prettier --check .`） | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |

本机只跑了协议相关的单元测试；其余单元测试、`make check`、集成和端到端测试没有运行，交给 GitHub。

### 复跑

2026-12-30，commit e1c77b5，实施完成后由主会话复跑：协议单元测试 202 passed、lint、类型检查、`openspec validate update-privacy-blog-search --strict` 退出码都是 0，四份正文 `cmp` 一致。任务级审查（独立子代理）：符合规格，无 Critical / Important。构建没有运行，交给 GitHub。

### Scenario 与测试

| Requirement / Scenario | 测试 |
|---|---|
| 载明访问日志记录网址 / 日志项写网址、不再写路径 | `legal-clauses.test.ts` |
| 载明博客的数据处理 / 搜索的词怎样记录、从搜索结果页登录 | `legal-clauses.test.ts` |
| 载明当前版本的主要变化 / 隐私政策、用户协议 | `legal-clauses.test.ts` |
| 正文版本号一致 | `legal-content.test.ts` |

### 基线自检

- arch.md §2：`make check` 没有在本机跑，待 GitHub。
- arch.md §5：上表每个场景有测试。
- arch.md §7、§8、§10：`git diff main` 里主页、登录逻辑和迁移没有改动；发布与退回写在 `infra/README.md`。

## OpenSpec Verify

时间 2026-12-30 23:59（本机时钟），被核对 commit `2fdbe86`（`origin/main..HEAD` 三个提交）。新上下文：是，核对者没有参与实现。只核对，没有改正文、测试和代码。

### 结果

| 维度 | 状态 |
|---|---|
| Completeness | tasks 4/4；ADDED 2、MODIFIED 1 有实现，REMOVED 1 已确认旧断言不再保留在正文和测试里 |
| Correctness | 3/3 需求有实现；delta 场景有测试覆盖 |
| Coherence | D1–D5 与实现一致（D6、D7 是过程决定，不从代码核对） |

CRITICAL 0，WARNING 0，SUGGESTION 3。

### 证据

| 核对 | 结果 |
|---|---|
| 四份正文与批准的改后全文 `cmp` | 逐字相同 |
| 改前全文与 `origin/main` 正文 `cmp` | 相同 |
| 正文逐词差异 | 只有版本号、第（八）项、第（十一）项、本次更新、历史版本列表（补 V3.4） |
| 中英文对读，对照第（八）（十一）项、保存期限表、本次更新及其他条款 | 意思一致，没有发现矛盾 |
| `pnpm --dir apps/auth exec vitest run test/unit`（需要 Docker） | 19 个文件，505 passed |
| 正文临时换回改前全文，`vitest run test/unit/legal` | 16 failed / 186 passed：12 条新增或改过的条款断言、4 条版本号断言全部失败 |
| 还原后同一命令 | 202 passed，工作区干净 |
| `apps/home`：`src/features/legal`、登录注册与协议确认、页脚、路由、`src/lib/auth-api` | 10 个文件，264 passed |
| `pnpm --dir apps/auth lint`、`typecheck` | 退出码 0 |
| `openspec validate update-privacy-blog-search --strict` | 通过 |

### 事实核对（只查本仓库）

- 登录服务没有逐请求的访问日志；失败日志（`logging.ts` 的 `logFailure`）只记事件名、错误类型、错误代码、AWS 请求号和堆栈帧，不记网址、请求头和 `next`。
- `next` 由主页前端读取（`lib/next-url`），只接受本站清单内的来源、长度不超过 2048；前端调用登录接口的路径是固定的，不带 `next`。已登录自动跳转时，去向记在 sessionStorage（`jumpGuard.ts`）。
- `infra/cfn`：开访问日志的只有负载均衡（`shared.yaml`），日志桶 30 天过期，模板没有开版本保留；`edge.yaml` 的分发和网页桶没有访问日志配置。服务日志组保留 14 天（`base.yaml`、`mail.yaml`）。`/login` 走静态桶，只有 `/api/*` 转给负载均衡。
- 没有验证：线上 AWS 的实际配置；负载均衡日志不含 Referer（依据 AWS 文档的说法，本次没有另查）；博客的日志和数据库不记搜索词、搜索结果页的「登录」行为（博客仓库）。

### 规格

旧需求正文与新需求逐字相同，只有两个带 V3.4 字句的场景换成 V3.5；主规格里没有别的需求引用旧名或依赖 V3.4 字句。MODIFIED 的「载明博客的数据处理」保留原有场景（逐字相同），新增两个场景和一句要求。归档后主规格不会剩下 V3.4 的旧断言（按 delta 与主规格比对，没有试跑归档）。

### 发布

`LEGAL_VERSION` 是 `2026-12-31`，等于计划的发布日；须在当天发布，否则按 `infra/README.md` 先改日期。在 `openspec/` 和依赖目录以外搜索旧日期与 V3.4，没有发现会让测试或 `infra/smoke.sh` 失败的写死值；`smoke.sh` 对 `/api/legal/version` 不断言具体版本。

### 条目与处理

- SUGGESTION 1：第（十一）项插入搜索说明后，「浏览器会把 cx_access 一并发给博客」的「一并」离它原来指的访问日志远了。处理：不改，正文是批准原文；可在下一版顺手调整。
- SUGGESTION 2：`infra/README.md` 的 V3.4 段仍写「`LEGAL_VERSION` 现为 `2026-12-29`」，和新的 V3.5 段并列时已过时。处理：留给实现方决定。
- SUGGESTION 3：没有测试断言历史版本列表含 V3.4，目前只靠与未进 git 的批准全文 `cmp`。处理：留给实现方决定。

没有运行：`make check`、`make e2e`、集成测试、构建、`infra/tests`（本机 Python 缺依赖），交给 GitHub。

## Baseline Compliance

- arch.md §2：`make check` 没有在本机跑，待 GitHub。
- arch.md §4：改动的 TypeScript 通过 lint、格式检查和类型检查。
- arch.md §5：delta 场景都有测试，`describe` 名带 Requirement 和 Scenario 名称。
- arch.md §7、§8：不新增收集；发布与退回写在 `infra/README.md`。
- design.md（界面基线）：没有改组件、样式和交互，只换静态协议正文，不适用。

## 核对后的补充

2026-12-31，在 b548761 之上处理 SUGGESTION 2、3：`infra/README.md` 的 V3.4 段「现为」改「当时为」；`legal-content.test.ts` 加「历史版本列出上一版」断言（两个字符串在改前正文里都匹配不到）。SUGGESTION 1 不改。

| 命令 | 结果 |
|---|---|
| `pnpm --dir apps/auth exec vitest run test/unit/legal` | 退出码 0，2 个文件，203 passed |
| `pnpm --dir apps/auth lint` | 退出码 0 |
| `pnpm --dir apps/auth typecheck` | 退出码 0 |
